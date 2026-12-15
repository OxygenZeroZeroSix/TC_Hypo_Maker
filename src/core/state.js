// Central application store for shared mutable state.
// Save-file contents remain tracks-only; transient UI state is kept here.
// Extra Names (tên phụ tuỳ biến): danh sách trường do người dùng tạo trong Settings; giá trị của từng cơn nằm ở trk.stormMeta.extraNames[id].
// Mỗi trường: id, label (tên trường, hiện ở Storm Log), prefix (chữ đứng trước giá trị trên bản đồ), sizePct (% cỡ chữ so với tên chính),
// color (#rrggbb), pos ('above' | 'below' tên chính), minInt ('' = luôn hiện | TD | TS | CAT1..CAT5: chỉ hiện khi cường độ hiện tại >= mức này), on.
const EXTRA_NAME_MIN_INTS = ['', 'TD', 'TS', 'CAT1', 'CAT2', 'CAT3', 'CAT4', 'CAT5'];
// Vùng hiện (regions): mảng tuỳ ý trong EXTRA_NAME_REGIONS ('PAR', 'NCHMF' = Biển Đông/SCS, hoặc mã basin); [] = mọi nơi; tâm bão nằm trong BẤT KỲ vùng nào được tích là hiện.
const EXTRA_NAME_REGIONS = ['PAR', 'NCHMF', 'NA', 'EP', 'CP', 'WP', 'NI', 'SI', 'SP'];
// Font cho tên phụ: '' = font tên chính (Oxanium 600); còn lại là các font đã nạp sẵn trong src/fonts (kèm weight đã nạp).
const EXTRA_NAME_FONTS = { 'Anton': 400, 'Bangers': 400, 'Barlow Condensed': 900, 'Big Shoulders Display': 900, 'Black Ops One': 400, 'Bungee': 400,
    'Chakra Petch': 700, 'Oswald': 700, 'Saira Extra Condensed': 900, 'Be Vietnam Pro': 900, 'Bebas Neue': 400, 'Archivo Black': 400 };
