// =============================================================================
// BASIN (vùng bão) theo quy ước WMO / IBTrACS: NA, EP, CP (v266: Trung TBD, 140°W-180°), WP, NI, SI, SP.
//  - Ranh giới vẽ trên bản đồ (nét đứt + nhãn) khi bật trong Settings.
//  - resolveTrackBasin(): tự xác định basin của 1 track từ VỊ TRÍ bão
//    (điểm gió mạnh nhất) khi người dùng chưa chọn basin thủ công. Basin này
//    quyết định tên gọi Hurricane / Typhoon / Cyclone..., hậu tố TD (W/E/L/...).
// Toạ độ trong file này là [kinh độ (-180..180), vĩ độ].
// =============================================================================

const BASIN_NAMES = Object.freeze({
    NA: ['North Atlantic', 'Bắc Đại Tây Dương'],
    EP: ['Eastern Pacific', 'Đông Thái Bình Dương'],
    CP: ['Central Pacific', 'Trung Thái Bình Dương'],
    WP: ['Western Pacific', 'Tây Bắc Thái Bình Dương'],
    NI: ['North Indian', 'Bắc Ấn Độ Dương'],
    SI: ['South Indian', 'Nam Ấn Độ Dương'],
    SP: ['South Pacific', 'Nam Thái Bình Dương'],
});

// Ranh giới NA / EP: đi theo đường phân thủy Trung Mỹ (gần đúng, WMO RA IV).
// Bão ở phía Tây đường này thuộc EP, phía Đông thuộc NA.
const BASIN_NA_EP_DIVIDE = Object.freeze([
    [-115, 60], [-115, 50], [-107, 40], [-108.5, 33], [-108.5, 30],
    [-105.5, 25], [-104.5, 21], [-104, 19.5], [-99, 19.3], [-96.5, 18],
    [-95, 17], [-94, 16.2], [-91.5, 15.3], [-89.5, 14.3], [-87.5, 13.2],
    [-86.2, 12.2], [-85, 10.8], [-84, 9.8], [-83, 9], [-81, 8.9],
    [-79.6, 9.2], [-78, 8.5], [-77.4, 7.5], [-77.5, 4], [-79, 0],
]);

// Ranh giới WP | NI (v156): KHÔNG còn là kinh tuyến 100°E thẳng. Từ 16°N trở lên vẫn là 100°E (toàn đất liền),
// phía dưới đi dọc sống bán đảo Đông Dương / Kra / Malay để cả Vịnh Thái Lan thuộc WP còn biển Andaman thuộc NI.
// Các đỉnh nằm trên ĐẤT LIỀN nên cả phân loại lẫn đường kẻ đều bám theo đất, không cắt ngang vịnh.
// Thứ tự: vĩ độ giảm dần (cần cho _basinDivideLon).
const BASIN_WP_NI_DIVIDE = Object.freeze([
    [100, 40], [100, 16], [99.7, 14], [99.3, 12.5], [98.9, 10.5], [99.1, 9],
    [99.7, 7.5], [100.3, 6], [101.2, 4.5], [102, 3], [103.4, 1.5], [104, 0],
]);

// Ranh giới NA | NI (v157): KHÔNG còn là kinh tuyến 40°E thẳng (cắt đôi Biển Đỏ, và nửa Biển Đen phía đông).
// Đi trên ĐẤT LIỀN: vòng phía tây Biển Đỏ (bờ Ai Cập / Sudan / Eritrea) và phía bắc vịnh Suez / vịnh Aqaba, để cả Biển Đỏ
// (nối với vịnh Aden) thuộc NI còn Địa Trung Hải + Biển Đen thuộc NA. Thứ tự: vĩ độ giảm dần (cho _basinDivideLon).
const BASIN_NA_NI_DIVIDE = Object.freeze([
    [43, 70], [43, 36], [40, 31], [32, 30.5], [32, 29], [32.5, 28], [33, 27], [33.8, 25.5],
    [35, 23], [36, 20], [38, 17.5], [39, 15.5], [41, 13], [42, 11], [40, 8], [40, 0],
]);

