// --- CANVAS & SYSTEM VARIABLES ---
const canvas = document.getElementById('vetCanvas');

let ctx = canvas.getContext('2d', { alpha: false });   // let: chế độ 3D tạm hoán đổi sang ctx của canvas overlay

// Mật độ điểm ảnh thật của màn hình (Retina/HiDPI thường là 2 hoặc 3). Nếu không nhân theo
// giá trị này khi set kích thước canvas, mọi chuyển động (đặc biệt là bão di chuyển chậm)
// sẽ trông "nhích từng bậc" thay vì mượt, vì canvas chỉ vẽ ở độ phân giải bằng đúng số pixel
// CSS rồi bị phóng to lên cho khớp màn hình thật. Cập nhật lại mỗi lần resizeCanvas() chạy.
let dpr = window.devicePixelRatio || 1;

const helpModal = document.getElementById('helpModal');
const logModal = document.getElementById('logModal');
const settingsModal = document.getElementById('settingsModal');
const notificationModal = document.getElementById('notificationModal');
// Was referenced (openReadmeModal/closeReadmeModal/ESC handler in app.js) but never
// actually looked up anywhere, so opening the full guide from the Help modal threw
// silently. Declared here alongside the other modal refs so it's available.
const readmeModal = document.getElementById('readmeModal');

// "Read more" button inside Settings: close Settings first so the full guide
// (which paints on top of it in z-order) isn't hidden behind it.
const btnSettingsReadme = document.getElementById('btnSettingsReadme');
if (btnSettingsReadme) {
    btnSettingsReadme.addEventListener('click', () => {
        settingsModal.style.display = 'none';
        if (readmeModal) readmeModal.style.display = 'flex';
    });
}

document.getElementById('btnHelp').addEventListener('click', () => { helpModal.style.display = 'flex'; });
document.getElementById('btnCloseHelp').addEventListener('click', () => { helpModal.style.display = 'none'; });
document.getElementById('btnLog').addEventListener('click', () => {
    renderLogList();
    logModal.style.display = 'flex';
});
document.getElementById('btnCloseLog').addEventListener('click', () => { logModal.style.display = 'none'; });
document.getElementById('btnSettings').addEventListener('click', () => { settingsModal.style.display = 'flex'; });
document.getElementById('btnCloseSettings').addEventListener('click', () => { settingsModal.style.display = 'none'; });

window.addEventListener('click', (e) => {
    if (e.target === helpModal) helpModal.style.display = 'none';
    if (e.target === logModal) logModal.style.display = 'none';
    if (e.target === settingsModal) settingsModal.style.display = 'none';
    if (e.target === notificationModal) notificationModal.style.display = 'none';
    if (e.target === readmeModal) readmeModal.style.display = 'none';
});

// --- CÀI ĐẶT: SỐ GIỜ MỖI ĐOẠN TRACK (Hour per track segment) ---
// Chỉ ảnh hưởng track vẽ tay (không có mốc giờ thật trên từng điểm): quyết định
// khoảng thời gian giả định giữa 2 node liên tiếp. Track import từ NCICS IBTrACS luôn dùng
// đúng mốc giờ thật của TỪNG node (mọi node, kể cả các mốc 3 giờ) nên không bị giới
// hạn/lọc bởi giá trị này.
(function setupHoursPerSegmentControl() {
    const settingsBody =
    settingsModal.querySelector('.modal-body') ||
    settingsModal.querySelector('.modal-content') ||
    settingsModal;

    const row = document.createElement('div');
    row.className = 'setting-group';
    row.style.marginTop = '10px';

    const label = document.createElement('label');
    label.htmlFor = 'inpHoursPerSegment';
    label.id = 'lblHoursPerTrackSegment';
    label.textContent = (translations && translations[appState.currentLang] && translations[appState.currentLang].lblHoursPerTrackSegment) || 'Hours per track segment';

    const input = document.createElement('input');
    input.type = 'number';
    input.id = 'inpHoursPerSegment';
    input.min = '0.5';
    input.max = '24';
    input.step = '0.5';
    input.value = appState.hoursPerTrackSegment;
    input.style.width = '100%';

    input.addEventListener('change', () => {
        let v = parseFloat(input.value);
        if (!Number.isFinite(v) || v <= 0) v = 6.0;
        v = Math.max(0.5, Math.min(24, v));
        input.value = v;
        appState.hoursPerTrackSegment = v;
        localStorage.setItem('hoursPerTrackSegment', String(v));
        if (typeof requestRedraw === 'function') requestRedraw();
    });

    row.appendChild(label);
    row.appendChild(input);
    settingsBody.appendChild(row);
})();

