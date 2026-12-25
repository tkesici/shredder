// Injected before any page script (Playwright addInitScript). Records what the page sends to the GPU,
// boot phases, long tasks and decode work in window.__probe. Options come from window.__probeOpts:
//   sync: true  -> every link, upload and draw is followed by a blocking round trip to the GPU process, so its
//                  cost in the GPU process is measured individually (changes boot timing; use for per-item costs only).
(() => {
  const opts = window.__probeOpts || {};
  const now = () => performance.now();
  const P = (window.__probe = {
    opts, programs: [], textures: [], uploads: [], slowDraws: [], renderbuffers: [], phases: [], marks: [], long: [], gaps: [],
    buffers: { count: 0, bytes: 0, ms: 0, subCount: 0, subBytes: 0 },
    draws: { count: 0, ms: 0, finishMs: 0 },
    bitmaps: [], imgDecodes: 0, syncCalls: { finish: 0, readPixels: 0, getError: 0, checkFramebufferStatus: 0 }, mipmaps: { count: 0, ms: 0, finishMs: 0 },
    contexts: 0, errors: [],
  });
  P.mark = (name) => P.marks.push([Math.round(now()), name]);

  // ---------------------------------------------------------------------------------------------
  const G = WebGL2RenderingContext.prototype;
  const O = {}; // originals
  const wrap = (name, make) => { const orig = G[name]; if (!orig) return; O[name] = orig; G[name] = make(orig); };
  const NOISE = new Set(['PI', 'PI2', 'PI_HALF', 'RECIPROCAL_PI', 'RECIPROCAL_PI2', 'EPSILON', 'LOG2', 'saturate', 'whiteComplement', 'attribute', 'varying', 'texture2D', 'textureCube', 'texture2DProj', 'texture2DLodEXT', 'texture2DProjLodEXT', 'textureCubeLodEXT', 'texture2DGradEXT', 'texture2DProjGradEXT', 'textureCubeGradEXT', 'gl_FragColor', 'gl_FragDepthEXT', 'cube_uv_reflection_fragment', 'cubeUV_minMipLevel', 'cubeUV_minTileSize', 'cubeUV_r0', 'cubeUV_m0', 'cubeUV_r1', 'cubeUV_m1', 'cubeUV_r4', 'cubeUV_m4', 'cubeUV_r5', 'cubeUV_m5', 'cubeUV_r6', 'cubeUV_m6', 'IOR', 'IOR_TO_F0', 'REFLECTIVITY', 'SPECULAR', 'USE_SPECULAR', 'DFGApprox', 'Material_LightProbeLOD', 'RE_Direct', 'RE_Direct_RectArea', 'RE_IndirectDiffuse', 'RE_IndirectSpecular', 'DIFFUSE', 'NORMAL', 'TANGENT', 'Uncharted2Helper', 'v4', 'ENVMAP_TYPE_CUBE_UV', 'LEGACY_LIGHTS', 'isOrthographic']);
  const hash = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16); };
  const shaderRec = new WeakMap(); const progRec = new WeakMap(); const texRec = new WeakMap(); const fbRec = new WeakMap();
  let fbCount = 0; let curProg = null; let curFb = 'default'; const bound = {}; let glRef = null;

  function describe(vs, fs) {
    const src = (vs || '') + '\n' + (fs || ''); const defs = {};
    src.replace(/^[ \t]*#define[ \t]+(\w+)(?:[ \t]+(.*))?$/gm, (_, k, v) => { if (!NOISE.has(k) && !/\(/.test(k)) defs[k] = (v || '').trim(); return ''; });
    const n = (re) => { const m = src.match(re); return m ? +m[1] : 0; };
    const lights = { dir: n(/directionalLights\[\s*(\d+)\s*\]/), spot: n(/spotLights\[\s*(\d+)\s*\]/), point: n(/pointLights\[\s*(\d+)\s*\]/), hemi: n(/hemisphereLights\[\s*(\d+)\s*\]/), dirShadow: n(/directionalShadowMap\[\s*(\d+)\s*\]/), spotShadow: n(/spotShadowMap\[\s*(\d+)\s*\]/), pointShadow: n(/pointShadowMap\[\s*(\d+)\s*\]/) };
    const type = defs.SHADER_TYPE; const name = defs.SHADER_NAME; delete defs.SHADER_TYPE; delete defs.SHADER_NAME;
    return { type, name, defines: Object.entries(defs).map(([k, v]) => (v ? `${k}=${v}` : k)).sort(), lights, vsLen: (vs || '').length, fsLen: (fs || '').length, vsHash: hash(vs || ''), fsHash: hash(fs || '') };
  }

  wrap('createShader', (orig) => function (type) { const s = orig.call(this, type); if (s) shaderRec.set(s, { type, src: '' }); return s; });
  wrap('shaderSource', (orig) => function (shader, src) { const r = shaderRec.get(shader); if (r) r.src = src; return orig.call(this, shader, src); });
  wrap('createProgram', (orig) => function () { const p = orig.call(this); if (p) { const rec = { id: P.programs.length, tCreate: Math.round(now()), draws: 0, blockMs: 0, drawFinishMs: 0, firstDraw: {} }; P.programs.push(rec); progRec.set(p, rec); } glRef = this; return p; });
  wrap('attachShader', (orig) => function (program, shader) { const r = progRec.get(program); const s = shaderRec.get(shader); if (r && s) { if (s.type === 0x8b31) r._vs = s; else r._fs = s; } return orig.call(this, program, shader); });
  wrap('linkProgram', (orig) => function (program) {
    const r = progRec.get(program); const t = now();
    orig.call(this, program);
    if (r) {
      r.tLink = +t.toFixed(1); r.linkCallMs = +(now() - t).toFixed(2);
      Object.assign(r, describe(r._vs && r._vs.src, r._fs && r._fs.src)); if (r._vs) r._vs.src = ''; if (r._fs) r._fs.src = ''; delete r._vs; delete r._fs;
      if (opts.sync) { const s = now(); O.getProgramParameter.call(this, program, 0x8b82); r.syncLinkMs = +(now() - s).toFixed(2); r.tReady = +now().toFixed(1); }
    }
  });
  for (const name of ['getProgramParameter', 'getProgramInfoLog', 'getActiveUniform', 'getUniformLocation', 'getActiveAttrib', 'getAttribLocation', 'getUniformBlockIndex', 'getActiveUniformBlockParameter', 'validateProgram']) {
    wrap(name, (orig) => function (program, a, b) {
      const r = progRec.get(program); const t = now(); const out = orig.call(this, program, a, b); const d = now() - t;
      if (r) { r.blockMs += d; if (name === 'getProgramParameter' && a === 0x91b1) { r.polls = (r.polls || 0) + 1; if (out && r.tComplete === undefined) r.tComplete = +now().toFixed(1); } else if (r.tReady === undefined) { r.tReady = +now().toFixed(1); r.firstQuery = name; r.firstQueryMs = +d.toFixed(2); } }
      return out;
    });
  }
  wrap('useProgram', (orig) => function (program) { curProg = program ? progRec.get(program) || null : null; return orig.call(this, program); });
  wrap('createFramebuffer', (orig) => function () { const f = orig.call(this); if (f) fbRec.set(f, 'fb' + ++fbCount); return f; });
  wrap('bindFramebuffer', (orig) => function (target, fb) { if (target !== 0x8ca8) curFb = fb ? fbRec.get(fb) || 'fb?' : 'default'; return orig.call(this, target, fb); });
  // --- true GPU round trips (sync mode) -----------------------------------------------------------
  // gl.finish() is deliberately only a flush in Chrome, so it measures nothing. Reading one pixel back from the framebuffer
  // that was just drawn to makes the GPU process execute everything queued for it (pipeline creation, shader JIT, raster).
  const fbFloat = new Map(); const texObj = new Map(); const pix8 = new Uint8Array(4); const pixF = new Float32Array(4); let scratchFb = null;
  P.drawSync = {}; P.texSync = [];
  wrap('framebufferTexture2D', (orig) => function (target, attachment, textarget, texture, level) { if (attachment === 0x8ce0 && target !== 0x8ca8) { const r = texture && texRec.get(texture); fbFloat.set(curFb, !!(r && /16F|32F|11F/.test(r.ifmt || ''))); } return orig.call(this, target, attachment, textarget, texture, level); });
  const syncRead = (gl) => { const t = now(); const f = curFb !== 'default' && fbFloat.get(curFb); O.readPixels.call(gl, 0, 0, 1, 1, 0x1908, f ? 0x1406 : 0x1401, f ? pixF : pix8); return now() - t; };
  // Forces a 2D texture's upload (and its mip chain, by reading the smallest level) to complete, and returns how long that took.
  const syncTexture = (gl, rec) => {
    const tex = texObj.get(rec.id); if (!tex || rec.target !== '2d') return 0;
    const t = now(); const prevDraw = gl.getParameter(0x8ca6); const prevRead = gl.getParameter(0x8caa); const f = /16F|32F|11F/.test(rec.ifmt || '');
    if (!scratchFb) scratchFb = O.createFramebuffer.call(gl);
    O.bindFramebuffer.call(gl, 0x8d40, scratchFb);
    O.framebufferTexture2D.call(gl, 0x8d40, 0x8ce0, 0x0de1, tex, rec.mip ? Math.max(0, (rec.levels || 1) - 1) : 0);
    O.readPixels.call(gl, 0, 0, 1, 1, 0x1908, f ? 0x1406 : 0x1401, f ? pixF : pix8);
    O.framebufferTexture2D.call(gl, 0x8d40, 0x8ce0, 0x0de1, null, 0);
    O.bindFramebuffer.call(gl, 0x8ca9, prevDraw); O.bindFramebuffer.call(gl, 0x8ca8, prevRead);
    return now() - t;
  };
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) {
    wrap(name, (orig) => function (a, b, c, d, e, f) {
      if (opts.noSpinner && !launched && curProg && curProg.lights && curProg.lights.dir === 3 && curProg.lights.spot === 0) { P.skipped.draws++; return; }
      if (skipFrame()) { P.skipped.frameDraws++; return; }
      const t = now(); orig.call(this, a, b, c, d, e, f); const t1 = now(); P.draws.count++; P.draws.ms += t1 - t;
      const r = curProg; if (!r) return;
      r.draws++; if (P.used) P.used.add(r.id + '|' + curFb);
      let fin = 0;
      if (opts.sync && !P.syncOff) {
        fin = syncRead(this); P.draws.finishMs += fin; r.drawFinishMs += fin;
        const k = r.id + '|' + curFb; let d = P.drawSync[k]; if (!d) d = P.drawSync[k] = { n: 0, sum: 0, first: +fin.toFixed(2), max: 0, list: [] };
        d.n++; d.sum += fin; if (fin > d.max) d.max = fin; if (d.list.length < 8) d.list.push(+fin.toFixed(1));
        if (fin > 15) P.slowDraws.push([Math.round(t), r.id, curFb, +fin.toFixed(1), r.draws, a, b]);
      }
      if (r.firstDraw[curFb] === undefined) { r.firstDraw[curFb] = opts.sync ? +fin.toFixed(2) : +(t1 - t).toFixed(2); if (r.tFirstDraw === undefined) r.tFirstDraw = Math.round(t); }
    });
  }

  // Ablation (opts.noSpinner): the boot spinner clears the whole canvas with the scissor test off; the warm-up always scissors.
  P.skipped = { draws: 0, clears: 0, frameDraws: 0 }; let scissorOn = false;
  // Ablation (opts.launchFrameSkip = N): after the reveal only every Nth animation frame reaches the GPU. Work issued from
  // timers (the background warm-up) is never dropped.
  let inRaf = false; let rafNo = 0; let rafT = -1; const origRaf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => origRaf((t) => { if (t !== rafT) { rafT = t; rafNo++; } const outer = !inRaf; inRaf = true; try { cb(t); } finally { if (outer) inRaf = false; } });
  const skipFrame = () => !!opts.launchFrameSkip && launched && !P.frameSkipOff && inRaf && rafNo % opts.launchFrameSkip !== 0;
  wrap('enable', (orig) => function (cap) { if (cap === 0x0c11) scissorOn = true; return orig.call(this, cap); });
  wrap('disable', (orig) => function (cap) { if (cap === 0x0c11) scissorOn = false; return orig.call(this, cap); });
  wrap('clear', (orig) => function (mask) { if (opts.noSpinner && !launched && !scissorOn && curFb === 'default') { P.skipped.clears++; return; } if (skipFrame()) return; return orig.call(this, mask); });
  // --- textures --------------------------------------------------------------------------------
  const BPT = { 0x8058: 4, 0x8c43: 4, 0x8051: 3, 0x8c41: 3, 0x8229: 1, 0x822b: 2, 0x881a: 8, 0x8814: 16, 0x881b: 6, 0x8815: 12, 0x822d: 2, 0x822e: 4, 0x822f: 4, 0x8230: 8, 0x8c3a: 4, 0x81a5: 2, 0x81a6: 4, 0x8cac: 4, 0x88f0: 4, 0x8cad: 5, 0x1908: 4, 0x1907: 3, 0x1909: 1, 0x190a: 2, 0x1906: 1, 0x1903: 1, 0x8227: 2, 0x1902: 4, 0x84f9: 4 };
  const FMT = { 0x8058: 'RGBA8', 0x8c43: 'SRGB8_ALPHA8', 0x8051: 'RGB8', 0x8c41: 'SRGB8', 0x8229: 'R8', 0x822b: 'RG8', 0x881a: 'RGBA16F', 0x8814: 'RGBA32F', 0x881b: 'RGB16F', 0x8815: 'RGB32F', 0x822d: 'R16F', 0x822e: 'R32F', 0x822f: 'RG16F', 0x8230: 'RG32F', 0x8c3a: 'R11F_G11F_B10F', 0x81a5: 'DEPTH16', 0x81a6: 'DEPTH24', 0x8cac: 'DEPTH32F', 0x88f0: 'DEPTH24_STENCIL8', 0x8cad: 'DEPTH32F_STENCIL8', 0x1908: 'RGBA', 0x1907: 'RGB', 0x1909: 'LUMINANCE', 0x190a: 'LUMINANCE_ALPHA', 0x1906: 'ALPHA', 0x1903: 'RED', 0x8227: 'RG', 0x1902: 'DEPTH_COMPONENT', 0x84f9: 'DEPTH_STENCIL' };
  const TYPE_BYTES = { 0x1401: 1, 0x1400: 1, 0x1403: 2, 0x1402: 2, 0x1405: 4, 0x1404: 4, 0x140b: 2, 0x1406: 4 };
  const CHANNELS = { 0x1908: 4, 0x1907: 3, 0x1903: 1, 0x8227: 2, 0x1909: 1, 0x190a: 2, 0x1906: 1, 0x1902: 1, 0x84f9: 1, 0x8d99: 4, 0x8d98: 3, 0x8d94: 1, 0x8228: 2 };
  const targetKey = (t) => (t >= 0x8515 && t <= 0x851a ? 0x8513 : t);
  const cur = (target) => bound[targetKey(target)] || null;
  const kind = (s) => (s == null ? 'null' : ArrayBuffer.isView(s) ? 'TypedArray' : s.constructor ? s.constructor.name : typeof s);
  const dims = (s) => (s && !ArrayBuffer.isView(s) ? [s.naturalWidth || s.videoWidth || s.width || 0, s.naturalHeight || s.videoHeight || s.height || 0] : [0, 0]);
  const mipBytes = (w, h, levels, bpt, faces = 1, depth = 1) => { let b = 0; for (let i = 0; i < levels; i++) b += Math.max(1, w >> i) * Math.max(1, h >> i) * depth * bpt * faces; return b; };
  wrap('createTexture', (orig) => function () { const t = orig.call(this); if (t) { const rec = { id: P.textures.length, tCreate: Math.round(now()), alloc: 0, uploads: 0, uploadBytes: 0, uploadMs: 0, finishMs: 0, src: {} }; P.textures.push(rec); texRec.set(t, rec); if (opts.sync) texObj.set(rec.id, t); } return t; });
  wrap('bindTexture', (orig) => function (target, tex) { bound[target] = tex ? texRec.get(tex) || null : null; return orig.call(this, target, tex); });
  wrap('deleteTexture', (orig) => function (tex) { const r = tex && texRec.get(tex); if (r) r.deleted = Math.round(now()); return orig.call(this, tex); });
  wrap('texStorage2D', (orig) => function (target, levels, ifmt, w, h) { const r = cur(target); if (r) { r.target = target === 0x8513 ? 'cube' : '2d'; r.w = w; r.h = h; r.levels = levels; r.ifmt = FMT[ifmt] || '0x' + ifmt.toString(16); r.alloc = mipBytes(w, h, levels, BPT[ifmt] || 4, target === 0x8513 ? 6 : 1); r.tAlloc = Math.round(now()); } return orig.call(this, target, levels, ifmt, w, h); });
  wrap('texStorage3D', (orig) => function (target, levels, ifmt, w, h, d) { const r = cur(target); if (r) { r.target = '3d/array'; r.w = w; r.h = h; r.depth = d; r.levels = levels; r.ifmt = FMT[ifmt] || '0x' + ifmt.toString(16); r.alloc = mipBytes(w, h, levels, BPT[ifmt] || 4, 1, d); r.tAlloc = Math.round(now()); } return orig.call(this, target, levels, ifmt, w, h, d); });
  const upload = (gl, r, level, w, h, format, type, source, ms, t) => {
    const bytes = w * h * (CHANNELS[format] || 4) * (TYPE_BYTES[type] || 1);
    let fin = 0; if (opts.sync && !P.syncOff && source != null && r && level === 0 && (r.levels || 1) === 1 && w * h >= 4096 && r.target === '2d') { fin = syncTexture(gl, r); P.texSync.push([r.id, 'upload', +fin.toFixed(2)]); }
    const k = kind(source);
    if (r) { if (source != null) { r.uploads++; r.uploadBytes += bytes; r.uploadMs += ms; r.finishMs += fin; r.src[k] = (r.src[k] || 0) + 1; if (r.tUpload === undefined) r.tUpload = Math.round(t); } }
    if (source != null) P.uploads.push([Math.round(t), r ? r.id : -1, level, w, h, k, bytes, +ms.toFixed(2), +fin.toFixed(2)]);
  };
  wrap('texImage2D', (orig) => function (...a) {
    const t = now(); orig.apply(this, a); const ms = now() - t; const r = cur(a[0]); const level = a[1]; const ifmt = a[2];
    let w, h, format, type, source;
    if (a.length >= 9) { w = a[3]; h = a[4]; format = a[6]; type = a[7]; source = a[8]; } else { format = a[3]; type = a[4]; source = a[5]; [w, h] = dims(source); }
    if (r) { if (level === 0) { r.target = targetKey(a[0]) === 0x8513 ? 'cube' : '2d'; r.w = w; r.h = h; r.ifmt = FMT[ifmt] || '0x' + ifmt.toString(16); r.levels = 1; r.tAlloc = Math.round(t); r.allocFaces = (r.allocFaces || 0) + 1; r.alloc = w * h * (BPT[ifmt] || 4) * (r.target === 'cube' ? r.allocFaces : 1); } else r.alloc += w * h * (BPT[ifmt] || 4); }
    upload(this, r, level, w, h, format, type, source, ms, t);
  });
  wrap('texSubImage2D', (orig) => function (...a) {
    const t = now(); orig.apply(this, a); const ms = now() - t; const r = cur(a[0]);
    let w, h, format, type, source;
    if (a.length >= 9) { w = a[4]; h = a[5]; format = a[6]; type = a[7]; source = a[8]; } else { format = a[4]; type = a[5]; source = a[6]; [w, h] = dims(source); }
    upload(this, r, a[1], w, h, format, type, source, ms, t);
  });
  wrap('texSubImage3D', (orig) => function (...a) { const t = now(); orig.apply(this, a); const ms = now() - t; upload(this, cur(a[0]), a[1], a[5] * a[7], a[6], a[8], a[9], a[10], ms, t); });
  wrap('compressedTexImage2D', (orig) => function (...a) { const t = now(); orig.apply(this, a); P.uploads.push([Math.round(t), -1, a[1], a[3], a[4], 'compressed', a[6] ? a[6].byteLength : 0, +(now() - t).toFixed(2), 0]); });
  wrap('generateMipmap', (orig) => function (target) { const t = now(); orig.call(this, target); const ms = now() - t; let fin = 0; const r = cur(target); if (r) r.mip = true; if (opts.sync && !P.syncOff && r) { fin = syncTexture(this, r); r.finishMs += fin; P.texSync.push([r.id, 'upload+mips', +fin.toFixed(2)]); } if (r) { r.mipMs = +(ms + fin).toFixed(2); if (r.levels === 1 && r.w) { r.levels = 1 + Math.floor(Math.log2(Math.max(r.w, r.h))); r.alloc = mipBytes(r.w, r.h, r.levels, r.alloc / (r.w * r.h * (r.target === 'cube' ? 6 : 1)) || 4, r.target === 'cube' ? 6 : 1); } } P.mipmaps.count++; P.mipmaps.ms += ms; P.mipmaps.finishMs += fin; });
  wrap('bufferData', (orig) => function (target, data, usage, o, l) { const t = now(); const out = l !== undefined ? orig.call(this, target, data, usage, o, l) : o !== undefined ? orig.call(this, target, data, usage, o) : orig.call(this, target, data, usage); P.buffers.count++; P.buffers.bytes += typeof data === 'number' ? data : data ? data.byteLength : 0; P.buffers.ms += now() - t; return out; });
  wrap('bufferSubData', (orig) => function (...a) { P.buffers.subCount++; P.buffers.subBytes += a[2] && a[2].byteLength ? a[2].byteLength : 0; return orig.apply(this, a); });
  wrap('renderbufferStorage', (orig) => function (target, ifmt, w, h) { P.renderbuffers.push([Math.round(now()), 1, FMT[ifmt] || '0x' + ifmt.toString(16), w, h, w * h * (BPT[ifmt] || 4)]); return orig.call(this, target, ifmt, w, h); });
  wrap('renderbufferStorageMultisample', (orig) => function (target, samples, ifmt, w, h) { P.renderbuffers.push([Math.round(now()), samples, FMT[ifmt] || '0x' + ifmt.toString(16), w, h, w * h * (BPT[ifmt] || 4) * Math.max(1, samples)]); return orig.call(this, target, samples, ifmt, w, h); });
  for (const name of ['finish', 'readPixels', 'getError', 'checkFramebufferStatus']) wrap(name, (orig) => function (...a) { P.syncCalls[name]++; return orig.apply(this, a); });
  const getCtx = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) { const c = getCtx.call(this, type, ...rest); if (c && /webgl/.test(type)) { P.contexts++; P.glAttrs = c.getContextAttributes && c.getContextAttributes(); P.canvas = this; glRef = c; } return c; };

  // --- image decode ------------------------------------------------------------------------------
  if (window.createImageBitmap) { const orig = window.createImageBitmap; window.createImageBitmap = function (...a) { const t = now(); const p = orig.apply(this, a); p.then((bmp) => P.bitmaps.push([Math.round(t), +(now() - t).toFixed(1), bmp.width, bmp.height]), () => {}); return p; }; }
  if (HTMLImageElement.prototype.decode) { const orig = HTMLImageElement.prototype.decode; HTMLImageElement.prototype.decode = function () { P.imgDecodes++; return orig.call(this); }; }

  // --- phases, long tasks, frame gaps --------------------------------------------------------------
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) P.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] }); } catch (e) { P.errors.push(String(e)); }
  try { performance.setResourceTimingBufferSize(2000); } catch (e) {}
  let lastRaf = now(); const raf = (t) => { const g = t - lastRaf; if (g > 50) P.gaps.push([Math.round(lastRaf), Math.round(g)]); lastRaf = t; requestAnimationFrame(raf); }; requestAnimationFrame(raf);
  let lastPhase = ''; let launched = false; let settled = false; let observing = false;
  setInterval(() => {
    const pct = document.getElementById('bootLoaderPct'); const st = document.getElementById('bootLoaderStatus');
    if (pct && st) { const key = pct.textContent + '|' + st.textContent.replace(/\(.*\)/, ''); if (key !== lastPhase) { lastPhase = key; P.phases.push([Math.round(now()), pct.textContent, st.textContent]); } }
    const launch = document.getElementById('launchScreen');
    if (launch && !observing) {
      // The reveal is marked in the same task that un-hides the launch screen (a poll would be late by however long the
      // main thread stays busy afterwards); 'launch-painted' is the second animation frame after it, i.e. the first frame
      // that showed it has been produced.
      observing = true;
      new MutationObserver(() => { if (launched || launch.classList.contains('hidden')) return; launched = true; P.mark('launch'); P.atLaunch = P.snapshot('launch-dom'); if (opts.syncBootOnly) P.syncOff = true; requestAnimationFrame(() => requestAnimationFrame(() => P.mark('launch-painted'))); }).observe(launch, { attributes: true, attributeFilter: ['class'] });
    }
    if (launched && !settled) { const btns = [...document.querySelectorAll('[data-venue],[data-char]')]; if (btns.length && btns.every((b) => !b.disabled)) { settled = true; P.mark('buttons-enabled'); } }
  }, 4);

  // --- aggregated counters at this instant -----------------------------------------------------------
  P.snapshot = (label) => {
    const linked = P.programs.filter((p) => p.tLink !== undefined);
    const tex = P.textures.filter((t) => t.w);
    const res = performance.getEntriesByType('resource');
    const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
    const gl = glRef;
    return {
      label, t: Math.round(now()),
      programs: linked.length, shaderChars: sum(linked, (p) => p.vsLen + p.fsLen), distinctSources: new Set(linked.map((p) => p.vsHash + p.fsHash)).size,
      programBlockMs: Math.round(sum(linked, (p) => p.blockMs + (p.syncLinkMs || 0))),
      textures: tex.length, texAllocBytes: sum(tex, (t) => t.alloc || 0), texUploads: P.uploads.length, texUploadBytes: sum(P.uploads, (u) => u[6]), texUploadMs: Math.round(sum(P.uploads, (u) => u[7])), texUploadFinishMs: Math.round(sum(P.uploads, (u) => u[8])),
      mipmaps: P.mipmaps.count, mipmapMs: Math.round(P.mipmaps.ms + P.mipmaps.finishMs),
      buffers: P.buffers.count, bufferBytes: P.buffers.bytes, bufferSubBytes: P.buffers.subBytes, draws: P.draws.count, drawMs: Math.round(P.draws.ms), drawFinishMs: Math.round(P.draws.finishMs),
      renderbufferBytes: sum(P.renderbuffers, (r) => r[5]),
      longTasks: P.long.length, longSum: sum(P.long, (l) => l[1]), longMax: P.long.reduce((m, l) => Math.max(m, l[1]), 0), tbt: sum(P.long, (l) => Math.max(0, l[1] - 50)), longOver250: P.long.filter((l) => l[1] > 250).length,
      rafGapMax: P.gaps.reduce((m, g) => Math.max(m, g[1]), 0),
      bitmaps: P.bitmaps.length, bitmapMs: Math.round(sum(P.bitmaps, (b) => b[1])), imgDecodes: P.imgDecodes,
      requests: res.length, transferBytes: sum(res, (r) => r.transferSize || 0), encodedBytes: sum(res, (r) => r.encodedBodySize || 0), decodedBytes: sum(res, (r) => r.decodedBodySize || 0),
      canvas: gl ? [gl.drawingBufferWidth, gl.drawingBufferHeight] : null,
      syncCalls: { ...P.syncCalls },
    };
  };
  P.resources = () => performance.getEntriesByType('resource').map((r) => ({ name: r.name.replace(location.origin, ''), type: r.initiatorType, start: Math.round(r.startTime), end: Math.round(r.responseEnd), dur: Math.round(r.duration), transfer: r.transferSize, encoded: r.encodedBodySize, decoded: r.decodedBodySize, proto: r.nextHopProtocol }));
  // Lookups from the page's own GL objects to this probe's record ids (used to join three.js objects with GL records)
  P.texIdOf = (webglTexture) => { const r = webglTexture && texRec.get(webglTexture); return r ? r.id : -1; };
  P.progIdOf = (webglProgram) => { const r = webglProgram && progRec.get(webglProgram); return r ? r.id : -1; };
  // Which programs issue draws between two points in time (per view): P.usedStart(); ...frames...; P.usedStop() -> ['id|fb', ...]
  P.usedStart = () => { P.used = new Set(); }; P.usedStop = () => { const u = [...P.used]; P.used = null; return u; };
  P.glInfo = () => { const gl = glRef; if (!gl) return null; const dbg = gl.getExtension('WEBGL_debug_renderer_info'); return { renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : '', version: gl.getParameter(gl.VERSION), parallelCompile: !!gl.getExtension('KHR_parallel_shader_compile'), maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE), maxAniso: (gl.getExtension('EXT_texture_filter_anisotropic') && gl.getParameter(0x84ff)) || 0, exts: gl.getSupportedExtensions().filter((e) => /compress|parallel|float|aniso|multi_draw/i.test(e)), samples: gl.getParameter(gl.SAMPLES), dpr: devicePixelRatio, attrs: P.glAttrs }; };
})();
