# Netflix Dual Subtitles Extension Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Google Chrome extension (Manifest V3, Vanilla JS) for Netflix that fetches native English subtitle tracks via player API interception and renders a synchronized secondary subtitle overlay without modifying original subtitles.

**Architecture:** A Main World injected script (`injected.js`) accesses `window.netflix.appContext` to extract the English timedtext track and posts active cues to an Isolated Content Script (`content.js`). The content script renders a customized subtitle overlay container with styles dynamically managed by `chrome.storage` and configured via a popup UI (`popup/`).

**Tech Stack:** Chrome Extension Manifest V3, Vanilla JavaScript (ES6+), HTML5, CSS3, Chrome Storage API, Git.

---

### Task 1: Manifest V3 Configuration & Icon Assets

**Files:**
- Create: `manifest.json`
- Create: `icons/icon16.png`
- Create: `icons/icon48.png`
- Create: `icons/icon128.png`

- [ ] **Step 1: Create basic canvas script to generate placeholder PNG icons**

Create temporary node or script to generate PNG icons in `icons/` directory or write 16x16, 48x48, 128x128 valid icon files.

- [ ] **Step 2: Create `manifest.json` with Manifest V3 schema**

```json
{
  "manifest_version": 3,
  "name": "Netflix Dual Subtitles",
  "version": "1.0.0",
  "description": "Displays native English subtitles alongside original subtitles on Netflix.",
  "permissions": [
    "storage"
  ],
  "host_permissions": [
    "https://www.netflix.com/*"
  ],
  "background": {
    "service_worker": "scripts/background.js"
  },
  "content_scripts": [
    {
      "matches": ["https://www.netflix.com/*"],
      "js": ["scripts/content.js"],
      "run_at": "document_end"
    }
  ],
  "web_accessible_resources": [
    {
      "resources": ["scripts/injected.js", "styles/overlay.css"],
      "matches": ["https://www.netflix.com/*"]
    }
  ],
  "action": {
    "default_popup": "popup/popup.html",
    "default_icon": {
      "16": "icons/icon16.png",
      "48": "icons/icon48.png",
      "128": "icons/icon128.png"
    }
  },
  "icons": {
    "16": "icons/icon16.png",
    "48": "icons/icon48.png",
    "128": "icons/icon128.png"
  }
}
```

- [ ] **Step 3: Create initial placeholder files for background and content script**

Create `scripts/background.js`:
```javascript
// Background service worker initialization
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.set({
    enabled: true,
    position: 'below',
    fontSize: 24,
    bgColor: 'rgba(0,0,0,0.75)'
  });
  console.log('[Netflix Dual Subtitles] Default settings initialized.');
});
```

Create `scripts/content.js`:
```javascript
console.log('[Netflix Dual Subtitles] Content script loaded.');
```

- [ ] **Step 4: Verify manifest JSON syntax**

Validate JSON structure format.

- [ ] **Step 5: Commit Task 1**

```bash
git add manifest.json icons/ scripts/background.js scripts/content.js
git commit -m "feat: initialize manifest v3 config, background worker, and icons"
```

---

### Task 2: Main World Injected Script for Subtitle Extraction (`injected.js`)

**Files:**
- Create: `scripts/injected.js`
- Modify: `scripts/content.js`

- [ ] **Step 1: Write `scripts/injected.js` to intercept Netflix Video Player API**