// Thêm: when ('now' = cường độ HIỆN TẠI >= minInt | 'ever' = ĐÃ TỪNG đạt minInt tới thời điểm này), regions (mảng PAR / NCHMF=SCS / basin; rỗng = mọi nơi; chỉ hiện khi tâm bão trong 1 trong các vùng đã tích),
// font, strokeColor / strokePct (viền chữ, % so với mặc định).
function normalizeExtraNameField(f) {
    f = f || {};
    const sp = parseFloat(f.sizePct), kp = parseFloat(f.strokePct);
    return {
        id: String(f.id || ('xn' + Math.random().toString(36).slice(2, 8))),
        label: String(f.label == null ? '' : f.label).slice(0, 24),
        prefix: String(f.prefix == null ? '' : f.prefix).slice(0, 24),
        sizePct: Number.isFinite(sp) ? Math.max(20, Math.min(150, sp)) : 62,
        color: /^#[0-9a-fA-F]{6}$/.test(f.color || '') ? f.color : '#ffffff',
        pos: f.pos === 'above' ? 'above' : 'below',
        minInt: EXTRA_NAME_MIN_INTS.includes(f.minInt) ? f.minInt : '',
        when: f.when === 'ever' ? 'ever' : 'now',
        regions: (Array.isArray(f.regions) ? f.regions : (f.region ? [f.region] : [])).filter((r, i, a) => EXTRA_NAME_REGIONS.includes(r) && a.indexOf(r) === i),   // f.region cũ (1 vùng) tự chuyển sang mảng
        font: Object.prototype.hasOwnProperty.call(EXTRA_NAME_FONTS, f.font) ? f.font : '',
        strokeColor: /^#[0-9a-fA-F]{6}$/.test(f.strokeColor || '') ? f.strokeColor : '#000000',
        strokePct: Number.isFinite(kp) ? Math.max(0, Math.min(400, kp)) : 100,
        cards: f.cards === true,
        on: f.on !== false
    };
}
// Giá trị tên phụ theo TỪNG ĐIỂM (như PAGASA/NCHMF): điểm có thể ghi đè pt.xnOv[id] ("-" = ẩn từ điểm đó, rỗng = kế thừa);
// chưa điểm nào đặt thì dùng mặc định của cơn (defaults = stormMeta.extraNames). Trả { id: chuỗi ('' = không hiện) }.
function resolveExtraNameValues(pts, idx, fields, defaults) {
    const out = {};
    const top = pts && pts.length ? Math.min(Math.floor(idx), pts.length - 1) : -1;
    for (const f of fields || []) {
        let v;
        for (let i = top; i >= 0; i--) {
            const o = pts[i] && pts[i].xnOv;
            if (o && o[f.id]) { v = String(o[f.id]).trim(); break; }
        }
        if (v === undefined) v = (defaults && defaults[f.id] != null) ? String(defaults[f.id]).trim() : '';
        out[f.id] = v === '-' ? '' : v;
    }
    return out;
}
const appState = {
    // Editor / selection
    tracksList: [],
    activeTrackIndex: -1,
    activeNodeRef: null,
    hoverNodeRef: null,
    draggedPoint: null,
    // Nhánh nón dự báo đang "hoạt động" — tức nhánh vừa được tạo bằng
    // shift + click vào điểm đầu nón (xem addForecastBranch trong editor.js).
    // Điểm dự báo (chuột phải) tiếp theo, nếu chưa chọn điểm nào khác, sẽ được
    // thêm vào ĐÚNG mảng nhánh này thay vì futurePoints (nhánh chính).
    // Đây là state thuần UI/transient, KHÔNG lưu vào save file.
    activeForecastBranch: null,
    stormNameBank: [],
    currentLang: 'en',
    isSingleTrackMode: false,
    isSmoothTrackInEditMode: false,
    isShowNodes: true,
    // Storm Awareness is transient; land geometry/LOD never enters save files.

    // View / rendering state
    cameraOffset: { x: 0, y: 0 },
    cameraZoom: 1,
    coneActiveOpacity: 0.45,
    coneInactiveOpacity: 0.30,
    // Hệ số nhân độ rộng nón dự báo (1.0 = mặc định, <1 hẹp hơn, >1 rộng hơn).
    coneWidthMultiplier: (() => {
        const v = parseFloat(localStorage.getItem('coneWidthMultiplier'));
        return Number.isFinite(v) && v > 0 ? v : 1.0;
    })(),
    // Chế độ mở nón "theo Node": ĐỘC LẬP với coneWidthMultiplier ở trên.
    // Khi bật, mỗi node càng xa node đầu tiên (tức càng nhiều giờ trôi qua) thì
    // nón dự báo càng được cộng thêm bán kính, bất kể quãng đường di chuyển thực tế
    // của track (khác với công thức gốc vốn chỉ phụ thuộc tổng khoảng cách).
    // Bật/tắt viền trắng quanh nón dự báo / viền màu quanh vùng gió (mặc định BẬT).
    coneOutlineEnabled: (() => { return localStorage.getItem('coneOutlineEnabled') !== 'off'; })(),
    windOutlineEnabled: (() => { return localStorage.getItem('windOutlineEnabled') !== 'off'; })(),
    coneNodeWidthEnabled: (() => { return localStorage.getItem('coneNodeWidthEnabled') === 'on'; })(),
    // Bán kính cộng thêm cho MỖI node (đơn vị: px bản đồ gốc, trước khi nhân zoom camera).
    coneNodeWidthGrowth: (() => {
        const v = parseFloat(localStorage.getItem('coneNodeWidthGrowth'));
        return Number.isFinite(v) && v >= 0 ? v : 1.5;
    })(),
    currentTheme: 'dark',
    // 'quad' = trường gió 4 góc phần tư (34/50/64 kt); 'none' = ẩn. Giá trị cũ 'both'/'c6'/'c10' tự chuyển thành 'quad'.
    windDisplayMode: 'none',
    windFieldOpacity: (() => { const v = parseFloat(localStorage.getItem('windFieldOpacity')); return Number.isFinite(v) && v >= 0 && v <= 1 ? v : 0.22; })(),
    windFieldLevels: (() => { try { const o = JSON.parse(localStorage.getItem('windFieldLevels') || 'null'); return (o && typeof o === 'object') ? o : { L: true, TS: true, R50: true, C1: true, C2: true, C3: true, C4: true, C5: true }; } catch (e) { return { L: true, TS: true, R50: true, C1: true, C2: true, C3: true, C4: true, C5: true }; } })(),
    // Smooth Zoom (Settings > Map & Camera): bật thì zoom bằng cuộn chuột chạy hoạt ảnh ease như Auto Zoom
    // (xem setupSmoothZoom / wheel handler trong editor.js). Mặc định tắt = zoom nhảy từng nấc như cũ.
    smoothZoom: (() => { const v = localStorage.getItem('smoothZoom'); return v === 'on'; })(),
    // Bộ icon bão: 'classic' (6 lưỡi liềm phụ + 2 cung lớn ở C3+) | 'ring' (vòng đứt đoạn + 3 cung lớn ở C3+).
    iconSet: (() => {
        const m = localStorage.getItem('iconSet');
        return (m === 'classic' || m === 'ring' || m === 'neo') ? m : 'classic';
    })(),
    // Kiểu nét polyline cho đoạn L / REM / EX: 'dashed' (nét đứt, mặc định) | 'solid' (nét liền).
    // Ở 'solid', màu polyline REM đổi từ trắng sang #BABABA (xem getTrackPointColor, track-render.js).
    // Đường dự báo (forecast) luôn nét đứt trắng, không bị ảnh hưởng.
    trackLineStyle: 'solid',
    // Độ to của node trên track (hệ số nhân, 3.5 = mặc định).
    nodeScale: (() => { const n = parseFloat(localStorage.getItem('nodeScale')); return Number.isFinite(n) ? Math.max(0.05, Math.min(20, n)) : 3.5; })(),
    // Độ dày polyline: hệ số nhân (1.5 = mặc định).
    polyWidth: (() => { const n = parseFloat(localStorage.getItem('polyWidth')); return Number.isFinite(n) ? Math.max(0.05, Math.min(15, n)) : 1.5; })(),
    // Màu polyline: false = tô theo cấp node (mặc định cũ), true = lerp mượt giữa màu 2 node như icon (getBlendedIntensityColor).
    trackColorLerp: false,
    extraNameFields: (() => { try { const a = JSON.parse(localStorage.getItem('extraNameFields') || '[]'); return Array.isArray(a) ? a.filter(x => x && typeof x === 'object').map(normalizeExtraNameField) : []; } catch (e) { return []; } })(),
    windDisplayUnit: (() => { const v = localStorage.getItem('windDisplayUnit'); return v === 'mph' || v === 'kt' ? v : 'kph'; })(),
    pressureDisplayUnit: (() => { const v = localStorage.getItem('pressureDisplayUnit'); return v === 'mb' ? 'mb' : 'hPa'; })(),

    // Số giờ giả định giữa 2 node của MỘT ĐOẠN TRACK (chỉ áp dụng cho track vẽ tay,
    // không có mốc giờ thật trên từng điểm). Track import từ NCICS IBTrACS luôn dùng
    // đúng mốc giờ thật (timeMs) của từng điểm nên không bị giới hạn bởi giá trị này.
    // Chỉnh được trong Settings > "Hour per track segment".
    hoursPerTrackSegment: (() => {
        const saved = Number(localStorage.getItem('hoursPerTrackSegment'));
        return Number.isFinite(saved) && saved > 0 ? saved : 6.0;
    })(),

    // Undo / redo
    undoStack: [],
    redoStack: [],
};

