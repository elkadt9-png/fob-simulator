// engine.js — the shared ULTRASOUND ENGINE: turns 3D anatomy into a simulated B-mode picture.
//
// Used by every ultrasound module (airway first; later central lines, nerve blocks, gastric …).
// A module gives the engine:
//   - tissueAt(p) → a tissue id for any 3D point p = {x, y, z} (mm),
//   - surface(x, y) → { z, nx, ny, nz }: where the skin is under the probe and which way it faces,
//   - TISSUES: a table of tissue ids → name, echo brightness, speckle, attenuation, impedance, kind.
// The engine owns the PROBE (where it sits, which way it points) and the PICTURE.
//
// How the picture is made (simplified physics, chosen so the picture LOOKS right):
//   - A linear probe: one sound beam per picture column, going straight down from the probe face.
//   - Along each beam we step down in depth. Every step: which tissue is here (tissueAt)?
//       • brightness = tissue echo × speckle (grainy texture fixed to the anatomy, so it moves with it).
//       • where the tissue changes: a bright line (reflection), strength from the impedance difference.
//       • the beam weakens a little with depth (attenuation), less through fluid → "enhancement" behind vessels.
//       • AIR: a very bright line, then nothing real below it — only fading copies of that line
//         ("reverberation", A-lines). BONE: a bright line and a black shadow below.
//   - Realism (R1): tissue borders wobble slightly (never perfectly smooth); speckle = tiny bright grains with an
//     exponential spread, fixed to the anatomy; reflections fade when a boundary is steep to the beam (the sides
//     of round vessels and of the trachea), with thin edge shadows under steep fluid edges; the whole picture is
//     blurred by the probe's point-spread (wider sideways than in depth); a faint live noise floor.
//   - Gain, depth and a soft "log compression" give the familiar grey picture.
// Coordinates: millimetres, same as the anatomy. Picture: left → right = probe's long axis,
// top → bottom = depth. The probe's orientation MARKER is at the picture's top LEFT.

window.US = window.US || {};