```javascript
(function () {
  console.log('[Netflix Dual Subtitles] Injected script active.');

  let currentTrackCues = [];
  let lastSessionId = null;

  function getPlayer() {
    try {
      const netflixVal = window.netflix;
      if (!netflixVal || !netflixVal.appContext) return null;
      const playerApp = netflixVal.appContext.state.playerApp;
      if (!playerApp) return null;
      const api = playerApp.getAPI();
      if (!api || !api.videoPlayer) return null;
      return api.videoPlayer;
    } catch (e) {
      return null;
    }
  }

  async function loadEnglishSubtitleTrack() {
    const vp = getPlayer();
    if (!vp) return;

    const sessionIds = vp.getAllPlayerSessionIds();
    if (!sessionIds || sessionIds.length === 0) return;
    
    const sessionId = sessionIds[sessionIds.length - 1];
    const player = vp.getVideoPlayerBySessionId(sessionId);
    if (!player) return;

    if (sessionId === lastSessionId && currentTrackCues.length > 0) {
      return; // Already loaded for this session
    }

    lastSessionId = sessionId;
    currentTrackCues = [];

    const timedTextTracks = player.getTimedTextTrackList();
    if (!timedTextTracks) return;

    const enTrack = timedTextTracks.find(t => t.bcp47 === 'en' || t.language === 'en' || (t.label && t.label.toLowerCase().includes('english')));

    if (!enTrack) {
      window.postMessage({ type: 'NF_DUAL_SUB_STATUS', status: 'NO_ENGLISH_TRACK' }, '*');
      return;
    }

    // Request English track download URL
    const trackDownloadUrls = enTrack.ttDownloadables;
    if (!trackDownloadUrls) return;

    const downloadableKey = Object.keys(trackDownloadUrls)[0];
    const downloadInfo = trackDownloadUrls[downloadableKey];
    if (!downloadInfo || !downloadInfo.urls) return;

    const urlKeys = Object.keys(downloadInfo.urls);
    const xmlOrJsonUrl = downloadInfo.urls[urlKeys[0]];

    try {
      const res = await fetch(xmlOrJsonUrl);
      const data = await res.text();
      currentTrackCues = parseTimedText(data);
      window.postMessage({ type: 'NF_DUAL_SUB_STATUS', status: 'READY' }, '*');
    } catch (err) {
      console.error('[Netflix Dual Subtitles] Failed to fetch English track:', err);
    }
  }

  function parseTimedText(rawText) {
    const cues = [];
    try {
      if (rawText.trim().startsWith('{')) {
        const json = JSON.parse(rawText);
        if (json.xml || json.tt) {
          // JSON timedtext format parser
          const events = json.events || (json.tt && json.tt.body && json.tt.body.div && json.tt.body.div.p);
          if (Array.isArray(events)) {
            events.forEach(ev => {
              if (ev.sements) {
                const text = ev.sements.map(s => s.value).join('');
                cues.push({ start: ev.tStartMs, end: ev.tStartMs + ev.dDurationMs, text });
              } else if (ev.text) {
                cues.push({ start: ev.tStartMs, end: ev.tStartMs + ev.dDurationMs, text: ev.text });
              }
            });
          }
        }
      } else {
        // XML / TTML parser
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(rawText, 'text/xml');
        const pElements = xmlDoc.getElementsByTagName('p');
        for (let p of pElements) {
          const beginStr = p.getAttribute('begin');
          const endStr = p.getAttribute('end');
          const text = p.textContent;
          if (beginStr && endStr && text) {
            cues.push({
              start: parseTimeToMs(beginStr),
              end: parseTimeToMs(endStr),
              text: text.trim()
            });
          }
        }
      }
    } catch (e) {
      console.error('[Netflix Dual Subtitles] Cue parsing error:', e);
    }
    return cues;
  }

  function parseTimeToMs(timeStr) {
    if (!timeStr) return 0;
    if (timeStr.endsWith('ms')) return parseInt(timeStr, 10);
    if (timeStr.endsWith('s')) return parseFloat(timeStr) * 1000;
    const parts = timeStr.split(':');
    if (parts.length === 3) {
      const hrs = parseFloat(parts[0]);
      const mins = parseFloat(parts[1]);
      const secs = parseFloat(parts[2]);
      return (hrs * 3600 + mins * 60 + secs) * 1000;
    }
    return 0;
  }

  // Poll video element currentTime & sync subtitle cue
  setInterval(() => {
    loadEnglishSubtitleTrack();
    
    const video = document.querySelector('video');
    if (!video || currentTrackCues.length === 0) return;

    const currentMs = video.currentTime * 1000;
    const activeCue = currentTrackCues.find(c => currentMs >= c.start && currentMs <= c.end);

    window.postMessage({
      type: 'NF_DUAL_SUB_UPDATE',
      text: activeCue ? activeCue.text : ''
    }, '*');
  }, 250);

})();
```

- [ ] **Step 2: Modify `scripts/content.js` to inject `injected.js` into DOM**

