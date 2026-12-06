// pageframe.js — used by the reading pages (manual.html, anatomy.html).
// When a page is shown INSIDE the simulator's slide-in panel (docs.js), it:
//   - hides its own top bar (the panel has its own tabs and ✕ button),
//   - tells the simulator which page it is (so the right tab is highlighted),
//   - passes the Esc key on, so Esc closes the panel.
// Opened on its own (e.g. from a link), the page behaves normally.
(function () {
  if (window.parent === window) return;            // not in a frame
  document.documentElement.classList.add('in-panel');
  const page = /anatomy/.test(location.pathname) ? 'anatomy' : /algorithm/.test(location.pathname) ? 'algorithm' : 'manual';
  window.parent.postMessage({ fob: 'page', page }, '*');
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') window.parent.postMessage({ fob: 'close' }, '*');
  });
})();