US.Engine = class {
  constructor(opts) {
    this.tissueAt = opts.tissueAt;
    this.surface = opts.surface;
    this.T = opts.tissues;               // id → { name, echo, speckle, att, Z, kind: 'air' | 'bone' | undefined, label }
    this.width = opts.width || 38;       // probe footprint (mm) — a high-frequency linear probe
    this.cols = opts.cols || 168;        // beams across the picture
    this.depth = opts.depth || 30;       // picture depth (mm)
    this.gain = 1;
    this.gelId = opts.gelId;              // the tissue id of coupling gel / air outside the body (optional)
    // Probe pose: where on the skin (x, y), rotation (deg: 0 = beam row across the neck, 90 = along it),
    // tilt (deg: beam leaning toward the head (+) or feet (−)).
    this.probe = { x: 0, y: 0, rot: 0, tilt: 0 };
    this.frameNo = 0;
    this.canvas = document.createElement('canvas');   // the raw picture (1 pixel per sample)
    this.ctx = this.canvas.getContext('2d');
  }

  // ---- Probe geometry: centre P0, long axis L (picture left → right), beam direction D, elevation E ----
  pose() {
    const p = this.probe, s = this.surface(p.x, p.y);
    const n = { x: s.nx, y: s.ny, z: s.nz };
    const r = p.rot * Math.PI / 180;
    // Rotation 0: picture left = patient's RIGHT (x−). Rotation 90: picture left = HEAD (y+).
    let L = { x: Math.cos(r), y: -Math.sin(r), z: 0 };
    const ln = L.x * n.x + L.y * n.y + L.z * n.z;      // make L lie on the skin (perpendicular to n)
    L = US.norm({ x: L.x - ln * n.x, y: L.y - ln * n.y, z: L.z - ln * n.z });
    const E = US.norm(US.cross(n, L));                  // across the beam plane (toward the head when transverse)
    const t = p.tilt * Math.PI / 180;
    const D = US.norm({ x: -n.x * Math.cos(t) + E.x * Math.sin(t), y: -n.y * Math.cos(t) + E.y * Math.sin(t), z: -n.z * Math.cos(t) + E.z * Math.sin(t) });
    return { P0: { x: p.x, y: p.y, z: s.z }, L, D, E, n };
  }

  // 3D point of picture position (s = mm from the centre along the probe, d = depth in mm).
  point(pose, s, d) {
    const { P0, L, D } = pose;
    return { x: P0.x + s * L.x + d * D.x, y: P0.y + s * L.y + d * D.y, z: P0.z + s * L.z + d * D.z };
  }

  // ---- Make one picture ----
  // Three passes (R1, "realism"):
  //   1. Along every beam: which tissue, how bright its grain is (base), and where reflections are (lines).
  //   2. Reflections depend on ANGLE: a boundary facing the probe is bright, a steep one (the sides of a round
  //      vessel or of the trachea) is faint, and steep fluid edges throw a thin dark "edge shadow" below them.
  //   3. Blur with the probe's point-spread (wider sideways than in depth) → soft edges and real-looking,
  //      sideways-stretched speckle grains. Then gain, depth compensation, a little live noise → grey.
  render() {
    const cols = this.cols, rows = Math.round(cols * this.depth / this.width);
    const dd = this.depth / rows, ds = this.width / cols, N = cols * rows;
    if (this.canvas.width !== cols || this.canvas.height !== rows) {
      this.canvas.width = cols; this.canvas.height = rows;
      this.img = this.ctx.createImageData(cols, rows);
      this.map = new Uint8Array(N);          // which tissue each pixel is (for labels and task checks)
      this.base = new Float32Array(N);       // tissue brightness (grain, reverberation)
      this.lines = new Float32Array(N);      // reflection strength at boundaries (before the angle rule)
      this.val = new Float32Array(N);        // combined picture
      this.tmp = new Float32Array(N);        // scratch for the blur
    }
    const T = this.T, pose = this.pose(), px = this.img.data, map = this.map;
    const base = this.base, lines = this.lines, val = this.val, tmp = this.tmp;
    const gain = this.gain, frame = ++this.frameNo;
    const W = this.warp == null ? 0.45 : this.warp;     // mm: how wavy tissue borders are (none in nature are perfect)
    const p = { x: 0, y: 0, z: 0 }, q = { x: 0, y: 0, z: 0 };

    // ---------- Pass 1: along each beam ----------
    for (let c = 0; c < cols; c++) {
      const s = (c + 0.5) * ds - this.width / 2;
      let I = 1;                  // how much sound is left in this beam
      let prev = -1;              // tissue of the previous step
      let airAt = -1;             // depth where the beam hit air (−1 = not yet)
      let shadow = false;         // behind bone
      // The probe is pressed onto the skin: where the skin curves away under the edge of the probe, the soft
      // tissue is pushed flat against it. So start each beam where it meets the skin (gap ≤ 8 mm).
      let off = 0;
      if (this.gelId != null) {
        for (let g = 0; g < 8; g += 0.25) {
          p.x = pose.P0.x + s * pose.L.x + g * pose.D.x; p.y = pose.P0.y + s * pose.L.y + g * pose.D.y; p.z = pose.P0.z + s * pose.L.z + g * pose.D.z;
          if (this.tissueAt(p) !== this.gelId) { off = g; break; }
        }
      }
      for (let r = 0; r < rows; r++) {
        const i = r * cols + c;
        const d = (r + 0.5) * dd + off;
        p.x = pose.P0.x + s * pose.L.x + d * pose.D.x;
        p.y = pose.P0.y + s * pose.L.y + d * pose.D.y;
        p.z = pose.P0.z + s * pose.L.z + d * pose.D.z;
        let v = 0, ln = 0, id;
        if (airAt >= 0) {
          // Below air: no anatomy — only reverberation copies of the air line at 2×, 3×, … its depth,
          // plus a grey "dirty" haze that fades with depth (ring-down), never pure black.
          id = this.airId;
          const da = airAt - off, dk = d - off, below = d - airAt;
          if (below < 0.5) v = 0;                                   // (the air line itself is a reflection: in lines)
          else {
            const k = dk / da, f = k - Math.floor(k + 0.5);
            const near = Math.abs(f * da) < 0.2 + 0.05 * Math.max(0, k - 2) && k > 1.5;   // deeper copies: a bit thicker (blurrier)
            v = near ? 0.36 * Math.pow(0.6, Math.floor(k + 0.5) - 2) : 0;
            v += 0.13 * Math.exp(-below / 7) * US.hash3(p.x * 4, p.y * 4, d * 4 + frame * 0.37);
          }
          v += 0.035 * US.hash3(c, r, frame * 0.53);
          if (below < 0.5) ln = 1.6;                                // the bright air–mucosa line (~0.5 mm)
          // "Snowstorm" (U3): a tube sliding through this air makes the air line flutter and throws bright,
          // shimmering speckles below it for a moment. this.storm = { id, amount 0…1 } (null = calm).
          const st = this.storm;
          if (st && st.amount > 0 && this.airId === st.id) {
            const hh = US.hash3(c >> 1, r >> 1, frame * 1.91);                        // grains ~2 pixels (survive the blur)
            if (below < 0.5) ln *= 1 + st.amount * (hh - 0.5) * 1.6;                 // the line flickers
            else if (hh > 0.84) v += st.amount * 1.4 * Math.exp(-below / 5);          // bright sparkles just below it
          }
        } else {
          // Tissue borders are never perfectly smooth: look the tissue up at a slightly shifted point
          // (a gentle wobble fixed to the anatomy, so it stays put while the probe moves).
          q.x = p.x + W * (US.vnoise(p.x * 0.3, p.y * 0.3, p.z * 0.3) - 0.5) * 2;
          q.y = p.y + W * (US.vnoise(p.x * 0.3 + 31, p.y * 0.3, p.z * 0.3) - 0.5) * 2;
          q.z = p.z + W * (US.vnoise(p.x * 0.3, p.y * 0.3 + 57, p.z * 0.3) - 0.5) * 2;
          id = this.tissueAt(q);
          const t = T[id];
          if (id !== prev && prev >= 0) {
            // Reflection at a boundary between two tissues.
            const a = T[prev], R = Math.abs(t.Z - a.Z) / (t.Z + a.Z);
            ln = Math.min(1.2, R * 7);
            I *= 1 - Math.min(0.5, R * 2);
          }
          if (t.kind === 'air') {
            // Air: almost all the sound bounces back. A very bright line, then reverberation below.
            if (prev >= 0 || d > 0) { airAt = d; this.airId = id; }
            ln = 1.6;                     // (× the sound left, just below)
          } else if (t.kind === 'bone') {
            ln = shadow ? 0 : 1.4;
            shadow = true; I *= 0.03;
          } else {
            // Ordinary tissue = echo × speckle. Real speckle: many tiny scatterers → bright grains with an
            // exponential spread of brightness (a few very bright, most dim), fixed to the anatomy. The blur in
            // pass 3 stretches them sideways like a real probe does. On top: a slow patchiness of the tissue.
            const h = US.hash3(p.x * 4.2 + 0.5, p.y * 4.2 + 0.5, p.z * 4.2 + 0.5);
            const grain = -Math.log(1 - h * 0.995);                   // mean 1
            const g = US.vnoise(p.x * 0.9, p.y * 0.9, p.z * 0.9);     // patchiness 0…1
            const sp = (1 - t.speckle) + t.speckle * grain * (0.7 + 0.6 * g);
            v = I * t.echo * sp;
            if (t.texture) v *= t.texture(p, g);
          }
          ln *= I;
          I *= Math.exp(-(t.att == null ? 0.012 : t.att) * dd);
          prev = id;
        }
        base[i] = v; lines[i] = ln; map[i] = id;
      }
    }

    // ---------- Pass 2: reflections depend on the angle of the boundary; edge shadows ----------
    // For a boundary pixel, find the same boundary (same two tissues) 2 columns left and right: its slope tells
    // how steeply it faces the beam. Brightness × cos²(angle) (with a floor: tissue also scatters a little).
    const shade = this.shade || (this.shade = new Float32Array(cols));
    const airCos = this.airCos || (this.airCos = new Float32Array(cols));   // how square-on the air line was, per beam
    shade.fill(1); airCos.fill(1);
    // A steep edge is hit by each beam at a different depth: one dot per column. Fill the gap down to where the
    // next beam meets it, so a steep bright edge reads as a continuous line, not a ladder of dots.
    const fill = this.fillArr && this.fillArr.length === N ? this.fillArr : (this.fillArr = new Float32Array(N));
    fill.fill(0);
    const findEdge = (cc, r0, a, b) => {   // (a kept for clarity; the match is on the tissue below the edge)
      if (cc < 0 || cc >= cols) return null;
      for (let k = 0; k <= 24; k++) {
        for (const rr of [r0 - k, r0 + k]) {
          if (rr < 1 || rr >= rows) continue;
          if (map[rr * cols + cc] === b && map[(rr - 1) * cols + cc] !== b) return rr;   // same tissue below the edge
        }
      }
      return null;
    };
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        let ln = lines[i];
        if (ln > 0 && r > 0) {
          const a = map[i - cols], b = map[i];
          if (a !== b) {
            const rl = findEdge(c - 2, r, a, b), rr = findEdge(c + 2, r, a, b);
            let slope;
            if (rl != null && rr != null) slope = (rr - rl) * dd / (4 * ds);
            else if (rl != null || rr != null) slope = ((rr != null ? rr : r) - (rl != null ? rl : r)) * dd / (2 * ds);
            else slope = 8;                                  // no neighbour within reach = a very steep edge: faint
            const cos2 = 1 / (1 + slope * slope);
            // Floor = how much a steep edge still shows. The side walls of the airway barely show; a tissue can
            // ask for more with edgeFloor (e.g. the vocal ligament: a bright fibrous band at the cord's free edge).
            const ta0 = T[a], tb0 = T[b];
            const floor = ta0 && ta0.edgeFloor != null ? ta0.edgeFloor : tb0 && tb0.kind === 'air' ? 0.035 : 0.18;
            ln *= floor + 0.82 * cos2;
            const span = Math.min(10, Math.round(Math.abs(slope) * ds / dd));
            if (rl != null || rr != null) for (let k = 1; k < span && r + k < rows; k++) fill[i + k * cols] = Math.max(fill[i + k * cols], ln);
            // Edge shadow: the steep side of a round fluid-filled or air-filled structure bends the sound away.
            const ta = T[a], tb = T[b];
            const fluid = (ta && ta.att != null && ta.att < 0.003) || (tb && tb.att != null && tb.att < 0.003);
            if (fluid && cos2 < 0.12) shade[c] = Math.min(shade[c], 0.55);
            if (tb && tb.kind === 'air') airCos[c] = 0.1 + 0.9 * cos2;   // (reverberations follow the shape, not the ligament)
          } else if (T[b] && T[b].kind === 'air') ln *= airCos[c];   // the rest of the (0.5 mm thick) air line
        }
        // Below air the copies (reverberations) are only as strong as the air line that made them:
        // they fade toward the sides of the curved trachea, as on a real scan.
        const bv = T[map[i]] && T[map[i]].kind === 'air' ? base[i] * airCos[c] : base[i];
        val[i] = (bv + ln + fill[i]) * shade[c];
      }
    }

    // ---------- Pass 3: point-spread blur (sideways ~0.4 mm, in depth ~0.12 mm), then grey ----------
    const sx = Math.max(0.6, 0.4 / ds), sy = Math.max(0.35, 0.12 / dd);
    const kx = US.gauss(sx), ky = US.gauss(sy), hx = (kx.length - 1) / 2, hy = (ky.length - 1) / 2;
    for (let r = 0; r < rows; r++) {
      const o = r * cols;
      for (let c = 0; c < cols; c++) {
        let acc = 0;
        for (let k = -hx; k <= hx; k++) { const cc = c + k < 0 ? 0 : c + k >= cols ? cols - 1 : c + k; acc += kx[k + hx] * val[o + cc]; }
        tmp[o + c] = acc;
      }
    }
    for (let r = 0; r < rows; r++) {
      const d = (r + 0.5) * dd;
      for (let c = 0; c < cols; c++) {
        let acc = 0;
        for (let k = -hy; k <= hy; k++) { const rr = r + k < 0 ? 0 : r + k >= rows ? rows - 1 : r + k; acc += ky[k + hy] * tmp[rr * cols + c]; }
        // Electronic noise floor (live) so black areas are a very dark, moving grey, as on a real screen.
        const v = acc + 0.022 * US.hash3(c * 1.7, r * 1.3, frame * 0.71);
        const g8 = 255 * (1 - Math.exp(-1.9 * v * gain * (1 + 0.006 * d)));
        const i4 = (r * cols + c) * 4;
        px[i4] = px[i4 + 1] = px[i4 + 2] = g8; px[i4 + 3] = 255;
      }
    }
    this.ctx.putImageData(this.img, 0, 0);
    this.rows = rows;
    return this.canvas;
  }

  // ---- What is in the picture (for tasks that check "is the right view on the screen?") ----
  // Tissues under the middle of the probe (the centre column ± half columns), down to the first air.
  centreIds(half = 2) {
    const out = new Set(), cols = this.cols, mid = Math.floor(cols / 2);
    for (let c = mid - half; c <= mid + half; c++) for (let r = 0; r < this.rows; r++) {
      const id = this.map[r * cols + c];
      out.add(id);
      if (this.T[id] && this.T[id].kind === 'air') break;
    }
    return out;
  }
  // Pixel count of every tissue in the whole picture → { id: count }.
  countIds() {
    const n = {}, map = this.map, len = this.cols * this.rows;
    for (let i = 0; i < len; i++) n[map[i]] = (n[map[i]] || 0) + 1;
    return n;
  }

  // ---- Labels: one per tissue that shows up in the picture (generic: works for any plane) ----
  // → [{ name, x, y }] with x, y in 0…1 of the picture.
  labels(minPixels = 40) {
    const cols = this.cols, rows = this.rows, map = this.map, T = this.T;
    const acc = new Map();
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const id = map[r * cols + c], t = T[id];
      if (!t || !t.label) continue;
      // For air: only its top edge (the bright air–mucosa line) counts.
      if (t.kind === 'air' && r > 0 && map[(r - 1) * cols + c] === id) continue;
      let a = acc.get(id); if (!a) acc.set(id, a = { n: 0, sx: 0, sy: 0, pts: [] });
      a.n++; a.sx += c; a.sy += r; if (a.pts.length < 4000) a.pts.push(c, r);
    }
    const out = [];
    for (const [id, a] of acc) {
      const t = T[id];
      if (a.n < (t.kind === 'air' ? 6 : t.minPixels || minPixels)) continue;
      // Pixel of this tissue nearest its centre (the centre itself may lie outside a curved shape).
      const cx = a.sx / a.n, cy = a.sy / a.n;
      let best = 1e9, bx = cx, by = cy;
      for (let i = 0; i < a.pts.length; i += 2) {
        const e = (a.pts[i] - cx) ** 2 + (a.pts[i + 1] - cy) ** 2;
        if (e < best) { best = e; bx = a.pts[i]; by = a.pts[i + 1]; }
      }
      out.push({ id, name: t.label, x: (bx + 0.5) / cols, y: (by + 0.5) / rows });
    }
    // Keep tags from sitting on top of each other: nudge a tag down when it is too close to one above it.
    out.sort((a, b) => a.y - b.y);
    for (let i = 1; i < out.length; i++) for (let j = 0; j < i; j++) {
      if (Math.abs(out[i].x - out[j].x) < 0.34 && out[i].y - out[j].y < 0.055) out[i].y = out[j].y + 0.055;
    }
    return out;
  }
};

