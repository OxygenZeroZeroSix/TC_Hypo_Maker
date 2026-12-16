function getHoursPerTrackSegment() {
    const v = appState.hoursPerTrackSegment;
    return Number.isFinite(v) && v > 0 ? v : 6.0;
}

function formatWind(windKt) {
    const v = Number(windKt);
    if (!Number.isFinite(v) || v === 0) return 'X';
    const unit = appState.windDisplayUnit === 'mph' ? 'mph' : (appState.windDisplayUnit === 'kph' ? 'kph' : 'kt');
    if (unit === 'mph') return `${Math.round(v * 1.15077945)} mph`;
    if (unit === 'kph') return `${Math.round(v * 1.852)} kph`;
    return `${Math.round(v)} kt`;
}

function formatPressure(pressureHpa) {
    const v = Number(pressureHpa);
    if (!Number.isFinite(v) || v === 0) return 'X';
    const unit = appState.pressureDisplayUnit === 'mb' ? 'mb' : 'hPa';
    return `${Math.round(v)} ${unit}`;
}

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
    const first = (track?.pastPoints?.[0]) || (track?.futurePoints?.[0]);
    return (first && String(first.nameOv || '').trim() === '-') ? 'Noname' : '';
}