const MAX_HISTORY = 50;

// Safely resolve a track start time. Missing or invalid values fall back to now
// instead of allowing NaN to propagate through time calculations.
function getValidTrackStartTimeMs(track, fallbackMs = Date.now()) {
    const raw = track && track.startTime;
    if (!raw) return fallbackMs;

    const time = typeof raw === 'string' ? new Date(raw).getTime() : NaN;
    return Number.isFinite(time) ? time : fallbackMs;
}

// Điền giờ cho các node CHƯA CÓ GIỜ (null) trong mảng `known` (ms hoặc null), theo thứ tự node:
//   • kẹp giữa 2 mốc → chia đều (làm tròn phút); chỉ có mốc trước → +bước; chỉ có mốc sau → −bước.
// Trả về mảng mới; null nếu không có mốc nào để dựa vào. Dùng chung cho Merge / Chốt giờ (editor.js)
// để mọi nơi cùng ra một mốc giờ.
function fillTimelessTimes(known, segMs) {
    const n = known.length;
    if (!known.some(Number.isFinite)) return null;
    const out = known.slice();
    let i = 0;
    while (i < n) {
        if (Number.isFinite(known[i])) { i++; continue; }
        let j = i;
        while (j + 1 < n && !Number.isFinite(known[j + 1])) j++;
        const prev = i > 0 ? known[i - 1] : null;
        const next = j < n - 1 ? known[j + 1] : null;
        const cnt = j - i + 1;
        for (let k = 0; k < cnt; k++) {
            out[i + k] = (prev != null && next != null)
                ? Math.round((prev + (next - prev) * (k + 1) / (cnt + 1)) / 60000) * 60000
                : (prev != null ? prev + (k + 1) * segMs : next - (cnt - k) * segMs);
        }
        i = j + 1;
    }
    return out;
}

