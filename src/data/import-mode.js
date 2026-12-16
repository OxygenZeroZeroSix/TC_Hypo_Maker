(function (root) {
    'use strict';
    const TEXT = {
        vi: { title: 'Nhập track', msg: n => `Log đang có ${n} track. Bạn muốn làm gì với chúng?`, add: 'Giữ và thêm', replace: 'Xóa rồi nhập' },
        en: { title: 'Import tracks', msg: n => `The Log already has ${n} track(s). What should happen to them?`, add: 'Keep and add', replace: 'Delete and import' }
    };
    function makePlan(replace) {
        let pending = replace;
        return {
            replace,
            pending: () => pending,
            apply() {
                if (!pending) return false;
                pending = false;
                if (typeof saveState === 'function') saveState();
                appState.tracksList = [];
                appState.activeTrackIndex = -1;
                appState.activeNodeRef = null; appState.hoverNodeRef = null;
                appState.draggedPoint = null; appState.activeForecastBranch = null;
                return true;
            }
        };
    }
    let held = null;
    function hold(plan) { held = plan; }
    function release() { held = null; }
    function pendingReplace() { return !!(held && held.pending()); }
    async function begin() {
        if (held) return held;
        const n = (appState.tracksList || []).length;
        if (!n || !root.AppDialog) return makePlan(false);
        const x = TEXT[appState.currentLang === 'en' ? 'en' : 'vi'];
        const v = await root.AppDialog.choose({ title: x.title, message: x.msg(n),
            choices: [{ value: 'replace', label: x.replace, danger: true }, { value: 'add', label: x.add, primary: true }] });
        return v ? makePlan(v === 'replace') : null;
    }
    root.TcmImportMode = { begin, hold, release, pendingReplace };
})(typeof window !== 'undefined' ? window : globalThis);
