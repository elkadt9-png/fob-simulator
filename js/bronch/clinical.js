// clinical.js — 8g-2 (2026-12-12): the clinical tasks of the bronchoscopy navigation page (bronch.html).
//
//   bal  — BRONCHOALVEOLAR LAVAGE: ventilated patient, new infiltrate in one segment. FiO2 up, find the segment WITHOUT
//          suctioning on the way (that would carry upper-airway secretions into the sample), WEDGE the tip, instil 20 mL
//          aliquots, aspirate gently while staying wedged. A sample needs ≥ 3 aliquots and a return of ≥ 30 %.
//   plug — MUCUS PLUG: sudden desaturation and a collapsed lobe on the X-ray. Find the plug, clear it with suction in
//          short bursts (≤ 10 s — longer suction steals PEEP and oxygen), saline flush to loosen it.
//   lost — WHERE AM I? Five rounds: the scope is already somewhere in the tree (in Real-life rotated too). Read the
//          openings and name the bronchus; then the map shows the answer.
//
// Every number here is an ASSUMPTION (teaching values / game balance) — the user checks them.

window.BR = window.BR || {};

BR.Clin = {
  TASKS: [
    { id: 'bal', name: 'BAL', desc: 'Bronchoalveolar lavage of one segment: oxygen up, no suction on the way, wedge the scope, instil and aspirate 20 mL at a time.' },
    { id: 'plug', name: 'Mucus plug', desc: 'Sudden desaturation and a collapsed lobe. Find the plug and clear it — suction in short bursts, saline to loosen it.' },
    { id: 'lost', name: '&#127942; Where am I?', desc: 'Five rounds. The scope is already somewhere in the tree. Read the openings and name the bronchus.' },
  ],
  has(task) { return this.TASKS.some((t) => t.id === task); },

  BAL_SEGS: ['RB4', 'RB5', 'LB4', 'LB5', 'RB10', 'LB10', 'RB2', 'RB8'],
  PLUG_LOBES: {
    RLL: 'Right lower zone opacity with loss of the right hemidiaphragm outline; volume loss on the right.',
    LLL: 'Triangular opacity behind the heart ("sail sign") with loss of the left hemidiaphragm outline.',
    RUL: 'Right upper zone opacity; the horizontal fissure is pulled UP.',
    LUL: 'Hazy "veil" over the left upper zone; the left heart border is lost.',
  },
  LOST: ['RMB', 'RUL', 'BI', 'RML', 'RLL', 'RBT', 'LMB', 'LUL', 'LUD', 'LING', 'LLL', 'LBT'],
  LOST_NAME: {
    RMB: 'Right main bronchus', RUL: 'Right upper lobe bronchus', BI: 'Bronchus intermedius', RML: 'Right middle lobe bronchus',
    RLL: 'Right lower lobe bronchus', RBT: 'Right basal trunk', LMB: 'Left main bronchus', LUL: 'Left upper lobe bronchus',
    LUD: 'Left upper division', LING: 'Lingular bronchus', LLL: 'Left lower lobe bronchus', LBT: 'Left basal trunk',
  },

  get M() { return BR.Main; },

  // ==== Start ============================================================================================
  begin(task) {
    const real = this.M.choice.level === 'real';
    this.task = task;
    this.clear();
    const v = { spo2: 95, fio2: 0.4, paw: 22, sucRun: 0, sucMax: 0, sucLong: 0, minSpo2: 100 };
    this.st = { t: 0, hits: 0, v };
    if (task === 'bal') {
      const id = this.BAL_SEGS[Math.floor(Math.random() * this.BAL_SEGS.length)];
      Object.assign(this.st, { target: id, aliq: 0, inMl: 0, outMl: 0, pending: 0, pendWedged: false, wedgedAll: true, sucEarly: false,
        fio2Before: null, wrongSeg: false, sampleFrom: null });
      v.spo2 = 94;
      this.M.say(`ICU, ventilated. New infiltrate in the <b>${this.segWords(id, real)}</b>. Collect a lavage sample.`, 'info', 9000);
    } else if (task === 'plug') {
      const keys = Object.keys(this.PLUG_LOBES), id = keys[Math.floor(Math.random() * keys.length)];
      Object.assign(this.st, { target: id, cleared: false, tClear: null, flushT: -99, flushes: 0, work: 0, life: real ? 10 : 6 });
      v.spo2 = 88; v.paw = 30;
      this.makePlug(id);
      this.M.say(real ? `SpO₂ falling, airway pressure up. Chest X-ray: ${this.PLUG_LOBES[id]}`
        : `SpO₂ falling. Chest X-ray: ${this.PLUG_LOBES[id]} Look for a plug in the <b>${BR.Tree.get(id).name.toLowerCase()}</b>.`, 'warn', 10000);
    } else {
      const pool = this.LOST.slice().sort(() => Math.random() - 0.5);
      Object.assign(this.st, { round: 0, rounds: pool.slice(0, 5).map((id) => ({ id, ans: null, t: 0 })) });
      this.place();
    }
  },

  // ==== Shared vitals (bal, plug) =========================================================================
  // SpO2 moves toward a target set by the lung (plug or not), FiO2 and what is happening (suction, saline).
  vitals(dt, suction) {
    const v = this.st.v, t = this.task;
    let base = t === 'plug' && !this.st.cleared ? 84 + (v.fio2 - 0.4) * 13 : 95 + (v.fio2 - 0.4) * 6.5;
    if (t === 'bal') base -= Math.min(6, this.st.pending / 8);                 // saline in the alveoli
    if (suction) base -= 3 + Math.min(10, v.sucRun * 0.6);                        // suction steals PEEP and volume
    v.spo2 += (Math.min(99.5, base) - v.spo2) * Math.min(1, dt / 7);
    v.paw = t === 'plug' && !this.st.cleared ? 30 : 22;
    v.minSpo2 = Math.min(v.minSpo2, v.spo2);
    if (suction) {
      v.sucRun += dt; v.sucMax = Math.max(v.sucMax, v.sucRun);
      if (v.sucRun > 10 && !v.warned) { v.warned = true; v.sucLong++; this.M.say('Suction for more than 10 s — PEEP and oxygen are being stripped out. Let go, let the patient recover.', 'warn'); FX.wrong(); }
    } else { v.sucRun = 0; v.warned = false; }
  },

  update(dt, suction) {
    const M = this.M, st = this.st, sc = M.scope;
    st.t += dt;
    const hitWall = sc.wallContact && sc.contactWith === 'wall' && sc.pressure > 0.3;
    if (hitWall && !st.wasHit) st.hits++;
    st.wasHit = hitWall;
    M.here = M.where();
    if (this.task === 'lost') {
      const r = st.rounds[st.round];
      if (!r.ans) r.t += dt;
      // Where two sibling bronchi overlap near their start the nearest centre line can be the neighbour's:
      // until the scope is moved, the readout and the map use the bronchus it was placed in.
      if (Math.abs(sc.depth - r.depth0) < 1) M.here = { id: r.id, s: 0, br: null };
      return;
    }
    this.vitals(dt, suction);
    if (this.task === 'bal') {
      if (suction && st.aliq === 0 && !this.wedged()) st.sucEarly = true;
      if (st.pending > 0 && st.pendWedged && !this.wedged()) {     // wedge lost with saline in: it spills back
        st.pendWedged = false; st.wedgedAll = false;
        M.say('The wedge is lost — saline spills back into the larger airways. The return will be poor and the patient desaturates.', 'warn');
      }
    } else if (this.task === 'plug' && !st.cleared) {
      const d = sc.tip.distanceTo(this.plug.center) - this.plug.r;
      if (!st.seen && d < 25 && M.airway.canSee(sc.tip, this.plug.center)) { st.seen = true; M.say('Thick, pale mucus fills the bronchus ahead — the plug.', 'info'); }
      if (suction && d < 8) {
        st.work += dt * (st.t - st.flushT < 15 ? 3 : 1);
        this.plug.mesh.scale.setScalar(1 - 0.55 * Math.min(1, st.work / st.life));
        if (st.work >= st.life) {
          st.cleared = true; st.tClear = st.t; this.plug.mesh.visible = false;
          M.say('The plug breaks up and is sucked away — the lobe opens. Airway pressure falls, the saturation starts to climb.', 'ok', 9000);
          FX.success(); M.refresh();
        }
      }
    }
  },

  // ==== BAL ==============================================================================================
  // Wedged = the tip at the far end of a segment, closing it off.
  wedged() {
    const w = this.M.here || this.M.where();
    const n = w.id !== 'TR' && BR.Tree.get(w.id);
    if (!n || !n.seg) return false;
    return w.s >= w.br.length - this.M.scopeCfg.tipRadius - 1.5;
  },

  segWords(id, real) {
    const n = BR.Tree.get(id).name;
    return real ? n.replace(/^[RL]B[0-9+]+ /, '') + (id[0] === 'R' ? ', right lung' : ', left lung') : n;
  },

  act(a) {
    const M = this.M, st = this.st, v = st.v;
    switch (a) {
      case 'fio2':
        v.fio2 = v.fio2 > 0.5 ? 0.4 : 1.0;
        if (this.task === 'bal' && st.fio2Before === null && v.fio2 === 1) st.fio2Before = st.aliq === 0;
        if (this.task === 'plug' && v.fio2 === 1 && st.fio2At == null) st.fio2At = st.t;
        FX.click(); M.say(`FiO₂ ${v.fio2.toFixed(1)}.`, 'info'); break;
      case 'instil': {
        const w = this.wedged(), here = M.here.id;
        if (st.pending > 0) { M.say('Aspirate the last aliquot first.', 'warn'); return; }
        st.aliq++; st.inMl += 20; st.pending = 20; st.pendWedged = w;
        if (!w) st.wedgedAll = false;
        if (st.sampleFrom === null) st.sampleFrom = here;
        if (here !== st.target) st.wrongSeg = true;
        FX.hiss && FX.hiss();
        M.say(w ? `20 mL saline in (aliquot ${st.aliq}). Now aspirate gently — stay wedged.`
          : 'Saline in, but the scope is NOT wedged: it runs back up into the larger airways.', w ? 'info' : 'warn');
        break;
      }
      case 'aspirate': {
        if (st.pending <= 0) { M.say('Nothing to aspirate yet — instil an aliquot first.', 'warn'); return; }
        const w = this.wedged() && st.pendWedged;
        const f = w ? (st.aliq === 1 ? 0.3 : 0.45) + Math.random() * 0.2 : 0.05 + Math.random() * 0.1;
        const ml = Math.round(st.pending * f);
        st.outMl += ml; st.pending = 0;
        v.spo2 -= w ? 1 : 3;
        FX.click();
        M.say(`${ml} mL back (${Math.round((st.outMl / st.inMl) * 100)} % so far${st.aliq === 1 ? ' — the first aliquot always returns least' : ''}).`, w ? 'ok' : 'warn');
        break;
      }
      case 'flush':
        st.flushT = st.t; st.flushes++; FX.hiss && FX.hiss();
        M.say('10 mL saline flushed through the channel onto the plug — it loosens. Suction now.', 'info');
        break;
      case 'answer1': case 'answer2': case 'answer3': case 'answer4': this.answer(Number(a.slice(-1)) - 1); return;
      case 'nextround': if (this.st.round >= 4) { M.finish(); return; } this.st.round++; this.place(); break;
      default: return;
    }
    M.refresh();
  },

  // ==== Mucus plug =======================================================================================
  makePlug(id) {
    const M = this.M, br = M.airway.branches.find((b) => b.spec && b.spec.id === id);
    let j = 0; while (j < br.s.length - 1 && br.s[j] < 5) j++;
    const r = Math.min(...br.prof[j]) * 0.98;
    const g = new THREE.SphereGeometry(r, 28, 20), p = g.attributes.position, vv = new THREE.Vector3(), seed = Math.random() * 10;
    for (let k = 0; k < p.count; k++) {
      vv.fromBufferAttribute(p, k);
      vv.multiplyScalar(1 + 0.12 * (Math.sin(vv.x * 5.1 / r + seed) * Math.sin(vv.y * 6.3 / r) + 0.5 * Math.sin(vv.z * 9.9 / r + seed * 2)));
      p.setXYZ(k, vv.x, vv.y, vv.z);
    }
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xe3d59a, roughness: 0.22, metalness: 0.05 }));
    mesh.position.copy(br.P[j]);
    M.scene.add(mesh);
    this.plug = { mesh, center: br.P[j].clone(), r };
  },
  // scope.js asks FOB.Debris.blocks() before the tip moves: the plug stops the scope.
  blocks(p, tipRadius) {
    const pl = this.plug;
    return !!pl && this.task === 'plug' && !this.st.cleared && p.distanceTo(pl.center) < pl.r * 0.95 + tipRadius * 0.6;
  },
  clear() {
    if (this.plug) { this.M.scene.remove(this.plug.mesh); this.plug.mesh.geometry.dispose(); this.plug.mesh.material.dispose(); this.plug = null; }
  },

  // ==== Where am I? ======================================================================================
  // Put the scope at the far end of bronchus id (looking at its split), with a trail back along the centre lines
  // so withdrawing works as usual.
  place() {
    const M = this.M, a = M.airway, r = this.st.rounds[this.st.round];
    M.scope = FOB.Scope.create(a, M.scopeCfg);
    const sc = M.scope, path = BR.Tree.path(r.id);
    const pts = [a.startPoint.clone()];
    const main = a.branches[0];
    const s0 = main.s.findIndex((s, i) => main.P[i].distanceTo(a.startPoint) < 0.01);
    for (let i = Math.max(0, s0) + 1; i < main.P.length; i++) pts.push(main.P[i].clone());
    let last = null;
    path.slice(1).forEach((id, k) => {
      const br = a.branches.find((b) => b.spec && b.spec.id === id);
      const sEnd = k === path.length - 2 ? Math.max(br.length * 0.6, br.length - 6) : br.length;   // deep enough to be clear of the neighbouring branch
      for (let i = 0; i < br.P.length; i++) if (br.s[i] > 2 && br.s[i] <= sEnd) pts.push(br.P[i].clone());
      last = br;
    });
    sc.trail = []; let d = 0;
    pts.forEach((p, i) => { if (i) d += p.distanceTo(pts[i - 1]); sc.trail.push({ p, d }); });
    sc.tip.copy(pts[pts.length - 1]); sc.depth = d;
    const q = a.query(sc.tip), dir = pts[pts.length - 1].clone().sub(pts[pts.length - 3]).normalize();
    sc.shaftQuat.setFromRotationMatrix(new THREE.Matrix4().lookAt(sc.tip, sc.tip.clone().add(dir), q.branch.U[q.i]));
    sc.rotDeg = M.choice.level === 'real' ? Math.round((Math.random() < 0.5 ? -1 : 1) * (30 + Math.random() * 90)) : 0;
    sc.flexDeg = 0;
    sc.update(0, { flex: 0, rotate: 0, advance: 0 });
    r.depth0 = sc.depth;
    if (FOB.Labels.on) FOB.Labels.toggle();
    // Four choices: the right one + three others.
    const others = this.LOST.filter((x) => x !== r.id).sort(() => Math.random() - 0.5).slice(0, 3);
    r.opts = others.concat(r.id).sort(() => Math.random() - 0.5);
    M.say(`Round ${this.st.round + 1} of 5. Where is the tip? Look at the openings ahead${sc.rotDeg ? ` — the scope is rotated ${Math.abs(sc.rotDeg)}° ${sc.rotDeg > 0 ? 'clockwise' : 'anticlockwise'}` : ''}.`, 'info');
  },

  answer(k) {
    const M = this.M, r = this.st.rounds[this.st.round];
    if (r.ans) return;
    r.ans = r.opts[k];
    const ok = r.ans === r.id;
    FX[ok ? 'success' : 'wrong']();
    M.say(`${ok ? '✔ Right' : `✘ It is the <b>${this.LOST_NAME[r.id]}</b>`}. ${BR.Tree.NOTES[r.id] || ''}`, ok ? 'ok' : 'warn', 14000);
    M.refresh();
  },

  // ==== Panel ============================================================================================
  answered() { return this.task !== 'lost' || !!this.st.rounds[this.st.round].ans; },
  target() {
    if (this.task === 'lost') { const r = this.st.rounds[this.st.round]; return r.ans ? r.id : null; }
    return this.st.target;
  },

  steps() {
    const st = this.st, li = (done, now, t) => `<li class="${done ? 'done' : now ? 'now' : ''}">${t}</li>`;
    if (this.task === 'bal') {
      const atSeg = (this.M.here || {}).id === st.target;
      return [li(st.v.fio2 === 1, st.v.fio2 < 1, 'FiO₂ 1.0'),
        li(st.aliq > 0 || atSeg, st.v.fio2 === 1 && !atSeg, `Into ${this.segWords(st.target, this.M.choice.level === 'real')} — no suction on the way`),
        li(st.aliq > 0, atSeg && st.aliq === 0, 'Wedge the tip, instil 20 mL'),
        li(st.aliq >= 3, st.aliq > 0 && st.aliq < 3, `Aspirate; repeat (aliquot ${st.aliq} of 3–5)`),
        li(false, st.aliq >= 3, 'Finish: return ≥ 30 %?')];
    }
    if (this.task === 'plug') {
      return [li(st.v.fio2 === 1, st.v.fio2 < 1, 'FiO₂ 1.0'), li(st.seen, !st.seen, 'Find the plug (read the X-ray)'),
        li(st.cleared, st.seen && !st.cleared, 'Suction in bursts ≤ 10 s; saline to loosen'), li(false, st.cleared, 'Check the other bronchi, then Finish')];
    }
    return st.rounds.map((r, i) => li(!!r.ans, i === st.round && !r.ans, r.ans ? `${r.ans === r.id ? '✔' : '✘'} ${this.LOST_NAME[r.id]}` : `Round ${i + 1}`));
  },

  status() {
    const st = this.st, M = this.M;
    if (this.task === 'lost') {
      const r = st.rounds[st.round];
      return `<div class="c-card"><b>Round ${st.round + 1} of 5:</b> where is the tip?<br><span class="c-muted">${Math.round(r.t)} s</span></div>`;
    }
    const v = st.v, col = v.spo2 < 88 ? '#ff8a8a' : v.spo2 < 93 ? '#f0c36a' : '#9fe39f';
    let h = `<div class="c-card"><b style="color:${col};font-size:18px">SpO₂ ${Math.round(v.spo2)} %</b> · FiO₂ ${v.fio2.toFixed(1)} · Paw ${v.paw} cmH₂O`;
    if (v.sucRun > 0) h += `<br><span style="color:${v.sucRun > 10 ? '#ff8a8a' : '#c9d2da'}">Suction ${v.sucRun.toFixed(0)} s</span>`;
    if (this.task === 'bal') {
      h += `<br>Saline in ${st.inMl} mL · back ${st.outMl} mL${st.inMl ? ` (${Math.round((st.outMl / st.inMl) * 100)} %)` : ''}`;
      if (M.choice.level === 'learn') h += `<br>${this.wedged() ? '<b style="color:#9fe39f">Wedged ✔</b>' : 'Not wedged'}`;
    }
    if (this.task === 'plug' && st.cleared) h += '<br><b style="color:#9fe39f">Plug cleared ✔</b>';
    const hint = M.hint();
    return h + (hint ? `<br>${hint}` : '') + '</div>';
  },

  actions(B, row) {
    const st = this.st;
    if (this.task === 'lost') {
      const r = st.rounds[st.round];
      if (!r.ans) return r.opts.map((id, i) => row(B(`answer${i + 1}`, this.LOST_NAME[id]))).join('');
      return row(B('nextround', st.round < 4 ? 'Next round &#9654;' : 'See the score &#9654;', { cls: 'c-primary' }));
    }
    let h = row(B('fio2', st.v.fio2 > 0.5 ? 'FiO₂ 1.0 ✔ (back to 0.4)' : 'FiO₂ 1.0', { cls: st.v.fio2 > 0.5 ? 'on' : '' }));
    if (this.task === 'bal') h += row(B('instil', 'Instil 20 mL'), B('aspirate', 'Aspirate gently', { dis: st.pending <= 0 }));
    if (this.task === 'plug') h += row(B('flush', 'Saline 10 mL flush'));
    return h + '<p class="c-muted" style="margin:4px 0">Suction: hold <b>S</b> or the Suction button.</p>';
  },

  // ==== Score ============================================================================================
  finish() {
    const st = this.st, v = st.v, real = this.M.choice.level === 'real';
    const rows = [], tips = [];
    let total;
    const add = (t, p, max) => rows.push(`<tr><td>${t}</td><td${p < max ? ' class="neg"' : ''}>${p} / ${max}</td></tr>`);
    if (this.task === 'bal') {
      const ret = st.inMl ? st.outMl / st.inMl : 0;
      const right = st.sampleFrom === st.target && !st.wrongSeg;
      add(right ? 'Right segment' : `Wrong segment${st.sampleFrom ? ` (${BR.Tree.short(st.sampleFrom)})` : ''}`, right ? 30 : 0, 30);
      add(st.aliq && st.wedgedAll ? 'Wedged for every aliquot' : 'Not wedged throughout', st.aliq && st.wedgedAll ? 20 : 0, 20);
      add(st.fio2Before ? 'FiO₂ 1.0 before the lavage' : 'FiO₂ not raised first', st.fio2Before ? 10 : 0, 10);
      add(st.sucEarly ? 'Suction before wedging (contaminated sample)' : 'No suction on the way in', st.sucEarly ? 0 : 10, 10);
      add(`${st.aliq} aliquot${st.aliq === 1 ? '' : 's'} (${st.inMl} mL)`, st.aliq >= 3 ? 10 : 0, 10);
      add(`Return ${Math.round(ret * 100)} %`, ret >= 0.3 ? 10 : 0, 10);
      add(`Lowest SpO₂ ${Math.round(v.minSpo2)} %`, v.minSpo2 >= 90 ? 10 : 0, 10);
      total = (right ? 30 : 0) + (st.aliq && st.wedgedAll ? 20 : 0) + (st.fio2Before ? 10 : 0) + (st.sucEarly ? 0 : 10) + (st.aliq >= 3 ? 10 : 0) + (ret >= 0.3 ? 10 : 0) + (v.minSpo2 >= 90 ? 10 : 0);
      tips.push('Wedge first, then instil: the tip must close the segment off, or the saline (and the sample) runs back.',
        'A return under 30 % is a poor sample; the first aliquot always returns least.', 'Suctioning on the way in carries upper-airway bacteria into the channel and the sample.');
    } else if (this.task === 'plug') {
      const tc = st.cleared ? Math.round(st.tClear) : null;
      const tp = !st.cleared ? 0 : Math.max(0, 40 - Math.max(0, tc - (real ? 60 : 45)));
      add(st.cleared ? `Plug cleared in ${tc} s` : 'Plug NOT cleared', tp, 40);
      add(st.fio2At != null && st.fio2At < 20 ? 'FiO₂ 1.0 early' : 'FiO₂ not raised early', st.fio2At != null && st.fio2At < 20 ? 15 : 0, 15);
      const sp = v.sucLong === 0 ? 20 : v.sucLong === 1 ? 10 : 0;
      add(v.sucLong ? `Suction over 10 s: ${v.sucLong}×` : 'Suction in short bursts', sp, 20);
      const lo = Math.round(v.minSpo2), lp = lo >= 85 ? 15 : lo >= 80 ? 8 : 0;
      add(`Lowest SpO₂ ${lo} %`, lp, 15);
      const bp = Math.max(0, 10 - st.hits * 2);
      add(`${st.hits} bump${st.hits === 1 ? '' : 's'} into the wall`, bp, 10);
      total = tp + (st.fio2At != null && st.fio2At < 20 ? 15 : 0) + sp + lp + bp;
      tips.push('Read the X-ray before you go in: it tells you which lobe.', 'Suction in bursts of a few seconds; let the saturation recover between them.', 'A saline flush loosens thick mucus — then suction.');
    } else {
      let pts = 0;
      st.rounds.forEach((r) => {
        const ok = r.ans === r.id, p = ok ? Math.round(Math.max(10, 20 - Math.max(0, r.t - 20) * 0.5)) : 0;
        pts += p;
        add(`${ok ? '✔' : '✘'} ${this.LOST_NAME[r.id]}${ok ? '' : ` <span class="c-muted">(you said ${r.ans ? this.LOST_NAME[r.ans] : '—'})</span>`} · ${Math.round(r.t)} s`, p, 20);
      });
      total = pts;
      tips.push('Count the openings: three = right upper lobe; four = right basal trunk; two with one going up (anterior) = middle lobe vs lower lobe at the end of the bronchus intermedius.',
        'Rotation turns the whole picture: anterior is no longer at the top. Work out where "up" is before naming anything.');
    }
    return { total, html: `<table>${rows.join('')}</table>${total < 85 ? `<ul>${tips.map((t) => `<li>${t}</li>`).join('')}</ul>` : '<p>Excellent.</p>'}` };
  },
};

// scope.js stops the tip at anything FOB.Debris.blocks() says is in the way (here: the mucus plug).
window.FOB = window.FOB || {};
if (!FOB.Debris) FOB.Debris = { blocks: (p, r) => BR.Clin.blocks(p, r) };