// ---- Small maths helpers ----
US.norm = (v) => { const l = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l }; };
US.cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
// Hash of 3 numbers → 0…1 (repeatable "random").
US.hash3 = (x, y, z) => {
  let h = Math.imul(Math.floor(x) | 0, 374761393) ^ Math.imul(Math.floor(y) | 0, 668265263) ^ Math.imul(Math.floor(z) | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
// Normalised Gaussian kernel for a blur of width sigma (in pixels) → array of weights (cached).
US.gauss = (sigma) => {
  const key = sigma.toFixed(2);
  US._gk = US._gk || {};
  if (US._gk[key]) return US._gk[key];
  const h = Math.ceil(sigma * 2.5), k = [];
  let sum = 0;
  for (let i = -h; i <= h; i++) { const w = Math.exp(-(i * i) / (2 * sigma * sigma)); k.push(w); sum += w; }
  return (US._gk[key] = k.map((w) => w / sum));
};
// Smooth value noise in 3D → 0…1 (the speckle "grain").
US.vnoise = (x, y, z) => {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const H = US.hash3;
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(H(xi, yi, zi), H(xi + 1, yi, zi), u), l(H(xi, yi + 1, zi), H(xi + 1, yi + 1, zi), u), v),
    l(l(H(xi, yi, zi + 1), H(xi + 1, yi, zi + 1), u), l(H(xi, yi + 1, zi + 1), H(xi + 1, yi + 1, zi + 1), u), v), w);
};
