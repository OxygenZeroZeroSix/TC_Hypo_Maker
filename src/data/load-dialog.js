// Nút Load: chọn file HOẶC dán text (giống bộ nhập Wikipedia). Cả hai đều đi qua TcmLoadFiles,
// nên tự nhận diện định dạng và hỏi "Giữ và thêm / Xóa rồi nhập" như nhau.
(function (root) {
    'use strict';
    const TEXT = {
        vi: { title: 'Tải track', file: 'Chọn file...', paste: 'Hoặc dán text vào đây (MTSAVE, JMA, JTWC/ATCF, HURDAT2, Wikipedia)...', read: 'Đọc text đã dán', cancel: 'Hủy' },
        en: { title: 'Load tracks', file: 'Choose file...', paste: 'Or paste text here (MTSAVE, JMA, JTWC/ATCF, HURDAT2, Wikipedia)...', read: 'Read pasted text', cancel: 'Cancel' }
    };
    let modal = null;
    function close() {
        if (!modal) return;
        modal.remove(); modal = null;
        root.removeEventListener('keydown', onKey, true);
    }
    // Chặn phím tắt của app khi hộp đang mở; không preventDefault để vẫn gõ / Ctrl+V được trong ô text.
    function onKey(e) {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); close(); }
    }
    function load(text) {
        if (!text.trim()) return;
        close();
        root.TcmLoadFiles([new File([text], 'paste.txt', { type: 'text/plain' })]).catch(err => {
            console.error(err);
            showNotification(translations[appState.currentLang].msgImportError + (err && err.message || err));
        });
    }
    function open() {
        const input = document.getElementById('txtFileInput');
        if (!root.TcmLoadFiles) return input.click();
        if (modal) return;
        const x = TEXT[appState.currentLang === 'en' ? 'en' : 'vi'];
        modal = document.createElement('div');
        modal.className = 'modal';
        modal.innerHTML = `<div class="modal-content" style="width:520px;max-width:92vw;display:flex;flex-direction:column;gap:8px">
            <h3>${x.title}</h3>
            <button type="button" class="btn-primary" data-act="file">${x.file}</button>
            <textarea spellcheck="false" placeholder="${x.paste}" style="width:100%;min-height:160px;resize:vertical;font-family:monospace;font-size:11px;white-space:pre;box-sizing:border-box"></textarea>
            <div style="display:flex;gap:8px;justify-content:flex-end">
                <button type="button" class="btn-secondary" data-act="cancel">${x.cancel}</button>
                <button type="button" class="btn-primary" data-act="read">${x.read}</button>
            </div></div>`;
        document.body.appendChild(modal);
        modal.style.display = 'flex';
        const area = modal.querySelector('textarea');
        modal.addEventListener('click', e => {
            const act = e.target.dataset && e.target.dataset.act;
            if (act === 'file') { close(); input.click(); }
            else if (act === 'read') load(area.value);
            else if (act === 'cancel') close();
        });
        // Dán xong là đọc luôn, như bộ nhập Wikipedia.
        area.addEventListener('paste', () => setTimeout(() => load(area.value), 0));
        root.addEventListener('keydown', onKey, true);
        area.focus();
    }
    root.TcmLoadDialog = { open, close };
})(window);
