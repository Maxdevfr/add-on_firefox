const styleId = 'retro-mode-style';

if (!document.getElementById(styleId)) {
  const link = document.createElement('link');
  link.id = styleId;
  link.rel = 'stylesheet';
  link.href = chrome.runtime.getURL('retro.css');
  document.head.appendChild(link);
}

