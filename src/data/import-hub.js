// Import Hub — một nút "Import" duy nhất trên HUD; bấm vào mở menu chọn nguồn dữ liệu.
// Mỗi nguồn (IBTrACS, NaTyphoon, ...) tự đăng ký bằng:
//   ImportHub.register({ id, label, desc: { vi, en }, open: fn })
// Thêm nguồn mới = thêm 1 file parser + gọi register, không cần đụng tới HUD.
(function () {
    'use strict';
    const sources = [];
    const TEXT = {
        vi: { btn: 'Import', btnTitle: 'Nhập best track thật từ nhiều nguồn', title: 'Import dữ liệu bão', hint: 'Chọn nguồn dữ liệu:', close: 'Đóng' },
        en: { btn: 'Import', btnTitle: 'Import real best tracks from several sources', title: 'Import storm data', hint: 'Choose a data source:', close: 'Close' }
    };
    function lang() { return (typeof appState !== 'undefined' && appState.currentLang === 'vi') ? 'vi' : 'en'; }
    function t() { return TEXT[lang()]; }
    function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

    function injectStyles() {
        if (document.getElementById('import-hub-style')) return;
        const s = document.createElement('style'); s.id = 'import-hub-style';
        s.textContent = '.import-hub-content{width:min(420px,calc(100vw - 24px));max-width:420px}.import-hub-hint{font-size:11px;opacity:.7;margin:0 0 8px}.import-hub-list{display:flex;flex-direction:column;gap:6px}.import-hub-item{display:flex;flex-direction:column;align-items:flex-start;gap:2px;width:100%;padding:8px 10px;text-align:left;background:var(--input-bg);border:1px solid var(--input-border);border-radius:6px;color:var(--text-color);cursor:pointer}.import-hub-item:hover{border-color:var(--modal-title);background:rgba(56,189,248,.1)}.import-hub-item b{color:var(--modal-title);font-size:13px}.import-hub-item span{font-size:10px;opacity:.72}';
        document.head.appendChild(s);
    }

    function renderList() {
        const list = document.getElementById('importHubList');
        if (!list) return;
        const l = lang();
        list.innerHTML = sources.map(src =>
            `<button type="button" class="import-hub-item" data-src="${esc(src.id)}"><b>${esc(src.label)}</b><span>${esc((src.desc && (src.desc[l] || src.desc.en)) || '')}</span></button>`
        ).join('');
        list.querySelectorAll('.import-hub-item').forEach(b => {
            b.onclick = () => {
                const src = sources.find(x => x.id === b.dataset.src);
                closeModal();
                if (src && typeof src.open === 'function') src.open();
            };
        });
    }

    function applyText() {
        const tx = t();
        const btn = document.getElementById('btnImport');
        if (btn) { btn.textContent = tx.btn; btn.title = tx.btnTitle; }
        const title = document.getElementById('importHubTitle'); if (title) title.textContent = tx.title;
        const hint = document.getElementById('importHubHint'); if (hint) hint.textContent = tx.hint;
        const close = document.getElementById('importHubClose'); if (close) close.title = tx.close;
        renderList();
    }

    function ensureUI() {
        if (document.getElementById('importHubModal')) return;
        injectStyles();
        const hud = document.querySelector('.hud-actions');
        if (hud && !document.getElementById('btnImport')) {
            const btn = document.createElement('button');
            btn.id = 'btnImport'; btn.className = 'btn-info hud-action-btn';
            btn.addEventListener('click', openModal);
            hud.appendChild(btn);
        }
        const modal = document.createElement('div');
        modal.id = 'importHubModal'; modal.className = 'modal';
        modal.innerHTML = '<div class="modal-content import-hub-content"><button class="close-btn" id="importHubClose">&times;</button><h3 id="importHubTitle"></h3><p class="import-hub-hint" id="importHubHint"></p><div class="import-hub-list" id="importHubList"></div></div>';
        document.body.appendChild(modal);
        document.getElementById('importHubClose').onclick = closeModal;
        let downOnBackdrop = false;
        modal.addEventListener('mousedown', e => { downOnBackdrop = (e.target === modal); });
        modal.onclick = e => { if (e.target === modal && downOnBackdrop) closeModal(); downOnBackdrop = false; };
        applyText();
    }

    function openModal() {
        ensureUI(); applyText();
        // Chỉ có 1 nguồn thì khỏi hỏi, mở thẳng.
        document.getElementById('importHubModal').style.display = 'flex';
    }
    function closeModal() { const m = document.getElementById('importHubModal'); if (m) m.style.display = 'none'; }

    window.ImportHub = {
        register(src) {
            if (!src || !src.id) return;
            const i = sources.findIndex(x => x.id === src.id);
            if (i >= 0) sources[i] = src; else sources.push(src);
            applyText();
        },
        open: openModal,
        close: closeModal,
        refresh: applyText
    };
    ensureUI();
})();
