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
            if (seam) { pen = false; continue; }
            if (!pen) { stroke.moveTo(px(i), py(i)); pen = true; }
            stroke.lineTo(px(j), py(j));
        }
        fill.closePath();
        return {
            fill,
            stroke,
            x0: (poly[0] + 1800000) * kx,
            x1: (poly[1] + 1800000) * kx,
            size: Math.max((poly[1] - poly[0]) * kx, (poly[3] - poly[2]) * ky)
        };
    }

    function wedgeItems(polys, w, h) {
        const kx = w / 360 / SCALE;
        const ky = h / 180 / SCALE;
        const byEnd = new Map();
        for (const key in polys) {
            const a = polys[key][4];
            const n = a.length >> 1;
            for (let i = 0; i < n; i++) {
                const j = (i + 1) % n;
                const xi = a[2 * i], yi = a[2 * i + 1], xj = a[2 * j], yj = a[2 * j + 1];
                if (Math.hypot(xi - xj, yi - yj) <= LONG_EDGE || yi === yj) continue;
                const edge = { key, p: [xi, yi], q: [xj, yj] };
                for (const end of [edge.p, edge.q]) {
                    const id = end[0] + ',' + end[1];
                    if (!byEnd.has(id)) byEnd.set(id, []);
                    byEnd.get(id).push(edge);
                }
            }
        }
        const out = [];
        byEnd.forEach((edges, id) => {
            if (edges.length !== 2 || edges[0].key === edges[1].key) return;
            const pts = [];
            for (const e of edges) for (const end of [e.p, e.q]) if (end[0] + ',' + end[1] !== id) pts.push(end);
            const apex = id.split(',').map(Number);
            const all = [apex, pts[0], pts[1]];
            const path = new Path2D();
            all.forEach((pt, i) => {
                const x = (pt[0] + 1800000) * kx, y = (900000 - pt[1]) * ky;
                if (i === 0) path.moveTo(x, y); else path.lineTo(x, y);
            });
            path.closePath();
            const xs = all.map(pt => (pt[0] + 1800000) * kx);
            out.push({ fill: path, stroke: new Path2D(), x0: Math.min(...xs), x1: Math.max(...xs), size: 1e9 });
        });
        return out;
    }

    function build(w, h) {
        if (built && worldW === w && built.h === h) return built.promise;
        const promise = (async () => {
            if (!window.StormLand) throw new Error('land-awareness.js is not loaded');
            await window.StormLand.ready;
            const polys = window.StormLand.getPolygons();
            const list = [];
            for (const key in polys) {
                const item = buildItem(polys[key], w, h);
                if (item) list.push(item);
            }
            items = list.concat(wedgeItems(polys, w, h));
            worldW = w;
        })();
        built = { h, promise };
        return promise;
    }

    function draw(ctx, w, viewL, viewR, zoom, light) {
        if (!items.length || worldW !== w) return;
        const minSize = MIN_SCREEN_PX / zoom;
        const groups = new Map();
        for (let i = 0; i < items.length; i++) {
            const it = items[i];
            if (it.size < minSize) continue;
            const kMin = Math.ceil((viewL - it.x1) / w);
            const kMax = Math.floor((viewR - it.x0) / w);
            for (let k = kMin; k <= kMax; k++) {
                let g = groups.get(k);
                if (!g) { g = { fill: new Path2D(), stroke: new Path2D() }; groups.set(k, g); }
                g.fill.addPath(it.fill);
                g.stroke.addPath(it.stroke);
            }
        }
        ctx.save();
        ctx.fillStyle = light ? '#dde5ee' : '#1a2638';
        ctx.strokeStyle = light ? '#7f91a9' : '#6a84a6';
        ctx.lineWidth = 1.1 / zoom;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        groups.forEach((g, k) => {
            ctx.save();
            ctx.translate(k * w, 0);
            ctx.fill(g.fill);
            ctx.stroke(g.stroke);
            ctx.restore();
        });
        ctx.restore();
    }

    return { build, draw };
})();
