document.addEventListener('DOMContentLoaded', () => {
  const enableToggle = document.getElementById('enableToggle');
  const targetLangSelect = document.getElementById('targetLangSelect');
  const positionSelect = document.getElementById('positionSelect');
  const fontSizeInput = document.getElementById('fontSizeInput');
  const fontSizeVal = document.getElementById('fontSizeVal');
  const bgColorSelect = document.getElementById('bgColorSelect');

  // Load saved settings from chrome.storage.sync
  chrome.storage.sync.get(['enabled', 'targetLang', 'position', 'fontSize', 'bgColor'], (items) => {
    if (items.enabled !== undefined) enableToggle.checked = items.enabled;
    if (items.targetLang) targetLangSelect.value = items.targetLang;
    if (items.position) positionSelect.value = items.position;
    if (items.fontSize) {
      fontSizeInput.value = items.fontSize;
      fontSizeVal.textContent = items.fontSize;
    }
    if (items.bgColor) bgColorSelect.value = items.bgColor;
  });

  // Save settings when modified by user
  enableToggle.addEventListener('change', () => {
    chrome.storage.sync.set({ enabled: enableToggle.checked });
  });

  targetLangSelect.addEventListener('change', () => {
    chrome.storage.sync.set({ targetLang: targetLangSelect.value });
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
