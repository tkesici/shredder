// Browser-side geometry helpers (injected with page.addScriptTag). window.G
(() => {
  const G = (window.G = {});
  /**
   * Vertical-ray caster over the triangles of `root` (in root space) inside an XY region.
   * cast(x, y) returns every z where the vertical line through (x, y) crosses a triangle, ascending.
   */
  G.buildColumnCaster = (root, region, filter) => {
    const T = window.H.THREE;
    const { x0, x1, y0, y1 } = region; const cell = region.cell || 0.002;
    const nx = Math.ceil((x1 - x0) / cell), ny = Math.ceil((y1 - y0) / cell);
    const buckets = new Array(nx * ny); const tris = [];
    root.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(root.matrixWorld).invert(); const m = new T.Matrix4();
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
    root.traverse((mesh) => {
      if (!mesh.isMesh || (filter && !filter(mesh))) return;
      m.multiplyMatrices(inv, mesh.matrixWorld);
      const pos = mesh.geometry.attributes.position, idx = mesh.geometry.index; const n = idx ? idx.count : pos.count;
      for (let i = 0; i < n; i += 3) {
        a.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(m);
        b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(m);
        c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(m);
        const minx = Math.min(a.x, b.x, c.x), maxx = Math.max(a.x, b.x, c.x), miny = Math.min(a.y, b.y, c.y), maxy = Math.max(a.y, b.y, c.y);
        if (maxx < x0 || minx > x1 || maxy < y0 || miny > y1) continue;
        const t = tris.length / 9; tris.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
        const i0 = Math.max(0, Math.floor((minx - x0) / cell)), i1 = Math.min(nx - 1, Math.floor((maxx - x0) / cell));
        const j0 = Math.max(0, Math.floor((miny - y0) / cell)), j1 = Math.min(ny - 1, Math.floor((maxy - y0) / cell));
        for (let i2 = i0; i2 <= i1; i2++) for (let j = j0; j <= j1; j++) { const k = i2 * ny + j; (buckets[k] || (buckets[k] = [])).push(t); }
      }
    });
    const tr = new Float64Array(tris);
    const cast = (x, y) => {
      const i = Math.floor((x - x0) / cell), j = Math.floor((y - y0) / cell); const out = [];
      if (i < 0 || j < 0 || i >= nx || j >= ny) return out;
      const list = buckets[i * ny + j]; if (!list) return out;
      for (const t of list) {
        const o = t * 9; const ax = tr[o], ay = tr[o + 1], az = tr[o + 2], bx = tr[o + 3], by = tr[o + 4], bz = tr[o + 5], cx = tr[o + 6], cy = tr[o + 7], cz = tr[o + 8];
        const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-14) continue;
        const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d; const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d; const w = 1 - u - v;
        if (u < -1e-9 || v < -1e-9 || w < -1e-9) continue;
        out.push(u * az + v * bz + w * cz);
      }
      out.sort((p, q) => p - q); return out;
    };
    return { cast, triCount: tr.length / 9 };
  };
  G.fretX = (spec, n) => spec.nutX - spec.scaleLength * (1 - Math.pow(2, -n / 12));
  G.lerp = (a, b, t) => a + (b - a) * t;
})();