// Các đường kẻ để vẽ (mỗi phần tử là một polyline).
const BASIN_BOUNDARY_LINES = Object.freeze([
    [[180, 60], [180, 0]],                 // CP | WP
    [[-140, 60], [-140, 0]],               // EP | CP (v266)
    BASIN_WP_NI_DIVIDE,                    // NI | WP (bám đất liền, xem trên)
    BASIN_NA_NI_DIVIDE.slice(1),           // NA | NI (bám đất liền: cả Biển Đỏ thuộc NI; bỏ đỉnh 70°N, chỉ để phân loại)
    [[135, 0], [135, -60]],                // SI | SP
    BASIN_NA_EP_DIVIDE,                    // NA | EP
    [[10, 0], [180, 0]],                   // xích đạo: Bắc | Nam (Ấn Độ Dương + TBD)
    [[-180, 0], [-79, 0]],                 // xích đạo: EP | SP
]);

function _basinWrapLon(lon) {
    return ((((lon + 180) % 360) + 360) % 360) - 180;
}

function _basinPointInPolygon(lon, lat, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
        if (((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
}

// =============================================================================
// PAR — Philippine Area of Responsibility (PAGASA). Đa giác chuẩn:
// 25°N 120°E → 25°N 135°E → 5°N 135°E → 5°N 115°E → 15°N 115°E → 21°N 120°E.
// Dùng để quyết định khi nào hiện TÊN PAGASA trên icon bão (bão vào PAR thì hiện, ra thì ẩn).
// Toạ độ [kinh độ, vĩ độ].
// =============================================================================
const PAR_POLYGON = Object.freeze([
    [120, 25], [135, 25], [135, 5], [115, 5], [115, 15], [120, 21],
]);

function isGeoInPAR(lat, lon) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
    return _basinPointInPolygon(_basinWrapLon(lon), lat, PAR_POLYGON);
}

// =============================================================================
// Vùng Biển Đông theo NCHMF (Trung tâm Dự báo KTTV Quốc gia, Việt Nam) — nơi bão được ĐÁNH SỐ
// "Bão số N". Đa giác XẤP XỈ (NCHMF không công bố toạ độ chính xác): từ 100°E sang tới bờ Tây Luzon
// ~120.5°E, từ 3°N lên 25°N (gồm cả eo Đài Loan và đất liền Việt Nam / Nam Trung Quốc).
// Dùng để quyết định khi nào hiện TÊN NCHMF trên icon bão (bão vào Biển Đông thì hiện, ra thì ẩn).
// Toạ độ [kinh độ, vĩ độ]. Muốn chỉnh vùng thì sửa đúng mảng này.
// =============================================================================
const NCHMF_POLYGON = Object.freeze([
    [100, 3], [112, 3], [117, 7], [119, 11], [120.5, 14], [120.5, 25], [100, 25],
]);

function isGeoInNCHMF(lat, lon) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
    return _basinPointInPolygon(_basinWrapLon(lon), lat, NCHMF_POLYGON);
}

// --- Công tắc hiển thị (lưu localStorage) ---
let showBasinBoundaries = localStorage.getItem('showBasinBoundaries') === 'true';

// Vẽ ranh giới + nhãn. Gọi trong hệ toạ độ "world" (đã translate/scale camera).
function drawBasinBoundaries(ctx, origW, origH, startIdx, endIdx, zoom) {
    if (!showBasinBoundaries || !origW || !origH || !zoom) return;
    const isLight = appState.currentTheme === 'light';
    const lineColor = isLight ? '30,41,59' : '255,255,255';
    const toX = (lon) => ((lon + 180) / 360) * origW;
    const toY = (lat) => ((90 - lat) / 180) * origH;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let i = startIdx - 1; i <= endIdx + 1; i++) {
        const offX = i * origW;
        ctx.strokeStyle = `rgba(${lineColor},0.55)`;
        ctx.lineWidth = 1.5 / zoom;
        ctx.setLineDash([9 / zoom, 6 / zoom]);
        for (const line of BASIN_BOUNDARY_LINES) {
            ctx.beginPath();
            for (let k = 0; k < line.length; k++) {
                const x = offX + toX(line[k][0]), y = toY(line[k][1]);
                if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.stroke();
        }
        ctx.setLineDash([]);
    }
    ctx.restore();
}

// Checkbox trong Settings.
(function setupBasinBoundaryToggle() {
    const modal = document.getElementById('settingsModal');
    if (!modal) return;
    const body = document.getElementById('settingsMapDynamic')
        || modal.querySelector('.modal-body') || modal.querySelector('.modal-content') || modal;
    const row = document.createElement('div');
    row.className = 'setting-row';
    row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:10px 0;';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.id = 'chkShowBasinBoundaries';
    cb.checked = showBasinBoundaries;
    const label = document.createElement('label');
    label.htmlFor = 'chkShowBasinBoundaries';
    label.id = 'lblShowBasinBoundaries';
    label.style.cursor = 'pointer';
    const tr = (typeof translations !== 'undefined' && translations[appState.currentLang]) || null;
    label.textContent = (tr && tr.lblShowBasinBoundaries) || 'Show basin boundaries';
    cb.addEventListener('change', () => {
        showBasinBoundaries = cb.checked;
        localStorage.setItem('showBasinBoundaries', showBasinBoundaries ? 'true' : 'false');
        if (typeof redrawScene === 'function') redrawScene();
    });
    row.appendChild(cb);
    row.appendChild(label);
    body.appendChild(row);
})();

// --- Lưới kinh/vĩ độ (graticule) ---
let showGraticule = localStorage.getItem('showGraticule') === 'true';
const GRATICULE_STEPS = [1, 2, 5, 10, 15, 30, 45];   // bước lưới CHỌN RỜI RẠC theo zoom (như cũ); chỉ phần hiện/ẩn mới có fade
const GRATICULE_FADE_MS = 280;                        // thời gian fade khi bật/tắt lưới hoặc khi đổi bước lưới
const _grat = { a: GRATICULE_STEPS.map(() => 0), g: 0, t: null, raf: 0 };   // a: độ mờ từng bậc, g: độ mờ chung (bật/tắt)

// Vẽ lưới kinh/vĩ độ + nhãn độ. Gọi trong hệ toạ độ "world" (đã translate/scale camera), giống drawBasinBoundaries.
// Bước lưới chọn theo zoom (khoảng cách giữa 2 đường >= ~90px màn hình). Khi đổi bước (zoom qua ngưỡng) bậc cũ mờ dần
// ra, bậc mới mờ dần vào; khi bật/tắt lưới trong Settings thì cả lưới fade vào/ra. Đường nào có ở cả 2 bậc thì giữ nguyên.
// Thời gian lấy từ performance.now() (khi render video offline nó là đồng hồ ảo nên fade đúng theo khung hình).
// view = { L, T, R, B } là vùng đang nhìn (toạ độ world) để đặt nhãn sát mép màn hình.
function drawGraticule(ctx, origW, origH, zoom, view) {
    if (!origW || !origH || !zoom || !view) return;
    const now = performance.now();
    const dt = _grat.t == null ? 0 : Math.min(100, Math.max(0, now - _grat.t));
    _grat.t = now;
    const k = dt > 0 ? 1 - Math.exp(-dt / (GRATICULE_FADE_MS / 3)) : 0;

    const pxPerDeg = (origW / 360) * zoom;
    let target = GRATICULE_STEPS.findIndex(d => d * pxPerDeg >= 90);
    if (target < 0) target = GRATICULE_STEPS.length - 1;
    const gTarget = showGraticule ? 1 : 0;
    // lần đầu hiện (đang ẩn hoàn toàn) -> đặt luôn bậc đúng, chỉ fade phần chung
    if (_grat.g < 0.002 && gTarget === 1) _grat.a = GRATICULE_STEPS.map((_, i) => i === target ? 1 : 0);
    _grat.g += (gTarget - _grat.g) * k;
    let moving = Math.abs(gTarget - _grat.g) > 0.004;
    if (!moving) _grat.g = gTarget;
    for (let i = 0; i < _grat.a.length; i++) {
        const tg = i === target ? 1 : 0;
        _grat.a[i] += (tg - _grat.a[i]) * k;
        if (Math.abs(tg - _grat.a[i]) > 0.004) moving = true; else _grat.a[i] = tg;
    }
    if (moving && !_grat.raf && typeof requestAnimationFrame === 'function') {
        _grat.raf = requestAnimationFrame(() => { _grat.raf = 0; if (typeof redrawScene === 'function') redrawScene(); });
    }
    const G = _grat.g;
    if (G <= 0.002) return;

    const isLight = appState.currentTheme === 'light';
    const rgb = isLight ? '30,41,59' : '255,255,255';
    const toX = (lon) => ((lon + 180) / 360) * origW;
    const toY = (lat) => ((90 - lat) / 180) * origH;
    const fmtLat = (l) => l === 0 ? '0°' : Math.abs(l) + '°' + (l > 0 ? 'N' : 'S');
    const fmtLon = (l) => {
        const n = ((l % 360) + 540) % 360 - 180;
        return (n === 0 || Math.abs(n) === 180) ? Math.abs(n) + '°' : Math.abs(n) + '°' + (n > 0 ? 'E' : 'W');
    };
    const isStrongLon = (lo) => { const n = ((lo % 360) + 540) % 360 - 180; return n === 0 || Math.abs(n) === 180; };
    const yTop = Math.max(view.T, 0), yBot = Math.min(view.B, origH);
    if (yTop >= yBot) return;
    const lonMin = view.L / origW * 360 - 180, lonMax = view.R / origW * 360 - 180;
    const latMin = Math.max(-90, 90 - yBot / origH * 180), latMax = Math.min(90, 90 - yTop / origH * 180);

    // bậc mịn nhất đang còn hiện; mỗi đường (giá trị độ v) lấy độ mờ = max của các bậc mà v chia hết
    let fine = -1;
    for (let i = 0; i < _grat.a.length; i++) if (_grat.a[i] > 0.002) { fine = i; break; }
    if (fine < 0) return;
    const st0 = GRATICULE_STEPS[fine];
    const alphaOf = (v) => {
        let al = 0;
        for (let i = fine; i < _grat.a.length; i++) if (_grat.a[i] > al && Math.abs(v % GRATICULE_STEPS[i]) < 1e-9) al = _grat.a[i];
        return al;
    };

    ctx.save();
    ctx.setLineDash([]);
    ctx.lineCap = 'butt';
    const px = 1 / zoom;
    ctx.font = `600 ${11 * px}px sans-serif`;
    ctx.lineJoin = 'round';
    const halo = isLight ? '241,245,249' : '11,15,25';
    const txtRgb = isLight ? '30,41,59' : '255,255,255';
    const label = (t, x, y, al) => {
        ctx.lineWidth = 3 * px;
        ctx.strokeStyle = `rgba(${halo},${0.75 * al})`; ctx.strokeText(t, x, y);
        ctx.fillStyle = `rgba(${txtRgb},${0.88 * al})`; ctx.fillText(t, x, y);
    };
    const yLbl = yTop + 4 * px, xLbl = view.L + 5 * px;
    const lonA = Math.floor(lonMin / st0) * st0, lonB = Math.ceil(lonMax / st0) * st0;
    const latA = Math.max(-90, Math.floor(latMin / st0) * st0), latB = Math.min(90, Math.ceil(latMax / st0) * st0);

    // đường (xích đạo, kinh tuyến 0° và đường đổi ngày vẽ đậm hơn)
    const lonAl = [], latAl = [];
    for (let lo = lonA; lo <= lonB; lo += st0) {
        const al = alphaOf(lo) * G; if (al <= 0.002) continue;
        lonAl.push([lo, al]);
        ctx.strokeStyle = `rgba(${rgb},${(isStrongLon(lo) ? 0.42 : 0.2) * al})`;
        ctx.lineWidth = (isStrongLon(lo) ? 1.4 : 1) * px;
        const x = toX(lo); ctx.beginPath(); ctx.moveTo(x, yTop); ctx.lineTo(x, yBot); ctx.stroke();
    }
    for (let la = latA; la <= latB; la += st0) {
        const al = alphaOf(la) * G; if (al <= 0.002) continue;
        latAl.push([la, al]);
        ctx.strokeStyle = `rgba(${rgb},${(la === 0 ? 0.42 : 0.2) * al})`;
        ctx.lineWidth = (la === 0 ? 1.4 : 1) * px;
        const y = toY(la); ctx.beginPath(); ctx.moveTo(view.L, y); ctx.lineTo(view.R, y); ctx.stroke();
    }
    // nhãn: kinh độ sát mép trên, vĩ độ sát mép trái (viền mờ để đọc được trên cả biển lẫn đất liền)
    ctx.textBaseline = 'top'; ctx.textAlign = 'center';
    for (const [lo, al] of lonAl) {
        const x = toX(lo);
        if (x < view.L + 14 * px || x > view.R - 14 * px) continue;
        label(fmtLon(lo), x, yLbl, al);
    }
    ctx.textBaseline = 'bottom'; ctx.textAlign = 'left';
    for (const [la, al] of latAl) {
        const y = toY(la);
        if (y < yTop + 22 * px || y > yBot) continue;      // tránh đè nhãn kinh độ ở mép trên
        label(fmtLat(la), xLbl, y - 2 * px, al);
    }
    ctx.restore();
}

// Checkbox trong Settings.
(function setupGraticuleToggle() {
    const modal = document.getElementById('settingsModal');
    if (!modal) return;
    const body = document.getElementById('settingsMapDynamic')
        || modal.querySelector('.modal-body') || modal.querySelector('.modal-content') || modal;
    const row = document.createElement('div');
    row.className = 'setting-row';
    row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:10px 0;';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.id = 'chkShowGraticule';
    cb.checked = showGraticule;
    const label = document.createElement('label');
    label.htmlFor = 'chkShowGraticule';
    label.id = 'lblShowGraticule';
    label.style.cursor = 'pointer';
    const tr = (typeof translations !== 'undefined' && translations[appState.currentLang]) || null;
    label.textContent = (tr && tr.lblShowGraticule) || 'Show lat/lon grid';
    cb.addEventListener('change', () => {
        showGraticule = cb.checked;
        localStorage.setItem('showGraticule', showGraticule ? 'true' : 'false');
        if (typeof redrawScene === 'function') redrawScene();
    });
    row.appendChild(cb);
    row.appendChild(label);
    body.appendChild(row);
})();

// --- Viền PAR (Philippine Area of Responsibility) ---
let showParBoundary = localStorage.getItem('showParBoundary') === 'true';

// Vẽ đường viền PAR (nét liền, khác nét đứt của ranh giới basin), không có nhãn.
// Gọi trong hệ toạ độ "world" (đã translate/scale camera), giống drawBasinBoundaries.
function drawParBoundary(ctx, origW, origH, startIdx, endIdx, zoom) {
    if (!showParBoundary || !origW || !origH || !zoom) return;
    const isLight = appState.currentTheme === 'light';
    const col = isLight ? '180,95,0' : '255,196,64';
    const toX = (lon) => ((lon + 180) / 360) * origW;
    const toY = (lat) => ((90 - lat) / 180) * origH;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.setLineDash([]);
    ctx.strokeStyle = `rgba(${col},0.85)`;
    ctx.lineWidth = 2 / zoom;
    for (let i = startIdx - 1; i <= endIdx + 1; i++) {
        const offX = i * origW;
        ctx.beginPath();
        for (let k = 0; k < PAR_POLYGON.length; k++) {
            const x = offX + toX(PAR_POLYGON[k][0]), y = toY(PAR_POLYGON[k][1]);
            if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
    }
    ctx.restore();
}

// Checkbox viền PAR trong Settings (ngay dưới checkbox ranh giới basin).
(function setupParBoundaryToggle() {
    const modal = document.getElementById('settingsModal');
    if (!modal) return;
    const body = document.getElementById('settingsMapDynamic')
        || modal.querySelector('.modal-body') || modal.querySelector('.modal-content') || modal;
    const row = document.createElement('div');
    row.className = 'setting-row';
    row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:10px 0;';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.id = 'chkShowParBoundary';
    cb.checked = showParBoundary;
    const label = document.createElement('label');
    label.htmlFor = 'chkShowParBoundary';
    label.id = 'lblShowParBoundary';
    label.style.cursor = 'pointer';
    const tr = (typeof translations !== 'undefined' && translations[appState.currentLang]) || null;
    label.textContent = (tr && tr.lblShowParBoundary) || 'Show PAR boundary (PAGASA)';
    cb.addEventListener('change', () => {
        showParBoundary = cb.checked;
        localStorage.setItem('showParBoundary', showParBoundary ? 'true' : 'false');
        if (typeof redrawScene === 'function') redrawScene();
    });
    row.appendChild(cb);
    row.appendChild(label);
    body.appendChild(row);
})();
