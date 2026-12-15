// Cảm ứng cho canvas: quy đổi touch -> chuột (giữ nguyên logic editor) + pinch zoom/pan 2 ngón.
//  - 1 ngón: kéo = pan / kéo điểm; chạm = thêm điểm thường; chạm 2 lần nhanh = bỏ chọn track
//  - Nhấn giữ ~0.45s = chuột phải (thêm điểm dự báo; nhấn giữ trên điểm rồi kéo = kéo bán kính gió)
//  - 2 ngón: pinch zoom + pan
(function () {
    const cv = document.querySelector('canvas');
    if (!cv) return;
    const LONG_MS = 450, SLOP = 10;
    let mode = null, timer = 0, lastTap = 0, p0 = null, cur = null, pinch = null, rightDown = false;

    const fire = (type, x, y, button, detail) => cv.dispatchEvent(new MouseEvent(type, {
        bubbles: true, cancelable: true, clientX: x, clientY: y, button, buttons: type === 'mouseup' ? 0 : (button === 2 ? 2 : 1), detail: detail || 0 }));
    // mouseup "huỷ": nhích >3px để editor coi là đã kéo (không thêm điểm), rồi trả lại vị trí
    const cancelLeft = (x, y) => { fire('mousemove', x + 6, y, 0); fire('mousemove', x, y, 0); fire('mouseup', x, y, 0); };
    const pt = t => ({ x: t.clientX, y: t.clientY });
    const dist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    const mid = (a, b) => ({ x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 });

    cv.addEventListener('touchstart', e => {
        e.preventDefault();
        if (typeof cancelSmoothZoom === 'function') cancelSmoothZoom();
        if (e.touches.length >= 2) {
            clearTimeout(timer);
            if (mode === 'one' && cur) cancelLeft(cur.x, cur.y);
            if (mode === 'right' && cur) fire('mouseup', cur.x, cur.y, 2);
            const [a, b] = [e.touches[0], e.touches[1]], m = mid(a, b), z = appState.cameraZoom;
            pinch = { d: dist(a, b), z, wx: (m.x - appState.cameraOffset.x) / z, wy: (m.y - appState.cameraOffset.y) / z };
            mode = 'pinch'; return;
        }
        p0 = cur = pt(e.touches[0]); mode = 'one';
        fire('mousemove', p0.x, p0.y, 0);
        fire('mousedown', p0.x, p0.y, 0);
        timer = setTimeout(() => {
            if (mode !== 'one') return;
            cancelLeft(cur.x, cur.y);
            window.__tcLongPress = true;
            fire('mousedown', cur.x, cur.y, 2);
            window.__tcLongPress = false;
            mode = 'right';
            if (navigator.vibrate) navigator.vibrate(20);
        }, LONG_MS);
    }, { passive: false });

    cv.addEventListener('touchmove', e => {
        e.preventDefault();
        if (mode === 'pinch' && e.touches.length >= 2) {
            const [a, b] = [e.touches[0], e.touches[1]], m = mid(a, b);
            const z = Math.max(MIN_ZOOM, Math.min(30, pinch.z * dist(a, b) / pinch.d));
            appState.cameraZoom = z;
            appState.cameraOffset.x = m.x - pinch.wx * z;
            appState.cameraOffset.y = m.y - pinch.wy * z;
            clampCamera(); requestRedraw(); return;
        }
        if (!e.touches.length || (mode !== 'one' && mode !== 'right')) return;
        cur = pt(e.touches[0]);
        if (mode === 'one' && Math.hypot(cur.x - p0.x, cur.y - p0.y) > SLOP) clearTimeout(timer);
        fire('mousemove', cur.x, cur.y, mode === 'right' ? 2 : 0);
    }, { passive: false });

    const end = e => {
        e.preventDefault();
        clearTimeout(timer);
        if (mode === 'pinch') { if (e.touches.length === 0) mode = null; return; }
        if (!cur || !mode) { mode = null; return; }
        if (mode === 'right') fire('mouseup', cur.x, cur.y, 2);
        else {
            const now = Date.now(), dbl = now - lastTap < 320 && Math.hypot(cur.x - p0.x, cur.y - p0.y) < SLOP;
            fire('mouseup', cur.x, cur.y, 0, dbl ? 2 : 1);
            lastTap = dbl ? 0 : now;
        }
        mode = null;
    };
    cv.addEventListener('touchend', end, { passive: false });
    cv.addEventListener('touchcancel', e => { clearTimeout(timer); if (mode === 'one' && cur) cancelLeft(cur.x, cur.y); mode = null; }, { passive: false });

    // Nút ⓘ bật/tắt chú giải (chỉ hiện trên mobile qua CSS)
    const lg = document.getElementById('legend');
    if (lg) {
        const b = document.createElement('button');
        b.id = 'btnLegendToggle'; b.type = 'button'; b.textContent = 'ⓘ'; b.title = 'Legend';
        b.addEventListener('click', () => lg.classList.toggle('legend-open'));
        document.body.appendChild(b);
    }
})();
