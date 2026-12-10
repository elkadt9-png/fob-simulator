// scopeview.js — makes the picture look like it comes through a bronchoscope (step 3).
//
// How: the 3D scene is first drawn into an invisible picture (a "render target"), then
// copied to the screen through a small GPU program (a "shader") that:
//   - cuts the picture into a ROUND field of view, black around it
//   - adds the orientation NOTCH at 12 o'clock (marks the direction of tip-UP flexion)
//   - bends the image like a wide-angle scope lens ("barrel distortion": the centre is
//     magnified, the edges squeezed)
//   - darkens toward the rim (vignette)
//   - optionally adds the faint honeycomb of a FIBREoptic image bundle
//   - adjusts brightness and contrast ("tone mapping") so near walls glow but don't burn out
//
// Everything is drawn in one place so a game controller / CT airway later doesn't affect it.

window.FOB = window.FOB || {};

FOB.ScopeView = {
  init(renderer, cfg) {
    this.renderer = renderer;
    this.cfg = cfg; // FOB.config.view
    this.target = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,       // keeps very bright highlights for the tone mapping
      samples: 4,                      // smooth edges (anti-aliasing)
    });
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tScene:   { value: this.target.texture },
        res:      { value: new THREE.Vector2(4, 4) },   // screen size in device pixels
        radius:   { value: 1 },                         // circle radius in device pixels
        k:        { value: cfg.distortion },
        fiber:    { value: cfg.fiberPattern },
        fiberCell:{ value: 3 },
        vig:      { value: cfg.vignette },
        exposure: { value: cfg.exposure },
        redout:   { value: 0 },                         // 0 … 1: lens pressed on the mucosa (contact.js)
      },
      vertexShader: /* glsl */ `
        void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tScene;
        uniform vec2 res;
        uniform float radius, k, fiber, fiberCell, vig, exposure, redout;

        // ACES filmic tone mapping (approximation): bright stays bright without turning flat white.
        vec3 aces(vec3 x) {
          return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
        }
        // Linear light → screen colours (sRGB).
        vec3 toSRGB(vec3 c) {
          return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
        }
        // Honeycomb of the fibre bundle: distance to the nearest hexagon centre (0 centre … 1 edge).
        float hexEdge(vec2 p) {
          const vec2 s = vec2(1.0, 1.7320508);
          vec4 h = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
          vec4 d = vec4(p - h.xy * s, p - (h.zw + 0.5) * s);
          vec2 q = dot(d.xy, d.xy) < dot(d.zw, d.zw) ? d.xy : d.zw;
          return length(q) * 2.0;
        }

        void main() {
          vec2 p = gl_FragCoord.xy - 0.5 * res;      // pixels from the centre (y up)
          float r = length(p) / radius;              // 0 at centre, 1 at the rim
          float aa = 1.5 / radius;                   // ~1.5 px soft edge

          // Orientation notch: a small dark triangle cut into the rim at 12 o'clock.
          float notchDepth = 0.06;
          float inNotch = step(1.0 - notchDepth, r) * step(0.0, p.y)
                        * step(abs(p.x) / radius, (r - (1.0 - notchDepth)) * 0.9);
          float mask = (1.0 - smoothstep(1.0 - aa, 1.0, r)) * (1.0 - inNotch);
          if (mask <= 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }

          // Barrel distortion: output radius r looks at source radius rs (same at the rim).
          float rs = r * (1.0 + k * r * r) / (1.0 + k);
          vec2 src = r > 0.0 ? p * (rs / r) : p;
          vec3 c = texture2D(tScene, (src + 0.5 * res) / res).rgb;

          // Red-out: lens pressed against the mucosa → blurred, glowing red-orange.
          if (redout > 0.0) {
            // Soft blur: 16 samples on two rings; very bright glints are capped so they smear out.
            vec3 b = min(c, vec3(0.8));
            float rad = redout * 0.16 * radius;
            for (int i = 0; i < 16; i++) {
              float a = float(i) * 0.392699 + (i < 8 ? 0.0 : 0.2);
              float rr = rad * (i < 8 ? 0.5 : 1.0);
              b += min(texture2D(tScene, (src + rr * vec2(cos(a), sin(a)) + 0.5 * res) / res).rgb, vec3(0.8));
            }
            b /= 17.0;
            float lum = clamp(dot(b, vec3(0.3, 0.5, 0.2)), 0.0, 1.5);
            vec3 glow = vec3(0.62, 0.11, 0.06) * (0.6 + 0.35 * lum);   // deep red-orange
            c = mix(c, mix(b, glow, 0.85), redout);
          }

          c = aces(c * exposure);
          c *= mix(1.0, 1.0 - vig, smoothstep(0.45, 1.0, r));         // darker toward the rim
          if (fiber > 0.0) {
            float e = hexEdge(gl_FragCoord.xy / fiberCell);
            c *= 1.0 - fiber * smoothstep(0.55, 1.0, e);              // dark gaps between fibres
          }
          gl_FragColor = vec4(toSRGB(c) * mask, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });
    // One triangle bigger than the screen = cheapest full-screen pass.
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(g, this.material);
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quad);
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  },

  // Call when the window changes size. Sets the circle size and the camera's field of view.
  // Size of the scope picture's box in CSS pixels: the whole window, unless a page sets box() (8c: the DLT page
  // keeps a side panel beside the picture).
  box: null,
  size() { return this.box ? this.box() : { w: window.innerWidth, h: window.innerHeight }; },

  resize(camera) {
    const { w, h } = this.size();
    const rCss = (Math.min(w, h) / 2) * this.cfg.circleFill;  // circle radius in CSS pixels
    this.rCss = rCss;                                          // (labels.js needs it)
    const dpr = this.renderer.getPixelRatio();
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.target.setSize(size.x, size.y);
    const u = this.material.uniforms;
    u.res.value.copy(size);
    u.radius.value = rCss * dpr;
    u.fiberCell.value = Math.max(2, (rCss * dpr) / this.cfg.fiberCount);
    // The scope's field of view spans the circle's diameter; the camera's vertical field of
    // view is set so that the circle (not the whole screen height) shows exactly that.
    const half = (this.cfg.scopeFov / 2) * Math.PI / 180;
    camera.fov = (2 * Math.atan(Math.tan(half) * (h / 2) / rCss)) * 180 / Math.PI;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // Let the page (lens smear, controls) know where the circle is.
    document.documentElement.style.setProperty('--scope-r', `${rCss.toFixed(1)}px`);
  },

  render(scene, camera) {
    const r = this.renderer;
    r.setRenderTarget(this.target);
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCamera);
  },
};
