// Hộp thoại NẰM TRONG APP (thay confirm() / alert() của trình duyệt — không còn cửa sổ nào bật ra ngoài app).
//   AppDialog.confirm({ title, message, okText, cancelText, danger }) -> Promise<boolean>
//   AppDialog.choose({ title, message, choices: [{ value, label, danger, primary }], cancelText }) -> Promise<value|null>
//   AppDialog.alert({ title, message, details, okText })              -> Promise<void>
// Esc = Hủy, Enter = OK, bấm nền tối = Hủy. Nhiều hộp thoại gọi liền nhau sẽ xếp hàng (hiện lần lượt).
// Nếu thiếu DOM (chạy test thuần) thì confirm trả false, alert trả ngay.
(function (root) {
    'use strict';
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const isVi = () => (typeof appState === 'undefined') || !appState || appState.currentLang !== 'en';
    const T = {
        vi: { ok: 'OK', cancel: 'Hủy', confirm: 'Xác nhận', notice: 'Thông báo' },
        en: { ok: 'OK', cancel: 'Cancel', confirm: 'Confirm', notice: 'Notice' }
    };
    const tx = () => T[isVi() ? 'vi' : 'en'];

    function injectStyle() {
        if (typeof document === 'undefined' || !document.head || document.getElementById('app-dialog-style')) return;
        const s = document.createElement('style'); s.id = 'app-dialog-style';
        s.textContent = '.appdlg{z-index:400}.appdlg-box{max-width:380px;text-align:center}.appdlg-msg{margin:12px 0;font-size:13px;white-space:pre-wrap;word-break:break-word}' +
            '.appdlg-det{margin:0 0 12px;padding:6px 8px;max-height:30vh;overflow:auto;text-align:left;font:10px/1.5 ui-monospace,Consolas,monospace;border:1px solid var(--input-border);border-radius:5px;white-space:pre-wrap;opacity:.85}' +
            '.appdlg-btns{display:flex;gap:10px;justify-content:center}.appdlg-btns button{padding:6px 20px}.appdlg-btns .appdlg-danger{background:#dc2626}.appdlg-btns .appdlg-danger:hover{background:#b91c1c}';
        document.head.appendChild(s);
    }

    let chain = Promise.resolve();
    function open(o, withCancel) {
        if (typeof document === 'undefined' || !document.body) return Promise.resolve(o.choices ? null : (withCancel ? false : undefined));
        const run = () => new Promise(resolve => {
            injectStyle();
            const x = tx();
            const modal = document.createElement('div');
            modal.className = 'modal appdlg';
            modal.setAttribute('role', withCancel ? 'alertdialog' : 'dialog');
            modal.innerHTML = '<div class="modal-content appdlg-box"><h3>' + esc(o.title || (withCancel ? x.confirm : x.notice)) + '</h3>' +
                (o.message ? '<p class="appdlg-msg">' + esc(o.message) + '</p>' : '') +
                (o.details ? '<pre class="appdlg-det">' + esc(o.details) + '</pre>' : '') +
                '<div class="appdlg-btns">' + (withCancel ? '<button type="button" class="btn-secondary" data-act="cancel">' + esc(o.cancelText || x.cancel) + '</button>' : '') +
                (o.choices ? o.choices.map((c, i) => '<button type="button" class="btn-primary' + (c.danger ? ' appdlg-danger' : '') + '" data-act="choice" data-i="' + i + '">' + esc(c.label) + '</button>').join('') :
                    '<button type="button" class="btn-primary' + (o.danger ? ' appdlg-danger' : '') + '" data-act="ok">' + esc(o.okText || x.ok) + '</button>') + '</div></div>';
            document.body.appendChild(modal);
            modal.style.display = 'flex';
            let done = false;
            const finish = v => {
                if (done) return; done = true;
                window.removeEventListener('keydown', onKey, true);
                modal.remove();
                resolve(o.choices ? (v === false ? null : v) : (withCancel ? !!v : undefined));
            };
            const onKey = e => {
                if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
                else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); finish(o.choices ? o.choices[Math.max(0, o.choices.findIndex(c => c.primary))].value : true); }
            };
            window.addEventListener('keydown', onKey, true);
            let down = false;
            modal.addEventListener('mousedown', e => { down = (e.target === modal); });
            modal.addEventListener('click', e => {
                if (e.target === modal && down) finish(false);
                else if (e.target.dataset && e.target.dataset.act === 'choice') finish(o.choices[+e.target.dataset.i].value);
                else if (e.target.dataset && e.target.dataset.act) finish(e.target.dataset.act === 'ok');
                down = false;
            });
            const def = o.choices ? Math.max(0, o.choices.findIndex(c => c.primary)) : 0;
            const okBtn = modal.querySelector(o.choices ? '[data-i="' + def + '"]' : '[data-act="ok"]'); if (okBtn) okBtn.focus();
        });
        const p = chain.then(run, run);
        chain = p.catch(() => { });
        return p;
    }

    root.AppDialog = {
        confirm: o => open(typeof o === 'string' ? { message: o } : (o || {}), true),
        choose: o => open(o, true),
        alert: o => open(typeof o === 'string' ? { message: o } : (o || {}), false)
    };
})(typeof window !== 'undefined' ? window : globalThis);
