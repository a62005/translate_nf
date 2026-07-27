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
