// Hỏi cách nhập track khi Log đang có bão: thêm vào (giữ track cũ) hay xóa hết rồi nhập.
//   const plan = await TcmImportMode.begin();   // null = người dùng Hủy
//   plan.apply();  // gọi ngay TRƯỚC khi thêm mỗi track. Chế độ "xóa" chỉ xóa 1 lần, ở track đầu tiên
//                  // thật sự được thêm (tải lỗi / bị lọc hết / bấm Dừng sớm thì track cũ còn nguyên).
//                  // Trả true đúng lần vừa xóa.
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
                if (typeof saveState === 'function') saveState(); // để Undo lấy lại được track cũ
                appState.tracksList = [];
                appState.activeTrackIndex = -1;
                appState.activeNodeRef = null; appState.hoverNodeRef = null;
                appState.draggedPoint = null; appState.activeForecastBranch = null;
                return true;
            }
        };
    }
    // Nhiều file trong 1 lần Load: chỉ hỏi 1 lần, mọi bộ nhập dùng chung plan đang giữ.
    let held = null;
    function hold(plan) { held = plan; }
    function release() { held = null; }
    // true = đang chọn "xóa" nhưng chưa xóa -> track cũ không được tính là "đã nhập".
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
