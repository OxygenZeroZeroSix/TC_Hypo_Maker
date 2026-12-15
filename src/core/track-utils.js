// Track utilities — hàm tiện ích dùng chung (số giờ/đoạn track, định dạng gió/áp suất, chuỗi tên bão).
// Script thường: nạp trước app.js, các file khác gọi qua global.

// Số giờ / đoạn track: lấy từ Settings (appState.hoursPerTrackSegment), có thể chỉnh runtime.
// Track import có mốc giờ thật trên từng điểm; track vẽ tay dùng khoảng cách giả định này giữa các node.
function getHoursPerTrackSegment() {
    const v = appState.hoursPerTrackSegment;
    return Number.isFinite(v) && v > 0 ? v : 6.0;
}

function formatWind(windKt) {
    const v = Number(windKt);
    // 0 kt is never a real reading (no-wind "storm" doesn't exist in the
    // data) — every importer above (IBTrACS/NATyphoon/ATCF) now nulls out
    // its own 0-as-missing sentinel at parse time, but a manual edit or any
    // future data source could still slip a literal 0 through. Catching it
    // here too means the HUD never shows a fake "0 kt".
    if (!Number.isFinite(v) || v === 0) return 'X';
    const unit = appState.windDisplayUnit === 'mph' ? 'mph' : (appState.windDisplayUnit === 'kph' ? 'kph' : 'kt');
    if (unit === 'mph') return `${Math.round(v * 1.15077945)} mph`;
    if (unit === 'kph') return `${Math.round(v * 1.852)} kph`;
    return `${Math.round(v)} kt`;
}

function formatPressure(pressureHpa) {
    const v = Number(pressureHpa);
    // Same reasoning as formatWind() above: 0 hPa is a "no data"
    // sentinel from the source feed, not a real central pressure — this is
    // what was showing up as "PMin: 0hPa" instead of "UNKNOWN".
    if (!Number.isFinite(v) || v === 0) return 'X';
    const unit = appState.pressureDisplayUnit === 'mb' ? 'mb' : 'hPa';
    return `${Math.round(v)} ${unit}`;
}

// Chuỗi các tên KHÁC NHAU mà một cơn bão từng mang, theo thứ tự xuất hiện (dùng cho
// tên hiển thị gộp: "Kujira - Peilou"). Tên mặc định của track
// (defaultName) là tên ban đầu, trừ khi chính điểm đầu tiên đã ghi đè nó. Điểm đặt "-"
// chỉ ẩn nhãn nên không đưa vào chuỗi.
function getStormNameChain(track, key, defaultName) {
    const pts = [...(track?.pastPoints || []), ...(track?.futurePoints || [])];
    const out = [];
    const add = (v) => {
        const t = String(v || '').trim();
        if (t && t !== '-' && !out.some(x => x.toLowerCase() === t.toLowerCase())) out.push(t);
    };
    if (!(pts[0] && pts[0][key])) add(defaultName);
    for (const pt of pts) if (pt && pt[key]) add(pt[key]);
    return out;
}
function getStormNamesJoined(track) {
    const joined = getStormNameChain(track, 'nameOv', track?.name).join(' - ');
    if (joined) return joined;
    // Cả track bị ẩn tên bằng "-" (điểm đầu là "-" và không có tên nào sau đó) -> "Noname".
    const first = (track?.pastPoints?.[0]) || (track?.futurePoints?.[0]);
    return (first && String(first.nameOv || '').trim() === '-') ? 'Noname' : '';
}