let bgImage = new Image();
let isBgLoaded = false;

let midResCanvas = document.createElement('canvas');
let lowResCanvas = document.createElement('canvas');

const MIN_ZOOM = 0.075;

// Số mẫu nội suy trên MỖI ĐOẠN track khi build spline mượt (Curved Spline / cone
// dự báo / vùng gió). Giảm từ 100 xuống 50 giúp giảm ~một nửa khối lượng tính
// toán hình học (spline, nón dự báo, vùng gió) — đúng thứ gây lag khi có nhiều
// track cùng lúc. ĐỔI DUY NHẤT Ở ĐÂY: mọi nơi khác đọc lại hằng số này thay vì
// hard-code 100, để không bị lệch chỉ số giữa các mảng đã build từ hằng số cũ.
const TRACK_SPLINE_SAMPLES_PER_SEGMENT = 50;

// The forecast cone / wind swath envelope does its own (much heavier) tangent
// math for every single point it's given. The curve's position and the cone's
// radius both change gradually within a segment, so the envelope only needs a
// sparse subsample of the fine track curve to look identical — it does NOT
// need one circle per spline sample. Every CONE_SAMPLE_STRIDE-th point is kept
// (always including the exact last point, so the cone still ends exactly at
// the current position/tip). This is the single biggest remaining cost with
// many/long tracks, since the tangent-envelope + swath-arc math is what scales
// worst with point count — cutting the point count here by ~6x cuts that math
// by ~6x, on top of the spline-density reduction above.
const CONE_SAMPLE_STRIDE = 6;

// PERF FIX (nhiều track + zoom xa): CONE_SAMPLE_STRIDE/POLYLINE_SAMPLE_STRIDE
// từng CỐ ĐỊNH bất kể zoom — khi zoom ra xa để xem cả mùa (nhiều track cùng
// lúc), stride vẫn y hệt lúc zoom sát 1 track, nên số điểm thực sự đưa vào
// Path2D/stroke() không hề giảm dù trên màn hình mỗi track chỉ còn vài chục
// pixel (mắt không thể phân biệt nổi độ mượt spline ở mật độ đó). Stride giờ
// tăng dần khi cameraZoom giảm — giống hệt cách getEditNodeCullProfile() đã
// làm cho node — để tổng số điểm cần vẽ mỗi frame giảm theo đúng số pixel còn
// khả dụng, thay vì theo số track. Zoom >= 1 giữ nguyên stride cũ (không đổi
// hành vi/độ mượt khi đang zoom sát, chỉ tối ưu lúc zoom xa).
//
// FIX #2 (lag đúng lúc zoom "vừa vừa", KHÔNG lag ở 2 đầu): các mốc ngưỡng ở
// trên là bậc thang cứng (0.5 / 0.25 / 0.1...). Follow-cam và Auto Zoom liên
// tục nhích cameraZoom từng chút một frame-by-frame — hễ zoom dừng lại ngay
// SÁT một ngưỡng (rất hay xảy ra ở vùng zoom giữa, vì đó là nơi các ngưỡng
// nằm dày nhất) thì mỗi frame giá trị zoom dao động qua-lại quanh ngưỡng đó
// vài phần nghìn, khiến stride nhảy qua-lại theo — mà stride đổi = sig cache
// đổi (xem editSceneGeomCache/lineSig) = full recompute lại từ đầu MỖI FRAME,
// tức là còn tệ hơn cả không có adaptive stride. Ở 2 đầu (zoom rất gần / rất
// xa) thì zoom nằm sâu trong 1 băng, không dao động qua ngưỡng nên không bị.
// Sửa bằng hysteresis (Schmitt trigger) kiểu getEditNodeCullProfile không đủ
// — phải nhớ trạng thái băng hiện tại và chỉ nhảy băng khi zoom vượt ngưỡng
// RÕ RỆT (margin 15%), không nhảy lại ngay khi vừa lùi vài phần nghìn.
const ZOOM_STRIDE_HYSTERESIS_MARGIN = 0.15;