// Thời điểm cơn bão hình thành = mốc sớm nhất trong các node (fallback startTime).
// Không có dữ liệu -> Infinity (xếp cuối, giữ nguyên thứ tự gốc nhờ sort ổn định).
function getTrackFormationMs(track) {
    let best = Infinity;
    const pts = [...(track?.pastPoints || []), ...(track?.futurePoints || [])];
    for (const pt of pts) {
        let t = Number.isFinite(pt?.timeMs) ? pt.timeMs : Date.parse(pt?.ibtracsTime || '');
        if (Number.isFinite(t) && t < best) best = t;
    }
    if (best === Infinity) {
        const st = getValidTrackStartTimeMs(track, NaN);
        if (Number.isFinite(st)) best = st;
    }
    return best;
}

// Mốc thời gian cơn bão LÊN TD (node đầu tiên có rank >= TD). Dùng để đánh số
// thứ tự: cơn nào lên TD trước thì số nhỏ hơn. Chưa từng lên TD -> dùng mốc hình thành.
function getTrackTdReachMs(track) {
    const pts = [...(track?.pastPoints || []), ...(track?.futurePoints || [])];
    const baseMs = getValidTrackStartTimeMs(track, NaN);
    const segMs = (typeof getHoursPerTrackSegment === 'function' ? getHoursPerTrackSegment() : 6) * 3600000;
    let best = Infinity;
    for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        const cfg = (typeof INTENSITY_CONFIG !== 'undefined') ? INTENSITY_CONFIG[pt?.intensity || 'LOW'] : null;
        if (!cfg || cfg.rank < 2) continue;
        let t = Number.isFinite(pt?.timeMs) ? pt.timeMs : Date.parse(pt?.ibtracsTime || '');
        if (!Number.isFinite(t) && Number.isFinite(baseMs)) t = baseMs + i * segMs;
        if (Number.isFinite(t) && t < best) best = t;
    }
    return best === Infinity ? getTrackFormationMs(track) : best;
}

// Sắp xếp danh sách track theo thời điểm hình thành (không đụng vào mảng gốc).
function sortTracksByFormation(list) {
    return (list || [])
        .map((trk, i) => ({ trk, i, t: getTrackFormationMs(trk) }))
        .sort((a, b) => (a.t === b.t ? a.i - b.i : (a.t < b.t ? -1 : 1)))
        .map(o => o.trk);
}

