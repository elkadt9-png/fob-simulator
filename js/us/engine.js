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
  render() {
    const cols = this.cols, rows = Math.round(cols * this.depth / this.width);
    const dd = this.depth / rows, ds = this.width / cols;
    if (this.canvas.width !== cols || this.canvas.height !== rows) {
      this.canvas.width = cols; this.canvas.height = rows;
      this.img = this.ctx.createImageData(cols, rows);
      this.map = new Uint8Array(cols * rows);          // which tissue each pixel is (for labels)
    }
    const T = this.T, pose = this.pose(), px = this.img.data, map = this.map;
    const gain = this.gain, frame = ++this.frameNo;
    const p = { x: 0, y: 0, z: 0 };
    for (let c = 0; c < cols; c++) {
      const s = (c + 0.5) * ds - this.width / 2;
      let I = 1;                  // how much sound is left in this beam
      let prev = -1;              // tissue of the previous step
      let airAt = -1;             // depth where the beam hit air (−1 = not yet)
      let shadow = false;         // behind bone
      let line = 0;               // a reflection line being drawn (fades over ~0.7 mm)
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
        const d = (r + 0.5) * dd + off;
        p.x = pose.P0.x + s * pose.L.x + d * pose.D.x;
        p.y = pose.P0.y + s * pose.L.y + d * pose.D.y;
        p.z = pose.P0.z + s * pose.L.z + d * pose.D.z;
        let v = 0, id;
        if (airAt >= 0) {
          // Below air: no anatomy — only reverberation copies of the air line at 2×, 3×, … its depth.
          id = this.airId;
          // (depths measured from the skin, so the copies sit at 2×, 3× the skin-to-air distance)
          const da = airAt - off, dk = d - off;
          if (d - airAt < 0.6) v = 1.5;                          // the air–mucosa line itself (~0.6 mm thick)
          else {
            const k = dk / da, f = k - Math.floor(k + 0.5);
            const near = Math.abs(f * da) < 0.3 && k > 1.5;
            v = near ? 0.5 * Math.pow(0.6, Math.floor(k + 0.5) - 2) : 0;
          }
          v += 0.06 * US.hash3(p.x * 3, p.y * 3, d * 3 + frame * 0.37);
          // "Snowstorm" (U3): a tube sliding through this air makes the air line flutter and throws bright,
          // shimmering speckles below it for a moment. this.storm = { id, amount 0…1 } (null = calm).
          const st = this.storm;
          if (st && st.amount > 0 && this.airId === st.id) {
            const hh = US.hash3(c, r, frame * 1.91), below = d - airAt;
            if (below < 0.6) v *= 1 + st.amount * (hh - 0.5) * 1.4;                    // the line flickers
            else if (hh > 0.86) v += st.amount * 0.8 * Math.exp(-below / 5);         // fine sparkles just below it
          }
        } else {
          id = this.tissueAt(p);
          const t = T[id];
          if (id !== prev && prev >= 0) {
            // Reflection at a boundary between two tissues.
            const a = T[prev], R = Math.abs(t.Z - a.Z) / (t.Z + a.Z);
            line = Math.max(line, Math.min(1.2, R * 7));
            I *= 1 - Math.min(0.5, R * 2);
          }
          if (t.kind === 'air') {
            // Air: almost all the sound bounces back. A very bright line, then reverberation below.
            if (prev >= 0 || d > 0) { airAt = d; this.airId = id; }
            v = 1.6 * I;
          } else if (t.kind === 'bone') {
            v = shadow ? 0 : 1.4 * I;
            shadow = true; I *= 0.03;
          } else {
            // Ordinary tissue: echo × speckle (grain fixed to the anatomy) with a touch of live noise.
            // Speckle is stretched sideways (along the probe) like real ultrasound grain, but fixed to the tissue.
            const a = p.x * pose.L.x + p.y * pose.L.y + p.z * pose.L.z;
            const b = p.x * pose.D.x + p.y * pose.D.y + p.z * pose.D.z;
            const e = p.x * pose.E.x + p.y * pose.E.y + p.z * pose.E.z;
            const g = 0.65 * US.vnoise(a * 1.3, b * 3.6, e * 2) + 0.35 * US.vnoise(a * 2.9, b * 7.5, e * 4 + 17);
            const h = US.hash3(c, r, frame);
            const sp = 1 + t.speckle * ((g - 0.5) * 2.6 + (h - 0.5) * 0.35);
            v = I * t.echo * Math.max(0, sp);
            if (t.texture) v *= t.texture(p, g);
          }
          v += line * I;
          line *= 0.35;           // a reflection is ~1 sample thick, then fades
          I *= Math.exp(-(t.att == null ? 0.012 : t.att) * dd);
          prev = id;
        }
        // Gain, a gentle depth compensation, and soft compression → 0…255 grey.
        const g8 = 255 * (1 - Math.exp(-1.9 * v * gain * (1 + 0.006 * d)));
        const i4 = (r * cols + c) * 4;
        px[i4] = px[i4 + 1] = px[i4 + 2] = g8; px[i4 + 3] = 255;
        map[r * cols + c] = id;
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