function pickStrideBandWithHysteresis(stateRef, zoom, thresholds, strides) {
    const z = Number.isFinite(zoom) ? zoom : 1;
    let idx = stateRef.band || 0;
    // Zoom tăng đủ rõ rệt qua ngưỡng dưới của băng hiện tại -> chuyển sang băng "chi tiết hơn".
    while (idx > 0 && z > thresholds[idx - 1] * (1 + ZOOM_STRIDE_HYSTERESIS_MARGIN)) idx--;
    // Zoom giảm đủ rõ rệt dưới ngưỡng của băng hiện tại -> chuyển sang băng "thưa hơn".
    while (idx < thresholds.length && z < thresholds[idx] * (1 - ZOOM_STRIDE_HYSTERESIS_MARGIN)) idx++;
    stateRef.band = idx;
    return strides[idx];
}

// Ngưỡng dùng chung (band i = zoom trong [thresholds[i], thresholds[i-1])).
const ZOOM_STRIDE_THRESHOLDS = [1, 0.5, 0.25, 0.1];
const CONE_STRIDE_BY_BAND = [CONE_SAMPLE_STRIDE, 10, 16, 26, 40];
let _coneStrideState = { band: 0 };

function getConeSampleStride() {
    return pickStrideBandWithHysteresis(_coneStrideState, appState.cameraZoom, ZOOM_STRIDE_THRESHOLDS, CONE_STRIDE_BY_BAND);
}

// Quyết định 1 mẫu spline có được GIỮ lại khi giảm mật độ (cone + polyline dùng
// chung) hay không. Đếm stride THEO TỪNG ĐOẠN thay vì theo chỉ số mảng: mỗi đoạn
// (giữa 2 node thật) luôn giữ mẫu đầu đoạn (segT = 0 = node thật) và chia đều phần
// còn lại thành ceil(mẫu/stride) khoảng. Nhờ đó node thật — nơi track đổi hướng —
// luôn có mặt ở mọi mức zoom, không bao giờ bị "cắt góc". Là hàm THUẦN theo từng
// điểm (không phụ thuộc điểm đứng trước/sau) nên cũng dùng được cho nhánh cập
// nhật tăng dần (incremental) mà kết quả vẫn khớp hệt full rebuild.
// Điểm không có segIndexA/segT (VD track không spline) thì rơi về i % stride.
function isSegmentSampleKept(p, i, stride) {
    if (i === 0) return true;
    if (p && typeof p.segT === 'number' && typeof p.segIndexA === 'number') {
        const SPS = TRACK_SPLINE_SAMPLES_PER_SEGMENT;
        const n = Math.max(1, Math.ceil(SPS / Math.max(1, stride)));
        const local = Math.round(p.segT * SPS);
        const k = Math.round(local * n / SPS);
        return Math.round(k * SPS / n) === local;
    }
    return (i % stride === 0);
}

function subsampleForConeGeometry(pts) {
    // FIX "nón bao lệch đường track ở giữa": trước đây nón dùng stride RIÊNG (thưa hơn
    // đường polyline: 26/40 so với 20/32 khi zoom xa) nên 2 thứ được dựng từ 2 bộ mẫu
    // khác nhau. Đường cong spline lệch khỏi đa giác nối mẫu tới vài px (nhất là quanh
    // khúc cua), và lượng lệch của nón (ít mẫu hơn) khác lượng lệch của đường -> đường
    // đi lệch tâm nón vài px, dễ thấy nhất ở khúc quặt. Giờ nón dùng ĐÚNG bộ mẫu của
    // polyline (cùng stride + cùng cách đếm theo đoạn), nên vòng tròn của nón luôn
    // nằm đúng trên các đỉnh của đường đang vẽ -> đường luôn nằm giữa nón.
    const stride = getPolylineSampleStride();
    if (!pts || pts.length <= 2 || stride <= 1) return pts;
    const out = [];
    // FIX "zoom xa thì nón bị lệch / cắt góc ở khúc cua": trước đây lấy điểm theo
    // `i += stride` trên CẢ mảng, nên khi stride lên tới 40 (trên 50 mẫu/đoạn) các
    // node thật hầu như không bao giờ trúng bội số stride -> bị bỏ mất, nón đi tắt
    // qua khúc cua. Xem isSegmentSampleKept ở trên.
    for (let i = 0; i < pts.length; i++) {
        if (isSegmentSampleKept(pts[i], i, stride)) out.push(pts[i]);
    }
    const last = pts[pts.length - 1];
    if (out[out.length - 1] !== last) out.push(last);
    return out;
}

