// docs.js — the reading pages (user manual, anatomy guide) inside the simulator.
//
// Side icons (computer: a strip on the right edge; phone: small buttons under Menu/Reset) and
// the two big buttons in the start menu open a panel that slides in from the right and shows
// the page. The simulator is PAUSED while the panel is open (main.js checks Docs.visible),
// so the scope, the timer and the case wait exactly where you left them.
// Close with ✕, the Esc key, or by tapping the dimmed picture beside the panel.
//
// The pages run inside a frame (iframe). They tell us which page they are and when Esc is
// pressed with postMessage (js/pageframe.js), which works even for a double-clicked index.html.

window.FOB = window.FOB || {};

FOB.Docs = {
  PAGES: {
    manual:  { file: 'manual.html',  title: '&#128214; User manual' },
    anatomy: { file: 'anatomy.html', title: '&#129729; Anatomy guide' },
  },
  visible: false,
  page: null,

  init(onOpen) {
    this.onOpen = onOpen;                 // main.js: release held keys / touch buttons
    this.el = document.getElementById('docs');
    this.frame = document.getElementById('docs-frame');
    // Every button with data-doc="manual" / "anatomy" opens that page (side strip, phone row, menu).
    document.querySelectorAll('[data-doc]').forEach((b) =>
      b.addEventListener('click', (e) => { e.preventDefault(); this.open(b.dataset.doc); }));
    document.getElementById('docs-close').addEventListener('click', () => this.close());
    document.getElementById('docs-dim').addEventListener('click', () => this.close());
    window.addEventListener('keydown', (e) => { if (this.visible && e.key === 'Escape') this.close(); });
    // Messages from the page in the frame.
    window.addEventListener('message', (e) => {
      const d = e.data || {};
      if (d.fob === 'close') this.close();
      if (d.fob === 'page' && this.PAGES[d.page]) this.mark(d.page);   // a link inside moved to the other page
    });
  },

  open(name) {
    const p = this.PAGES[name];
    if (!p) return;
    if (this.onOpen) this.onOpen();
    if (this.page !== name || !this.frame.getAttribute('src')) this.frame.setAttribute('src', p.file);
    this.mark(name);
    this.visible = true;
    document.body.classList.add('docs-open');
    // Let the page take the keyboard (arrow keys / space scroll it, not the scope).
    setTimeout(() => { try { this.frame.focus(); } catch (e) { /* ignore */ } }, 50);
  },

  close() {
    if (!this.visible) return;
    this.visible = false;
    document.body.classList.remove('docs-open');
    if (this.onOpen) this.onOpen();
    window.focus();
  },

  // Highlight the tab of the page now showing.
  mark(name) {
    this.page = name;
    this.el.querySelectorAll('.docs-tab').forEach((t) => t.classList.toggle('on', t.dataset.doc === name));
  },
};
