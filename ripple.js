/* ==========================================================================
   Eddy — WebGL ripple surface
   A displaced plane lit like matte porcelain: per-pixel normals, soft
   self-shadowing toward a top-left key light, cavity occlusion and a satin
   highlight. No dependencies. Renders only while visible.
   ========================================================================== */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* Presets: same material and lighting, different composition per section. */
  var PRESETS = {
    hero: {
      center: [0.0, 0.0],
      freq: 6.6,          // radians per unit of radius → ring spacing
      speed: 0.85,        // outward propagation (radians / second)
      amp: 0.34,
      decay: 0.32,
      sharp: 1.7,         // >1 = rounded crests, wider troughs
      radius: 11.0,
      cam: { dist: 6.9, height: 3.5, yaw: -0.18 },
      fov: 34,
      shift: [0.30, 0.02], // lens shift in clip space (push centre to the right)
      fog: [7.5, 15.5],
      grid: 240,
      shadowSteps: 22
    },
    cta: {
      center: [0.0, 0.0],
      freq: 7.6,
      speed: 0.7,
      amp: 0.22,
      decay: 0.42,
      sharp: 1.5,
      radius: 8.0,
      cam: { dist: 5.2, height: 4.3, yaw: 0.3 },
      fov: 32,
      shift: [0.42, -0.06],
      fog: [6.5, 12.5],
      grid: 180,
      shadowSteps: 16
    }
  };

  var HEIGHT_GLSL = [
    'uniform float uTime;',
    'uniform vec2 uCenter;',
    'uniform float uFreq;',
    'uniform float uSpeed;',
    'uniform float uAmp;',
    'uniform float uDecay;',
    'uniform float uSharp;',
    'uniform float uRadius;',
    'uniform vec3 uDrops;',
    'float dropRing(float r, float age) {',
    '  if (age < 0.0) return 0.0;',
    '  float front = age * 1.35;',
    '  float x = (r - front) * 2.4;',
    '  float fade = exp(-age * 0.42);',
    '  float splash = -0.08 * exp(-r * r * 5.0) * exp(-age * 2.5);',
    '  return 0.1 * exp(-x * x) * fade / (1.0 + r * 0.25) + splash;',
    '}',
    'float height(vec2 p) {',
    '  vec2 d = p - uCenter;',
    '  float r = sqrt(dot(d, d) + 0.004);',
    '  float w = 0.5 + 0.5 * sin(r * uFreq - uTime * uSpeed);',
    '  w = pow(w, uSharp);',
    '  float env = uAmp / (1.0 + r * uDecay);',
    '  env *= 1.0 - smoothstep(uRadius * 0.55, uRadius, r);',
    '  float swell = 0.035 * sin(p.x * 0.55 + uTime * 0.31) * sin(p.y * 0.5 - uTime * 0.23);',
    '  float drops = dropRing(r, uDrops.x) + dropRing(r, uDrops.y) + dropRing(r, uDrops.z);',
    '  return w * env + swell + drops;',
    '}'
  ].join('\n');

  var VERT = [
    'precision highp float;',
    'attribute vec2 aPos;',
    'uniform mat4 uViewProj;',
    'uniform vec2 uShift;',
    HEIGHT_GLSL,
    'varying vec3 vPos;',
    'void main() {',
    '  vec3 p = vec3(aPos.x, height(aPos), aPos.y);',
    '  vPos = p;',
    '  vec4 c = uViewProj * vec4(p, 1.0);',
    '  c.xy += uShift * c.w;',
    '  gl_Position = c;',
    '}'
  ].join('\n');

  function fragSource(steps) {
    return [
      'precision highp float;',
      '#define SHADOW_STEPS ' + steps,
      HEIGHT_GLSL,
      'uniform vec3 uCam;',
      'uniform vec3 uLight;',
      'uniform vec3 uBg;',
      'uniform vec3 uBase;',
      'uniform vec2 uFog;',
      'varying vec3 vPos;',
      'vec3 normalAt(vec2 p) {',
      '  float e = 0.01;',
      '  float hx = height(p + vec2(e, 0.0)) - height(p - vec2(e, 0.0));',
      '  float hz = height(p + vec2(0.0, e)) - height(p - vec2(0.0, e));',
      '  return normalize(vec3(-hx, 2.0 * e, -hz));',
      '}',
      'float softShadow(vec3 ro, vec3 rd) {',
      '  float res = 1.0;',
      '  float t = 0.03;',
      '  for (int i = 0; i < SHADOW_STEPS; i++) {',
      '    vec3 p = ro + rd * t;',
      '    float d = p.y - height(p.xz);',
      '    res = min(res, 7.0 * d / t);',
      '    if (res < 0.002 || t > 3.0) break;',
      '    t += clamp(d * 0.7, 0.025, 0.22);',
      '  }',
      '  return smoothstep(0.0, 1.0, clamp(res, 0.0, 1.0));',
      '}',
      'float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
      'void main() {',
      '  vec2 p = vPos.xz;',
      '  float h = height(p);',
      '  vec3 n = normalAt(p);',
      '  vec3 v = normalize(uCam - vPos);',
      /* cavity occlusion: how far below its neighbourhood this point sits */
      '  float s = 0.2;',
      '  float avg = (height(p + vec2(s, 0.0)) + height(p - vec2(s, 0.0)) + height(p + vec2(0.0, s)) + height(p - vec2(0.0, s))) * 0.25;',
      '  float s2 = 0.42;',
      '  float avg2 = (height(p + vec2(s2, s2)) + height(p - vec2(s2, s2)) + height(p + vec2(-s2, s2)) + height(p + vec2(s2, -s2))) * 0.25;',
      '  float cav = clamp((avg - h) * 2.6 + (avg2 - h) * 1.1, 0.0, 1.0);',
      '  float ao = 1.0 - cav * 0.55;',
      '  float ndl = dot(n, uLight);',
      '  float wrap = clamp((ndl + 0.35) / 1.35, 0.0, 1.0);',
      '  float sh = softShadow(vPos + n * 0.012, uLight);',
      '  float hemi = 0.62 + 0.38 * n.y;',
      '  vec3 hal = normalize(uLight + v);',
      '  float spec = pow(max(dot(n, hal), 0.0), 36.0) * 0.07 * sh;',
      '  float sheen = pow(1.0 - max(dot(n, v), 0.0), 5.0) * 0.05;',
      '  float light = 0.46 * hemi * ao + 0.6 * wrap * mix(0.5, 1.0, sh) * mix(0.82, 1.0, ao);',
      '  vec3 col = uBase * light;',
      '  col *= mix(vec3(0.965, 0.975, 0.995), vec3(1.0), sh);',  // cool, soft shadow tint
      '  col += spec + sheen;',
      '  float dist = length(vPos - uCam);',
      '  float fog = smoothstep(uFog.x, uFog.y, dist);',
      '  col = mix(col, uBg, fog);',
      '  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;',          // dither against banding
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n');
  }

  /* ---------- tiny matrix helpers (column-major) ---------- */
  function perspective(fovDeg, aspect, near, far) {
    var f = 1 / Math.tan((fovDeg * Math.PI) / 360);
    var nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  }
  function lookAt(eye, target) {
    var zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    var zl = Math.hypot(zx, zy, zz); zx /= zl; zy /= zl; zz /= zl;
    var xx = zz, xy = 0, xz = -zx; // up = (0,1,0) × z
    var xl = Math.hypot(xx, xy, xz); xx /= xl; xy /= xl; xz /= xl;
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return [
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
      1
    ];
  }
  function multiply(a, b) {
    var o = new Array(16);
    for (var c = 0; c < 4; c++) {
      for (var r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  }

  function compile(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error(log);
    }
    return s;
  }

  function buildGrid(n, x0, x1, z0, z1) {
    var verts = new Float32Array((n + 1) * (n + 1) * 2);
    var k = 0;
    for (var j = 0; j <= n; j++) {
      // concentrate rows near the camera, where crests are largest on screen
      var tz = j / n;
      var z = z0 + (z1 - z0) * Math.pow(tz, 0.85);
      for (var i = 0; i <= n; i++) {
        verts[k++] = x0 + ((x1 - x0) * i) / n;
        verts[k++] = z;
      }
    }
    var idx = new Uint16Array(n * n * 6);
    k = 0;
    for (j = 0; j < n; j++) {
      for (i = 0; i < n; i++) {
        var a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
        idx[k++] = a; idx[k++] = c; idx[k++] = b;
        idx[k++] = b; idx[k++] = c; idx[k++] = d;
      }
    }
    return { verts: verts, idx: idx };
  }

  function hexToRgb(hex) {
    hex = hex.trim().replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(function (c) { return c + c; }).join('');
    var v = parseInt(hex, 16);
    return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
  }

  function Ripple(canvas, preset) {
    this.canvas = canvas;
    this.cfg = Object.assign({}, preset);
    this.visible = false;
    this.raf = 0;
    this.time = 7.3; // start mid-cycle so the first frame already has rings
    this.last = 0;
    this.pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    this.scroll = 0;
    this.frames = 0;
    this.drops = [-1, -1, -1];
    this.dropIndex = 0;
    this.compact = window.matchMedia('(max-width: 760px)').matches;
    this.init();
  }

  Ripple.prototype.init = function () {
    var canvas = this.canvas;
    var gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL unavailable');
    this.gl = gl;

    var cfg = this.cfg;
    var steps = this.compact ? Math.round(cfg.shadowSteps * 0.6) : cfg.shadowSteps;
    var vs = compile(gl, gl.VERTEX_SHADER, VERT);
    var fs = compile(gl, gl.FRAGMENT_SHADER, fragSource(steps));
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    this.prog = prog;

    var n = this.compact ? Math.round(cfg.grid * 0.6) : cfg.grid;
    var grid = buildGrid(n, -9, 9, -13, 5.5);
    this.count = grid.idx.length;

    var vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, grid.verts, gl.STATIC_DRAW);
    var ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, grid.idx, gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    var u = {};
    ['uTime', 'uCenter', 'uFreq', 'uSpeed', 'uAmp', 'uDecay', 'uSharp', 'uRadius',
      'uViewProj', 'uShift', 'uCam', 'uLight', 'uBg', 'uBase', 'uFog', 'uDrops'].forEach(function (name) {
      u[name] = gl.getUniformLocation(prog, name);
    });
    this.u = u;

    var styles = getComputedStyle(document.documentElement);
    var bg = hexToRgb(styles.getPropertyValue('--background') || '#fafafa');
    this.bg = bg;
    gl.uniform3fv(u.uBg, bg);
    // tuned so a flat, lit patch matches the page background exactly
    gl.uniform3fv(u.uBase, [Math.min(1, bg[0] * 1.055), Math.min(1, bg[1] * 1.055), Math.min(1, bg[2] * 1.06)]);
    var L = [-0.55, 0.78, -0.42];
    var ll = Math.hypot(L[0], L[1], L[2]);
    gl.uniform3fv(u.uLight, [L[0] / ll, L[1] / ll, L[2] / ll]);
    gl.uniform2fv(u.uCenter, cfg.center);
    gl.uniform1f(u.uFreq, cfg.freq);
    gl.uniform1f(u.uSpeed, cfg.speed);
    gl.uniform1f(u.uDecay, cfg.decay);
    gl.uniform1f(u.uSharp, cfg.sharp);
    gl.uniform1f(u.uRadius, cfg.radius);
    gl.uniform2fv(u.uFog, cfg.fog);

    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(bg[0], bg[1], bg[2], 1);

    var self = this;
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); self.stop(); });
    canvas.addEventListener('webglcontextrestored', function () { self.init(); self.resize(); self.draw(); });
  };

  Ripple.prototype.resize = function () {
    var rect = this.canvas.getBoundingClientRect();
    var maxDpr = this.compact ? 1.25 : 1.6;
    var dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    var w = Math.max(1, Math.round(rect.width * dpr));
    var h = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.aspect = rect.width / Math.max(1, rect.height);
    this.gl.viewport(0, 0, w, h);
  };

  Ripple.prototype.setShift = function (x, y) { this.cfg.shift = [x, y]; };

  /* a single extra ring travelling outward from the centre */
  Ripple.prototype.drop = function () {
    this.drops[this.dropIndex] = this.time;
    this.dropIndex = (this.dropIndex + 1) % 3;
    if (reduceMotion.matches) return;
    this.start();
  };

  Ripple.prototype.draw = function () {
    var gl = this.gl, u = this.u, cfg = this.cfg, p = this.pointer;
    p.x += (p.tx - p.x) * 0.05;
    p.y += (p.ty - p.y) * 0.05;

    var yaw = cfg.cam.yaw + p.x * 0.07;
    var height = cfg.cam.height + p.y * -0.25 + this.scroll * 1.1;
    var dist = cfg.cam.dist - this.scroll * 0.6;
    var eye = [cfg.center[0] + Math.sin(yaw) * dist, height, cfg.center[1] + Math.cos(yaw) * dist];
    var target = [cfg.center[0], 0, cfg.center[1] - 0.4];
    var aspect = this.aspect || 1;
    // keep the composition stable on tall canvases
    var fov = aspect < 1 ? cfg.fov * Math.min(1.5, 1 / aspect * 0.85) : cfg.fov;
    var vp = multiply(perspective(fov, aspect, 0.1, 60), lookAt(eye, target));

    // slow breathing of the whole surface (≈ 9 s loop)
    var breathe = 0.9 + 0.1 * Math.sin(this.time * (Math.PI * 2 / 9));

    gl.uniformMatrix4fv(u.uViewProj, false, new Float32Array(vp));
    gl.uniform3fv(u.uCam, eye);
    gl.uniform2fv(u.uShift, cfg.shift);
    gl.uniform1f(u.uTime, this.time);
    gl.uniform1f(u.uAmp, cfg.amp * breathe);
    var now = this.time;
    var ages = this.drops.map(function (t0) { var a = now - t0; return t0 < 0 || a > 14 ? -1 : a; });
    gl.uniform3fv(u.uDrops, ages);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    this.frames++;
  };

  Ripple.prototype.loop = function (now) {
    var self = this;
    if (!this.last) this.last = now;
    var dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!reduceMotion.matches) this.time += dt;
    this.draw();
    if (this.visible && !document.hidden && !reduceMotion.matches) {
      this.raf = requestAnimationFrame(function (t) { self.loop(t); });
    } else {
      this.raf = 0;
    }
  };

  Ripple.prototype.start = function () {
    var self = this;
    if (this.raf) return;
    this.last = 0;
    this.raf = requestAnimationFrame(function (t) { self.loop(t); });
  };

  Ripple.prototype.stop = function () {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  };

  /* ---------- boot ---------- */
  var instances = [];

  function heroShift() {
    var w = window.innerWidth;
    if (w <= 760) return [0.0, 0.08];
    if (w <= 1024) return [0.34, 0.0];
    return [0.3, 0.02];
  }

  function ctaShift() {
    return window.innerWidth <= 760 ? [0.0, 0.1] : [0.42, -0.06];
  }

  function boot() {
    var canvases = document.querySelectorAll('canvas[data-ripple]');
    if (!canvases.length) return;

    canvases.forEach(function (canvas) {
      var name = canvas.getAttribute('data-ripple');
      var preset = PRESETS[name] || PRESETS.hero;
      var host = canvas.parentElement;
      try {
        var r = new Ripple(canvas, preset);
        r.name = name;
        r.host = host;
        r.setShift.apply(r, name === 'cta' ? ctaShift() : heroShift());
        r.resize();
        r.draw();
        host.classList.add('is-live');
        instances.push(r);
      } catch (err) {
        host.classList.add('is-fallback');
      }
    });

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var inst = instances.find(function (i) { return i.host === entry.target; });
        if (!inst) return;
        inst.visible = entry.isIntersecting;
        if (inst.visible && !reduceMotion.matches) inst.start(); else inst.stop();
      });
    }, { rootMargin: '80px' });
    instances.forEach(function (i) { io.observe(i.host); });

    var ro = new ResizeObserver(function () {
      instances.forEach(function (i) {
        i.compact = window.matchMedia('(max-width: 760px)').matches;
        i.setShift.apply(i, i.name === 'cta' ? ctaShift() : heroShift());
        i.resize();
        if (!i.raf) i.draw();
      });
    });
    instances.forEach(function (i) { ro.observe(i.canvas); });

    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      window.addEventListener('pointermove', function (e) {
        var x = (e.clientX / window.innerWidth) * 2 - 1;
        var y = (e.clientY / window.innerHeight) * 2 - 1;
        instances.forEach(function (i) { i.pointer.tx = x; i.pointer.ty = y; });
      }, { passive: true });
    }

    var hero = instances.find(function (i) { return i.name === 'hero'; });
    if (hero) {
      var onScroll = function () {
        var rect = hero.host.getBoundingClientRect();
        hero.scroll = Math.min(1, Math.max(0, -rect.top / Math.max(1, rect.height)));
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
    }

    document.addEventListener('visibilitychange', function () {
      instances.forEach(function (i) {
        if (document.hidden) i.stop(); else if (i.visible && !reduceMotion.matches) i.start();
      });
    });

    var onMotionChange = function () {
      instances.forEach(function (i) {
        if (reduceMotion.matches) { i.stop(); i.draw(); } else if (i.visible) i.start();
      });
    };
    if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', onMotionChange);

    window.__ripples = instances;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