// The track polyline (track-render.js) has the same shape of problem as the cone above:
// with Curved Spline on, it strokes the full 50-sample-per-segment curve from scratch every
// frame (hypot distances, per-point color/dash lookups, Path2D + gradient batching), which is
// what makes turning on Smooth Track noticeably laggier than the rest of the scene.
// A denser stride than the cone's (4 vs 6) is kept here since the polyline is the thing being
// looked at up close; the exact last point is always kept so the line tip stays glued to the last node.
const POLYLINE_SAMPLE_STRIDE = 4;

// Cùng ý tưởng với getConeSampleStride() ở trên, áp cho đường track chính.
// Stride vẫn nhỏ hơn cone ở mọi mức zoom (đường line là thứ nhìn kỹ nhất),
// nhưng cũng nới dần khi zoom ra xa thay vì đứng yên ở mức "zoom sát" luôn.
// Dùng hysteresis riêng (state riêng với cone) vì 2 đường có thể lệch băng
// nhau ở cùng 1 mức zoom (stride gốc khác nhau).
// (Siết lại từ [4,7,12,20,32] -> [4,7,10,16,24]: mỗi đoạn có >= 3 mẫu ở mọi mức zoom,
// để đa giác nối mẫu bám sát spline hơn; nón dùng chung bộ mẫu này.)
// FIX "zoom thật nhỏ thì nón bị lệch / méo (viền nón gãy khúc, lệch tâm quanh khúc cua,
// bán kính bị bóp)": stride tăng tới 24 khi zoom xa nghĩa là mỗi đoạn chỉ còn 3 mẫu.
// Nón (dùng chung bộ mẫu này) khi đó bị dựng từ ~10 vòng tròn cho cả track: đa giác
// nối mẫu cắt hẳn đỉnh cong của spline (đo được lệch viền tới ~10px màn hình so với
// bản dày), và bộ lọc làm mượt bán kính (5 lượt) tác động quá mạnh lên số node quá
// ít. Chặn trần stride ở POLYLINE_MAX_STRIDE (>= ~7 mẫu/đoạn, lệch <= ~3px) —
// vẫn giảm mẫu khi zoom xa nhưng không tới mức làm hỏng hình dạng. Muốn nhẹ hơn
// (đổi lại nón/line kém mượt hơn) thì tăng hằng số này; lưu ý cả line lẫn nón đều
// dùng chung nên sẽ đổi cùng lúc.
const POLYLINE_MAX_STRIDE = 7;
const POLYLINE_STRIDE_BY_BAND = [POLYLINE_SAMPLE_STRIDE, 7, 10, 16, 24].map(s => Math.min(s, POLYLINE_MAX_STRIDE));
let _polylineStrideState = { band: 0 };

function getPolylineSampleStride() {
    return pickStrideBandWithHysteresis(_polylineStrideState, appState.cameraZoom, ZOOM_STRIDE_THRESHOLDS, POLYLINE_STRIDE_BY_BAND);
}

