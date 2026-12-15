// Trường gió 4 góc phần tư (kiểu JTWC) với các ngưỡng L/TD -> Cat5.
// Mỗi ngưỡng có 4 bán kính [NE, SE, SW, NW] (pixel "thế giới", cùng đơn vị p.r6/p.r10).
//  - Dữ liệu thật: p.rq = { 34:[NE,SE,SW,NW], 50:[...], 64:[...] } (IBTrACS / ATCF).
//  - Dự án cũ chỉ có p.r6 (34kt) / p.r10 (64kt): getRq() quy đổi thành 4 góc bằng nhau.
//  - Ngưỡng không có số đo (L/TD, Cat2..Cat5) để 0, không ước lượng.
window.WindField = (() => {
    const TD_KT = (window.AppConfig && AppConfig.TD_VMIN_KT) || 20.86;
    // colorKey: tra màu trong INTENSITY_CONFIG. L/TD dùng màu của L (xanh cyan).
    const LEVELS = [
        { key: 'L',  label: 'L/TD', kt: TD_KT, colorKey: 'LOW'  },
        { key: 'TS', label: 'TS',   kt: 34,     colorKey: 'TS'   },
        { key: 'R50', label: '50kt', kt: 50,     color: '#AEEA00'   }, // giữa xanh lá (TS) và vàng (Cat1)
        { key: 'C1', label: 'Cat1', kt: 64,     colorKey: 'CAT1' },
        { key: 'C2', label: 'Cat2', kt: 83,     colorKey: 'CAT2' },
        { key: 'C3', label: 'Cat3', kt: 96,     colorKey: 'CAT3' },
        { key: 'C4', label: 'Cat4', kt: 113,    colorKey: 'CAT4' },
        { key: 'C5', label: 'Cat5', kt: 137,    colorKey: 'CAT5' }
    ];
    // Khoá lưu trong p.rq cho từng ngưỡng = kt làm tròn (21, 34, 50, 64, 83, 96, 113, 137).
    // 34/50/64 trùng khoá IBTrACS/ATCF (R34/R50/R64) nên import vào thẳng.
    LEVELS.forEach(lv => { lv.rqKey = Math.round(lv.kt); });
    const RQ_KEYS = LEVELS.map(lv => lv.rqKey);

    function levelColor(lv) {
        if (lv.color) return lv.color;
        const cfg = (typeof INTENSITY_CONFIG !== 'undefined' && INTENSITY_CONFIG[lv.colorKey]) || null;
        return cfg ? cfg.color : '#ffffff';
    }
    // Tên 4 góc theo thứ tự lưu trong mảng bán kính (chiều kim đồng hồ từ Bắc).
    const QUAD_NAMES = ['NE', 'SE', 'SW', 'NW'];

    // Lấy dữ liệu 4 góc của 1 node: p.rq = { 34:[NE,SE,SW,NW], 50:[...], 64:[...] } (pixel "thế giới").
    // Dự án cũ (lưu trước khi bỏ C8/C12) chỉ có p.r6 (34kt) / p.r10 (64kt): tự quy đổi thành
    // 4 góc bằng nhau để không mất dữ liệu cũ.
    function getRq(p) {
        if (!p) return null;
        if (p.rq && typeof p.rq === 'object') return p.rq;
        const r6 = Number(p.r6) || 0, r10 = Number(p.r10) || 0;
        if (r6 <= 0 && r10 <= 0) return null;
        const o = {};
        if (r6 > 0) o[34] = [r6, r6, r6, r6];
        if (r10 > 0) o[64] = [r10, r10, r10, r10];
        return o;
    }
    // Chuyển hẳn dữ liệu cũ r6/r10 sang rq trên chính node (dùng khi mở Node Editor / lưu).
    function migrateLegacy(p) {
        if (!p) return;
        if (!p.rq && (p.r6 > 0 || p.r10 > 0)) {
            const o = getRq(p), src = {};
            for (const kt of Object.keys(o)) {
                const old = kt === '64' ? p.r10Source : p.r6Source;
                src[kt] = [old || 'MANUAL', old || 'MANUAL', old || 'MANUAL', old || 'MANUAL'];
            }
            p.rq = o; p.rqSrc = src;
        }
        delete p.r6; delete p.r10; delete p.r6Source; delete p.r10Source;
    }

    // Bán kính 4 góc cho từng ngưỡng của LEVELS. rqOverride (nếu có) thay cho p.rq.
    // Ngưỡng chưa có số đo = 0, không ước lượng.
    function computeLevels(p, rqOverride) {
        const res = LEVELS.map(() => [0, 0, 0, 0]);
        if (!p) return res;
        const rq = rqOverride || getRq(p);
        if (!rq) return res;
        const vNum = Number(p.windKt);
        const hasV = Number.isFinite(vNum) && vNum > 0;
        for (let li = 0; li < LEVELS.length; li++) {
            const T = LEVELS[li].kt;
            if (hasV && vNum < T) continue;
            const arr = rq[LEVELS[li].rqKey];
            if (arr && arr.length === 4 && arr.some(v => v > 0)) res[li] = arr.map(v => Number(v) > 0 ? Number(v) : 0);
        }
        return res;
    }

    function maxRadius(levels) {
        let m = 0;
        for (const l of levels) for (const v of l) if (v > m) m = v;
        return m;
    }
    function isLevelEnabled(key) {
        const s = (typeof appState !== 'undefined') ? appState.windFieldLevels : null;
        return !s || s[key] !== false;
    }

    // Vẽ 1 ngưỡng: 4 cung phần tư, mỗi góc bán kính riêng (NE, SE, SW, NW theo chiều kim đồng hồ từ Bắc).
    function pathQuadrants(ctx, cx, cy, r) {
        const A = [-Math.PI / 2, 0, Math.PI / 2, Math.PI, Math.PI * 1.5];
        ctx.beginPath();
        ctx.moveTo(cx + r[0] * Math.cos(A[0]), cy + r[0] * Math.sin(A[0]));
        for (let q = 0; q < 4; q++) ctx.arc(cx, cy, Math.max(0, r[q]), A[q], A[q + 1]);
        ctx.closePath();
    }

    // radii: [LEVELS][4] đã ease; alphas: [LEVELS]. Vẽ từ ngưỡng thấp (ngoài cùng) tới cao.
    function draw(ctx, cx, cy, radii, alphas, baseAlpha, fillOpacity, lineW) {
        for (let li = 0; li < LEVELS.length; li++) {
            const lv = LEVELS[li];
            if (!isLevelEnabled(lv.key)) continue;
            const r = radii[li];
            const a = alphas[li];
            if (!r || a <= 0.003 || Math.max(r[0], r[1], r[2], r[3]) <= 0.5) continue;
            const col = levelColor(lv);
            ctx.save();
            pathQuadrants(ctx, cx, cy, r);
            ctx.globalAlpha = baseAlpha * fillOpacity * a;
            ctx.fillStyle = col;
            ctx.fill();
            ctx.globalAlpha = baseAlpha * a * (fillOpacity > 0 ? 1 : 0);
            ctx.lineWidth = lineW;
            ctx.strokeStyle = col;
            ctx.stroke();
            ctx.restore();
        }
    }

    return { LEVELS, RQ_KEYS, QUAD_NAMES, getRq, migrateLegacy, pathQuadrants, computeLevels, maxRadius, draw, levelColor, isLevelEnabled };
})();