```javascript
function injectMainWorldScript() {
  const script = document.createElement('script');
  script.src = chrome.runtime.getURL('scripts/injected.js');
  script.onload = () => script.remove();
  (document.head || document.documentElement).appendChild(script);
}

injectMainWorldScript();
```

- [ ] **Step 3: Commit Task 2**

```bash
git add scripts/injected.js scripts/content.js
git commit -m "feat: implement player API injection script and track cue parser"
```

---

### Task 3: Content Script Subtitle Overlay Container & Styling

**Files:**
- Create: `styles/overlay.css`
- Modify: `scripts/content.js`

- [ ] **Step 1: Create `styles/overlay.css`**

```css
#nf-dual-subtitle-container {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  z-index: 9999;
  text-align: center;
  pointer-events: none;
  font-family: Netflix Sans, Helvetica Neue, Segoe UI, Roboto, sans-serif;
  font-weight: 600;
  color: #ffffff;
  text-shadow: 0px 1px 4px rgba(0, 0, 0, 0.9), 0px 0px 8px rgba(0, 0, 0, 0.9);
  padding: 4px 12px;
  border-radius: 4px;
  white-space: pre-wrap;
  max-width: 80%;
  transition: all 0.2s ease-in-out;
}

#nf-dual-subtitle-container.position-below {
  bottom: 12%;
}

#nf-dual-subtitle-container.position-above {
  bottom: 24%;
}

#nf-dual-subtitle-container:empty {
  display: none;
}
```

- [ ] **Step 2: Update `scripts/content.js` to handle DOM Overlay and Messages**

```javascript
let subtitleOverlay = null;
let currentSettings = {
  enabled: true,
  position: 'below',
  fontSize: 24,
  bgColor: 'rgba(0,0,0,0.75)'
};

function initOverlay() {
  if (subtitleOverlay) return;

  subtitleOverlay = document.createElement('div');
  subtitleOverlay.id = 'nf-dual-subtitle-container';
  applyOverlaySettings();

  const container = document.querySelector('.watch-video') || document.body;
  container.appendChild(subtitleOverlay);
}

function applyOverlaySettings() {
  if (!subtitleOverlay) return;

  if (!currentSettings.enabled) {
    subtitleOverlay.style.display = 'none';
    return;
  }

  subtitleOverlay.style.display = 'block';
  subtitleOverlay.className = `position-${currentSettings.position}`;
  subtitleOverlay.style.fontSize = `${currentSettings.fontSize}px`;
  subtitleOverlay.style.backgroundColor = currentSettings.bgColor;
}

// Load initial settings
chrome.storage.sync.get(['enabled', 'position', 'fontSize', 'bgColor'], (items) => {
  currentSettings = { ...currentSettings, ...items };
  applyOverlaySettings();
});

// Watch for storage setting updates
chrome.storage.onChanged.addListener((changes) => {
  for (let [key, { newValue }] of Object.entries(changes)) {
    currentSettings[key] = newValue;
  }
  applyOverlaySettings();
});

// Listen for subtitle cue updates from injected script
window.addEventListener('message', (event) => {
  if (event.source !== window) return;

  if (event.data && event.data.type === 'NF_DUAL_SUB_UPDATE') {
    initOverlay();
    if (subtitleOverlay) {
      subtitleOverlay.textContent = event.data.text || '';
    }
  } else if (event.data && event.data.type === 'NF_DUAL_SUB_STATUS') {
    if (event.data.status === 'NO_ENGLISH_TRACK') {
      console.warn('[Netflix Dual Subtitles] No native English track available.');
    }
  }
});

function injectMainWorldScript() {
  const script = document.createElement('script');
  script.src = chrome.runtime.getURL('scripts/injected.js');
  script.onload = () => script.remove();
  (document.head || document.documentElement).appendChild(script);
}

// Ensure script is injected after page loads
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectMainWorldScript);
} else {
  injectMainWorldScript();
}
```

- [ ] **Step 3: Commit Task 3**

```bash
git add styles/overlay.css scripts/content.js
git commit -m "feat: create subtitle overlay renderer and styling synchronization"
```

---

### Task 4: Extension Popup UI & Control Panel

**Files:**
- Create: `popup/popup.html`
- Create: `popup/popup.css`
- Create: `popup/popup.js`

