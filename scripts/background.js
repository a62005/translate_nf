// Background Service Worker for Netflix Dual Subtitles
const translationCache = new Map();
const pendingRequests = new Map();

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get(['targetLang', 'enabled', 'position', 'fontSize', 'bgColor'], (items) => {
    const defaults = {
      enabled: true,
      targetLang: 'zh-TW',
      position: 'below',
      fontSize: 22,
      bgColor: 'rgba(0,0,0,0.8)'
    };
    chrome.storage.sync.set({ ...defaults, ...items });
    console.log('[Netflix Dual Subtitles] Extension initialized.');
  });
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'translate') {
    handleTranslate(request.text, request.targetLang || 'zh-TW')
      .then((translatedText) => sendResponse({ success: true, translatedText }))
      .catch((err) => {
        console.error('[Netflix Dual Subtitles] Translation handler error:', err);
        sendResponse({ success: false, translatedText: request.text });
      });
    return true; // Keep message channel open for async response
  }

  if (request.action === 'prefetch') {
    handlePrefetch(request.texts, request.targetLang || 'zh-TW')
      .then((pretranslatedMap) => sendResponse({ success: true, cache: pretranslatedMap }))
      .catch((err) => sendResponse({ success: false, cache: {} }));
    return true;
  }
});

async function handlePrefetch(texts, targetLang) {
  if (!Array.isArray(texts) || texts.length === 0) return {};
  const uniqueTexts = Array.from(new Set(texts))
    .map(t => typeof t === 'string' ? t.trim() : '')
    .filter(t => t.length > 0 && !translationCache.has(`${targetLang}:${t}`));

  if (uniqueTexts.length === 0) return {};
  console.log(`[Netflix Dual Subtitles] Pre-fetching ALL ${uniqueTexts.length} subtitle lines for 0ms playback...`);

  const resultMap = {};
  const batchSize = 10;
  for (let i = 0; i < uniqueTexts.length; i += batchSize) {
    const chunk = uniqueTexts.slice(i, i + batchSize);
    await Promise.all(chunk.map(async (text) => {
      try {
        const trans = await handleTranslate(text, targetLang);
        resultMap[text] = trans;
      } catch (e) {
        resultMap[text] = text;
      }
    }));
  }
  return resultMap;
}

async function handleTranslate(text, targetLang) {
  if (!text || !text.trim()) return '';
  const cleanText = text.trim();
  const cacheKey = `${targetLang}:${cleanText}`;

  if (translationCache.has(cacheKey)) {
    return translationCache.get(cacheKey);
  }

  if (pendingRequests.has(cacheKey)) {
    return pendingRequests.get(cacheKey);
  }

  const promise = (async () => {
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&hl=${encodeURIComponent(targetLang)}&dt=t&ie=UTF-8&oe=UTF-8&q=${encodeURIComponent(cleanText)}`;
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      let translated = '';
      if (data && Array.isArray(data[0])) {
        translated = data[0]
          .filter(item => item && Array.isArray(item) && item[0])
          .map(item => item[0])
          .join('');
      }
      const result = translated ? translated.trim() : cleanText;
      translationCache.set(cacheKey, result);
      return result;
    } catch (err) {
      console.error('[Netflix Dual Subtitles] API Fetch Error:', err);
      return cleanText;
    } finally {
      pendingRequests.delete(cacheKey);
    }
  })();

  pendingRequests.set(cacheKey, promise);
  return promise;
}
