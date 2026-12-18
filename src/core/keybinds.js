(function () {
    const STORE_KEY = 'tcm.keybinds';
    const MOD_CODES = ['ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'OS', 'AltGraph'];

    const GENERAL = [
        { id: 'newTrack', vi: 'Track mới / bỏ chọn track', en: 'New track / deselect', def: ['Enter'] },
        { id: 'singleTrack', vi: 'Bật/tắt Track đơn', en: 'Toggle Single Track', def: ['KeyV'] },
        { id: 'deletePoint', vi: 'Xóa điểm đang chọn', en: 'Delete selected point', def: ['Delete'] },
        { id: 'undo', vi: 'Hoàn tác', en: 'Undo', def: ['Ctrl+KeyZ'] },
        { id: 'redo', vi: 'Làm lại', en: 'Redo', def: ['Ctrl+KeyY', 'Ctrl+Shift+KeyZ'] },
        { id: 'save', vi: 'Lưu file', en: 'Save file', def: ['Ctrl+KeyS'] },
        { id: 'open', vi: 'Mở file', en: 'Open file', def: ['Ctrl+KeyO'] },
        { id: 'zoomIn', vi: 'Phóng to', en: 'Zoom in', def: ['Equal', 'Shift+Equal', 'NumpadAdd'] },
        { id: 'zoomOut', vi: 'Thu nhỏ', en: 'Zoom out', def: ['Minus', 'NumpadSubtract'] }
    ];

    const TOOLS = [
        { id: 'tool:modifyPoint', btn: 'btnModifyPoint', vi: 'Sửa điểm (áp Cấp/Trạng thái cho điểm đang chọn)', en: 'Modify track point' },
        { id: 'tool:deleteMode', btn: 'btnDeleteMode', vi: 'Bật/tắt chế độ xóa điểm', en: 'Toggle Delete Points mode' },
        { id: 'tool:modeToggle', mode: true, vi: 'Đổi Normal ↔ Forecast', en: 'Switch Normal ↔ Forecast' },
        { id: 'tool:savePng', btn: 'btnSavePng', vi: 'Lưu ảnh PNG', en: 'Save PNG' },
        { id: 'tool:settings', btn: 'btnSettings', vi: 'Mở Cài đặt', en: 'Open Settings' },
        { id: 'tool:help', btn: 'btnHelp', vi: 'Mở Hướng dẫn', en: 'Open Help' },
        { id: 'tool:log', btn: 'btnLog', vi: 'Mở Nhật ký bão', en: 'Open Storm Log' },
        { id: 'tool:coords', btn: 'btnCoordsToggle', vi: 'Ẩn/hiện bảng tọa độ', en: 'Toggle Coords panel' }
    ];

    const STATUS = [
        { id: 'status:TROPICAL', vi: 'Nhiệt đới ●', en: 'Tropical ●', def: ['KeyT'] },
        { id: 'status:SUBTROPICAL', vi: 'Cận nhiệt ■', en: 'Subtropical ■', def: ['KeyZ'] },
        { id: 'status:EXTRATROPICAL', vi: 'Ngoại nhiệt đới ▲', en: 'Extratropical ▲', def: ['KeyX'] }
    ];

    const BASE_INT = {
        UNK: { name: 'Unknown', def: ['KeyU'] },
        TD: { name: 'TD', def: ['KeyD'] },
        TS: { name: 'TS', def: ['KeyS'] },
        CAT1: { name: 'Cat 1', def: ['Digit1', 'Numpad1'] },
        CAT2: { name: 'Cat 2', def: ['Digit2', 'Numpad2'] },
        CAT3: { name: 'Cat 3', def: ['Digit3', 'Numpad3'] },
        CAT4: { name: 'Cat 4', def: ['Digit4', 'Numpad4'] },
        CAT5: { name: 'Cat 5', def: ['Digit5', 'Numpad5'] }
    };

    let overrides = {};
    try {
        const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
        if (raw && typeof raw === 'object') {
            for (const k of Object.keys(raw)) if (Array.isArray(raw[k])) overrides[k] = raw[k].filter(c => typeof c === 'string' && c);
        }
    } catch (e) { overrides = {}; }

    const listeners = [];
    let layoutMap = null;

    function persist() {
        try { localStorage.setItem(STORE_KEY, JSON.stringify(overrides)); } catch (e) {}
    }
    function emit() { listeners.forEach(fn => { try { fn(); } catch (e) {} }); }

    function isCustomKey(key) {
        return typeof AppConfig !== 'undefined' && AppConfig.isCustomKey && AppConfig.isCustomKey(key);
    }

    function actions() {
        const out = [];
        GENERAL.forEach(a => out.push({ id: a.id, group: 'general', vi: a.vi, en: a.en, def: a.def.slice() }));
        TOOLS.forEach(a => out.push({ id: a.id, group: 'tools', vi: a.vi, en: a.en, def: [] }));
        STATUS.forEach(a => out.push({ id: a.id, group: 'status', vi: a.vi, en: a.en, def: a.def.slice() }));
        let order = Object.keys(BASE_INT);
        if (typeof AppConfig !== 'undefined' && AppConfig.getIntensityOrder) order = AppConfig.getIntensityOrder();
        for (const key of order) {
            if (BASE_INT[key]) {
                out.push({ id: 'int:' + key, group: 'intensity', key, vi: BASE_INT[key].name, en: BASE_INT[key].name, def: BASE_INT[key].def.slice() });
            } else if (isCustomKey(key)) {
                const name = AppConfig.customName ? AppConfig.customName(key) : key;
                out.push({ id: 'int:' + key, group: 'intensity', key, custom: true, vi: name, en: name, def: [] });
            }
        }
        return out;
    }

    function find(id) { return actions().find(a => a.id === id) || null; }

    function get(id) {
        if (Object.prototype.hasOwnProperty.call(overrides, id)) return overrides[id].slice();
        const a = find(id);
        return a ? a.def.slice() : [];
    }

    function isDefault(id) {
        const a = find(id);
        if (!a) return true;
        if (!Object.prototype.hasOwnProperty.call(overrides, id)) return true;
        const cur = overrides[id], def = a.def;
        return cur.length === def.length && cur.every((c, i) => c === def[i]);
    }

    function set(id, list) {
        const seen = new Set();
        const clean = (list || []).filter(c => c && !seen.has(c) && seen.add(c));
        overrides[id] = clean;
        const a = find(id);
        if (a && a.def.length === clean.length && a.def.every((c, i) => c === clean[i])) delete overrides[id];
        persist();
        emit();
    }

    function reset(id) {
        delete overrides[id];
        persist();
        emit();
    }

    function resetAll() {
        overrides = {};
        persist();
        emit();
    }

    function comboFromEvent(e) {
        let s = '';
        if (e.ctrlKey || e.metaKey) s += 'Ctrl+';
        if (e.altKey) s += 'Alt+';
        if (e.shiftKey) s += 'Shift+';
        return s + (e.code || e.key);
    }

    function isModifierEvent(e) {
        return MOD_CODES.includes(e.code) || ['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'OS'].includes(e.key);
    }

    function match(e) {
        if (!e || isModifierEvent(e)) return null;
        const combo = comboFromEvent(e);
        for (const a of actions()) {
            if (get(a.id).includes(combo)) return a.id;
        }
        return null;
    }

    function findConflict(combo, exceptId) {
        for (const a of actions()) {
            if (a.id !== exceptId && get(a.id).includes(combo)) return a;
        }
        return null;
    }

    function codeLabel(code) {
        if (layoutMap && layoutMap.get && /^(Key[A-Z]|Digit\d|Minus|Equal|Bracket|Semicolon|Quote|Backquote|Comma|Period|Slash|Backslash)/.test(code)) {
            const v = layoutMap.get(code);
            if (v) return v.length === 1 ? v.toUpperCase() : v;
        }
        let m;
        if ((m = /^Key([A-Z])$/.exec(code))) return m[1];
        if ((m = /^Digit(\d)$/.exec(code))) return m[1];
        if ((m = /^Numpad(\d)$/.exec(code))) return 'Num ' + m[1];
        const map = {
            NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .', NumpadEnter: 'Num Enter',
            Equal: '=', Minus: '-', Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']',
            Semicolon: ';', Quote: "'", Backquote: '`', Space: 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
            PageUp: 'PageUp', PageDown: 'PageDown', Backspace: 'Backspace', Delete: 'Delete', Enter: 'Enter', Tab: 'Tab', Insert: 'Insert', Home: 'Home', End: 'End'
        };
        return map[code] || code;
    }

    function label(combo) {
        const parts = String(combo).split('+');
        if (parts[parts.length - 1] === '' && parts.length > 1) { parts.pop(); parts[parts.length - 1] += '+'; }
        const code = parts.pop();
        return parts.concat(codeLabel(code)).join('+');
    }

    function shortLabel(id) {
        const list = get(id);
        return list.length ? label(list[0]) : '';
    }

    function toolTarget(id) { return TOOLS.find(t => t.id === id) || null; }

    function onChange(fn) { listeners.push(fn); }

    const api = {
        capturing: false,
        actions, find, get, set, reset, resetAll, isDefault, match, findConflict,
        comboFromEvent, isModifierEvent, label, shortLabel, onChange, toolTarget
    };
    window.Keybinds = api;

    if (navigator.keyboard && typeof navigator.keyboard.getLayoutMap === 'function') {
        navigator.keyboard.getLayoutMap().then(m => { layoutMap = m; emit(); }).catch(() => {});
    }
})();
