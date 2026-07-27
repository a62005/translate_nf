let subtitleOverlay = null;
let currentSettings = {
  enabled: true,
  targetLang: 'zh-TW',
  position: 'below',
  fontSize: 22,
  bgColor: 'rgba(0,0,0,0.8)'
};

// Synchronous in-memory cache directly in Content Script (0ms latency lookup)
const localTranslationCache = new Map();

let lastOriginalText = '';
let currentTranslatedText = '';
let isPendingTranslation = false;
let injectedSubText = '';
let lastInjectedTime = 0;

console.log('[Netflix Dual Subtitles] Frame-perfect 0ms content script active (Stale Response Discarding Enabled).');

function getBestMountTarget() {
  if (document.fullscreenElement) {
    return document.fullscreenElement;
  }
  const selectors = [
    '.watch-video',
    '[data-uia="watch-video"]',
    '.video-has-responses',
    '.nf-player-container'
  ];
  for (let s of selectors) {
    const el = document.querySelector(s);
    if (el) return el;
  }
  const video = document.querySelector('video');
  if (video && video.parentElement) {
    return video.parentElement;
  }
  return document.body;
}

function initOverlay() {
  const mountTarget = getBestMountTarget();
  if (!subtitleOverlay) {
    subtitleOverlay = document.createElement('div');
    subtitleOverlay.id = 'nf-dual-subtitle-container';
    
    subtitleOverlay.style.cssText = `
      position: absolute !important;
      left: 50% !important;
      transform: translateX(-50%) !important;
      z-index: 2147483647 !important;
      text-align: center !important;
      pointer-events: none !important;
      font-family: 'Netflix Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif !important;
      font-weight: 700 !important;
      color: #ffffff !important;
      text-shadow: 0px 2px 6px rgba(0, 0, 0, 0.95), 0px 0px 10px rgba(0, 0, 0, 0.9) !important;
      padding: 6px 16px !important;
      border-radius: 6px !important;
      white-space: pre-wrap !important;
      max-width: 85% !important;
      word-break: break-word !important;
      line-height: 1.4 !important;
      box-sizing: border-box !important;
      display: none;
    `;
    mountTarget.appendChild(subtitleOverlay);
    applyOverlaySettings();
  } else if (subtitleOverlay.parentElement !== mountTarget) {
    mountTarget.appendChild(subtitleOverlay);
  }

  updateOverlayDynamicPosition();
}

function updateOverlayDynamicPosition() {
  if (!subtitleOverlay || !currentSettings.enabled) return;

  if (currentSettings.position === 'above') {
    subtitleOverlay.style.bottom = '26%';
    return;
  }

  const nativeSub = document.querySelector('[data-uia*="timedtext"]:not(#nf-dual-subtitle-container), .player-timedtext:not(#nf-dual-subtitle-container)');
  const playerContainer = getBestMountTarget();

  if (nativeSub && playerContainer) {
    const nativeRect = nativeSub.getBoundingClientRect();
    const playerRect = playerContainer.getBoundingClientRect();

    if (nativeRect.height > 0 && nativeRect.bottom > 0 && playerRect.height > 0) {
      const nativeBottomDistance = playerRect.bottom - nativeRect.bottom;
      const calculatedBottomPx = Math.max(10, nativeBottomDistance - 48);
      subtitleOverlay.style.bottom = `${calculatedBottomPx}px`;
      return;
    }
  }

  subtitleOverlay.style.bottom = '4%';
}

function applyOverlaySettings() {
  if (!subtitleOverlay) return;

  if (!currentSettings.enabled) {
    subtitleOverlay.style.display = 'none';
    return;
  }

  subtitleOverlay.style.fontSize = `${currentSettings.fontSize}px`;
  subtitleOverlay.style.backgroundColor = currentSettings.bgColor;
  updateOverlayDynamicPosition();
}

// Load saved settings
chrome.storage.sync.get(['enabled', 'targetLang', 'position', 'fontSize', 'bgColor'], (items) => {
  currentSettings = { ...currentSettings, ...items };
  applyOverlaySettings();
});

// Watch for setting changes
chrome.storage.onChanged.addListener((changes) => {
  for (let [key, { newValue }] of Object.entries(changes)) {
    currentSettings[key] = newValue;
  }
  applyOverlaySettings();
  lastOriginalText = '';
  localTranslationCache.clear();
});

// Synchronous 0ms translation display & stale response discarding
function translateText(text) {
  if (!text || !text.trim()) {
    if (lastOriginalText !== '') {
      lastOriginalText = '';
      currentTranslatedText = '';
      isPendingTranslation = false;
      updateOverlayText('');
    }
    return;
  }

  const cleanText = text.trim();
  if (cleanText === lastOriginalText) {
    if (!isPendingTranslation && currentTranslatedText) {
      updateOverlayText(currentTranslatedText);
    }
    return;
  }

  lastOriginalText = cleanText;

  // 1. Instant 0ms synchronous lookup from local memory cache
  if (localTranslationCache.has(cleanText)) {
    isPendingTranslation = false;
    currentTranslatedText = localTranslationCache.get(cleanText);
    updateOverlayText(currentTranslatedText);
    return;
  }

  // 2. Network translation fallback
  isPendingTranslation = true;

  chrome.runtime.sendMessage(
    {
      action: 'translate',
      text: cleanText,
      targetLang: currentSettings.targetLang || 'zh-TW'
    },
    (response) => {
      // DISCARD STALE RESPONSE: If original subtitle changed while request was in-flight, do NOT render stale text!
      if (cleanText !== lastOriginalText) {
        return;
      }

      isPendingTranslation = false;
      if (chrome.runtime.lastError) {
        currentTranslatedText = cleanText;
        updateOverlayText(cleanText);
        return;
      }
      if (response && response.success && response.translatedText) {
        currentTranslatedText = response.translatedText;
        localTranslationCache.set(cleanText, response.translatedText);
        updateOverlayText(response.translatedText);
      } else {
        currentTranslatedText = cleanText;
        updateOverlayText(cleanText);
      }
    }
  );
}

