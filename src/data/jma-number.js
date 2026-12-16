(function (root) {
    'use strict';

    const MATCH_MAX_KM = 150;
    const MAX_BRACKET_MS = 12 * 3600e3;

    function parseIndex(text) {
        const storms = []; let cur = null;
        for (const raw of String(text || '').split(/\r?\n/)) {
            if (!raw.trim()) continue;
            if (raw.startsWith('66666')) {
                const code = raw.slice(6, 10).trim();
                cur = /^\d{4}$/.test(code) && code !== '0000' ? { code, pts: [] } : null;
                if (cur) storms.push(cur);
                continue;
            }
            if (!cur) continue;
            const L = raw.padEnd(72, ' ');
            const yy = parseInt(L.slice(0, 2), 10), mo = parseInt(L.slice(2, 4), 10), d = parseInt(L.slice(4, 6), 10), h = parseInt(L.slice(6, 8), 10);
            const lat = parseInt(L.slice(15, 18), 10) / 10;
            let lon = parseInt(L.slice(19, 23), 10) / 10;
            if (![yy, mo, d, h, lat, lon].every(Number.isFinite)) continue;
            if (lon > 180) lon -= 360;
            cur.pts.push({ t: Date.UTC(yy >= 50 ? 1900 + yy : 2000 + yy, mo - 1, d, h), lat, lon });
        }
        const out = [];
        for (const s of storms) {
            s.pts.sort((a, b) => a.t - b.t);
            if (s.pts.length < 2) continue;
            const yy = parseInt(s.code.slice(0, 2), 10);
            s.year = yy >= 50 ? 1900 + yy : 2000 + yy;
            s.number = String(s.year) + s.code.slice(2, 4);
            s.startMs = s.pts[0].t; s.endMs = s.pts[s.pts.length - 1].t;
            out.push(s);
        }
        return out;
    }

    function distKm(la1, lo1, la2, lo2) {
        const r = Math.PI / 180;
        let dlo = Math.abs(lo1 - lo2) % 360; if (dlo > 180) dlo = 360 - dlo;
        const a = Math.sin((la2 - la1) * r / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(dlo * r / 2) ** 2;
        return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
    }

    function posAt(pts, t) {
        if (t < pts[0].t || t > pts[pts.length - 1].t) return null;
        let lo = 0, hi = pts.length - 1;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].t <= t) lo = m; else hi = m; }
        const a = pts[lo], b = pts[hi];
        if (t === a.t) return a;
        if (t === b.t) return b;
        if (b.t - a.t > MAX_BRACKET_MS) return null;
        const k = (t - a.t) / (b.t - a.t);
        let dlo = b.lon - a.lon; if (dlo > 180) dlo -= 360; else if (dlo < -180) dlo += 360;
        return { lat: a.lat + (b.lat - a.lat) * k, lon: a.lon + dlo * k };
    }

    function matchNumber(points, index, opts) {
        const maxKm = (opts && opts.maxKm) || MATCH_MAX_KM;
        const pts = (points || []).filter(p => p && Number.isFinite(p.timeMs) && Number.isFinite(p.lat) && Number.isFinite(p.lon));
        if (pts.length < 2 || !index || !index.length) return null;
        const t0 = pts[0].timeMs, t1 = pts[pts.length - 1].timeMs;
        const need = Math.min(3, pts.length);
        let best = null;
        for (const s of index) {
            if (s.endMs < t0 || s.startMs > t1) continue;
            let sum = 0, n = 0;
            for (const p of pts) {
                const q = posAt(s.pts, p.timeMs);
                if (!q) continue;
                sum += distKm(p.lat, p.lon, q.lat, q.lon); n++;
            }
            if (n < need) continue;
            const meanKm = sum / n;
            if (meanKm > maxKm) continue;
            if (!best || meanKm < best.meanKm) best = { number: s.number, code: s.code, meanKm, n };
        }
        return best;
    }

    let source = null, cache = null;
    function setSource(fn) { source = typeof fn === 'function' ? fn : null; cache = null; }
    function hasSource() { return !!source; }
    async function lookup(points) {
        if (!source) return null;
        if (!cache) cache = Promise.resolve().then(source).then(parseIndex).catch(e => { cache = null; throw e; });
        return matchNumber(points, await cache);
    }

    root.TcmJmaNumber = { parseIndex, matchNumber, distKm, setSource, hasSource, lookup, MATCH_MAX_KM };
})(typeof window !== 'undefined' ? window : globalThis);
