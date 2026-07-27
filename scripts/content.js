function injectMainWorldScript() {
  const script = document.createElement('script');
  script.src = chrome.runtime.getURL('scripts/injected.js');
  script.onload = () => script.remove();
  (document.head || document.documentElement).appendChild(script);
}

injectMainWorldScript();