function updateOverlayText(text) {
  initOverlay();
  if (!subtitleOverlay) return;

  if (!currentSettings.enabled || !text) {
    subtitleOverlay.textContent = '';
    subtitleOverlay.style.display = 'none';
  } else {
    subtitleOverlay.style.display = 'block';
    subtitleOverlay.textContent = text;
  }
}

// Fast DOM subtitle scraper
function scrapeDOMSubtitle() {
  const containers = document.querySelectorAll('[data-uia*="timedtext"]:not(#nf-dual-subtitle-container), [class*="timedtext"]:not(#nf-dual-subtitle-container)');
  if (!containers || containers.length === 0) return '';

  for (let container of containers) {
    if (container.id === 'nf-dual-subtitle-container' || container.closest('#nf-dual-subtitle-container')) {
      continue;
    }

    const rawText = container.innerText || container.textContent || '';
    if (rawText.trim()) {
      const lines = rawText.split('\n')
        .map(l => l.trim())
        .filter(l => l.length > 0);

      const uniqueLines = [];
      for (let line of lines) {
        if (uniqueLines.length === 0 || uniqueLines[uniqueLines.length - 1] !== line) {
          uniqueLines.push(line);
        }
      }
      if (uniqueLines.length > 0) {
        return uniqueLines.join('\n');
      }
    }
  }
  return '';
}

// HTML5 TextTrack scraper
function scrapeHTML5TextTrack() {
  const video = document.querySelector('video');
  if (!video || !video.textTracks) return '';

  try {
    for (let i = 0; i < video.textTracks.length; i++) {
      const track = video.textTracks[i];
      if (track.mode === 'showing' || track.mode === 'hidden') {
        const cues = track.activeCues;
        if (cues && cues.length > 0) {
          const textList = [];
          for (let j = 0; j < cues.length; j++) {
            if (cues[j] && cues[j].text) {
              const clean = cues[j].text.replace(/<[^>]*>/g, '').trim();
              if (clean) textList.push(clean);
            }
          }
          if (textList.length > 0) {
            return textList.join('\n');
          }
        }
      }
    }
  } catch (e) {}
  return '';
}

function processSubtitles() {
  if (!currentSettings.enabled) {
    if (subtitleOverlay) subtitleOverlay.style.display = 'none';
    return;
  }

  updateOverlayDynamicPosition();

  // 1. Main world injected cues
  if (injectedSubText && (Date.now() - lastInjectedTime < 1500)) {
    translateText(injectedSubText);
    return;
  }

  // 2. DOM Subtitles
  const domText = scrapeDOMSubtitle();
  if (domText) {
    translateText(domText);
    return;
  }

  // 3. HTML5 Video TextTracks
  const trackText = scrapeHTML5TextTrack();
  if (trackText) {
    translateText(trackText);
    return;
  }

  translateText('');
}

// Frame-perfect requestAnimationFrame loop matching screen refresh rate (60fps)
function frameLoop() {
  processSubtitles();
  requestAnimationFrame(frameLoop);
}
requestAnimationFrame(frameLoop);

// Listen for main world injected script messages
window.addEventListener('message', (event) => {
  if (event.source !== window) return;

  if (event.data && event.data.type === 'NF_DUAL_SUB_UPDATE') {
    if (event.data.text) {
      injectedSubText = event.data.text;
      lastInjectedTime = Date.now();
      translateText(injectedSubText);
    } else {
      injectedSubText = '';
    }
  } else if (event.data && event.data.type === 'NF_DUAL_SUB_PREFETCH') {
    if (Array.isArray(event.data.texts) && event.data.texts.length > 0) {
      chrome.runtime.sendMessage(
        {
          action: 'prefetch',
          texts: event.data.texts,
          targetLang: currentSettings.targetLang || 'zh-TW'
        },
        (response) => {
          if (response && response.success && response.cache) {
            for (let [orig, trans] of Object.entries(response.cache)) {
              if (orig && trans) {
                localTranslationCache.set(orig, trans);
              }
            }
            console.log(`[Netflix Dual Subtitles] Full synchronous memory cache populated with ${Object.keys(response.cache).length} lines!`);
          }
        }
      );
    }
  }
});

function injectMainWorldScript() {
  const script = document.createElement('script');
  script.src = chrome.runtime.getURL('scripts/injected.js');
  script.onload = () => script.remove();
  (document.head || document.documentElement).appendChild(script);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectMainWorldScript);
} else {
  injectMainWorldScript();
}
