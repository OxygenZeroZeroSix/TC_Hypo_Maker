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
    let cleanBg = null;

    let taintCache = null;
    function bgIsTainted() {
        if (typeof isBgLoaded === 'undefined' || !isBgLoaded || cleanBg || !bgBitmap) return false;
        if (taintCache && taintCache.bmp === bgBitmap) return taintCache.v;
        let v = false;
        try {
            const c = document.createElement('canvas'); c.width = c.height = 1;
            const x = c.getContext('2d'); x.drawImage(bgBitmap, 0, 0, 1, 1, 0, 0, 1, 1); x.getImageData(0, 0, 1, 1);
        } catch (e) { v = true; }
        taintCache = { bmp: bgBitmap, v };
        return v;
    }

    function viewSize() {
        return { w: canvas.clientWidth || canvas.width / dpr, h: canvas.clientHeight || canvas.height / dpr };
    }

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


    const STAMP_KEY = 'pngTimeStamp';
    const STAMP_DEF = { hour: false, day: false, month: false, year: false, ref: 'sel', pos: 'tl', size: 'm' };
    function stampCfg() {
        try { return Object.assign({}, STAMP_DEF, JSON.parse(localStorage.getItem(STAMP_KEY) || '{}')); }
        catch (e) { return Object.assign({}, STAMP_DEF); }
    }
    function saveStampCfg(c) { try { localStorage.setItem(STAMP_KEY, JSON.stringify(c)); } catch (e) { } }

    // Thời gian (ms) của node theo mốc đã chọn, suy ra từ giờ node đầu tiên + số bước.
    function stampRefTimeMs(ref) {
        const track = appState.tracksList && appState.tracksList[appState.activeTrackIndex];
        if (!track || typeof getTrackPointTimesMs !== 'function') return null;
        const pts = [...(track.pastPoints || []), ...(track.futurePoints || [])];
        if (!pts.length) return null;
        const times = getTrackPointTimesMs(track);
        const segMs = (appState.hoursPerTrackSegment || 6) * 3600000;
        const timeOfMain = (pt) => { const i = pts.indexOf(pt); return i >= 0 ? times[i] : null; };
        const originPt = (typeof getConeOriginPoint === 'function') ? getConeOriginPoint(track) : null;
        const originMs = originPt ? timeOfMain(originPt) : null;

        const selected = () => {
            const node = appState.activeNodeRef || appState.hoverNodeRef;
            if (!node) return null;
            const t = timeOfMain(node);
            if (t !== null) return t;
            if (Number.isFinite(node.timeMs)) return node.timeMs;
            if (Array.isArray(track.futureBranches) && originMs !== null) {
                for (const b of track.futureBranches) {
                    const k = Array.isArray(b) ? b.indexOf(node) : -1;
                    if (k >= 0) return originMs + (k + 1) * segMs;
                }
            }
            return null;
        };
        let t = null;
        if (ref === 'first') t = times[0];
        else if (ref === 'last') t = times[times.length - 1];
        else if (ref === 'cone') t = originMs;
        else t = selected();
        if (t === null || t === undefined) t = originMs;
        if (t === null || t === undefined) t = times[0];
        return Number.isFinite(t) ? t : null;
    }

    function stampText() {
        const c = stampCfg();
        if (!(c.hour || c.day || c.month || c.year)) return '';
        const t = stampRefTimeMs(c.ref);
        if (t === null) return '';
        const d = new Date(t), p = (n) => String(n).padStart(2, '0');
        const parts = [];
        if (c.hour) parts.push(`${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`);
        const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const dd = [];
        if (c.day) dd.push(p(d.getUTCDate()));
        if (c.month) dd.push(c.day || c.year ? p(d.getUTCMonth() + 1) : L(`Tháng ${d.getUTCMonth() + 1}`, MON[d.getUTCMonth()]));
        if (c.year) dd.push(String(d.getUTCFullYear()));
        if (dd.length) parts.push(dd.join('/'));
        return parts.join('  ');
    }

    function drawStamp(W, H) {
        const text = stampText();
        if (!text) return;
        const c = stampCfg();
        const base = Math.min(W, H);
        const sz = Math.max(12, ({ s: 0.028, m: 0.04, l: 0.06 }[c.size] || 0.04) * base);
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.font = `600 ${sz}px Oxanium, "Segoe UI", Arial, sans-serif`;
        ctx.textBaseline = 'middle';
        const padX = sz * 0.6, padY = sz * 0.4, m = sz * 0.8;
        const bw = ctx.measureText(text).width + padX * 2, bh = sz + padY * 2;
        const x = c.pos[1] === 'r' ? W - m - bw : m;
        const y = c.pos[0] === 'b' ? H - m - bh : m;
        ctx.fillStyle = 'rgba(11,15,25,0.68)';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, bw, bh, sz * 0.3); else ctx.rect(x, y, bw, bh);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(text, x + padX, y + bh / 2 + sz * 0.04);
        ctx.restore();
    }

    function renderToBlob(W, H, noMap) {
        const v = viewSize();
        const s = W / v.w;
        const vh = H / s;
        const saved = {
            cw: canvas.width, ch: canvas.height, sw: canvas.style.width, sh: canvas.style.height,
            dpr, ox: appState.cameraOffset.x, oy: appState.cameraOffset.y
        };
        let blobPromise;
        const savedBg = bgBitmap, savedHasBg = isBgLoaded;
        try {
            if (noMap) isBgLoaded = false;
            else if (cleanBg) bgBitmap = cleanBg;
            canvas.style.width = v.w + 'px';
            canvas.style.height = vh + 'px';
            canvas.width = W; canvas.height = H;
            dpr = s;
            appState.cameraOffset.y = saved.oy + (vh - v.h) / 2;
            window.__tcExporting = true;
            drawSceneBody();
            drawStamp(W, H);
            blobPromise = new Promise((res) => canvas.toBlob(res, 'image/png'));
        } finally {
            window.__tcExporting = false;
            bgBitmap = savedBg; isBgLoaded = savedHasBg;
            canvas.style.width = saved.sw; canvas.style.height = saved.sh;
            canvas.width = saved.cw; canvas.height = saved.ch;
            dpr = saved.dpr;
            appState.cameraOffset.x = saved.ox; appState.cameraOffset.y = saved.oy;
            try { drawSceneBody(); } catch (e) {   }
            requestRedraw();
        }
        return blobPromise;
    }

    function lodIsBlank(c) {
        if (!c || !c.width || !c.height) return false;
        try {
            const x = c.getContext('2d');
            return [[.25, .3], [.5, .5], [.75, .3], [.5, .7], [.2, .6]].every(([a, b]) => {
                const d = x.getImageData(Math.floor(c.width * a), Math.floor(c.height * b), 1, 1).data;
                return d[0] + d[1] + d[2] === 0;
            });
        } catch (e) { return false; }
    }

    async function repairMapAfterExport() {
        if (typeof isBgLoaded === 'undefined' || !isBgLoaded || !bgBitmap) return;
        if (!bgBitmap.width) {
            if (typeof loadBackgroundMap === 'function' && typeof activeMapLevel !== 'undefined') await loadBackgroundMap('src/map.jpg', activeMapLevel, true);
            return;
        }
        if (lodIsBlank(midResCanvas) || lodIsBlank(lowResCanvas)) {
            await buildMapLevels(bgBitmap, bgImage.width);
            requestRedraw();
        }
    }

    function scheduleMapCheck() {
        repairMapAfterExport().catch(() => { });
        setTimeout(() => repairMapAfterExport().catch(() => { }), 1200);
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
            <div class="setting-group png-stamp">
              <label id="pngLblStamp"></label>
              <div class="png-stamp-checks">
                <label><input type="checkbox" id="pngStHour"> <span id="pngStHourL"></span></label>
                <label><input type="checkbox" id="pngStDay"> <span id="pngStDayL"></span></label>
                <label><input type="checkbox" id="pngStMonth"> <span id="pngStMonthL"></span></label>
                <label><input type="checkbox" id="pngStYear"> <span id="pngStYearL"></span></label>
              </div>
              <div class="png-stamp-rows" id="pngStRows">
                <select id="pngStRef"></select>
                <select id="pngStPos"></select>
                <select id="pngStSize"></select>
              </div>
              <div id="pngStPrev" class="png-info"></div>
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
        const stIds = { hour: 'pngStHour', day: 'pngStDay', month: 'pngStMonth', year: 'pngStYear' };
        const stSave = () => {
            const c = stampCfg();
            for (const k in stIds) c[k] = $(stIds[k]).checked;
            c.ref = $('pngStRef').value; c.pos = $('pngStPos').value; c.size = $('pngStSize').value;
            saveStampCfg(c); refreshStamp();
        };
        Object.values(stIds).forEach(id => { $(id).onchange = stSave; });
        $('pngStRef').onchange = $('pngStPos').onchange = $('pngStSize').onchange = stSave;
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

    function fillStampUi() {
        const $ = (id) => modal.querySelector('#' + id);
        const c = stampCfg();
        $('pngLblStamp').textContent = L('Thời gian trên ảnh (tính từ giờ node đầu tiên)', 'Time on image (derived from the first node)');
        $('pngStHourL').textContent = L('Giờ', 'Hour');
        $('pngStDayL').textContent = L('Ngày', 'Day');
        $('pngStMonthL').textContent = L('Tháng', 'Month');
        $('pngStYearL').textContent = L('Năm', 'Year');
        const opt = (arr, val) => arr.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
        $('pngStRef').innerHTML = opt([
            ['sel', L('Node hiện tại = node đang chọn (không có → node đầu nón)', 'Current node = selected node (else cone origin)')],
            ['cone', L('Mốc: node đầu nón dự báo', 'Reference: forecast cone origin node')],
            ['first', L('Mốc: node đầu tiên của bão', 'Reference: first node')],
            ['last', L('Mốc: node cuối cùng của bão', 'Reference: last node')]]);
        $('pngStPos').innerHTML = opt([
            ['tl', L('Vị trí: trên trái', 'Position: top-left')], ['tr', L('Vị trí: trên phải', 'Position: top-right')],
            ['bl', L('Vị trí: dưới trái', 'Position: bottom-left')], ['br', L('Vị trí: dưới phải', 'Position: bottom-right')]]);
        $('pngStSize').innerHTML = opt([
            ['s', L('Cỡ chữ: nhỏ', 'Text size: small')], ['m', L('Cỡ chữ: vừa', 'Text size: medium')], ['l', L('Cỡ chữ: lớn', 'Text size: large')]]);
        $('pngStHour').checked = !!c.hour; $('pngStDay').checked = !!c.day;
        $('pngStMonth').checked = !!c.month; $('pngStYear').checked = !!c.year;
        $('pngStRef').value = c.ref; $('pngStPos').value = c.pos; $('pngStSize').value = c.size;
        refreshStamp();
    }

    function refreshStamp() {
        const $ = (id) => modal.querySelector('#' + id);
        const c = stampCfg();
        const any = c.hour || c.day || c.month || c.year;
        $('pngStRows').style.display = any ? 'flex' : 'none';
        const t = stampText();
        $('pngStPrev').textContent = any ? (L('Xem trước: ', 'Preview: ') + (t || L('(không có node)', '(no node)'))) : L('Không chèn thời gian vào ảnh.', 'No time on the image.');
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
        } finally { btn.disabled = false; scheduleMapCheck(); }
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
        fillStampUi();
        modal.style.display = 'flex';
        scheduleMapCheck();
    }

    const btn = document.getElementById('btnSavePng');
    if (btn) {
        btn.title = L('Lưu khung nhìn hiện tại thành ảnh PNG', 'Save the current view as a PNG image');
        btn.addEventListener('click', openDialog);
    }
    window.openSavePngDialog = openDialog;
})();