- [ ] **Step 1: Create `popup/popup.html`**

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Netflix Dual Subtitles</title>
  <link rel="stylesheet" href="popup.css">
</head>
<body>
  <div class="header">
    <h2>Netflix 雙語字幕</h2>
  </div>

  <div class="form-group row">
    <label for="enableToggle">啟用雙字幕</label>
    <input type="checkbox" id="enableToggle" checked>
  </div>

  <div class="form-group">
    <label for="positionSelect">顯示位置</label>
    <select id="positionSelect">
      <option value="below">原字幕下方</option>
      <option value="above">原字幕上方</option>
    </select>
  </div>

  <div class="form-group">
    <label for="fontSizeInput">字體大小 (<span id="fontSizeVal">24</span>px)</label>
    <input type="range" id="fontSizeInput" min="16" max="40" value="24">
  </div>

  <div class="form-group">
    <label for="bgColorSelect">背景顏色</label>
    <select id="bgColorSelect">
      <option value="rgba(0,0,0,0.75)">半透明黑底</option>
      <option value="rgba(0,0,0,1)">純黑底</option>
      <option value="transparent">完全透明</option>
    </select>
  </div>

  <script src="popup.js"></script>
</body>
</html>
```

- [ ] **Step 2: Create `popup/popup.css`**

```css
body {
  width: 260px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  margin: 0;
  padding: 16px;
  background-color: #141414;
  color: #ffffff;
}

.header h2 {
  margin: 0 0 16px 0;
  font-size: 16px;
  color: #e50914;
  text-align: center;
}

.form-group {
  margin-bottom: 14px;
}

.form-group.row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

label {
  font-size: 13px;
  color: #cccccc;
}

select, input[type="range"] {
  width: 100%;
  margin-top: 6px;
  padding: 6px;
  border-radius: 4px;
  background-color: #333333;
  color: #ffffff;
  border: 1px solid #444444;
}

input[type="checkbox"] {
  width: 18px;
  height: 18px;
  cursor: pointer;
}
```

- [ ] **Step 3: Create `popup/popup.js`**

```javascript
document.addEventListener('DOMContentLoaded', () => {
  const enableToggle = document.getElementById('enableToggle');
  const positionSelect = document.getElementById('positionSelect');
  const fontSizeInput = document.getElementById('fontSizeInput');
  const fontSizeVal = document.getElementById('fontSizeVal');
  const bgColorSelect = document.getElementById('bgColorSelect');

  // Load saved settings
  chrome.storage.sync.get(['enabled', 'position', 'fontSize', 'bgColor'], (items) => {
    if (items.enabled !== undefined) enableToggle.checked = items.enabled;
    if (items.position) positionSelect.value = items.position;
    if (items.fontSize) {
      fontSizeInput.value = items.fontSize;
      fontSizeVal.textContent = items.fontSize;
    }
    if (items.bgColor) bgColorSelect.value = items.bgColor;
  });

  // Save settings on user input
  enableToggle.addEventListener('change', () => {
    chrome.storage.sync.set({ enabled: enableToggle.checked });
  });

  positionSelect.addEventListener('change', () => {
    chrome.storage.sync.set({ position: positionSelect.value });
  });

  fontSizeInput.addEventListener('input', () => {
    fontSizeVal.textContent = fontSizeInput.value;
    chrome.storage.sync.set({ fontSize: parseInt(fontSizeInput.value, 10) });
  });

  bgColorSelect.addEventListener('change', () => {
    chrome.storage.sync.set({ bgColor: bgColorSelect.value });
  });
});
```

- [ ] **Step 4: Commit Task 4**

```bash
git add popup/
git commit -m "feat: implement extension popup settings user interface"
```

---

### Task 5: End-to-End Verification & Final Integration

- [ ] **Step 1: Check all required files are present and syntactically correct**

Verify directory layout:
```text
translate_nf/
├── manifest.json
├── popup/
│   ├── popup.html
│   ├── popup.css
│   └── popup.js
├── scripts/
│   ├── background.js
│   ├── content.js
│   └── injected.js
├── styles/
│   └── overlay.css
└── icons/
```

- [ ] **Step 2: Commit final build state**

```bash
git status
git commit -m "chore: complete end-to-end implementation for Netflix dual subtitles"
```
