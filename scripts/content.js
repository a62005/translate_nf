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
