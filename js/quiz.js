// quiz.js — a small multiple-choice quiz engine, shared by every module's quiz page.
//
// A quiz page defines its questions as DATA (e.g. js/cric/quiz-data.js) and calls
//   QUIZ.start({ id: 'cric', title: '…', questions: [ … ] })
// Each question:
//   { topic: 'Anatomy', q: 'Question text', options: ['A', 'B', 'C', 'D'], answer: 0, explain: 'Why' }
//   answer = index of the correct option in the list as written (options are shuffled on screen).
//   Text may contain simple HTML (<b>, <i>, sub/superscripts).
//
// How it works: questions in random order, one at a time. Pick an answer (tap, or keys 1–4 / A–D),
// see right / wrong and the explanation, then Next (Enter). At the end: score, a review of every
// question, and "Retry the ones I missed". The best score per quiz is kept on this device
// (localStorage 'quizBest').

window.QUIZ = {
  start(bank) {
    this.bank = bank;
    this.box = document.getElementById('quiz');
    // Keyboard: 1–4 or A–D picks an answer, Enter / Space / → goes on.
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (this.state === 'ask') {
        const i = '1234'.indexOf(e.key) >= 0 ? '1234'.indexOf(e.key) : 'abcd'.indexOf(e.key.toLowerCase());
        if (i >= 0 && i < this.cur.opts.length) { e.preventDefault(); this.pick(i); }
      } else if (this.state === 'shown' && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight')) {
        e.preventDefault(); this.next();
      }
    });
    this.intro();
  },

  // ---- Screens ----
  intro() {
    this.state = 'intro';
    const b = this.bank, best = this.best();
    const topics = [...new Set(b.questions.map((q) => q.topic))];
    this.box.innerHTML = `
      <div class="card qz-intro">
        <h2 style="margin-top:0">${b.title}</h2>
        <p>${b.questions.length} questions on ${topics.join(', ').toLowerCase()}. One at a time, in a new order every time.
          Each answer is explained straight away.</p>
        ${best != null ? `<p class="muted">Your best so far: <b>${best}%</b></p>` : ''}
        <button class="qz-btn go" id="qz-go">Start the quiz &rarr;</button>
        <p class="muted" style="margin-bottom:0">Keyboard: <kbd>1</kbd>&ndash;<kbd>4</kbd> to answer, <kbd>Enter</kbd> for the next question.</p>
      </div>`;
    document.getElementById('qz-go').onclick = () => this.run(b.questions);
  },

  // Start a round with these questions (all of them, or only the missed ones).
  run(list) {
    this.list = this.shuffle(list.slice());
    this.i = 0; this.right = 0; this.log = [];
    this.ask();
  },

  ask() {
    this.state = 'ask';
    const q = this.list[this.i];
    // Shuffle the options but remember which one is correct.
    const opts = this.shuffle(q.options.map((t, k) => ({ t, ok: k === q.answer })));
    this.cur = { q, opts };
    const n = this.list.length, pct = Math.round((this.i / n) * 100);
    this.box.innerHTML = `
      <div class="qz-top"><span>Question ${this.i + 1} of ${n}</span><span class="qz-topic">${q.topic}</span><span>${this.right} right</span></div>
      <div class="qz-bar"><div style="width:${pct}%"></div></div>
      <div class="card qz-card">
        <p class="qz-q">${q.q}</p>
        <div class="qz-opts">${opts.map((o, k) => `<button class="qz-opt" data-k="${k}"><span class="qz-key">${'ABCD'[k]}</span><span>${o.t}</span></button>`).join('')}</div>
        <div id="qz-after"></div>
      </div>`;
    this.box.querySelectorAll('.qz-opt').forEach((b) => b.onclick = () => this.pick(+b.dataset.k));
    window.scrollTo({ top: 0 });
  },

  pick(k) {
    if (this.state !== 'ask') return;
    this.state = 'shown';
    const { q, opts } = this.cur, ok = opts[k].ok;
    if (ok) this.right++;
    if (window.FX) { if (ok) FX.good(); else FX.wrong(); }      // fx.js
    this.log.push({ q, chosen: opts[k].t, ok });
    this.box.querySelectorAll('.qz-opt').forEach((b, j) => {
      b.disabled = true;
      if (opts[j].ok) b.classList.add('right');
      else if (j === k) b.classList.add('wrong');
    });
    const last = this.i === this.list.length - 1;
    document.getElementById('qz-after').innerHTML = `
      <div class="qz-explain ${ok ? 'ok' : 'bad'}"><b>${ok ? '&#10004; Correct.' : '&#10008; Not quite.'}</b> ${q.explain}</div>
      <button class="qz-btn go" id="qz-next">${last ? 'See my score' : 'Next question'} &rarr;</button>`;
    const nb = document.getElementById('qz-next');
    nb.onclick = () => this.next();
    nb.focus({ preventScroll: true });
    document.getElementById('qz-after').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  },

  next() {
    if (this.state !== 'shown') return;
    this.i++;
    if (this.i < this.list.length) this.ask(); else this.finish();
  },

  finish() {
    this.state = 'end';
    const n = this.list.length, pct = Math.round((this.right / n) * 100);
    const full = n === this.bank.questions.length;           // a full round counts for the best score
    const before = this.best();
    if (full && (before == null || pct > before)) this.saveBest(pct);
    if (window.FX) { if (pct >= 75) FX.success(); else FX.chime(); }
    const grade = pct >= 90 ? 'Excellent' : pct >= 75 ? 'Good' : pct >= 50 ? 'Getting there' : 'Read the guide and try again';
    const missed = this.log.filter((l) => !l.ok).map((l) => l.q);
    this.box.innerHTML = `
      <div class="card qz-end">
        <div class="qz-score">${pct}%</div>
        <div><b>${grade}</b> &mdash; ${this.right} of ${n} right${full ? '' : ' (missed questions only)'}.
          ${full && before != null && pct > before ? '<br>&#11088; New personal best!' : ''}
          ${full && before != null && pct <= before ? `<br><span class="muted">Your best: ${before}%</span>` : ''}</div>
        <div class="qz-row">
          ${missed.length ? '<button class="qz-btn go" id="qz-missed">&#8634; Retry the ones I missed</button>' : ''}
          <button class="qz-btn" id="qz-again">&#8634; Start again (all questions)</button>
        </div>
      </div>
      <h2>Review</h2>
      ${this.log.map((l, k) => `
        <div class="card qz-rev ${l.ok ? 'ok' : 'bad'}">
          <div class="muted" style="font-size:14px">${k + 1}. ${l.q.topic}</div>
          <p style="margin:4px 0 8px"><b>${l.q.q}</b></p>
          ${l.ok ? `<div>&#10004; ${l.chosen}</div>` : `<div>&#10008; You chose: ${l.chosen}</div><div>&#10004; Answer: ${l.q.options[l.q.answer]}</div>`}
          <div class="muted" style="margin-top:6px">${l.q.explain}</div>
        </div>`).join('')}`;
    if (missed.length) document.getElementById('qz-missed').onclick = () => this.run(missed);
    document.getElementById('qz-again').onclick = () => this.run(this.bank.questions);
    window.scrollTo({ top: 0 });
  },

  // ---- Helpers ----
  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  },
  best() {
    try { const v = JSON.parse(localStorage.getItem('quizBest') || '{}')[this.bank.id]; return v == null ? null : v; } catch (e) { return null; }
  },
  saveBest(pct) {
    try { const all = JSON.parse(localStorage.getItem('quizBest') || '{}'); all[this.bank.id] = pct; localStorage.setItem('quizBest', JSON.stringify(all)); } catch (e) { /* ignore */ }
  },
};
