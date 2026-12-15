// Shared configuration module (phase 1: behavior-preserving extraction)
window.AppConfig = (() => {
    // Shared generic fetch proxy (Cloudflare Worker), used by EVERY visitor of
    // this app — not just the developer's machine. Deploy cloudflare-worker/worker.js
    // (free tier, see cloudflare-worker/README.md) and paste the resulting
    // *.workers.dev URL here. Leave as '' to skip straight to the public proxy
    // fallbacks in src/data/ibtracs.js.
    const NCICS_PROXY_URL = 'https://tc-maker-ncics-proxy.likyjuan0.workers.dev/'; // e.g. 'https://tc-maker-ncics-proxy.yourname.workers.dev'

    const INTENSITY_CONFIG = {
            'UNK':  { color: '#C0C0C0', rank: 1 },
            'EX':   { color: '#b3b3b3', rank: 0 },
            'REM':  { color: '#808080', rank: 0 },
            'LOW':  { color: '#00f2ff', rank: 1 },
            'TD':   { color: '#6EC1EA', rank: 2 },
            'SD':   { color: '#6EC1EA', rank: 2 },
            'TS':   { color: '#4DFFFF', rank: 3 },
            'SS':   { color: '#4DFFFF', rank: 3 },
            'CAT1': { color: '#FFFFD9', rank: 4 },
            'CAT2': { color: '#FFD98C', rank: 5 },
            'CAT3': { color: '#FF9E59', rank: 6 },
            'CAT4': { color: '#FF738A', rank: 7 },
            'CAT5': { color: '#A188FC', rank: 8 }
        };
    const STATUS_CONFIG = {
        'TROPICAL':      { shape: 'circle',   key: 'T' },
        'SUBTROPICAL':   { shape: 'square',   key: 'Z' },
        'EXTRATROPICAL': { shape: 'triangle', key: 'X' }
    };
    // VMin của TD: 24 mph (áp dụng cho cả track vẽ tay lẫn import IBTrACS).
    // Làm tròn 2 chữ số thập phân giống nodeEditorRoundWind để so sánh không lệch.
    const TD_VMIN_MPH = 24;
    const TD_VMIN_KT = Math.round(TD_VMIN_MPH / 1.15077945 * 100) / 100; // ≈ 20.86 kt

    // ---------------------------------------------------------------------
    // Gió / áp suất ở HAI ĐẦU track khi thiếu dữ liệu (import hoặc nội suy):
    //  - Thiếu ở CUỐI: không giữ phẳng giá trị của node thật cuối cùng nữa mà
    //    giảm dần (gió) / tăng dần (áp) tới giá trị "tan" của node cuối track,
    //    chọn ngẫu nhiên (tất định theo seed) theo cường độ node cuối.
    //  - Thiếu ở ĐẦU: node đầu có gió/áp ngẫu nhiên hợp cấp độ, rồi tăng dần
    //    (gió) / giảm dần (áp) tới node thật đầu tiên (giai đoạn hình thành).
    //  Gió: L / REM 20-40 kph, EX 30-60 kph; cấp khác lấy ở phần thấp dải cấp.
    // ---------------------------------------------------------------------
    const KPH_PER_KT = 1.852;
    const EDGE_WIND_KPH = { LOW: [20, 40], REM: [20, 40], EX: [30, 60] };
    const WIND_RANGE_KT = {
        UNK: [0, Infinity], LOW: [0, 33.999], REM: [0, 33.999], EX: [0, Infinity],
        TD: [TD_VMIN_KT, 33.999], SD: [TD_VMIN_KT, 33.999], TS: [34, 63], SS: [34, 63],
        CAT1: [64, 82], CAT2: [83, 95], CAT3: [96, 112], CAT4: [113, 136], CAT5: [137, Infinity]
    };
    const PRESSURE_PRIOR_HPA = {
        UNK: [1000, 1015], LOW: [1004, 1016], TD: [1000, 1011], SD: [1000, 1011], TS: [995, 1007], SS: [995, 1007],
        CAT1: [980, 1005], CAT2: [965, 995], CAT3: [945, 985], CAT4: [925, 970], CAT5: [880, 950],
        REM: [1000, 1015], EX: [980, 1015]
    };
    function edgeHash01(seedText, tag) {
        let h = 2166136261 >>> 0;
        const s = String(seedText) + ':' + tag;
        for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
        h += h << 13; h ^= h >>> 7; h += h << 3; h ^= h >>> 17; h += h << 5;
        return ((h >>> 0) % 10000) / 10000;
    }
    function windRangeKt(cat) {
        return WIND_RANGE_KT[String(cat || 'LOW').toUpperCase()] || WIND_RANGE_KT.LOW;
    }
    function edgeWindKt(cat, seedText, tag) {
        const key = String(cat || 'LOW').toUpperCase();
        const r = edgeHash01(seedText, tag);
        if (EDGE_WIND_KPH[key]) {
            const [a, b] = EDGE_WIND_KPH[key];
            return Math.round((a + (b - a) * r) / KPH_PER_KT * 100) / 100;
        }
        const [lo, hi] = windRangeKt(key);
        const span = Math.min(Number.isFinite(hi) ? hi - lo : 30, 30);
        return Math.round((lo + span * 0.35 * r) * 100) / 100;
    }
    function edgePressureMb(cat, seedText, tag) {
        const key = String(cat || 'LOW').toUpperCase();
        const [lo, hi] = PRESSURE_PRIOR_HPA[key] || PRESSURE_PRIOR_HPA.LOW;
        const r = edgeHash01(seedText, tag);
        const from = (key === 'LOW' || key === 'REM' || key === 'EX') ? lo : (lo + hi) / 2; // cấp mạnh: nửa yếu của dải
        return Math.round((from + (hi - from) * r) * 10) / 10;
    }
    function smooth01(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

    // Đường dốc thô ở hai đầu track có thể vượt dải gió của Category. Trước đây mỗi node bị kẹp riêng vào
    // dải nên cả đoạn dính cứng ở cận (VD node TD trước khi lên TS kẹt ở 33.999 kt = 39 mph). Ở đây mỗi đoạn
    // liên tiếp cùng cấp mà có node ra ngoài dải được dựng lại thành 1 đường dốc mượt NẰM TRONG dải:
    // đầu = giá trị node liền trước (kẹp vào dải), cuối = giá trị thô của node liền sau (kẹp vào dải).
    // cats/raw theo thứ tự thời gian; before/after = giá trị cố định (anchor) ngay trước/sau đoạn (hoặc null).
    function fitWindRunsToBands(cats, raw, before, after) {
        const n = raw.length, out = raw.slice();
        const ease = (s) => s + 0.5 * (smooth01(s) - s);   // nửa tuyến tính nửa smoothstep: không tạo bậc thang ở đầu mút
        let i = 0;
        while (i < n) {
            let j = i;
            const ci = String(cats[i] || 'LOW').toUpperCase();
            while (j + 1 < n && String(cats[j + 1] || 'LOW').toUpperCase() === ci) j++;
            const [lo, hi] = windRangeKt(ci);
            const clampTo = (v) => Math.max(lo, Number.isFinite(hi) ? Math.min(hi, v) : v);
            let bad = false;
            for (let k = i; k <= j; k++) if (raw[k] < lo - 1e-9 || raw[k] > hi + 1e-9) bad = true;
            if (bad && Number.isFinite(hi) && hi > lo) {
                const prev = i > 0 ? out[i - 1] : (before != null ? before : raw[i]);
                const next = j < n - 1 ? raw[j + 1] : (after != null ? after : raw[j]);
                const sv = clampTo(prev), ev = clampTo(next), len = j - i + 1;
                for (let k = i; k <= j; k++) out[k] = sv + (ev - sv) * ease((k - i + 1) / (len + 1));
            } else {
                for (let k = i; k <= j; k++) out[k] = clampTo(raw[k]);
            }
            i = j + 1;
        }
        return out;
    }

    // Tính giá trị ở hai đầu cho mảng điểm `pts` (đã sắp theo thời gian) khi anchor
    // thật (đã có `key` hữu hạn) không phủ tới đầu / cuối. Trả { index: value } cho
    // các node đầu/cuối cần điền; KHÔNG sửa pts. kind: 'wind' | 'pressure'.
    function computeEdgeFill(pts, key, kind, seedText, isAnchor) {
        const n = pts.length, out = {};
        const has = (p) => isAnchor ? isAnchor(p) : Number.isFinite(p && p[key]);
        let f = -1, l = -1;
        for (let i = 0; i < n; i++) if (has(pts[i])) { if (f < 0) f = i; l = i; }
        if (f < 0) return out;
        const wind = kind === 'wind';
        const edge = wind ? edgeWindKt : edgePressureMb;
        const clampTo = (cat, v) => { if (!wind) return v; const [lo, hi] = windRangeKt(cat); return Math.max(lo, Math.min(Number.isFinite(hi) ? hi : v, v)); };
        if (f > 0) {   // hình thành: node đầu ngẫu nhiên, tăng dần (gió) / giảm dần (áp) tới anchor đầu
            const vf = Number(pts[f][key]);
            let v0 = edge(pts[0].intensity, seedText, 'head');
            v0 = wind ? Math.min(v0, vf) : Math.max(v0, vf);
            if (wind) {
                const raw = [], cats = [];
                for (let i = 0; i < f; i++) { raw.push(v0 + (vf - v0) * smooth01(i / f)); cats.push(pts[i].intensity); }
                const fit = fitWindRunsToBands(cats, raw, null, vf);
                for (let i = 0; i < f; i++) out[i] = fit[i];
            } else {
                for (let i = 0; i < f; i++) out[i] = clampTo(pts[i].intensity, v0 + (vf - v0) * smooth01(i / f));
            }
        }
        if (l < n - 1) {   // tan: giảm dần (gió) / tăng dần (áp) từ anchor cuối tới node cuối
            const vl = Number(pts[l][key]);
            let vEnd = edge(pts[n - 1].intensity, seedText, 'tail');
            vEnd = wind ? Math.min(vEnd, vl) : Math.max(vEnd, vl);
            const span = n - 1 - l;
            if (wind) {
                const raw = [], cats = [];
                for (let i = l + 1; i < n; i++) { raw.push(vl + (vEnd - vl) * smooth01((i - l) / span)); cats.push(pts[i].intensity); }
                const fit = fitWindRunsToBands(cats, raw, vl, null);
                for (let i = l + 1; i < n; i++) out[i] = fit[i - l - 1];
            } else {
                for (let i = l + 1; i < n; i++) out[i] = clampTo(pts[i].intensity, vl + (vEnd - vl) * smooth01((i - l) / span));
            }
        }
        return out;
    }
    // Dùng khi import: điền hai đầu bằng đường cong trên (không đụng node đã có giá trị),
    // phần còn lại (khoảng trống GIỮA các node thật) vẫn do hàm "gần nhất" cũ lo.
    function fillTrackEdges(pts, key, sourceKey, kind, seedText) {
        const fill = computeEdgeFill(pts, key, kind, seedText);
        for (const idx in fill) {
            const p = pts[idx];
            if (Number.isFinite(p[key])) continue;
            p[key] = kind === 'wind' ? Math.round(fill[idx] * 100) / 100 : Math.round(fill[idx] * 10) / 10;
            if (sourceKey) p[sourceKey] = 'INTERPOLATED';
        }
    }
    function windToWikiIntensity(windKt) {
        const w = Number(windKt);
        if (!Number.isFinite(w)) return 'UNK';
        if (w >= 137) return 'CAT5';
        if (w >= 113) return 'CAT4';
        if (w >= 96) return 'CAT3';
        if (w >= 83) return 'CAT2';
        if (w >= 64) return 'CAT1';
        if (w >= 34) return 'TS';
        return 'TD';
    }
    function normalizeLegacyWikiPoint(p) {
        if (!p || typeof p !== 'object') return p;
        const inten = String(p.intensity || '').toUpperCase();
        if (inten === 'LOW' || inten === 'REM' || inten === 'EX') {
            if (!p.status) p.status = 'EXTRATROPICAL';
            p.intensity = windToWikiIntensity(p.windKt);
        } else if (inten === 'SD') {
            if (!p.status) p.status = 'SUBTROPICAL';
            p.intensity = 'TD';
        } else if (inten === 'SS') {
            if (!p.status) p.status = 'SUBTROPICAL';
            p.intensity = 'TS';
        } else if (!p.status) {
            p.status = 'TROPICAL';
        }
        return p;
    }
    function normalizeLegacyWikiTrack(trk) {
        if (!trk || typeof trk !== 'object') return trk;
        for (const p of trk.pastPoints || []) normalizeLegacyWikiPoint(p);
        for (const p of trk.futurePoints || []) normalizeLegacyWikiPoint(p);
        if (Array.isArray(trk.futureBranches)) {
            for (const b of trk.futureBranches) {
                if (Array.isArray(b)) for (const p of b) normalizeLegacyWikiPoint(p);
            }
        }
        return trk;
    }
    return Object.freeze({ INTENSITY_CONFIG, STATUS_CONFIG, NCICS_PROXY_URL, TD_VMIN_MPH, TD_VMIN_KT,
        computeEdgeFill, fillTrackEdges, windRangeKt,
        windToWikiIntensity, normalizeLegacyWikiPoint, normalizeLegacyWikiTrack });
})();
