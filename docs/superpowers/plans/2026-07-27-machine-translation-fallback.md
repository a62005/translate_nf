# Machine Translation Fallback Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement an automatic fallback mechanism using Google Translate API when a Netflix title does not provide a native English subtitle track.

**Architecture:** In `scripts/injected.js`, if no native `en` track is available, the script falls back to parsing the currently selected non-English track, queries Google Translate API asynchronously for active cues, caches the resulting translations in memory (`Map`), and posts the English text overlay.

**Tech Stack:** JavaScript (ES6+), Google Translate Web API, Chrome Extension Manifest V3, Git.

---

### Task 1: Injected Script Machine Translation Engine & Caching

**Files:**
- Modify: `scripts/injected.js`

- [ ] **Step 1: Implement track selection logic for Native vs Fallback mode**

In `scripts/injected.js`, update `loadSubtitleTrack()` to detect native English `en` tracks vs fallback non-English active tracks:

```javascript
    let targetTrack = timedTextTracks.find(t => t.bcp47 === 'en' || t.language === 'en' || (t.label && t.label.toLowerCase().includes('english')));

    if (targetTrack) {
      isNativeEnglish = true;
    } else {
      isNativeEnglish = false;
      const currentTrack = player.getTimedTextTrack();
      targetTrack = currentTrack || timedTextTracks[0];
      window.postMessage({ type: 'NF_DUAL_SUB_STATUS', status: 'USING_MACHINE_TRANSLATION' }, '*');
    }
```

- [ ] **Step 2: Add translation cache & `translateToEnglish` function**

Add `translationCache` map and `translateToEnglish` fetcher:

```javascript
  const translationCache = new Map();
  const pendingTranslations = new Set();

  async function translateToEnglish(text) {
    if (!text || !text.trim()) return '';
    const cleanText = text.trim();
    if (translationCache.has(cleanText)) {
      return translationCache.get(cleanText);
    }

    if (pendingTranslations.has(cleanText)) return '';
    pendingTranslations.add(cleanText);

    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=${encodeURIComponent(cleanText)}`;
      const res = await fetch(url);
      const data = await res.json();
      let translated = '';
      if (data && data[0]) {
        translated = data[0].map(item => item[0]).join('');
      }
      translationCache.set(cleanText, translated);
      pendingTranslations.delete(cleanText);
      return translated;
    } catch (e) {
      console.error('[Netflix Dual Subtitles] Translation API error:', e);
      pendingTranslations.delete(cleanText);
      return cleanText;
    }
  }
```

- [ ] **Step 3: Update setInterval loop to evaluate Native vs Machine Translation**

```javascript
  setInterval(async () => {
    loadSubtitleTrack();
    
    const video = document.querySelector('video');
    if (!video) return;

    const currentMs = video.currentTime * 1000;
    let textToDisplay = '';

    if (currentTrackCues.length > 0) {
      const activeCue = currentTrackCues.find(c => currentMs >= c.start && currentMs <= c.end);
      if (activeCue && activeCue.text) {
        if (isNativeEnglish) {
          textToDisplay = activeCue.text;
        } else {
          textToDisplay = await translateToEnglish(activeCue.text);
        }
      }
    } else {
      const domSub = document.querySelector('.player-timedtext');
      if (domSub && domSub.textContent) {
        textToDisplay = await translateToEnglish(domSub.textContent);
      }
    }

    window.postMessage({
      type: 'NF_DUAL_SUB_UPDATE',
      text: textToDisplay || ''
    }, '*');
  }, 250);
```

- [ ] **Step 4: Commit Task 1**

```bash
git add scripts/injected.js
git commit -m "feat: implement Google Translate fallback when native English track is unavailable"
```

---

### Task 2: Documentation & Remote Synchronization

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Update README.md with Fallback Translation documentation**

Update `README.md` feature description and tech stack details.

- [ ] **Step 2: Commit and push to GitHub**

```bash
git add README.md
git commit -m "docs: document machine translation fallback in README"
git push
```