function subsampleForPolylineGeometry(pts) {
    const stride = getPolylineSampleStride();
    if (!pts || pts.length <= 2 || stride <= 1) return pts;
    const out = [];
    // FIX: giữ điểm theo stride NHƯNG luôn giữ thêm điểm ngay tại ranh giới
    // đổi intensity (màu), bất kể điểm đó có rơi đúng bội số stride hay không.
    // Trước đây chỉ lấy `i % stride === 0` nên khi zoom xa (stride tới 32),
    // một đoạn cường độ ngắn có thể không có điểm nào trùng bội số stride —
    // bị "nuốt" mất hoặc đẩy ranh giới màu lệch sang điểm kế tiếp, làm độ dài
    // từng đoạn màu hiển thị sai so với dữ liệu gốc. Giữ đúng điểm biên giúp
    // độ dài mỗi đoạn màu luôn khớp bất kể mức zoom/stride.
    for (let i = 0; i < pts.length; i++) {
        // FIX "đường track bị cắt góc / lệch khỏi nón ở khúc cua gắt khi zoom xa": dùng
        // chung isSegmentSampleKept để LUÔN giữ node thật (segT = 0), thay vì chỉ i % stride.
        const isStrideKeep = isSegmentSampleKept(pts[i], i, stride);
        const isIntensityBoundary = i > 0 && pts[i].intensity !== pts[i - 1].intensity;
        if (isStrideKeep || isIntensityBoundary) out.push(pts[i]);
    }
    const last = pts[pts.length - 1];
    if (out[out.length - 1] !== last) out.push(last);
    return out;
}

// Xây spline mượt cho 1 nhánh nón phụ (điểm gốc + các điểm của nhánh) — dùng
// CHUNG cho cả vẽ line (track-render.js) lẫn build fill nón (scene-render.js),
// để Curved Spline áp dụng thống nhất cho nhánh phụ giống hệt nhánh chính.
// Tự unwrap/rewrap qua mép bản đồ (mapW) như track chính, tránh nhánh bị vẽ
// sai (đường cong "bay" ngang bản đồ) khi băng qua đường nối ngày.
// Trả về { smooth, raw }: `raw` (đã unwrap, CHƯA rewrap) dùng làm `realNodes`
// khi gọi createConePath, để bán kính nón không phụ thuộc hình dạng đường cong.
function buildSmoothedBranchGeometry(rawPts, mapW, samplesPerSegment = TRACK_SPLINE_SAMPLES_PER_SEGMENT) {
    if (!rawPts || rawPts.length < 2) return { smooth: rawPts || [], raw: rawPts || [] };
    let unwrapped = [{ ...rawPts[0] }];
    let currOffsetX = 0;
    for (let i = 1; i < rawPts.length; i++) {
        let prev = unwrapped[i - 1];
        let curr = rawPts[i];
        let dx = curr.x + currOffsetX - prev.x;
        if (mapW > 0) {
            if (dx > mapW / 2) currOffsetX -= mapW;
            else if (dx < -mapW / 2) currOffsetX += mapW;
        }
        unwrapped.push({ ...curr, x: curr.x + currOffsetX });
    }
    let smoothPts = getSmoothSplinePoints(unwrapped, samplesPerSegment);
    let rewrapped = smoothPts.map(pt => ({
        ...pt,
        x: mapW > 0 ? ((pt.x % mapW) + mapW) % mapW : pt.x
    }));
    return { smooth: rewrapped, raw: unwrapped };
}

function getSmoothSplinePoints(points, samplesPerSegment = TRACK_SPLINE_SAMPLES_PER_SEGMENT) {
    if (!points || points.length === 0) return [];
    if (points.length === 1) return [{ ...points[0] }];
    if (points.length === 2) {
        let res = [];
        for (let i = 0; i <= samplesPerSegment; i++) {
            let t = i / samplesPerSegment;
            res.push({
                x: points[0].x + (points[1].x - points[0].x) * t,
                     y: points[0].y + (points[1].y - points[0].y) * t,
                     intensity: t < 0.5 ? points[0].intensity : points[1].intensity,
                     windKt: t < 0.5 ? points[0].windKt : points[1].windKt,
                     // segIndexA/segT: vị trí (đoạn gốc thứ mấy, tỉ lệ trong đoạn đó) để có thể
                     // nội suy màu mượt giữa 2 cấp cường độ gốc khi cần (xem getBlendedIntensityColor).
                     segIndexA: 0,
                     segT: t,
                     bI1: points[0].intensity, bW1: points[0].windKt, bI2: points[1].intensity, bW2: points[1].windKt   // 2 node đầu/cuối đoạn: để lerp màu polyline (tùy chọn trackColorLerp)
            });
        }
        return res;
    }

    let smooth = [];
    for (let i = 0; i < points.length - 1; i++) {
        let p1 = points[i];
        let p2 = points[i + 1];

        let steps = (i === points.length - 2) ? samplesPerSegment : samplesPerSegment - 1;

        for (let s = 0; s <= steps; s++) {
            const t = s / samplesPerSegment;
            const pos = { x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t };

            smooth.push({
                x: pos.x,
                y: pos.y,
                intensity: t < 0.5 ? p1.intensity : p2.intensity, // Giữ nguyên cơ chế chuyển dây cũ
                windKt: t < 0.5 ? p1.windKt : p2.windKt,
                        // segIndexA/segT: đoạn gốc [i, i+1] và tỉ lệ t trong đoạn đó, dùng để
                        // nội suy màu mượt (getBlendedIntensityColor) khi bật tùy chọn tương ứng.
                        segIndexA: i,
                        segT: t,
                        bI1: p1.intensity, bW1: p1.windKt, bI2: p2.intensity, bW2: p2.windKt   // 2 node đầu/cuối đoạn: để lerp màu polyline (tùy chọn trackColorLerp)
            });
        }
    }
    return smooth;
}