function saveState() {
    updateStormNamesAndNumbers();
    const snapshot = JSON.stringify(appState.tracksList);
    if (appState.undoStack.length > 0 && appState.undoStack[appState.undoStack.length - 1] === snapshot) return;
    appState.undoStack.push(snapshot);
    if (appState.undoStack.length > MAX_HISTORY) appState.undoStack.shift();
    appState.redoStack = [];
    updateUndoRedoButtons();
}

function restoreState(jsonState) {
    appState.tracksList = JSON.parse(jsonState);
    if (appState.activeTrackIndex >= appState.tracksList.length) appState.activeTrackIndex = appState.tracksList.length - 1;

    appState.activeNodeRef = null;
    appState.hoverNodeRef = null;
    appState.draggedPoint = null;
    // restoreState() thay toàn bộ tracksList bằng bản JSON.parse mới —
    // mọi tham chiếu mảng nhánh cũ (kể cả activeForecastBranch) đều đã "chết".
    appState.activeForecastBranch = null;

    updateStormNamesAndNumbers();
    if (logModal.style.display === 'flex') renderLogList();
    requestRedraw();
    updateUndoRedoButtons();
}

function undo() {
    if (appState.undoStack.length <= 1) return;
    const current = appState.undoStack.pop();
    appState.redoStack.push(current);
    restoreState(appState.undoStack[appState.undoStack.length - 1]);
}

function redo() {
    if (appState.redoStack.length === 0) return;
    const snapshot = appState.redoStack.pop();
    appState.undoStack.push(snapshot);
    restoreState(snapshot);
}

function updateUndoRedoButtons() {
    document.getElementById('btnUndo').disabled = (appState.undoStack.length <= 1);
    document.getElementById('btnRedo').disabled = (appState.redoStack.length === 0);
}

document.getElementById('btnUndo').addEventListener('click', undo);
document.getElementById('btnRedo').addEventListener('click', redo);

// ---- Tên / số ATNĐ / tên PAGASA THEO TỪNG ĐIỂM TRACK ----
// Mỗi điểm có thể có 4 trường ghi đè (tùy chọn): nameOv, tdNumOv, pagasaOv, nchmfOv.
//  - không có (rỗng)  -> kế thừa giá trị của điểm gần nhất phía trước có đặt,
//                        nếu không điểm nào đặt thì dùng mặc định của track
//                        (track.name / stormMeta.tdNumber / stormMeta.pagasaName / stormMeta.nchmfName)
//  - "-"              -> ẨN trường đó từ điểm này trở đi (cho tới điểm đặt lại)
//  - giá trị khác     -> đổi sang giá trị đó từ điểm này trở đi
// Trả về undefined cho trường nào chưa có điểm nào đặt.
function resolveStormNameFields(pts, idx) {
    // nameIdx / tdIdx / pagasaIdx = chỉ số điểm đã đặt giá trị hiệu lực (-1 nếu chưa có),
    // để so sánh xem trường nào được đặt SAU (vd: tên bị ẩn "-" rồi sau đó mới đặt lại số ATNĐ).
    const out = { name: undefined, tdNumber: undefined, pagasa: undefined, nchmf: undefined, nameIdx: -1, tdIdx: -1, pagasaIdx: -1, nchmfIdx: -1 };
    if (!pts || !pts.length) return out;
    for (let i = Math.min(Math.floor(idx), pts.length - 1); i >= 0; i--) {
        const p = pts[i];
        if (!p) continue;
        if (out.name === undefined && p.nameOv) { out.name = String(p.nameOv).trim(); out.nameIdx = i; }
        if (out.tdNumber === undefined && p.tdNumOv) { out.tdNumber = String(p.tdNumOv).trim(); out.tdIdx = i; }
        if (out.pagasa === undefined && p.pagasaOv) { out.pagasa = String(p.pagasaOv).trim(); out.pagasaIdx = i; }
        if (out.nchmf === undefined && p.nchmfOv) { out.nchmf = String(p.nchmfOv).trim(); out.nchmfIdx = i; }
        if (out.name !== undefined && out.tdNumber !== undefined && out.pagasa !== undefined && out.nchmf !== undefined) break;
    }
    return out;
}
