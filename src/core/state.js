const EXTRA_NAME_MIN_INTS = ['', 'TD', 'TS', 'CAT1', 'CAT2', 'CAT3', 'CAT4', 'CAT5'];
const EXTRA_NAME_REGIONS = ['PAR', 'NCHMF', 'NA', 'EP', 'CP', 'WP', 'NI', 'SI', 'SP'];
const EXTRA_NAME_FONTS = { 'Anton': 400, 'Bangers': 400, 'Barlow Condensed': 900, 'Big Shoulders Display': 900, 'Black Ops One': 400, 'Bungee': 400,
    'Chakra Petch': 700, 'Oswald': 700, 'Saira Extra Condensed': 900, 'Be Vietnam Pro': 900, 'Bebas Neue': 400, 'Archivo Black': 400 };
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
        regions: (Array.isArray(f.regions) ? f.regions : (f.region ? [f.region] : [])).filter((r, i, a) => EXTRA_NAME_REGIONS.includes(r) && a.indexOf(r) === i),
        font: Object.prototype.hasOwnProperty.call(EXTRA_NAME_FONTS, f.font) ? f.font : '',
        strokeColor: /^#[0-9a-fA-F]{6}$/.test(f.strokeColor || '') ? f.strokeColor : '#000000',
        strokePct: Number.isFinite(kp) ? Math.max(0, Math.min(400, kp)) : 100,
        cards: f.cards === true,
        on: f.on !== false
    };
}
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
    tracksList: [],
    activeTrackIndex: -1,
    activeNodeRef: null,
    hoverNodeRef: null,
    draggedPoint: null,
    activeForecastBranch: null,
    stormNameBank: [],
    currentLang: 'en',
    isSingleTrackMode: false,
    isSmoothTrackInEditMode: false,
    isShowNodes: true,

    cameraOffset: { x: 0, y: 0 },
    cameraZoom: 1,
    coneActiveOpacity: 0.45,
    coneInactiveOpacity: 0.30,
    coneWidthMultiplier: (() => {
        const v = parseFloat(localStorage.getItem('coneWidthMultiplier'));
        return Number.isFinite(v) && v > 0 ? v : 1.0;
    })(),
    coneOutlineEnabled: (() => { return localStorage.getItem('coneOutlineEnabled') !== 'off'; })(),
    windOutlineEnabled: (() => { return localStorage.getItem('windOutlineEnabled') !== 'off'; })(),
    coneNodeWidthEnabled: (() => { return localStorage.getItem('coneNodeWidthEnabled') === 'on'; })(),
    coneNodeWidthGrowth: (() => {
        const v = parseFloat(localStorage.getItem('coneNodeWidthGrowth'));
        return Number.isFinite(v) && v >= 0 ? v : 1.5;
    })(),
    currentTheme: 'dark',
    windDisplayMode: 'none',
    windFieldOpacity: (() => { const v = parseFloat(localStorage.getItem('windFieldOpacity')); return Number.isFinite(v) && v >= 0 && v <= 1 ? v : 0.22; })(),
    windFieldLevels: (() => { try { const o = JSON.parse(localStorage.getItem('windFieldLevels') || 'null'); return (o && typeof o === 'object') ? o : { L: true, TS: true, R50: true, C1: true, C2: true, C3: true, C4: true, C5: true }; } catch (e) { return { L: true, TS: true, R50: true, C1: true, C2: true, C3: true, C4: true, C5: true }; } })(),
    smoothZoom: (() => { const v = localStorage.getItem('smoothZoom'); return v === 'on'; })(),
    iconSet: (() => {
        const m = localStorage.getItem('iconSet');
        return (m === 'classic' || m === 'ring' || m === 'neo') ? m : 'classic';
    })(),
    trackLineStyle: 'solid',
    colorType: (() => { const v = localStorage.getItem('colorType'); return (v === 'old' || v === 'superold') ? v : 'new'; })(),
    nodeScale: (() => { const n = parseFloat(localStorage.getItem('nodeScale')); return Number.isFinite(n) ? Math.max(0.05, Math.min(20, n)) : 3.5; })(),
    polyWidth: (() => { const n = parseFloat(localStorage.getItem('polyWidth')); return Number.isFinite(n) ? Math.max(0.05, Math.min(15, n)) : 1.5; })(),
    trackColorLerp: false,
    extraNameFields: (() => { try { const a = JSON.parse(localStorage.getItem('extraNameFields') || '[]'); return Array.isArray(a) ? a.filter(x => x && typeof x === 'object').map(normalizeExtraNameField) : []; } catch (e) { return []; } })(),
    windDisplayUnit: (() => { const v = localStorage.getItem('windDisplayUnit'); return v === 'mph' || v === 'kt' ? v : 'kph'; })(),
    pressureDisplayUnit: (() => { const v = localStorage.getItem('pressureDisplayUnit'); return v === 'mb' ? 'mb' : 'hPa'; })(),

    hoursPerTrackSegment: (() => {
        const saved = Number(localStorage.getItem('hoursPerTrackSegment'));
        return Number.isFinite(saved) && saved > 0 ? saved : 6.0;
    })(),

    undoStack: [],
    redoStack: [],
};

const MAX_HISTORY = 50;

function getValidTrackStartTimeMs(track, fallbackMs = Date.now()) {
    const raw = track && track.startTime;
    if (!raw) return fallbackMs;

    const time = typeof raw === 'string' ? new Date(raw).getTime() : NaN;
    return Number.isFinite(time) ? time : fallbackMs;
}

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

function resolveStormNameFields(pts, idx) {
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


window.tcmL = function (vi, en) {
    return (typeof appState !== 'undefined' && appState && appState.currentLang === 'vi') ? vi : en;
};