// ===== MÀU THEO SỨC GIÓ (blend mượt giữa các cấp) =====
// - TD > 57 kph bắt đầu lerp sang màu mốc nối TD-TS (#00B0FF); tới ngưỡng TS (34 kt) thì trùng màu mốc này.
// - TS: 34 kt = màu mốc nối (#00B0FF) -> giữa thang = xanh lá (màu TS) -> 64 kt = vàng (màu CAT1).
// - CAT4 > 245 kph bắt đầu lerp sang CAT5; tới ngưỡng CAT5 (137 kt) thì trùng màu CAT5.
const KPH_PER_KT = 1.852;
   // ~30.8 kt

         // oversample để chữ vẫn nét khi scale
        const intensityLabelBitmapCache = new Map();

        const nameLabelBitmapCache = new Map();

        const NAME_FONT_WEIGHT = 600;
        // Đo từ ảnh mẫu (1 đơn vị icon ≈ 0.42px; đĩa trắng r = 40): chiều cao chữ hoa ≈ 47.6
        // đơn vị ≈ chiều cao chữ "S" trong đĩa (≈ 51). Oxanium có cap-height = 0.69 em
        // => fontPx = 47.6 / 0.69 ≈ 69.
        const NAME_FONT_PX = 69;
        if (typeof document !== 'undefined' && document.fonts && document.fonts.load) {
            document.fonts.load(`${NAME_FONT_WEIGHT} ${NAME_FONT_PX}px "Oxanium"`).then(() => {
                nameLabelBitmapCache.clear();
                intensityLabelBitmapCache.clear();
            }).catch(() => {});
        }

// ==================== Viền ngoài cho vùng hợp (union) của Path2D ====================
// Nón dự báo / swath gió là nhiều vòng tròn + hình thang chồng lên nhau; ctx.stroke()
// thẳng sẽ lộ luôn đường viền của từng mảnh bên trong. Cách làm: vẽ stroke dày gấp đôi
// lên canvas phụ, rồi "đục" phần bên trong bằng destination-out (fill nonzero — đúng
// luật fill đã dùng cho phần tô) → chỉ còn vành NGOÀI cùng, dày đúng widthPx (pixel màn hình).
let _outlineCanvas = null, _outlineCtx = null;

// PERF: khung bao (world-space) của từng Path2D nón/swath, do nơi TẠO path đăng ký
// (createConePath / getTrackSwathPaths). Path2D không có API lấy bounds, mà bản cũ của
// strokeOuterOutline luôn clearRect + drawImage NGUYÊN canvas (full-screen × DPR) cho mỗi
// path, mỗi track, mỗi bản wrap, mỗi frame → lag nặng khi có nhiều nón / bật vùng gió C6/C10.
// Có khung bao thì chỉ xử lý đúng vùng chữ nhật chứa path, và bỏ hẳn nếu nằm ngoài màn hình.
const _pathBounds = new WeakMap();
function registerPathBounds(path, minX, minY, maxX, maxY) {
    if (path) _pathBounds.set(path, { minX, minY, maxX, maxY });
}
function registerPathBoundsFromCircles(path, circles) {
    if (!path || !circles || !circles.length) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const c of circles) {
        if (c.x - c.r < minX) minX = c.x - c.r;
        if (c.y - c.r < minY) minY = c.y - c.r;
        if (c.x + c.r > maxX) maxX = c.x + c.r;
        if (c.y + c.r > maxY) maxY = c.y + c.r;
    }
    if (minX <= maxX) registerPathBounds(path, minX, minY, maxX, maxY);
}

