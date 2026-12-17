const CoastRender = (function () {
    const SCALE = 10000;
    const SEAM = 1800000;
    const LONG_EDGE = 250000;
    const MIN_SCREEN_PX = 0.6;
    let items = [];
    let worldW = 0;
    let built = null;

    function buildItem(poly, w, h) {
        const a = poly[4];
        const n = a.length >> 1;
        if (n < 3) return null;
        const kx = w / 360 / SCALE;
        const ky = h / 180 / SCALE;
        const fill = new Path2D();
        const stroke = new Path2D();
        const px = i => (a[2 * i] + 1800000) * kx;
        const py = i => (900000 - a[2 * i + 1]) * ky;
        const bottom = h;
        fill.moveTo(px(0), py(0));
        let pen = false;
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            const xi = a[2 * i], xj = a[2 * j], yi = a[2 * i + 1], yj = a[2 * j + 1];
            const longEdge = Math.hypot(xi - xj, yi - yj) > LONG_EDGE;
            const seam = longEdge || (xi === xj && (xi === SEAM || xi === -SEAM)) || (yi === yj && (yi === 900000 || yi === -900000));
            if (longEdge && xi !== xj && yi === yj && yi < -600000) {
                fill.lineTo(px(i), bottom);
                fill.lineTo(px(j), bottom);
            }
            if (j !== 0) fill.lineTo(px(j), py(j));
            if (seam || (poly[5] && j === 0)) { pen = false; continue; }
            if (!pen) { stroke.moveTo(px(i), py(i)); pen = true; }
            stroke.lineTo(px(j), py(j));
        }
        fill.closePath();
        return {
            poly,
            fill,
            stroke,
            x0: (poly[0] + 1800000) * kx,
            x1: (poly[1] + 1800000) * kx,
            y0: (900000 - poly[3]) * ky,
            y1: (900000 - poly[2]) * ky,
            size: Math.max((poly[1] - poly[0]) * kx, (poly[3] - poly[2]) * ky)
        };
    }

    function build(w, h) {
        if (built && worldW === w && built.h === h) return built.promise;
        const promise = (async () => {
            if (!window.StormLand) throw new Error('land-awareness.js is not loaded');
            await window.StormLand.ready;
            const polys = window.StormLand.getPolygons();
            const list = [];
            for (const poly of new Set(Object.values(polys))) {
                const item = buildItem(poly, w, h);
                if (item) list.push(item);
            }
            items = list;
            worldW = w;
        })();
        built = { h, promise };
        return promise;
    }

    const LOD_PX = [8, 4, 2, 1];
    const MAX_ERROR_SCREEN_PX = 0.5;

    function simplify(a, tol) {
        const n = a.length >> 1;
        const keep = new Uint8Array(n);
        keep[0] = keep[n - 1] = 1;
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            const edge = Math.hypot(a[2 * i] - a[2 * j], a[2 * i + 1] - a[2 * j + 1]) > LONG_EDGE
                || Math.abs(a[2 * i]) === SEAM || Math.abs(a[2 * i + 1]) === 900000;
            if (edge) keep[i] = keep[j] = 1;
        }
        const stack = [];
        let last = 0;
        for (let i = 1; i < n; i++) if (keep[i]) { stack.push([last, i]); last = i; }
        while (stack.length) {
            const [s, e] = stack.pop();
            const x = a[2 * s], y = a[2 * s + 1], dx = a[2 * e] - x, dy = a[2 * e + 1] - y;
            const len = dx * dx + dy * dy;
            let far = -1, best = tol * tol;
            for (let i = s + 1; i < e; i++) {
                const px = a[2 * i] - x, py = a[2 * i + 1] - y;
                const t = len ? Math.max(0, Math.min(1, (px * dx + py * dy) / len)) : 0;
                const d = (px - t * dx) ** 2 + (py - t * dy) ** 2;
                if (d > best) { best = d; far = i; }
            }
            if (far >= 0) { keep[far] = 1; stack.push([s, far], [far, e]); }
        }
        const out = [];
        for (let i = 0; i < n; i++) if (keep[i]) out.push(a[2 * i], a[2 * i + 1]);
        return out.length >= 6 ? out : a;
    }

    function atLevel(it, level) {
        if (level < 0) return it;
        if (!it.lods) it.lods = [];
        if (!it.lods[level]) {
            const tol = LOD_PX[level] * 360 * SCALE / worldW;
            const poly = it.poly.slice();
            poly[4] = simplify(it.poly[4], tol);
            it.lods[level] = buildItem(poly, worldW, built.h);
        }
        return it.lods[level];
    }

    function draw(ctx, w, viewL, viewR, zoom, light) {
        if (!items.length || worldW !== w) return;
        const m = ctx.getTransform();
        const scale = Math.hypot(m.a, m.b) || zoom;
        const level = window.__tcExporting ? -1 : LOD_PX.findIndex(px => px * scale <= MAX_ERROR_SCREEN_PX);
        const top = m.b || m.c ? -Infinity : -m.f / m.d;
        const bottom = m.b || m.c ? Infinity : (ctx.canvas.height - m.f) / m.d;
        const minSize = MIN_SCREEN_PX / zoom;
        ctx.save();
        ctx.fillStyle = light ? '#dde5ee' : '#1a2638';
        ctx.strokeStyle = light ? '#7f91a9' : '#6a84a6';
        ctx.lineWidth = 1.1 / zoom;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        for (let k = Math.floor(viewL / w) - 1; k <= Math.ceil(viewR / w); k++) {
            const seen = [];
            for (const it of items) {
                if (it.size < minSize || it.y1 < top || it.y0 > bottom) continue;
                if (it.x1 + k * w < viewL || it.x0 + k * w > viewR) continue;
                seen.push(atLevel(it, level));
            }
            if (!seen.length) continue;
            ctx.save();
            ctx.translate(k * w, 0);
            for (const it of seen) ctx.fill(it.fill);
            for (const it of seen) ctx.stroke(it.stroke);
            ctx.restore();
        }
        ctx.restore();
    }

    return { build, draw };
})();
