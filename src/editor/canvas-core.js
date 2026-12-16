const canvas = document.getElementById('vetCanvas');

let ctx = canvas.getContext('2d', { alpha: false });

let dpr = window.devicePixelRatio || 1;

const helpModal = document.getElementById('helpModal');
const logModal = document.getElementById('logModal');
const settingsModal = document.getElementById('settingsModal');
const notificationModal = document.getElementById('notificationModal');
const readmeModal = document.getElementById('readmeModal');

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

let bgImage = { width: 0, height: 0 };
let bgBitmap = null;
let isBgLoaded = false;

let midResCanvas = document.createElement('canvas');
let lowResCanvas = document.createElement('canvas');

const MIN_ZOOM = 0.075;

const TRACK_SPLINE_SAMPLES_PER_SEGMENT = 50;

const CONE_SAMPLE_STRIDE = 6;

const ZOOM_STRIDE_HYSTERESIS_MARGIN = 0.15;

function pickStrideBandWithHysteresis(stateRef, zoom, thresholds, strides) {
    const z = Number.isFinite(zoom) ? zoom : 1;
    let idx = stateRef.band || 0;
    while (idx > 0 && z > thresholds[idx - 1] * (1 + ZOOM_STRIDE_HYSTERESIS_MARGIN)) idx--;
    while (idx < thresholds.length && z < thresholds[idx] * (1 - ZOOM_STRIDE_HYSTERESIS_MARGIN)) idx++;
    stateRef.band = idx;
    return strides[idx];
}

const ZOOM_STRIDE_THRESHOLDS = [1, 0.5, 0.25, 0.1];
const CONE_STRIDE_BY_BAND = [CONE_SAMPLE_STRIDE, 10, 16, 26, 40];
let _coneStrideState = { band: 0 };

function getConeSampleStride() {
    return pickStrideBandWithHysteresis(_coneStrideState, appState.cameraZoom, ZOOM_STRIDE_THRESHOLDS, CONE_STRIDE_BY_BAND);
}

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
    const stride = getPolylineSampleStride();
    if (!pts || pts.length <= 2 || stride <= 1) return pts;
    const out = [];
    for (let i = 0; i < pts.length; i++) {
        if (isSegmentSampleKept(pts[i], i, stride)) out.push(pts[i]);
    }
    const last = pts[pts.length - 1];
    if (out[out.length - 1] !== last) out.push(last);
    return out;
}

const POLYLINE_SAMPLE_STRIDE = 4;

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
    for (let i = 0; i < pts.length; i++) {
        const isStrideKeep = isSegmentSampleKept(pts[i], i, stride);
        const isIntensityBoundary = i > 0 && pts[i].intensity !== pts[i - 1].intensity;
        if (isStrideKeep || isIntensityBoundary) out.push(pts[i]);
    }
    const last = pts[pts.length - 1];
    if (out[out.length - 1] !== last) out.push(last);
    return out;
}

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
                     segIndexA: 0,
                     segT: t,
                     bI1: points[0].intensity, bW1: points[0].windKt, bI2: points[1].intensity, bW2: points[1].windKt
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
                intensity: t < 0.5 ? p1.intensity : p2.intensity,
                windKt: t < 0.5 ? p1.windKt : p2.windKt,
                        segIndexA: i,
                        segT: t,
                        bI1: p1.intensity, bW1: p1.windKt, bI2: p2.intensity, bW2: p2.windKt
            });
        }
    }
    return smooth;
}

const KPH_PER_KT = 1.852;

        const intensityLabelBitmapCache = new Map();

        const nameLabelBitmapCache = new Map();

        const NAME_FONT_WEIGHT = 600;
        const NAME_FONT_PX = 69;
        if (typeof document !== 'undefined' && document.fonts && document.fonts.load) {
            document.fonts.load(`${NAME_FONT_WEIGHT} ${NAME_FONT_PX}px "Oxanium"`).then(() => {
                nameLabelBitmapCache.clear();
                intensityLabelBitmapCache.clear();
            }).catch(() => {});
        }

let _outlineCanvas = null, _outlineCtx = null;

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
    const padDev = Math.ceil(2 * widthPx * dpr) + 2;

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
        if (x1 <= x0 || y1 <= y0) return;
        rx = x0; ry = y0; rw = x1 - x0; rh = y1 - y0;
    }

    if (!_outlineCanvas) {
        _outlineCanvas = document.createElement('canvas');
        _outlineCtx = _outlineCanvas.getContext('2d');
    }
    if (_outlineCanvas.width !== ctx.canvas.width || _outlineCanvas.height !== ctx.canvas.height) {
        _outlineCanvas.width = ctx.canvas.width;
        _outlineCanvas.height = ctx.canvas.height;
    }
    const oc = _outlineCtx;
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
    oc.restore();

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha *= Math.min(1, alpha);
    ctx.drawImage(_outlineCanvas, rx, ry, rw, rh, rx, ry, rw, rh);
    ctx.restore();
}

function drawConeOutline(path, fillOpacity) {
    if (!appState.coneOutlineEnabled) return;
    strokeOuterOutline(path, '#ffffff', 1, 1.5);
}