function strokeOuterOutline(path, color, alpha, widthPx) {
    if (!path || !(alpha > 0)) return;
    const t = ctx.getTransform();
    const devPerWorld = Math.hypot(t.a, t.b) || 1;
    const padDev = Math.ceil(2 * widthPx * dpr) + 2; // stroke gấp đôi + biên an toàn

    // Vùng chữ nhật (pixel thiết bị) cần xử lý. Mặc định = cả canvas (path không có bounds).
    let rx = 0, ry = 0, rw = ctx.canvas.width, rh = ctx.canvas.height;
    const bb = _pathBounds.get(path);
    if (bb) {
        const xs = [bb.minX, bb.maxX, bb.maxX, bb.minX];
        const ys = [bb.minY, bb.minY, bb.maxY, bb.maxY];
        let dMinX = Infinity, dMinY = Infinity, dMaxX = -Infinity, dMaxY = -Infinity;
        for (let i = 0; i < 4; i++) {
            const dx = t.a * xs[i] + t.c * ys[i] + t.e;
            const dy = t.b * xs[i] + t.d * ys[i] + t.f;
            if (dx < dMinX) dMinX = dx; if (dx > dMaxX) dMaxX = dx;
            if (dy < dMinY) dMinY = dy; if (dy > dMaxY) dMaxY = dy;
        }
        const x0 = Math.max(0, Math.floor(dMinX - padDev));
        const y0 = Math.max(0, Math.floor(dMinY - padDev));
        const x1 = Math.min(ctx.canvas.width, Math.ceil(dMaxX + padDev));
        const y1 = Math.min(ctx.canvas.height, Math.ceil(dMaxY + padDev));
        if (x1 <= x0 || y1 <= y0) return; // nằm ngoài màn hình → khỏi vẽ gì hết
        rx = x0; ry = y0; rw = x1 - x0; rh = y1 - y0;
    }

    if (!_outlineCanvas) {
        _outlineCanvas = document.createElement('canvas');
        _outlineCtx = _outlineCanvas.getContext('2d');
    }
    if (_outlineCanvas.width !== ctx.canvas.width || _outlineCanvas.height !== ctx.canvas.height) {
        _outlineCanvas.width = ctx.canvas.width;   // (đổi kích thước cũng tự xóa sạch nội dung)
        _outlineCanvas.height = ctx.canvas.height;
    }
    const oc = _outlineCtx;
    // Mọi thao tác trên canvas phụ đều bị clip vào đúng (rx,ry,rw,rh): clear + stroke + đục
    // chỉ tốn theo diện tích vùng đó, và không để "rác" tràn sang vùng khác.
    oc.save();
    oc.setTransform(1, 0, 0, 1, 0, 0);
    oc.beginPath();
    oc.rect(rx, ry, rw, rh);
    oc.clip();
    oc.clearRect(rx, ry, rw, rh);
    oc.setTransform(t);
    oc.lineJoin = 'round';
    oc.lineWidth = (2 * widthPx * dpr) / devPerWorld;
    oc.strokeStyle = color;
    oc.stroke(path);
    oc.globalCompositeOperation = 'destination-out';
    oc.fillStyle = '#000';
    oc.fill(path);
    oc.restore(); // trả lại composite/clip/transform mặc định

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha *= Math.min(1, alpha);
    ctx.drawImage(_outlineCanvas, rx, ry, rw, rh, rx, ry, rw, rh);
    ctx.restore();
}

// Viền trắng cho nón dự báo: LUÔN 100%, không phụ thuộc độ mờ phần tô
// (fillOpacity giữ lại trong chữ ký hàm để khỏi phải sửa các chỗ gọi).
function drawConeOutline(path, fillOpacity) {
    if (!appState.coneOutlineEnabled) return;
    strokeOuterOutline(path, '#ffffff', 1, 1.5);
}
