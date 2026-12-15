// Save PNG: xuất khung nhìn hiện tại của canvas thành ảnh PNG ở độ phân giải người dùng chọn.
// Cách làm: tạm đổi kích thước backing store của canvas + dpr toàn cục, vẽ lại đồng bộ bằng
// drawSceneBody(), chụp bằng toBlob (ảnh được chụp ngay lập tức), rồi khôi phục như cũ.
(function () {
    const L = (vi, en) => (typeof mergeL === 'function' ? mergeL(vi, en) : en);
    const IS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const MAX_SIDE = 16384;
    const MAX_AREA = IS_IOS ? 16000000 : 120000000;

    const PRESETS = [
        { id: 'x1', k: 1 }, { id: 'x2', k: 2 }, { id: 'x3', k: 3 }, { id: 'x4', k: 4 },
        { id: 'hd', w: 1920, h: 1080 }, { id: 'qhd', w: 2560, h: 1440 },
        { id: '4k', w: 3840, h: 2160 }, { id: '8k', w: 7680, h: 4320 },
        { id: 'custom' }
    ];

    let modal = null;
    let cleanBg = null;   // bản đồ nền "sạch" (người dùng chọn tay) dùng riêng cho xuất ảnh

    // Mở app bằng file:// thì <img src="src/map.jpg"> bị coi là khác nguồn -> canvas bị "tainted",
    // trình duyệt cấm toBlob. Ảnh nạp từ file người dùng chọn thì không bị.
    function bgIsTainted() {
        if (typeof isBgLoaded === 'undefined' || !isBgLoaded || cleanBg) return false;
        try {
            const c = document.createElement('canvas'); c.width = c.height = 1;
            const x = c.getContext('2d'); x.drawImage(bgImage, 0, 0, 1, 1); x.getImageData(0, 0, 1, 1);
            return false;
        } catch (e) { return true; }
    }

    function viewSize() {
        return { w: canvas.clientWidth || canvas.width / dpr, h: canvas.clientHeight || canvas.height / dpr };
    }

    // Tính kích thước ảnh đầu ra theo lựa chọn; tự thu nhỏ nếu vượt giới hạn canvas của trình duyệt.
    function computeSize(presetId, customW, customH) {
        const v = viewSize();
        const p = PRESETS.find(x => x.id === presetId) || PRESETS[0];
        let w, h;
        if (p.k) { w = v.w * p.k; h = v.h * p.k; }
        else if (p.id === 'custom') { w = customW; h = customH; }
        else { w = p.w; h = p.h; }
        w = Math.max(16, Math.round(w || 0)); h = Math.max(16, Math.round(h || 0));
        let clamped = false;
        const f = Math.min(1, MAX_SIDE / w, MAX_SIDE / h, Math.sqrt(MAX_AREA / (w * h)));
        if (f < 1) { w = Math.max(16, Math.floor(w * f)); h = Math.max(16, Math.floor(h * f)); clamped = true; }
        return { w, h, clamped };
    }

    function renderToBlob(W, H, noMap) {
        const v = viewSize();
        const s = W / v.w;                  // pixel ảnh / pixel CSS
        const vh = H / s;                   // chiều cao khung nhìn (CSS px) tương ứng
        const saved = {
            cw: canvas.width, ch: canvas.height, sw: canvas.style.width, sh: canvas.style.height,
            dpr, ox: appState.cameraOffset.x, oy: appState.cameraOffset.y
        };
        let blobPromise;
        const savedBg = bgImage, savedHasBg = isBgLoaded;
        try {
            if (noMap) isBgLoaded = false;
            else if (cleanBg) bgImage = cleanBg;
            canvas.style.width = v.w + 'px';
            canvas.style.height = vh + 'px';
            canvas.width = W; canvas.height = H;
            dpr = s;
            appState.cameraOffset.y = saved.oy + (vh - v.h) / 2;   // giữ nguyên tâm khung nhìn
            window.__tcExporting = true;
            drawSceneBody();
            blobPromise = new Promise((res) => canvas.toBlob(res, 'image/png'));  // chụp đồng bộ
        } finally {
            window.__tcExporting = false;
            bgImage = savedBg; isBgLoaded = savedHasBg;
            canvas.style.width = saved.sw; canvas.style.height = saved.sh;
            canvas.width = saved.cw; canvas.height = saved.ch;
            dpr = saved.dpr;
            appState.cameraOffset.x = saved.ox; appState.cameraOffset.y = saved.oy;
            try { drawSceneBody(); } catch (e) { /* khung kế tiếp sẽ vẽ lại */ }
            requestRedraw();
        }
        return blobPromise;
    }

    function download(blob, W, H) {
        const d = new Date(), p = (n) => String(n).padStart(2, '0');
        const name = `tc-maker_${W}x${H}_${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}.png`;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }

    function presetLabel(p) {
        const v = viewSize();
        if (p.k) return L(`Khung hiện tại ×${p.k}`, `Current view ×${p.k}`) + ` (${Math.round(v.w * p.k)}×${Math.round(v.h * p.k)})`;
        if (p.id === 'custom') return L('Tuỳ chỉnh…', 'Custom…');
        const n = { hd: 'Full HD', qhd: '2K', '4k': '4K', '8k': '8K' }[p.id];
        return `${n} (${p.w}×${p.h})`;
    }

    function buildModal() {
        modal = document.createElement('div');
        modal.id = 'pngModal'; modal.className = 'modal';
        modal.innerHTML = `
          <div class="modal-content png-modal-content">
            <button class="close-btn" id="pngClose" type="button">&times;</button>
            <h3 id="pngTitle"></h3>
            <div class="setting-group"><label id="pngLblRes"></label><select id="pngRes"></select></div>
            <div class="setting-group png-custom" id="pngCustomRow" style="display:none;">
              <input id="pngW" type="number" min="16" max="16384" step="1"> <span>×</span>
              <input id="pngH" type="number" min="16" max="16384" step="1">
            </div>
            <div id="pngInfo" class="png-info"></div>
            <div id="pngTaint" class="png-taint" style="display:none;">
              <div id="pngTaintMsg"></div>
              <button id="pngPickMap" type="button" class="btn-info"></button>
              <label class="png-nomap"><input type="checkbox" id="pngNoMap"> <span id="pngNoMapLbl"></span></label>
              <input type="file" id="pngMapInput" accept="image/*" style="display:none;">
            </div>
            <div class="png-actions">
              <button id="pngCancel" type="button" class="btn-secondary"></button>
              <button id="pngSave" type="button" class="btn-primary"></button>
            </div>
          </div>`;
        document.body.appendChild(modal);
        const $ = (id) => modal.querySelector('#' + id);
        $('pngClose').onclick = $('pngCancel').onclick = () => { modal.style.display = 'none'; };
        modal.addEventListener('mousedown', (e) => { if (e.target === modal) modal.style.display = 'none'; });
        $('pngRes').onchange = refreshInfo;
        $('pngW').oninput = $('pngH').oninput = refreshInfo;
        $('pngSave').onclick = doSave;
        $('pngPickMap').onclick = () => $('pngMapInput').click();
        $('pngMapInput').onchange = async (e) => {
            const f = e.target.files[0]; e.target.value = '';
            if (!f) return;
            try {
                const bmp = await createImageBitmap(f);
                if (bmp.width !== bgImage.width || bmp.height !== bgImage.height) {
                    const m = L(`Ảnh này (${bmp.width}×${bmp.height}) khác kích thước bản đồ đang dùng (${bgImage.width}×${bgImage.height}). Hãy chọn đúng file map.jpg của app.`,
                                `This image (${bmp.width}×${bmp.height}) differs from the current map (${bgImage.width}×${bgImage.height}). Pick the app's own map.jpg.`);
                    if (typeof showNotification === 'function') showNotification(m); else alert(m);
                    return;
                }
                cleanBg = bmp; refreshInfo();
            } catch (err) { console.error(err); }
        };
    }

    function refreshInfo() {
        const $ = (id) => modal.querySelector('#' + id);
        const id = $('pngRes').value;
        const tainted = bgIsTainted();
        $('pngTaint').style.display = tainted ? 'block' : 'none';
        if (tainted) {
            $('pngTaintMsg').textContent = L('Trình duyệt chặn xuất ảnh vì bản đồ nền được nạp trực tiếp từ file trên máy (file://). Chọn lại file bản đồ (src/map.jpg) một lần để xuất kèm nền, hoặc lưu không có nền bản đồ. (Chạy app bằng local server như "npm start" thì không bị.)',
                                             'The browser blocks export because the background map was loaded straight from a local file (file://). Pick the map file (src/map.jpg) once to export with the map, or save without the map. (Running via a local server like "npm start" avoids this.)');
            $('pngPickMap').textContent = L('Chọn file bản đồ…', 'Choose map file…');
            $('pngNoMapLbl').textContent = L('Lưu không có nền bản đồ', 'Save without map');
        }
        $('pngCustomRow').style.display = id === 'custom' ? 'flex' : 'none';
        const { w, h, clamped } = computeSize(id, +$('pngW').value, +$('pngH').value);
        $('pngInfo').textContent = L('Kích thước ảnh: ', 'Output size: ') + `${w}×${h} px (${(w * h / 1e6).toFixed(1)} MP)` +
            (clamped ? L(' — đã tự thu nhỏ do vượt giới hạn của trình duyệt', ' — reduced to fit browser limits') : '');
    }

    async function doSave() {
        const $ = (id) => modal.querySelector('#' + id);
        const { w, h } = computeSize($('pngRes').value, +$('pngW').value, +$('pngH').value);
        const btn = $('pngSave');
        const noMap = bgIsTainted() && $('pngNoMap').checked;
        if (bgIsTainted() && !noMap) {
            const m = L('Hãy chọn file bản đồ hoặc tick "Lưu không có nền bản đồ" trước khi lưu.', 'Choose the map file or tick "Save without map" first.');
            if (typeof showNotification === 'function') showNotification(m); else alert(m);
            return;
        }
        btn.disabled = true;
        try {
            const blob = await renderToBlob(w, h, noMap);
            if (!blob) throw new Error('toBlob returned null');
            download(blob, w, h);
            modal.style.display = 'none';
        } catch (err) {
            console.error('Save PNG lỗi:', err);
            const why = err && err.name === 'SecurityError' ? L(' (canvas bị chặn xuất do bản đồ nạp từ file://)', ' (canvas export blocked: map loaded from file://)') : ' (' + (err && err.message || err) + ')';
            const msg = L('Không thể tạo ảnh', 'Could not create the image') + why;
            if (typeof showNotification === 'function') showNotification(msg); else alert(msg);
        } finally { btn.disabled = false; }
    }

    function openDialog() {
        if (!modal) buildModal();
        const $ = (id) => modal.querySelector('#' + id);
        $('pngTitle').textContent = L('Lưu ảnh PNG', 'Save PNG');
        $('pngLblRes').textContent = L('Độ phân giải', 'Resolution');
        $('pngCancel').textContent = L('Huỷ', 'Cancel');
        $('pngSave').textContent = L('Lưu PNG', 'Save PNG');
        const prev = $('pngRes').value || 'x2';
        $('pngRes').innerHTML = PRESETS.map(p => `<option value="${p.id}">${presetLabel(p)}</option>`).join('');
        $('pngRes').value = PRESETS.some(p => p.id === prev) ? prev : 'x2';
        const v = viewSize();
        if (!$('pngW').value) { $('pngW').value = Math.round(v.w * 2); $('pngH').value = Math.round(v.h * 2); }
        refreshInfo();
        modal.style.display = 'flex';
    }

    const btn = document.getElementById('btnSavePng');
    if (btn) {
        btn.title = L('Lưu khung nhìn hiện tại thành ảnh PNG', 'Save the current view as a PNG image');
        btn.addEventListener('click', openDialog);
    }
    window.openSavePngDialog = openDialog;
})();
