(() => {
  const selectors = [
    '[id*="cookie"]', '[class*="cookie"]',
    '[id*="consent"]', '[class*="consent"]',
    '[id*="overlay"]', '[class*="overlay"]',
    '[id*="popup"]', '[class*="popup"]',
    '[class*="newsletter"]', '[class*="modal"]',
    '[class*="subscribe"]', '[class*="sticky"]',
    'div[role="dialog"]',
    'div[id*="ad"]', 'div[class*="ad"]',
    'div[id*="ads"]', 'div[class*="ads"]',
    'iframe[src*="ads"]',
    'iframe[src*="doubleclick"]',
    'iframe[src*="googlesyndication"]'
  ];

  const removeMatchingElements = () => {
    selectors.forEach(selector => {
      document.querySelectorAll(selector).forEach(el => {
        el.remove();
        console.log(`[Cleaner] Removed: ${selector}`);
      });
    });
  };

  removeMatchingElements();

  const observer = new MutationObserver(() => {
    removeMatchingElements();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
  setTimeout(removeMatchingElements, 3000);
  setTimeout(removeMatchingElements, 6000);
})();
