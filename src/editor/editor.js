// 1. Khi người dùng đổi ngày/giờ trong Modal Log -> Lưu vào track hiện tại
function getDefaultTrackStartTime() {
    const now = new Date();
    now.setSeconds(0, 0);
    const pad = (n) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function formatTrackDateTimeDisplay(value) {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function parseTrackDateTimeDisplay(value) {
    const m = String(value || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/);
    if (!m) return null;
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = Number(m[3]);
    const hour = m[4] === undefined ? 0 : Number(m[4]);
    const minute = Number(m[5] || 0);
    if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59) return null;
    const d = new Date(year, month - 1, day, hour, minute, 0, 0);
    if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
    const pad = (n) => String(n).padStart(2, '0');
    return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}`;
}

// Build LOD pyramid bằng createImageBitmap thay vì ctx.drawImage trực tiếp từ <img>.
// createImageBitmap tự giải mã + resize ẢNH TRÊN LUỒNG RIÊNG (off-main-thread),
// nên không còn bị khựng khi:
//   1) build xong pyramid ngay sau khi tải map (trước đây drawImage phải decode
//      full-res đồng bộ trên main thread ngay lúc đó)
//   2) lần đầu zoom lên đủ để vẽ bgImage full-res (trước đây trình duyệt hoãn
//      decode <img> tới tận lần drawImage() thật sự đầu tiên ở độ phân giải đó)
async function buildLODCanvas(sourceBitmap, targetCanvas, scale, quality) {
    const w = Math.floor(sourceBitmap.width * scale);
    const h = Math.floor(sourceBitmap.height * scale);
    const resized = await createImageBitmap(sourceBitmap, {
        resizeWidth: w,
        resizeHeight: h,
        resizeQuality: quality
    });
    targetCanvas.width = w;
    targetCanvas.height = h;
    const c = targetCanvas.getContext('2d', { alpha: false });
    c.drawImage(resized, 0, 0);
    resized.close();
}

async function prepareLODPyramid() {
    if (!bgImage.width || !bgImage.height) return;
    await Promise.all([
        buildLODCanvas(bgImage, midResCanvas, 0.50, 'medium'),
                      buildLODCanvas(bgImage, lowResCanvas, 0.25, 'low')
    ]);
}

async function loadBackgroundMap(blobOrUrl) {
    isBgLoaded = false;
    try {
        let bitmapSource;
        if (blobOrUrl instanceof Blob) {
            // File upload: đã là Blob, đưa thẳng vào createImageBitmap.
            bitmapSource = blobOrUrl;
        } else {
            // Load qua <img> (KHÔNG dùng fetch) để vẫn hoạt động khi mở file
            // trực tiếp qua file:// - fetch() bị trình duyệt chặn (CORS) với
            // scheme file:, đó là lý do màn hình đen sau khi đổi sang fetch.
            const img = new Image();
            img.src = blobOrUrl;
            await img.decode();
            bitmapSource = img;
        }

        // Giải mã full-res off-main-thread. Kết quả ImageBitmap dùng được trực tiếp
        // với ctx.drawImage(...) y hệt <img>, và có .width/.height như cũ.
        bgImage = await createImageBitmap(bitmapSource);
        await prepareLODPyramid();
    } catch (err) {
        console.error('Không tải được ảnh nền map:', err);
        return;
    }

    isBgLoaded = true;
    resetCamera();
    requestRedraw();
}

loadBackgroundMap('src/map.jpg');

document.getElementById('themeSelect').addEventListener('change', function(e) {
    appState.currentTheme = e.target.value;
    if (appState.currentTheme === 'light') document.body.classList.add('light-theme');
    else document.body.classList.remove('light-theme');
    requestRedraw();
});

const smoothTrackSelectEl = document.getElementById('smoothTrackSelect');
if (smoothTrackSelectEl) {
    smoothTrackSelectEl.value = 'off';
    smoothTrackSelectEl.addEventListener('change', function() {
        appState.isSmoothTrackInEditMode = false;
        requestRedraw();
    });
}
appState.isSmoothTrackInEditMode = false;

document.getElementById('showNodesSelect').addEventListener('change', function(e) {
    appState.isShowNodes = (e.target.value === 'show');
    requestRedraw();
});

document.getElementById('bgInputModal').addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (file) {
        // File tự nó đã là Blob -> createImageBitmap decode trực tiếp, off-main-thread,
        // không cần đi qua FileReader/base64 (dataURL) như trước, vừa nhanh vừa đỡ tốn RAM.
        window.__tcmCustomBgBlob = file; // để cửa sổ render ngầm dùng đúng map người dùng đã nạp
        loadBackgroundMap(file);
    }
});

// Set 'neo': L (LOW) đổi sang TRẮNG (icon + polyline; nét liền xử lý ở track-render.js). Set khác: cyan như cũ.
function applyIconSetEffects() {
    if (INTENSITY_CONFIG && INTENSITY_CONFIG.LOW) INTENSITY_CONFIG.LOW.color = (appState.iconSet === 'neo') ? '#b9dcff' : '#00f2ff';
}
applyIconSetEffects();

// ===== Extra Names (tên phụ tuỳ biến): Settings > Extra Names =====
// Mỗi trường: nhãn (hiện ở Storm Log), tiền tố, cỡ chữ %, màu, vị trí trên/dưới tên chính, cường độ tối thiểu. Render: drawExtraNameLines (canvas-core.js).
function _xnEsc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
function saveExtraNameFields() {
    try { localStorage.setItem('extraNameFields', JSON.stringify(appState.extraNameFields)); } catch (e) {}
}

// Storm Log: 1 ô nhập cho mỗi trường tên phụ đang bật (giá trị lưu ở trk.stormMeta.extraNames[id]).
function extraNameRowsHtml(trk, idx) {
    return (appState.extraNameFields || []).filter(f => f.on !== false).map(f =>
        `<div class="log-td-number-row log-pagasa-row"><label>${_xnEsc(f.label || mergeL('Tên phụ', 'Extra name'))} <input type="text" class="log-input-extra" data-idx="${idx}" data-xid="${_xnEsc(f.id)}" value="${_xnEsc(trk.stormMeta?.extraNames?.[f.id] || '')}" placeholder="—" maxlength="32" autocomplete="off"></label></div>`
    ).join('');
}

// Wikipedia style: track line luôn nét liền trắng, không pha màu.
appState.trackLineStyle = 'solid';
appState.trackColorLerp = false;

// Độ dày polyline (hệ số nhân, 1.0x = gốc). Ô xem trước là đoạn thẳng dày đúng bằng độ dày trên màn hình.
(function setupPolyWidthControl() {
    const el = document.getElementById('polyWidthControl');
    if (!el) return;
    const val = document.getElementById('valPolyWidth'), prev = document.getElementById('previewPolyWidth');
    const show = () => {
        if (val) val.textContent = appState.polyWidth.toFixed(2) + 'x';
        if (prev) prev.style.height = Math.min(24, Math.max(1, 2 * appState.polyWidth)) + 'px';
    };
    el.value = appState.polyWidth;
    show();
    el.addEventListener('input', function(e) {
        const n = parseFloat(e.target.value);
        if (!Number.isFinite(n)) return;
        appState.polyWidth = Math.max(0.05, Math.min(15, n));
        localStorage.setItem('polyWidth', String(appState.polyWidth));
        show();
        requestRedraw();
    });
    el.addEventListener('dblclick', function() { el.value = 1.5; el.dispatchEvent(new Event('input')); });   // nhấp đúp = về mặc định 1.50x
})();

// Độ to node (hệ số nhân, 3.5x = mặc định).
(function setupNodeScaleControl() {
    const el = document.getElementById('nodeScaleControl');
    if (!el) return;
    const val = document.getElementById('valNodeScale'), prev = document.getElementById('previewNodeScale');
    const show = () => {
        if (val) val.textContent = appState.nodeScale.toFixed(2) + 'x';
        if (prev) { const d = Math.min(36, Math.max(2, Math.round(10 * appState.nodeScale))); prev.style.width = d + 'px'; prev.style.height = d + 'px'; }
    };
    el.value = appState.nodeScale;
    show();
    el.addEventListener('input', function(e) {
        const n = parseFloat(e.target.value);
        if (!Number.isFinite(n)) return;
        appState.nodeScale = Math.max(0.05, Math.min(20, n));
        localStorage.setItem('nodeScale', String(appState.nodeScale));
        show();
        requestRedraw();
    });
    el.addEventListener('dblclick', function() { el.value = 3.5; el.dispatchEvent(new Event('input')); });
})();

// Settings: thanh tab bên trái (mỗi tab 1 trang) + các nhóm nhỏ thu gọn được. Nhớ tab đang xem và nhóm đang mở.
// Mặc định: mở nhóm ĐẦU TIÊN của mỗi trang. Tiêu đề tab / nhóm lấy từ data-vi / data-en theo ngôn ngữ hiện tại.
(function setupSettingsMenus() {
    const tabsEl = document.getElementById('settingsTabs');
    const pages = Array.from(document.querySelectorAll('#settingsModal .settings-page'));
    const secs = Array.from(document.querySelectorAll('#settingsModal .settings-section'));
    if (!tabsEl || !pages.length) return;
    let open;
    try { open = JSON.parse(localStorage.getItem('settingsOpenV2') || 'null'); } catch (e) { open = null; }
    if (!Array.isArray(open)) open = pages.map(pg => pg.querySelector('.settings-section')).filter(Boolean).map(x => x.id);
    let activeTab = localStorage.getItem('settingsActiveTab');
    if (!pages.some(pg => pg.dataset.tab === activeTab)) activeTab = pages[0].dataset.tab;

    const tabBtns = {};
    const saveOpen = () => localStorage.setItem('settingsOpenV2', JSON.stringify(secs.filter(s => !s.classList.contains('collapsed')).map(s => s.id)));
    function wireSection(sec) {
        const title = sec.querySelector(':scope > .settings-section-title');
        if (!title) return;
        sec.classList.toggle('collapsed', !open.includes(sec.id));
        title.addEventListener('click', () => { sec.classList.toggle('collapsed'); saveOpen(); });
    }
    function wirePage(pg) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'settings-tab'; b.setAttribute('role', 'tab');
        b.innerHTML = '<span class="st-ico"></span><span class="st-txt"></span>';
        b.querySelector('.st-ico').textContent = pg.dataset.ico || '•';
        b.addEventListener('click', () => select(pg.dataset.tab));
        tabsEl.appendChild(b);
        tabBtns[pg.dataset.tab] = b;
    }
    pages.forEach(wirePage);
    function select(tab) {
        activeTab = tab;
        localStorage.setItem('settingsActiveTab', tab);
        pages.forEach(pg => pg.classList.toggle('active', pg.dataset.tab === tab));
        Object.keys(tabBtns).forEach(k => tabBtns[k].classList.toggle('active', k === tab));
        const host = document.getElementById('settingsPages');
        if (host) host.scrollTop = 0;
    }
    secs.forEach(wireSection);
    // Trang thêm động: addPage gắn trang + tab + các nhóm thu gọn; removePage gỡ lại.
    // Nhóm đầu của trang mới mở sẵn nếu chưa có nhóm nào của trang này từng được nhớ trạng thái.
    window.SettingsMenu = {
        addPage(pg) {
            if (!pg || pages.includes(pg)) return;
            document.getElementById('settingsPages').appendChild(pg);
            const mine = Array.from(pg.querySelectorAll('.settings-section'));
            if (mine.length && !mine.some(sec => open.includes(sec.id))) open.push(mine[0].id);
            pages.push(pg); wirePage(pg);
            mine.forEach(sec => { secs.push(sec); wireSection(sec); });
            pg.classList.toggle('active', pg.dataset.tab === activeTab);
            window.applySettingsLayoutLang();
        },
        removePage(pg) {
            if (!pg) return;
            const i = pages.indexOf(pg); if (i < 0) return;
            const tab = pg.dataset.tab, wasActive = activeTab === tab;
            pages.splice(i, 1);
            Array.from(pg.querySelectorAll('.settings-section')).forEach(sec => { const j = secs.indexOf(sec); if (j >= 0) secs.splice(j, 1); });
            if (tabBtns[tab]) { tabBtns[tab].remove(); delete tabBtns[tab]; }
            pg.remove();
            if (wasActive && pages.length) { activeTab = pages[0].dataset.tab; pages[0].classList.add('active'); if (tabBtns[activeTab]) tabBtns[activeTab].classList.add('active'); }
        },
        select(tab) { if (pages.some(pg => pg.dataset.tab === tab)) select(tab); }
    };
    window.applySettingsLayoutLang = function() {
        const lang = appState.currentLang === 'vi' ? 'vi' : 'en';
        pages.forEach(pg => { const t = tabBtns[pg.dataset.tab].querySelector('.st-txt'); if (t) t.textContent = pg.dataset[lang] || pg.dataset.en; });
        document.querySelectorAll('#settingsModal [data-vi][data-en]').forEach(el => {
            if (el.classList.contains('settings-page')) return;
            el.textContent = lang === 'vi' ? el.dataset.vi : el.dataset.en;
        });
        const nsl = document.getElementById('lblNodeScale');
        if (nsl) nsl.textContent = lang === 'vi' ? 'Độ to node' : 'Node Size';
        const w = document.getElementById('lblPolyWidth');
        if (w) w.textContent = lang === 'vi' ? 'Độ dày polyline' : 'Polyline Thickness';
    };
    select(activeTab);
    window.applySettingsLayoutLang();
})();

const windDisplayUnitSelect = document.getElementById('windDisplayUnitSelect');
if (windDisplayUnitSelect) {
    windDisplayUnitSelect.value = appState.windDisplayUnit || 'kph';
    windDisplayUnitSelect.addEventListener('change', function(e) {
        appState.windDisplayUnit = (e.target.value === 'mph' || e.target.value === 'kph') ? e.target.value : 'kt';
        localStorage.setItem('windDisplayUnit', appState.windDisplayUnit);
        if (typeof updateUnitDependentLabels === 'function') updateUnitDependentLabels();
        if (typeof renderNodeEditor === 'function' && document.getElementById('nodeEditorModal')?.style.display === 'flex') renderNodeEditor();
        if (typeof requestRedraw === 'function') requestRedraw();
    });
}

const pressureDisplayUnitSelect = document.getElementById('pressureDisplayUnitSelect');
if (pressureDisplayUnitSelect) {
    pressureDisplayUnitSelect.value = appState.pressureDisplayUnit || 'hPa';
    pressureDisplayUnitSelect.addEventListener('change', function(e) {
        appState.pressureDisplayUnit = e.target.value === 'mb' ? 'mb' : 'hPa';
        localStorage.setItem('pressureDisplayUnit', appState.pressureDisplayUnit);
        if (typeof updateUnitDependentLabels === 'function') updateUnitDependentLabels();
        if (typeof renderNodeEditor === 'function' && document.getElementById('nodeEditorModal')?.style.display === 'flex') renderNodeEditor();
        if (typeof requestRedraw === 'function') requestRedraw();
    });
}

document.getElementById('coneActiveControl').addEventListener('input', function(e) {
    appState.coneActiveOpacity = parseFloat(e.target.value);
    document.getElementById('valConeActive').textContent = Math.round(appState.coneActiveOpacity * 100) + '%';
    document.getElementById('previewConeActive').style.opacity = appState.coneActiveOpacity;
    requestRedraw();
});
document.getElementById('coneInactiveControl').addEventListener('input', function(e) {
    appState.coneInactiveOpacity = parseFloat(e.target.value);
    document.getElementById('valConeInactive').textContent = Math.round(appState.coneInactiveOpacity * 100) + '%';
    document.getElementById('previewConeInactive').style.opacity = appState.coneInactiveOpacity;
    requestRedraw();
});
const coneWidthControlEl = document.getElementById('coneWidthControl');
if (coneWidthControlEl) {
    // Khởi tạo slider theo giá trị đã lưu (nếu có) khi mở app.
    coneWidthControlEl.value = appState.coneWidthMultiplier;
    document.getElementById('valConeWidth').textContent = appState.coneWidthMultiplier.toFixed(1) + 'x';
    const previewConeWidthEl = document.getElementById('previewConeWidth');
    if (previewConeWidthEl) previewConeWidthEl.style.transform = `scale(${appState.coneWidthMultiplier})`;

    coneWidthControlEl.addEventListener('input', function(e) {
        appState.coneWidthMultiplier = parseFloat(e.target.value);
        localStorage.setItem('coneWidthMultiplier', appState.coneWidthMultiplier);
        document.getElementById('valConeWidth').textContent = appState.coneWidthMultiplier.toFixed(1) + 'x';
        const previewEl = document.getElementById('previewConeWidth');
        if (previewEl) previewEl.style.transform = `scale(${appState.coneWidthMultiplier})`;
        requestRedraw();
    });
}

// Chế độ mở nón "theo Node" — bật/tắt + độ rộng riêng, độc lập với coneWidthControl ở trên.
[['coneOutlineToggle', 'coneOutlineEnabled']].forEach(function(pair) {
    const el = document.getElementById(pair[0]);
    if (!el) return;
    el.value = appState[pair[1]] ? 'on' : 'off';
    el.addEventListener('change', function(e) {
        appState[pair[1]] = (e.target.value === 'on');
        localStorage.setItem(pair[1], appState[pair[1]] ? 'on' : 'off');
        requestRedraw();
    });
});
const coneNodeWidthToggleEl = document.getElementById('coneNodeWidthToggle');
if (coneNodeWidthToggleEl) {
    coneNodeWidthToggleEl.value = appState.coneNodeWidthEnabled ? 'on' : 'off';
    coneNodeWidthToggleEl.addEventListener('change', function(e) {
        appState.coneNodeWidthEnabled = (e.target.value === 'on');
        localStorage.setItem('coneNodeWidthEnabled', appState.coneNodeWidthEnabled ? 'on' : 'off');
        requestRedraw();
    });
}
const coneNodeWidthControlEl = document.getElementById('coneNodeWidthControl');
if (coneNodeWidthControlEl) {
    coneNodeWidthControlEl.value = appState.coneNodeWidthGrowth;
    // FIX "số hiển thị lệch 50 lần so với thực tế": createConePath (bên dưới, chỗ
    // dùng coneNodeWidthGrowth) nhân giá trị slider với TRACK_SPLINE_SAMPLES_PER_SEGMENT
    // (=50) để mỗi node thật thực sự phình thêm ĐÚNG NHIÊU px đó — nhưng nhãn UI trước
    // đây chỉ in thẳng giá trị thô của slider, nên VD kéo lên "1.5" thì hiển thị
    // "1.5px/node" trong khi mỗi node thật thực tế phình thêm 75px. Nhân thêm hệ số
    // này vào nhãn hiển thị để số hiện ra khớp đúng độ phình thật sự trên canvas.
    const valConeNodeWidthEl = document.getElementById('valConeNodeWidth');
    if (valConeNodeWidthEl) valConeNodeWidthEl.textContent = (appState.coneNodeWidthGrowth * TRACK_SPLINE_SAMPLES_PER_SEGMENT).toFixed(1) + 'px/node';

    coneNodeWidthControlEl.addEventListener('input', function(e) {
        appState.coneNodeWidthGrowth = parseFloat(e.target.value);
        localStorage.setItem('coneNodeWidthGrowth', appState.coneNodeWidthGrowth);
        const valEl = document.getElementById('valConeNodeWidth');
        if (valEl) valEl.textContent = (appState.coneNodeWidthGrowth * TRACK_SPLINE_SAMPLES_PER_SEGMENT).toFixed(1) + 'px/node';
        requestRedraw();
    });
}

document.getElementById('btnResetCamModal').addEventListener('click', () => resetCamera());

function resizeCanvas() {
    dpr = window.devicePixelRatio || 1;
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    if (isBgLoaded) clampCamera();
    requestRedraw();
}
window.addEventListener('resize', resizeCanvas);

async function exportTracksToTxt() {
    updateStormNamesAndNumbers();

    // Gán startTime cho các track chưa có thời gian bắt đầu
    const updatedTracksList = appState.tracksList.map(track => ({
        ...track,
        startTime: track.startTime || new Date().toISOString() // Dùng thời gian hiện tại nếu chưa có
    }));

    const dataStr = JSON.stringify(updatedTracksList, null, 2);

    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');

    const timeStr = `${year}-${month}-${day}_${hours}-${minutes}-${seconds}`;
    const fileName = `storm_tracks_${timeStr}.mtsave`;

    try {
        if (window.showSaveFilePicker) {
            const fileHandle = await window.showSaveFilePicker({
                suggestedName: fileName,
                types: [{
                    description: 'Multi Track Save File',
                    accept: {
                        'text/plain': ['.mtsave']
                    }
                }],
            });

            const writable = await fileHandle.createWritable();
            await writable.write(dataStr);
            await writable.close();
        } else {
            const blob = new Blob([dataStr], { type: 'text/plain;charset=utf-8' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(link.href);
        }
    } catch (err) {
        if (err.name !== 'AbortError') {
            console.error("Lỗi khi lưu file: ", err);
            showNotification(mergeL('Đã xảy ra lỗi khi lưu file.', 'An error occurred while saving the file.'));
        }
    }
}

function validateMtsaveData(data) {
    const fail = (message) => ({ valid: false, message });

    if (!Array.isArray(data)) {
        return fail('Root data must be an array of tracks.');
    }

    for (let i = 0; i < data.length; i++) {
        const track = data[i];
        const label = `Track ${i + 1}`;

        if (!track || typeof track !== 'object' || Array.isArray(track)) {
            return fail(`${label}: expected an object.`);
        }

        if (track.name !== undefined && typeof track.name !== 'string') {
            return fail(`${label}: name must be a string.`);
        }

        if (!Array.isArray(track.pastPoints) || !Array.isArray(track.futurePoints)) {
            return fail(`${label}: pastPoints and futurePoints must both be arrays.`);
        }

        if (track.startTime !== undefined && track.startTime !== null && track.startTime !== '') {
            if (typeof track.startTime !== 'string' || Number.isNaN(new Date(track.startTime).getTime())) {
                return fail(`${label}: startTime is invalid.`);
            }
        }

        if (track.isFinished !== undefined && typeof track.isFinished !== 'boolean') {
            return fail(`${label}: isFinished must be true/false.`);
        }

        const points = [...track.pastPoints, ...track.futurePoints];
        for (let j = 0; j < points.length; j++) {
            const point = points[j];
            const pointLabel = `${label}, point ${j + 1}`;

            if (!point || typeof point !== 'object' || Array.isArray(point)) {
                return fail(`${pointLabel}: expected an object.`);
            }

            if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
                return fail(`${pointLabel}: x and y must be finite numbers.`);
            }

            if (typeof point.intensity !== 'string' || !INTENSITY_CONFIG[point.intensity]) {
                return fail(`${pointLabel}: invalid intensity.`);
            }

            if (point.rq !== undefined) {
                if (!point.rq || typeof point.rq !== 'object') return fail(`${pointLabel}: rq must be an object.`);
                for (const kt of Object.keys(point.rq)) {
                    const arr = point.rq[kt];
                    if (!Array.isArray(arr) || arr.length !== 4 || arr.some(v => !Number.isFinite(v) || v < 0)) {
                        return fail(`${pointLabel}: rq[${kt}] must be 4 non-negative numbers [NE, SE, SW, NW].`);
                    }
                }
            }
        }
    }

    return { valid: true, message: '' };
}

// Nút Load: chọn file -> tự nhận diện định dạng (best-track-sources.js: window.TcmLoadFiles).
// .mtsave đi luồng cũ (importMtsaveText); JMA / JTWC-ATCF / HURDAT2 / Wikipedia / .zip được nhận diện và import.
function importTracksFromTxt(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;
    if (window.TcmLoadFiles) {
        window.TcmLoadFiles(files).catch(err => {
            console.error(err);
            showNotification(translations[appState.currentLang].msgImportError + (err && err.message || err));
        });
        return;
    }
    // Dự phòng khi module nhận diện không nạp được: chỉ MTSAVE như trước.
    const reader = new FileReader();
    reader.onload = e => importMtsaveText(String(e.target.result || ''));
    reader.readAsText(files[0]);
}

async function importMtsaveText(text) {
    const t = translations[appState.currentLang];
    try {
        const importedData = JSON.parse(String(text).replace(/^\uFEFF/, ''));
        const validation = validateMtsaveData(importedData);

        if (validation.valid) {
            const plan = window.TcmImportMode ? await window.TcmImportMode.begin() : { apply() { appState.tracksList = []; } };
            if (!plan) return;
            saveState();
            plan.apply();
            const kept = appState.tracksList;

            // Đảm bảo mọi track đều có startTime (nếu mở file cũ thì gán thời gian hiện tại)
            appState.tracksList = importedData.map(track => {
                const trk = {
                    ...track,
                    startTime: track.startTime || new Date().toISOString(),
                    futureBranches: Array.isArray(track.futureBranches) ? track.futureBranches : []
                };
                if (typeof AppConfig !== 'undefined' && AppConfig.normalizeLegacyWikiTrack) {
                    AppConfig.normalizeLegacyWikiTrack(trk);
                }
                return trk;
            });
            const added = appState.tracksList.length;
            appState.tracksList = kept.concat(appState.tracksList);
            if (kept.length) updateStormNamesAndNumbers();

            appState.activeTrackIndex = added > 0 ? kept.length : (kept.length ? 0 : -1);
            appState.activeNodeRef = null;
            appState.hoverNodeRef = null;
            appState.draggedPoint = null;
            appState.activeForecastBranch = null;

            saveState();
            if (logModal.style.display === 'flex') renderLogList();
            requestRedraw();

            showNotification(t.msgImportSuccess);
        } else {
            showNotification(`${t.msgImportValidation || t.msgImportInvalid}\n${validation.message}`);
        }
    } catch (err) {
        showNotification(t.msgImportError + err.message);
    }
}

document.getElementById('btnExportTxt').addEventListener('click', exportTracksToTxt);
document.getElementById('btnImportTxt').addEventListener('click', () => {
    if (window.TcmLoadDialog) window.TcmLoadDialog.open();
    else document.getElementById('txtFileInput').click();
});
document.getElementById('txtFileInput').addEventListener('change', importTracksFromTxt);

function normalizeStormName(name) {
    const cleaned = String(name ?? '').trim();
    if (!cleaned || /^\d+$/.test(cleaned)) return cleaned;
    return cleaned.toLocaleUpperCase('vi-VN');
}

// Tên NCHMF: nhập đầy đủ như người dùng gõ (viết hoa như tên bão), không tự thêm "BÃO SỐ".
function normalizeNchmfName(name) {
    return normalizeStormName(name);
}

function updateStormNamesAndNumbers() {
    let lowCounter = 1;
    // Đánh số theo thứ tự cơn nào lên TD / hình thành trước (không theo thứ tự import).
    const _numOrder = (appState.tracksList || [])
        .map((trk, i) => ({ trk, i, k: getTrackTdReachMs(trk) }))
        .sort((a, b) => (a.k === b.k ? a.i - b.i : (a.k < b.k ? -1 : 1)))
        .map(o => o.trk);
    _numOrder.forEach((trk) => {
        const allPoints = [...trk.pastPoints, ...trk.futurePoints];
        let maxRank = -1;
        allPoints.forEach(p => {
            const cfg = INTENSITY_CONFIG[p.intensity || 'LOW'];
            if (cfg && cfg.rank > maxRank) maxRank = cfg.rank;
        });

        if (trk.name) trk.name = normalizeStormName(trk.name);
        if (maxRank <= 2 && (!trk.name || /^\d+$/.test(trk.name))) {
            trk.name = String(lowCounter++);
        }
    });
}

// ---------------- STORM NAME BANK ----------------

function normalizeNameBankEntries(names) {
    const out = [];
    const seen = new Set();
    for (const raw of names || []) {
        const name = normalizeStormName(raw);
        if (!name) continue;
        const key = name.toLocaleLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(name);
    }
    return out;
}

function getUsedStormBankNames() {
    const used = new Set();
    for (const trk of appState.tracksList || []) {
        const name = String(trk?.name || '').trim();
        if (name) used.add(name.toLocaleLowerCase());
    }
    return used;
}

function getNextNameFromBank() {
    const used = getUsedStormBankNames();
    return appState.stormNameBank.find(name => !used.has(name.toLocaleLowerCase())) || '';
}

function assignNameBankNameToTrack(name, trackIndex = appState.activeTrackIndex) {
    if (trackIndex === -1 || !appState.tracksList[trackIndex]) return false;
    const cleaned = normalizeStormName(name);
    if (!cleaned) return false;

    saveState();
    appState.tracksList[trackIndex].name = cleaned;
    renderNameBank();
    renderLogList();
    requestRedraw();
    return true;
}

function renderNameBank() {
    const list = document.getElementById('nameBankList');
    if (!list) return;
    const t = translations[appState.currentLang];
    list.innerHTML = '';

    if (appState.stormNameBank.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'name-bank-empty';
        empty.textContent = t.nameBankEmpty;
        list.appendChild(empty);
        return;
    }

    const used = getUsedStormBankNames();

    appState.stormNameBank.forEach((name, idx) => {
        const row = document.createElement('div');
        row.className = 'name-bank-item' + (used.has(name.toLocaleLowerCase()) ? ' used' : '');
        row.title = t.nameBankAssignTitle || '';

        const label = document.createElement('button');
        label.type = 'button';
        label.className = 'name-bank-item-label';
        label.textContent = name;
        label.title = t.nameBankAssignTitle || name;
        label.addEventListener('click', () => assignNameBankNameToTrack(name));

        const up = document.createElement('button');
        up.type = 'button';
        up.className = 'name-bank-order';
        up.textContent = '↑';
        up.title = t.nameBankMoveUpTitle;
        up.disabled = idx === 0;
        up.addEventListener('click', () => {
            if (idx <= 0) return;
            [appState.stormNameBank[idx - 1], appState.stormNameBank[idx]] = [appState.stormNameBank[idx], appState.stormNameBank[idx - 1]];
            renderNameBank();
        });

        const down = document.createElement('button');
        down.type = 'button';
        down.className = 'name-bank-order';
        down.textContent = '↓';
        down.title = t.nameBankMoveDownTitle;
        down.disabled = idx === appState.stormNameBank.length - 1;
        down.addEventListener('click', () => {
            if (idx >= appState.stormNameBank.length - 1) return;
            [appState.stormNameBank[idx + 1], appState.stormNameBank[idx]] = [appState.stormNameBank[idx], appState.stormNameBank[idx + 1]];
            renderNameBank();
        });

        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'name-bank-remove';
        remove.textContent = '×';
        remove.title = t.nameBankRemoveTitle;
        remove.addEventListener('click', () => {
            appState.stormNameBank.splice(idx, 1);
            renderNameBank();
        });

        row.appendChild(label);
        row.appendChild(up);
        row.appendChild(down);
        row.appendChild(remove);
        list.appendChild(row);
    });
}

function addNameToBank(name) {
    const cleaned = normalizeStormName(name);
    if (!cleaned) return false;
    const exists = appState.stormNameBank.some(n => n.toLocaleLowerCase() === cleaned.toLocaleLowerCase());
    if (exists) return false;
    appState.stormNameBank.push(cleaned);
    renderNameBank();
    return true;
}

async function saveNameBankToTxt() {
    const t = translations[appState.currentLang];
    const content = appState.stormNameBank.join('\n');
    if (!appState.stormNameBank.length) {
        console.info('[Storm Name Bank] Nothing to save.');
        return;
    }

    const now = new Date();
    const stamp = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0')
    ].join('-');
    const suggestedName = `storm_name_bank_${stamp}.txt`;

    try {
        if (window.showSaveFilePicker) {
            const handle = await window.showSaveFilePicker({
                suggestedName,
                types: [{
                    description: 'Storm Name List',
                    accept: { 'text/plain': ['.txt'] }
                }]
            });
            const writable = await handle.createWritable();
            await writable.write(content);
            await writable.close();
        } else {
            const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = suggestedName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        }
    } catch (err) {
        if (err && err.name !== 'AbortError') {
            console.error('[Storm Name Bank] Failed to save TXT:', err);
        }
    }
}

function importNameBankFile(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
        const imported = String(reader.result || '').split(/\r?\n/);
        const before = appState.stormNameBank.length;
        appState.stormNameBank = normalizeNameBankEntries([...appState.stormNameBank, ...imported]);
        renderNameBank();
        const added = appState.stormNameBank.length - before;
        console.info(`[Storm Name Bank] Imported ${added} new name(s).`);
    };
    reader.onerror = () => console.error('[Storm Name Bank] Failed to read file.');
    reader.readAsText(file);
    event.target.value = '';
}

function setupNameBank() {
    const input = document.getElementById('nameBankInput');
    const addBtn = document.getElementById('btnAddNameBank');
    const importBtn = document.getElementById('btnImportNameBank');
    const saveBtn = document.getElementById('btnSaveNameBank');
    const fileInput = document.getElementById('nameBankFileInput');
    const clearBtn = document.getElementById('btnClearNameBank');

    if (!input || !addBtn || !importBtn || !saveBtn || !fileInput || !clearBtn) return;

    const commitManualName = () => {
        if (addNameToBank(input.value)) input.value = '';
    };

        addBtn.addEventListener('click', commitManualName);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                commitManualName();
            }
        });

        importBtn.addEventListener('click', () => fileInput.click());
        saveBtn.addEventListener('click', saveNameBankToTxt);
        fileInput.addEventListener('change', importNameBankFile);

        clearBtn.addEventListener('click', async () => {
            if (appState.stormNameBank.length === 0) return;
            const t = translations[appState.currentLang];
            if (await window.AppDialog.confirm({ message: t.nameBankClearConfirm, danger: true })) {
                appState.stormNameBank = [];
                renderNameBank();
            }
        });

        renderNameBank();
        setupPagasaAssign();
        setupNchmfAssign();
        updatePagasaAssignLanguage();
}

function updateNameBankLanguage() {
    const t = translations[appState.currentLang];
    const title = document.getElementById('nameBankTitle');
    const hint = document.getElementById('nameBankHint');
    const input = document.getElementById('nameBankInput');
    const importText = document.getElementById('btnImportNameBankText');
    const saveText = document.getElementById('btnSaveNameBankText');
    const clearBtn = document.getElementById('btnClearNameBank');
    if (title) title.textContent = t.nameBankTitle;
    if (hint) hint.textContent = t.nameBankHint;
    if (input) input.placeholder = t.nameBankInputPlaceholder;
    if (importText) importText.textContent = t.nameBankImport;
    if (saveText) saveText.textContent = t.nameBankSave;
    if (clearBtn) clearBtn.title = t.nameBankClearTitle;
    updatePagasaAssignLanguage();
    renderNchmfAssignLanguage();
    renderNameBank();
}

// ---- Tự gán tên PAGASA theo thứ tự bão đi vào PAR ----
// Gán cho MỌI cơn từng đi vào PAR (không chờ lên bão), theo thời điểm vào PAR đầu tiên.
function parsePagasaNameList(text) {
    const seen = new Set(), out = [];
    String(text || '').split(/[\r\n,;]+/).forEach(raw => {
        const n = normalizeStormName(raw.replace(/^\s*\d+\s*[.)\-:]\s*/, ''));
        if (!n) return;
        const k = n.toLowerCase();
        if (seen.has(k)) return;
        seen.add(k); out.push(n);
    });
    return out;
}

// Mốc thời gian (ms) cơn bão vào PAR lần đầu; null nếu chưa từng vào.
function getTrackFirstParEntryMs(track) {
    if (typeof isGeoInPAR !== 'function' || typeof worldToGeo !== 'function') return null;
    const pts = [...(track?.pastPoints || []), ...(track?.futurePoints || [])];
    const baseMs = getValidTrackStartTimeMs(track, 0);
    const segMs = (typeof getHoursPerTrackSegment === 'function' ? getHoursPerTrackSegment() : 6) * 3600000;
    for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        if (!Number.isFinite(pt?.x) || !Number.isFinite(pt?.y)) continue;
        const g = worldToGeo(pt.x, pt.y);
        if (!isGeoInPAR(g.lat, g.lon)) continue;
        if (Number.isFinite(pt.timeMs)) return pt.timeMs;
        const t = Date.parse(pt.ibtracsTime || '');
        return Number.isFinite(t) ? t : baseMs + i * segMs;
    }
    return null;
}

function assignPagasaNames(names, overwrite) {
    const cands = [];
    appState.tracksList.forEach((trk, idx) => {
        const t = getTrackFirstParEntryMs(trk);
        if (t != null) cands.push({ trk, idx, t });
    });
    cands.sort((a, b) => a.t - b.t || a.idx - b.idx);
    const hasName = (c) => !!String(c.trk.stormMeta?.pagasaName || '').trim();
    const kept = new Set(overwrite ? [] : cands.filter(hasName));
    // Tên đã nhập tay thì không cấp lại cho cơn khác
    const usedNames = new Set([...kept].map(c => String(c.trk.stormMeta.pagasaName).trim().toLowerCase()));
    const queue = names.filter(n => !usedNames.has(n.toLowerCase()));
    let assigned = 0, unassigned = 0;
    cands.forEach(c => {
        if (kept.has(c)) return;
        const n = queue.shift();
        if (!n) { unassigned++; return; }
        if (!c.trk.stormMeta) c.trk.stormMeta = {};
        c.trk.stormMeta.pagasaName = n;
        assigned++;
    });
    return { total: cands.length, assigned, kept: kept.size, unassigned, leftover: queue.length };
}

function setupPagasaAssign() {
    const input = document.getElementById('pagasaAssignInput');
    const btn = document.getElementById('btnPagasaAssign');
    const importBtn = document.getElementById('btnPagasaAssignImport');
    const fileInput = document.getElementById('pagasaAssignFileInput');
    const overwrite = document.getElementById('pagasaAssignOverwrite');
    const result = document.getElementById('pagasaAssignResult');
    if (!input || !btn || !importBtn || !fileInput || !overwrite || !result) return;

    importBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => { input.value = String(reader.result || ''); };
        reader.readAsText(file);
        e.target.value = '';
    });
    btn.addEventListener('click', () => {
        const t = translations[appState.currentLang];
        const names = parsePagasaNameList(input.value);
        if (!names.length) { result.textContent = t.pagasaAssignNoNames; return; }
        const r = assignPagasaNames(names, overwrite.checked);
        if (!r.total) { result.textContent = t.pagasaAssignNoStorms; return; }
        let msg = t.pagasaAssignDone.replace('{a}', r.assigned).replace('{t}', r.total);
        if (r.kept) msg += t.pagasaAssignKept.replace('{k}', r.kept);
        if (r.unassigned) msg += t.pagasaAssignShort.replace('{u}', r.unassigned);
        if (r.leftover) msg += t.pagasaAssignLeft.replace('{l}', r.leftover);
        result.textContent = msg;
        if (r.assigned) {
            saveState();
            renderLogList();
            requestRedraw();
        }
    });
}

function updatePagasaAssignLanguage() {
    const t = translations[appState.currentLang];
    const set = (id, v) => { const el = document.getElementById(id); if (el && v != null) el.textContent = v; };
    set('pagasaAssignTitle', t.pagasaAssignTitle);
    set('pagasaAssignHint', t.pagasaAssignHint);
    set('btnPagasaAssignImportText', t.pagasaAssignImport);
    set('btnPagasaAssign', t.pagasaAssignBtn);
    set('pagasaAssignOverwriteText', t.pagasaAssignOverwrite);
    const input = document.getElementById('pagasaAssignInput');
    if (input) input.placeholder = t.pagasaAssignPlaceholder;
}

// ---- Tự gán "Bão số N" (NCHMF) theo thứ tự bão vào Biển Đông ----
// NCHMF chỉ đánh số cơn đã đạt cấp bão (TS trở lên, >= 34 kt) khi đang ở Biển Đông (NCHMF_POLYGON, basins.js);
// ATNĐ chưa mạnh lên thành bão thì không được số. Thứ tự theo thời điểm đạt TS lần đầu trong vùng.
const NCHMF_STORM_CATS = new Set(['TS', 'SS', 'CAT1', 'CAT2', 'CAT3', 'CAT4', 'CAT5']);
function getTrackFirstNchmfStormMs(track) {
    if (typeof isGeoInNCHMF !== 'function' || typeof worldToGeo !== 'function') return null;
    const pts = [...(track?.pastPoints || []), ...(track?.futurePoints || [])];
    const baseMs = getValidTrackStartTimeMs(track, 0);
    const segMs = (typeof getHoursPerTrackSegment === 'function' ? getHoursPerTrackSegment() : 6) * 3600000;
    for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        if (!Number.isFinite(pt?.x) || !Number.isFinite(pt?.y)) continue;
        const isStorm = NCHMF_STORM_CATS.has(String(pt.intensity || '').toUpperCase()) || Number(pt.windKt) >= 34;
        if (!isStorm) continue;
        const g = worldToGeo(pt.x, pt.y);
        if (!isGeoInNCHMF(g.lat, g.lon)) continue;
        if (Number.isFinite(pt.timeMs)) return pt.timeMs;
        const t = Date.parse(pt.ibtracsTime || '');
        return Number.isFinite(t) ? t : baseMs + i * segMs;
    }
    return null;
}

function assignNchmfNumbers(startNo, overwrite) {
    const cands = [];
    appState.tracksList.forEach((trk, idx) => {
        const t = getTrackFirstNchmfStormMs(trk);
        if (t != null) cands.push({ trk, idx, t });
    });
    cands.sort((a, b) => a.t - b.t || a.idx - b.idx);
    let assigned = 0, kept = 0;
    cands.forEach((c, k) => {
        const has = !!String(c.trk.stormMeta?.nchmfName || '').trim();
        if (has && !overwrite) { kept++; return; }
        if (!c.trk.stormMeta) c.trk.stormMeta = {};
        c.trk.stormMeta.nchmfName = String(startNo + k);
        assigned++;
    });
    return { total: cands.length, assigned, kept };
}

function setupNchmfAssign() {
    const btn = document.getElementById('btnNchmfAssign');
    const startEl = document.getElementById('nchmfAssignStart');
    const overwrite = document.getElementById('nchmfAssignOverwrite');
    const result = document.getElementById('nchmfAssignResult');
    if (!btn || !startEl || !overwrite || !result) return;
    btn.addEventListener('click', () => {
        const t = translations[appState.currentLang];
        const startNo = Math.max(1, Math.floor(Number(startEl.value)) || 1);
        const r = assignNchmfNumbers(startNo, overwrite.checked);
        if (!r.total) { result.textContent = t.nchmfAssignNoStorms; return; }
        let msg = t.nchmfAssignDone.replace('{a}', r.assigned).replace('{t}', r.total);
        if (r.kept) msg += t.nchmfAssignKept.replace('{k}', r.kept);
        result.textContent = msg;
        if (r.assigned) {
            saveState();
            renderLogList();
            requestRedraw();
        }
    });
}

function renderNchmfAssignLanguage() {
    const t = translations[appState.currentLang];
    const set = (id, v) => { const el = document.getElementById(id); if (el && v != null) el.textContent = v; };
    set('nchmfAssignTitle', t.nchmfAssignTitle);
    set('nchmfAssignHint', t.nchmfAssignHint);
    set('nchmfAssignStartText', t.nchmfAssignStart);
    set('btnNchmfAssign', t.nchmfAssignBtn);
    set('nchmfAssignOverwriteText', t.nchmfAssignOverwrite);
}

const EDITOR_BASINS = Object.freeze([
    ['NA', 'Northern Atlantic', 'Bắc Đại Tây Dương'],
    ['EP', 'Eastern Pacific', 'Đông Thái Bình Dương'],
    ['CP', 'Central Pacific', 'Trung Thái Bình Dương'],
    ['WP', 'Western Pacific', 'Tây Bắc Thái Bình Dương'],
    ['NI', 'Northern Indian', 'Bắc Ấn Độ Dương'],
    ['SI', 'Southern Indian', 'Nam Ấn Độ Dương'],
    ['SP', 'Southern Pacific', 'Nam Thái Bình Dương']
]);
function editorBasinOptions(selected) {
    const lang = appState.currentLang === 'vi' ? 2 : 1;
    const autoLbl = (translations[appState.currentLang] && translations[appState.currentLang].optBasinAuto) || 'Auto';
    return `<option value="">${autoLbl}</option>` + EDITOR_BASINS.map(([code,en,vi]) => `<option value="${code}" ${selected === code ? 'selected' : ''}>${code} — ${lang === 2 ? vi : en}</option>`).join('');
}

function renderLogList() {
    // Render must not mutate the application state. Empty/new tracks stay visible
    // until the user explicitly deletes them.
    if (appState.activeTrackIndex >= appState.tracksList.length) appState.activeTrackIndex = appState.tracksList.length - 1;

    updateStormNamesAndNumbers();
    const container = document.getElementById('logContainer');
    container.innerHTML = '';
    const t = translations[appState.currentLang];

    if (appState.tracksList.length === 0) {
        container.innerHTML = `<div style="text-align:center; opacity:0.6; padding:15px;">${t.logEmpty}</div>`;
        return;
    }

    // Log hiển thị theo thời điểm hình thành (cơn nào hình thành trước thì lên trước),
    // nhưng idx vẫn là chỉ số THẬT trong tracksList để các nút/ô nhập hoạt động đúng.
    sortTracksByFormation(appState.tracksList).forEach((trk) => {
        const idx = appState.tracksList.indexOf(trk);
        // IBTrACS tracks already contain the real timestamp on their nodes.
        // Recover the first observation here as a safety net before ever using
        // the current time fallback. This keeps imported historical dates visible.
        if (!trk.startTime || Number.isNaN(new Date(trk.startTime).getTime())) {
            const importedFirstPoint = [...(trk.pastPoints || []), ...(trk.futurePoints || [])][0];
            const importedMs = Number.isFinite(importedFirstPoint?.timeMs)
                ? importedFirstPoint.timeMs
                : Date.parse(importedFirstPoint?.ibtracsTime || '');
            trk.startTime = Number.isFinite(importedMs)
                ? new Date(importedMs).toISOString()
                : getDefaultTrackStartTime();
        }

        const allPoints = [...trk.pastPoints, ...trk.futurePoints];
        let maxRank = -1;
        let maxKey = 'LOW';

        allPoints.forEach(p => {
            const cfg = INTENSITY_CONFIG[p.intensity || 'LOW'];
            if (cfg && cfg.rank > maxRank) { maxRank = cfg.rank; maxKey = p.intensity || 'LOW'; }
        });

        const maxName = t.intensityNames[maxKey] || maxKey;
        const item = document.createElement('div');
        item.className = 'log-item' + (idx === appState.activeTrackIndex ? ' active' : '');
        if (idx === mergePickIdx) item.style.outline = '2px dashed #f5b942';

        // Hiển thị ngày theo định dạng cố định DD/MM/YYYY HH:mm, không phụ thuộc locale của trình duyệt.
        item.innerHTML = `
        <div class="log-info">
        <input type="text" class="log-input-name" data-idx="${idx}" value="${String((typeof getStormNamesJoined==='function' && getStormNamesJoined(trk)) || trk.name || '').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')}" placeholder="${t.logInputPlaceholder}" readonly tabindex="-1" title="Display only — edit names in Nodes" style="cursor:default;">
        <div class="log-td-number-row">
            <label>${t.logTdNumber || 'TD #'} <input type="text" class="log-input-td-number" data-idx="${idx}" value="${nodeEditorEscAttr(trk.stormMeta?.tdNumber ?? '')}" maxlength="12" autocomplete="off" placeholder="—"></label>
        </div>
        <div class="log-td-number-row log-pagasa-row">
            <label>${t.logPagasaName || 'PAGASA Name'} <input type="text" class="log-input-pagasa" data-idx="${idx}" value="${String(trk.stormMeta?.pagasaName || '').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')}" placeholder="—" maxlength="24" autocomplete="off"></label>
        </div>
        <div class="log-td-number-row log-pagasa-row">
            <label>${t.logNchmfName || 'NCHMF Name'} <input type="text" class="log-input-nchmf" data-idx="${idx}" value="${String(trk.stormMeta?.nchmfName || '').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')}" placeholder="—" maxlength="24" autocomplete="off"></label>
        </div>
${extraNameRowsHtml(trk, idx)}

        <span class="log-sub">${t.logPoints}: ${allPoints.length} | ${t.logMaxRank}: ${maxName}</span>

        <div class="log-meta-grid log-basin-only">
            <label>${t.logBasin}<select class="log-input-meta log-basin-select" data-meta="basin" data-idx="${idx}">${editorBasinOptions(trk.stormMeta?.basin)}</select></label>
        </div>

        <div class="log-time-row" style="margin-top: 6px; display: flex; align-items: center; gap: 8px;">
        <span style="font-size: 11px; opacity: 0.8;">${t.logStartTime}:</span>
        <input type="text" class="log-input-time" data-idx="${idx}" value="${formatTrackDateTimeDisplay(trk.startTime)}" placeholder="DD/MM/YYYY HH:mm" inputmode="numeric" autocomplete="off" style="background: rgba(0,0,0,0.3); color: #fff; border: 1px solid rgba(255,255,255,0.2); border-radius: 4px; padding: 2px 4px; font-size: 11px; width: 150px;">
        </div>
        </div>
        <div class="log-actions">
        <button class="btn-secondary node-editor-open" data-idx="${idx}" title="Edit all track nodes">✎ Nodes</button>
        <button class="btn-secondary btn-merge" data-idx="${idx}" title="${mergeL('Hợp 2 track: bấm Merge ở track này, rồi bấm Merge ở track còn lại','Merge two tracks: click Merge here, then Merge on the other track')}">${idx === mergePickIdx ? mergeL('Merge ← chọn track kia','Merge ← pick other') : 'Merge'}</button>
        ${getTrackMainPoints(trk).some(isTimelessPoint) ? `<button class="btn-secondary btn-commit-time" data-idx="${idx}" title="${mergeL('Chốt giờ tạm của các node mờ (đặt bằng Shift) thành giờ thật','Commit the provisional times of faded (Shift) nodes as real times')}">${mergeL('Chốt giờ','Commit time')}</button>` : ''}
        <button class="btn-secondary btn-split" data-idx="${idx}" title="${mergeL('Tách track tại node đang chọn trên bản đồ','Split this track at the node selected on the map')}">Split</button>
        <button class="btn-primary btn-select" data-idx="${idx}">${t.logBtnSelect}</button>
        <button class="btn-danger btn-del" data-idx="${idx}">${t.logBtnDel}</button>
        </div>
        `;
        container.appendChild(item);
    });

    container.querySelectorAll('.log-input-meta').forEach(input => {
        input.addEventListener('change', (e) => {
            const idx = parseInt(e.target.getAttribute('data-idx'));
            const key = e.target.getAttribute('data-meta');
            if (!appState.tracksList[idx] || !key) return;
            if (!appState.tracksList[idx].stormMeta) appState.tracksList[idx].stormMeta = {};
            const raw = e.target.value.trim();
            appState.tracksList[idx].stormMeta[key] = (raw === '' ? null : raw);
            saveState();
            requestRedraw();
        });
    });

    // Tên PAGASA (tên địa phương Philippines) của từng Track.
    container.querySelectorAll('.log-input-pagasa').forEach(input => {
        input.addEventListener('input', () => {
            const idx = parseInt(input.getAttribute('data-idx'));
            const trk = appState.tracksList[idx];
            if (!trk) return;
            if (!trk.stormMeta) trk.stormMeta = {};
            const normalized = normalizeStormName(input.value);
            trk.stormMeta.pagasaName = normalized === '' ? null : normalized;
            requestRedraw();
        });
        input.addEventListener('change', () => {
            const idx = parseInt(input.getAttribute('data-idx'));
            const trk = appState.tracksList[idx];
            if (trk?.stormMeta?.pagasaName) input.value = trk.stormMeta.pagasaName;
            saveState();
        });
    });

    // Tên phụ tuỳ biến (Settings > Extra Names): lưu theo id trường trong stormMeta.extraNames.
    container.querySelectorAll('.log-input-extra').forEach(input => {
        input.addEventListener('input', () => {
            const trk = appState.tracksList[parseInt(input.getAttribute('data-idx'))];
            if (!trk) return;
            if (!trk.stormMeta) trk.stormMeta = {};
            if (!trk.stormMeta.extraNames) trk.stormMeta.extraNames = {};
            const v = input.value.trim();
            if (v) trk.stormMeta.extraNames[input.getAttribute('data-xid')] = v;
            else delete trk.stormMeta.extraNames[input.getAttribute('data-xid')];
            requestRedraw();
        });
        input.addEventListener('change', () => saveState());
    });

    // Tên NCHMF: chỉ hiện trên bản đồ khi bão đang nằm trong vùng Biển Đông (isGeoInNCHMF, basins.js).
    container.querySelectorAll('.log-input-nchmf').forEach(input => {
        input.addEventListener('input', () => {
            const idx = parseInt(input.getAttribute('data-idx'));
            const trk = appState.tracksList[idx];
            if (!trk) return;
            if (!trk.stormMeta) trk.stormMeta = {};
            const normalized = normalizeNchmfName(input.value);
            trk.stormMeta.nchmfName = normalized === '' ? null : normalized;
            requestRedraw();
        });
        input.addEventListener('change', () => {
            const idx = parseInt(input.getAttribute('data-idx'));
            const trk = appState.tracksList[idx];
            if (trk?.stormMeta?.nchmfName) input.value = trk.stormMeta.nchmfName;
            saveState();
        });
    });

    // Số hiệu ATNĐ: nhập SỐ -> số nguyên dương (hậu tố basin W/E/L/... tự ghép khi hiển thị);
    // nhập CHỮ -> giữ nguyên chữ và KHÔNG ghép hậu tố.
    container.querySelectorAll('.log-input-td-number').forEach(input => {
        const parse = (final) => {
            const raw = String(input.value || '').trim();
            if (!raw) return null;
            if (/^\d+$/.test(raw)) {
                const n = Math.max(1, Math.floor(Number(raw)));
                if (final) input.value = String(n);
                return n;
            }
            return raw;
        };
        const store = (final) => {
            const idx = parseInt(input.getAttribute('data-idx'));
            if (!appState.tracksList[idx]) return false;
            if (!appState.tracksList[idx].stormMeta) appState.tracksList[idx].stormMeta = {};
            appState.tracksList[idx].stormMeta.tdNumber = parse(final);
            return true;
        };
        input.addEventListener('input', () => { if (store(false)) requestRedraw(); });
        input.addEventListener('change', () => { if (store(true)) saveState(); });
    });

    // Lắng nghe sự kiện đổi Thời Gian Xuất Phát từng bão.
    // Dùng DD/MM/YYYY HH:mm cố định để tránh trình duyệt tự đổi sang MM/DD/YYYY.
    container.querySelectorAll('.log-input-time').forEach(input => {
        const commit = () => {
            const idx = parseInt(input.getAttribute('data-idx'));
            if (!appState.tracksList[idx]) return;
            const parsed = parseTrackDateTimeDisplay(input.value);
            if (!parsed) {
                input.value = formatTrackDateTimeDisplay(appState.tracksList[idx].startTime);
                return;
            }
            appState.tracksList[idx].startTime = parsed;
            input.value = formatTrackDateTimeDisplay(parsed);
            saveState();
            requestRedraw();
        };
        input.addEventListener('change', commit);
        input.addEventListener('blur', commit);
    });

    container.querySelectorAll('.node-editor-open').forEach(btn => {
        btn.addEventListener('click', e => openNodeEditor(parseInt(e.currentTarget.getAttribute('data-idx'))));
    });

    // Sự kiện Chọn Bão
    container.querySelectorAll('.btn-select').forEach(btn => {
        btn.addEventListener('click', (e) => {
            appState.activeTrackIndex = parseInt(e.target.getAttribute('data-idx'));
            appState.activeNodeRef = null;
            logModal.style.display = 'none';
            requestRedraw();
        });
    });

    // Sự kiện Xóa Bão
    container.querySelectorAll('.btn-del').forEach(btn => {
        btn.addEventListener('click', (e) => {
            saveState();
            const idx = parseInt(e.target.getAttribute('data-idx'));
            appState.tracksList.splice(idx, 1);
            if (appState.activeTrackIndex === idx) {
                appState.activeTrackIndex = appState.tracksList.length > 0 ? Math.min(idx, appState.tracksList.length - 1) : -1;
            } else if (appState.activeTrackIndex > idx) {
                appState.activeTrackIndex--;
            }
            saveState();
            renderLogList();
            requestRedraw();
        });
    });

    container.querySelectorAll('.btn-merge').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const idx = parseInt(e.currentTarget.getAttribute('data-idx'));
            if (mergePickIdx === -1) { mergePickIdx = idx; renderLogList(); return; }
            if (mergePickIdx === idx) { mergePickIdx = -1; renderLogList(); return; }
            const a = mergePickIdx;
            mergePickIdx = -1;
            mergeTracks(a, idx);
        });
    });
    container.querySelectorAll('.btn-commit-time').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const trk = appState.tracksList[parseInt(e.currentTarget.getAttribute('data-idx'))];
            if (!trk) return;
            saveState();
            const n = commitTimelessNodes(trk);
            saveState();
            renderLogList();
            requestRedraw();
            if (n) mergeNotify(mergeL(`Đã chốt giờ cho ${n} node.`, `Committed times for ${n} node(s).`));
        });
    });
    container.querySelectorAll('.btn-split').forEach(btn => {
        btn.addEventListener('click', (e) => splitTrackAtActiveNode(parseInt(e.currentTarget.getAttribute('data-idx'))));
    });
}

// ================= HỢP / TÁCH TRACK =================
// Hợp: 2 track phải KHÔNG chồng thời gian (track trước kết thúc trước khi track sau bắt đầu)
//. Tách: tại node đang chọn trên đường chính.
let mergePickIdx = -1;

function mergeL(vi, en) { return appState.currentLang === 'vi' ? vi : en; }
function mergeNotify(msg) {
    if (typeof showNotification === 'function') showNotification(msg); else window.AppDialog.alert({ message: msg });
}
function fmtMergeTime(ms) { return new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'; }

// Mốc giờ (ms) của từng node chính (past + future) — cùng quy tắc với Node Editor.
function getTrackPointTimesMs(track) {
    const pts = [...(track?.pastPoints || []), ...(track?.futurePoints || [])];
    const segMs = (appState.hoursPerTrackSegment || 6) * 3600000;
    const first = pts[0];
    let base;
    if (Number.isFinite(first?.timeMs)) base = first.timeMs;
    else if (first?.ibtracsTime && Number.isFinite(Date.parse(first.ibtracsTime))) base = Date.parse(first.ibtracsTime);
    else base = getValidTrackStartTimeMs(track, Date.now());
    return pts.map((p, i) => {
        if (Number.isFinite(p?.timeMs)) return p.timeMs;
        const t = Date.parse(p?.ibtracsTime || '');
        if (Number.isFinite(t)) return t;
        return base + i * segMs;
    });
}

// Gắn timeMs cố định cho mọi node (để giữ đúng mốc giờ sau khi nối / tách).
function stampTrackTimes(track) {
    const times = getTrackPointTimesMs(track);
    [...(track.pastPoints || []), ...(track.futurePoints || [])].forEach((p, i) => {
        if (!Number.isFinite(p.timeMs)) p.timeMs = times[i];
    });
    return times;
}

// ---- Node "chưa có giờ" (đặt bằng Shift + click) ---------------------------------------
// p.noTime === true: giờ của node chỉ là TẠM, sẽ được tính lại mỗi lần Merge:
//   • chỉ có mốc ở phía trước (nối thêm vào cuối track đã biết) → mốc trước + k × bước
//   • chỉ có mốc ở phía sau (nối vào đầu track)                  → mốc sau − k × bước
//   • nằm giữa 2 mốc đã biết                                      → chia đều (cách đều nhau)
// Giờ chỉ là TẠM (node vẽ mờ) — chỉ khi người dùng bấm nút "Chốt giờ" trong Storm Log mới chốt (commitTimelessNodes).
function isTimelessPoint(p) { return p?.noTime === true; }

function getTrackMainPoints(track) { return [...(track?.pastPoints || []), ...(track?.futurePoints || [])]; }

// Giờ "thật" của từng node trên đường chính; node noTime → null.
function getTrackAnchorTimesMs(track) {
    const times = getTrackPointTimesMs(track);
    return getTrackMainPoints(track).map((p, i) => isTimelessPoint(p) ? null : times[i]);
}

function mergeAnchorRange(times) {
    const k = times.filter(Number.isFinite);
    return k.length ? { start: Math.min(...k), end: Math.max(...k) } : null;
}

function mergeWorldDist(p, q) {
    let dx = Math.abs(p.x - q.x);
    const w = (typeof isBgLoaded !== 'undefined' && isBgLoaded && bgImage.width > 0) ? bgImage.width : 0;
    if (w && dx > w / 2) dx = w - dx;
    return Math.hypot(dx, p.y - q.y);
}

// Điền giờ cho các đoạn node noTime liên tiếp trên đường chính của track (đã ghép xong).
function fillTimelessRuns(track) {
    const pts = getTrackMainPoints(track);
    const n = pts.length;
    if (!n) return;
    const segMs = (appState.hoursPerTrackSegment || 6) * 3600000;
    const known = pts.map(p => (!isTimelessPoint(p) && Number.isFinite(p.timeMs)) ? p.timeMs : null);

    if (!known.some(Number.isFinite)) {
        // Cả track chưa có mốc nào: đánh số liên tục từ giờ bắt đầu (giữ cờ noTime).
        const base = Number.isFinite(pts[0].timeMs) ? pts[0].timeMs : getValidTrackStartTimeMs(track, Date.now());
        pts.forEach((p, i) => { p.timeMs = base + i * segMs; });
        return;
    }
    const filled = fillTimelessTimes(known, segMs);
    pts.forEach((p, i) => {
        if (Number.isFinite(known[i])) return;
        p.timeMs = filled[i];
        if (isTimelessPoint(p)) p.noTime = true;   // giờ tạm — chỉ chốt khi bấm nút Chốt giờ
        if (p.ibtracsTime) p.ibtracsTime = new Date(filled[i]).toISOString();
    });
}

// Nút "Chốt giờ" (Storm Log): chốt giờ tạm của track → node hết mờ, giờ (timeMs) trở thành giờ thật. Trả về số node đã chốt.
function commitTimelessNodes(track) {
    const pts = getTrackMainPoints(track).filter(isTimelessPoint);
    if (!pts.length) return 0;
    const times = stampTrackTimes(track);
    getTrackMainPoints(track).forEach((p, i) => { if (isTimelessPoint(p)) { p.timeMs = times[i]; delete p.noTime; } });
    return pts.length;
}

function validateTrackMerge(a, b) {
    const pa = getTrackMainPoints(a), pb = getTrackMainPoints(b);
    if (!pa.length || !pb.length) return { ok: false, msg: mergeL('Track rỗng, không hợp được.', 'An empty track cannot be merged.') };
    const ra = mergeAnchorRange(getTrackAnchorTimesMs(a));
    const rb = mergeAnchorRange(getTrackAnchorTimesMs(b));
    if (!ra || !rb) {
        // Có track hoàn toàn chưa có giờ (toàn node Shift) → không so giờ được; xác định thứ tự theo
        // khoảng cách: đầu nào của track này gần đầu nào của track kia nhất thì nối ở đó.
        const dAB = mergeWorldDist(pa[pa.length - 1], pb[0]);   // a trước, b sau
        const dBA = mergeWorldDist(pb[pb.length - 1], pa[0]);   // b trước, a sau
        return dAB <= dBA ? { ok: true, first: a, second: b } : { ok: true, first: b, second: a };
    }
    const aFirst = ra.start <= rb.start;
    const [first, second, r1, r2] = aFirst ? [a, b, ra, rb] : [b, a, rb, ra];
    // Cho phép chồng thời gian: node trùng giờ sẽ bị ghi đè bằng node của track sau (xem mergeTracks).
    if (r2.end <= r1.end) {
        return { ok: false, msg: mergeL(
            `Không hợp lệ: track sau nằm gọn trong track trước (kết thúc ${fmtMergeTime(r2.end)} ≤ ${fmtMergeTime(r1.end)}).`,
            `Invalid: the second track lies entirely within the first (ends ${fmtMergeTime(r2.end)} ≤ ${fmtMergeTime(r1.end)}).`) };
    }
    return { ok: true, first, second };
}

// Khoá sắp xếp khi ghép: node có giờ → giờ của nó; node noTime → bám theo node có giờ đứng trước
// (hoặc đứng sau nếu nằm ở đầu) để giữ nguyên vị trí tương đối, không bị xáo trộn.
function mergeSortKeys(list) {
    const keys = list.map(p => isTimelessPoint(p) || !Number.isFinite(p.timeMs) ? null : p.timeMs);
    let last = null, run = 0;
    for (let i = 0; i < keys.length; i++) {
        if (keys[i] != null) { last = keys[i]; run = 0; }
        else if (last != null) keys[i] = last + (++run);
    }
    let nextKey = null; run = 0;
    for (let i = keys.length - 1; i >= 0; i--) {
        if (Number.isFinite(list[i].timeMs) && !isTimelessPoint(list[i])) { nextKey = list[i].timeMs; run = 0; }
        else if (keys[i] == null) keys[i] = nextKey != null ? nextKey - (++run) : i;
    }
    return keys;
}

function mergeTracks(idxA, idxB) {
    const A = appState.tracksList[idxA], B = appState.tracksList[idxB];
    if (!A || !B) return;
    const v = validateTrackMerge(A, B);
    if (!v.ok) { renderLogList(); mergeNotify(v.msg); return; }
    const { first, second } = v;

    saveState();
    stampTrackTimes(first);
    stampTrackTimes(second);

    // Node của track trước trùng giờ với node track sau (hoặc nằm từ đầu phần dự báo của track sau
    // trở đi) bị bỏ — dùng node (tọa độ...) của track sau ghi đè, không cảnh báo.
    // Chỉ các node CÓ GIỜ THẬT mới tham gia việc "trùng giờ → ghi đè"; node noTime luôn được giữ
    // (giờ của chúng được tính lại ở fillTimelessRuns bên dưới).
    const secondAnchor = getTrackAnchorTimesMs(second).filter(Number.isFinite);
    const secondTimes = new Set(secondAnchor);
    const secondFirstFuture = second.futurePoints.find(pt => !isTimelessPoint(pt));
    const cutoff = secondFirstFuture ? secondFirstFuture.timeMs : Infinity;
    const firstAllRaw = [...first.pastPoints, ...first.futurePoints];
    const firstAll = firstAllRaw.filter(pt => isTimelessPoint(pt) || (!secondTimes.has(pt.timeMs) && pt.timeMs < cutoff));
    const overwritten = firstAllRaw.length - firstAll.length;
    const secondFirstPt = second.pastPoints[0] || second.futurePoints[0];
    const secondName = String(second.name || '').trim();
    if (secondFirstPt && secondName && !/^\d+$/.test(secondName)
        && secondName !== String(first.name || '').trim() && !secondFirstPt.nameOv) {
        secondFirstPt.nameOv = secondName;     // đổi tên giữa chừng theo cơ chế nameOv có sẵn
    }

    const combinedPast = [...firstAll, ...second.pastPoints];
    const sortKeys = mergeSortKeys(combinedPast);
    first.pastPoints = combinedPast.map((pt, i) => ({ pt, k: sortKeys[i] })).sort((x, y) => x.k - y.k).map(o => o.pt);
    first.futurePoints = [...second.futurePoints];
    fillTimelessRuns(first);   // điền giờ cho node Shift: cuối → cộng, đầu → lùi, giữa 2 mốc → chia đều
    first.futureBranches = Array.isArray(second.futureBranches) ? second.futureBranches : [];
    first.isFinished = !!second.isFinished;
    if (!first.stormMeta) first.stormMeta = {};
    const winds = [first.stormMeta.vmaxKt, second.stormMeta?.vmaxKt].filter(Number.isFinite);
    const pres = [first.stormMeta.pminMb, second.stormMeta?.pminMb].filter(Number.isFinite);
    if (winds.length) first.stormMeta.vmaxKt = Math.max(...winds);
    if (pres.length) first.stormMeta.pminMb = Math.min(...pres);
    if (!first.stormMeta.pagasaName && second.stormMeta?.pagasaName) first.stormMeta.pagasaName = second.stormMeta.pagasaName;
    if (!first.stormMeta.nchmfName && second.stormMeta?.nchmfName) first.stormMeta.nchmfName = second.stormMeta.nchmfName;
    if (second.stormMeta?.extraNames) first.stormMeta.extraNames = Object.assign({}, second.stormMeta.extraNames, first.stormMeta.extraNames || {});
    const t0 = getTrackPointTimesMs(first)[0];
    if (Number.isFinite(t0)) first.startTime = new Date(t0).toISOString();

    const secondIdx = appState.tracksList.indexOf(second);
    appState.tracksList.splice(secondIdx, 1);
    appState.activeTrackIndex = appState.tracksList.indexOf(first);
    appState.activeNodeRef = null;
    appState.hoverNodeRef = null;
    appState.activeForecastBranch = null;

    saveState();
    renderLogList();
    requestRedraw();
    mergeNotify(mergeL(`Đã hợp track (${firstAll.length} + ${second.pastPoints.length + second.futurePoints.length} node${overwritten ? `, ghi đè ${overwritten} node trùng` : ''}).`,
                       `Tracks merged (${firstAll.length} + ${second.pastPoints.length + second.futurePoints.length} nodes${overwritten ? `, ${overwritten} overlapping overwritten` : ''}).`));
}

function splitTrackAtActiveNode(idx) {
    const trk = appState.tracksList[idx];
    const node = appState.activeNodeRef;
    if (!trk) return;
    const pl = trk.pastPoints.length;
    const all = [...trk.pastPoints, ...trk.futurePoints];
    const i = node ? all.indexOf(node) : -1;
    if (i < 0) {
        mergeNotify(mergeL('Hãy chọn 1 node trên ĐƯỜNG CHÍNH của track này (trên bản đồ) rồi bấm Split.',
                           'Select a node on this track\'s MAIN line (on the map) first, then click Split.'));
        return;
    }
    if (i < 1 || i > all.length - 3) {
        mergeNotify(mergeL('Mỗi phần sau khi tách phải có ít nhất 2 node.', 'Each part must keep at least 2 nodes.'));
        return;
    }

    saveState();
    const times = stampTrackTimes(trk);
    const originIdx = (pl > 0 && trk.futurePoints.length > 0) ? pl - 1 : 0;
    const past = trk.pastPoints, fut = trk.futurePoints;
    const aPast = past.filter((_, k) => k <= i), bPast = past.filter((_, k) => k > i);
    const aFut = fut.filter((_, k) => pl + k <= i), bFut = fut.filter((_, k) => pl + k > i);
    const branches = Array.isArray(trk.futureBranches) ? trk.futureBranches : [];

    const meta = Object.assign({}, trk.stormMeta || {});
    if (meta.extraNames) meta.extraNames = Object.assign({}, meta.extraNames);
    meta.tdNumber = null;
    meta.pagasaName = null;
    meta.nchmfName = null;
    const newTrack = {
        name: getNextNameFromBank() || '',
        pastPoints: bPast,
        futurePoints: bFut,
        futureBranches: originIdx > i ? branches : [],
        isFinished: !!trk.isFinished,
        stormMeta: meta,
        startTime: new Date(times[i + 1]).toISOString()
    };
    trk.pastPoints = aPast;
    trk.futurePoints = aFut;
    trk.futureBranches = originIdx <= i ? branches : [];

    appState.tracksList.splice(idx + 1, 0, newTrack);
    appState.activeNodeRef = null;
    appState.hoverNodeRef = null;
    appState.activeForecastBranch = null;

    saveState();
    renderLogList();
    requestRedraw();
    mergeNotify(mergeL(`Đã tách track tại node ${i + 1}: ${aPast.length + aFut.length} + ${bPast.length + bFut.length} node.`,
                       `Track split at node ${i + 1}: ${aPast.length + aFut.length} + ${bPast.length + bFut.length} nodes.`));
}

setupNameBank();

function normalizePointStatus(point) {
    if (!point) return 'TROPICAL';
    if (point.status === 'TROPICAL' || point.status === 'SUBTROPICAL' || point.status === 'EXTRATROPICAL') {
        return point.status;
    }
    const inten = String(point.intensity || '').toUpperCase();
    if (inten === 'EX') return 'EXTRATROPICAL';
    if (inten === 'SD' || inten === 'SS') return 'SUBTROPICAL';
    return 'TROPICAL';
}

function normalizePointIntensityForSelect(intensity) {
    const k = String(intensity || 'TD').toUpperCase();
    if (k === 'SD') return 'TD';
    if (k === 'SS') return 'TS';
    if (k === 'EX' || k === 'REM' || k === 'LOW') return 'UNK';
    if (['UNK', 'TD', 'TS', 'CAT1', 'CAT2', 'CAT3', 'CAT4', 'CAT5'].includes(k)) return k;
    return 'UNK';
}

function createTrackPoint(x, y, intensity, status) {
    return {
        x,
        y,
        intensity: intensity || 'TD',
        status: status || 'TROPICAL',
        trackPointSource: 'MANUAL_TRACK'
    };
}

// ĐÃ GỠ luật "2 điểm đầu của track tự vẽ phải là L" (chỉ còn là chuyện của lúc import).
// Giữ các hàm bên dưới để không vỡ chỗ gọi, nhưng COUNT = 0 nên chúng không làm gì nữa.
const MANUAL_START_LOW_COUNT = 0;
const MANUAL_START_LOW_MAX_KT = 33;
function isManualDrawnTrack(track) {
    return !!track && track.stormMeta?.source === 'MANUAL';
}
function getManualStartLowPoints(track) {
    if (!isManualDrawnTrack(track)) return [];
    return [...(track.pastPoints || []), ...(track.futurePoints || [])].slice(0, MANUAL_START_LOW_COUNT);
}
function isManualStartLowPoint(track, point) {
    return !!point && getManualStartLowPoints(track).includes(point);
}
function enforceManualTrackStartLow(track) {
    let changed = false;
    getManualStartLowPoints(track).forEach(p => {
        if (p.intensity !== 'LOW') { p.intensity = 'LOW'; changed = true; }
        const w = Number(p.windKt);
        if (Number.isFinite(w) && w > MANUAL_START_LOW_MAX_KT) {
            p.windKt = MANUAL_START_LOW_MAX_KT;
            p.windGeneratedKph = undefined;
            changed = true;
        }
    });
    return changed;
}

function clampCamera() {
    if (!isBgLoaded) return;
    if (appState.cameraZoom < MIN_ZOOM) appState.cameraZoom = MIN_ZOOM;
    if (appState.cameraZoom > 30) appState.cameraZoom = 30;

    const viewH = canvas.clientHeight || canvas.height;
    let scaledHeight = bgImage.height * appState.cameraZoom;
    if (scaledHeight > viewH) {
        if (appState.cameraOffset.y > 0) appState.cameraOffset.y = 0;
        if (appState.cameraOffset.y < viewH - scaledHeight) appState.cameraOffset.y = viewH - scaledHeight;
    } else {
        appState.cameraOffset.y = (viewH - scaledHeight) / 2;
    }
}

function createNewTrack() {
    saveState();
    const newTrack = { name: getNextNameFromBank(), pastPoints: [], futurePoints: [], futureBranches: [], isFinished: false, stormMeta: { vmaxKt: null, pminMb: null, basin: null, tdNumber: null, source: 'MANUAL' } };
    appState.tracksList.push(newTrack);
    appState.activeTrackIndex = appState.tracksList.length - 1;
    appState.activeNodeRef = null;
    renderNameBank();
    if (logModal.style.display === 'flex') renderLogList();
    requestRedraw();
}

function resetAll() {
    saveState();
    appState.tracksList = [];
    deselectActiveTrack();
    saveState();
    if (logModal.style.display === 'flex') renderLogList();
    requestRedraw();
}

function resetCamera() {
    if (isBgLoaded) {
        const viewW = canvas.clientWidth || canvas.width;
        const viewH = canvas.clientHeight || canvas.height;
        const hRatio = viewW / bgImage.width;
        const vRatio = viewH / bgImage.height;
        appState.cameraZoom = Math.max(MIN_ZOOM, Math.min(hRatio, vRatio));
        appState.cameraOffset.x = (viewW - bgImage.width * appState.cameraZoom) / 2;
        appState.cameraOffset.y = (viewH - bgImage.height * appState.cameraZoom) / 2;
    } else {
        appState.cameraZoom = MIN_ZOOM; appState.cameraOffset = { x: 0, y: 0 };
    }
    requestRedraw();
}

document.getElementById('btnNewTrack').addEventListener('click', () => {
    deselectActiveTrack();
});
document.getElementById('btnReset').addEventListener('click', () => {
    resetAll();
});

function toWorldCoords(screenX, screenY) {
    let wx = (screenX - appState.cameraOffset.x) / appState.cameraZoom;
    let wy = (screenY - appState.cameraOffset.y) / appState.cameraZoom;
    if (isBgLoaded && bgImage.width > 0) {
        wx = ((wx % bgImage.width) + bgImage.width) % bgImage.width;
    }
    return { x: wx, y: wy };
}

function getPointUnderMouse(worldPos) {
    if (!worldPos || !isBgLoaded) return null;

    const nk = Number(appState.nodeScale) || 1;
    const hitRadius = Math.max(12 / appState.cameraZoom, 6 * nk);
    const hitRadiusSq = hitRadius * hitRadius;
    const mapW = bgImage.width;
    const halfMapW = mapW / 2;

    // Avoid [...pastPoints, ...futurePoints] here: this runs on every mousemove.
    for (let tIdx = 0; tIdx < appState.tracksList.length; tIdx++) {
        if (appState.isSingleTrackMode && tIdx !== appState.activeTrackIndex) continue;

        const trk = appState.tracksList[tIdx];
        const past = trk.pastPoints;
        const future = trk.futurePoints;

        for (let i = 0; i < past.length; i++) {
            const p = past[i];
            let dx = Math.abs(p.x - worldPos.x);
            if (dx > halfMapW) dx = mapW - dx;
            const dy = Math.abs(p.y - worldPos.y);
            if (dx * dx + dy * dy <= hitRadiusSq) return { point: p, trackIndex: tIdx };
        }

        for (let i = 0; i < future.length; i++) {
            const p = future[i];
            let dx = Math.abs(p.x - worldPos.x);
            if (dx > halfMapW) dx = mapW - dx;
            const dy = Math.abs(p.y - worldPos.y);
            if (dx * dx + dy * dy <= hitRadiusSq) return { point: p, trackIndex: tIdx };
        }

        if (Array.isArray(trk.futureBranches)) {
            for (const branch of trk.futureBranches) {
                if (!Array.isArray(branch)) continue;
                for (let i = 0; i < branch.length; i++) {
                    const p = branch[i];
                    let dx = Math.abs(p.x - worldPos.x);
                    if (dx > halfMapW) dx = mapW - dx;
                    const dy = Math.abs(p.y - worldPos.y);
                    if (dx * dx + dy * dy <= hitRadiusSq) return { point: p, trackIndex: tIdx };
                }
            }
        }
    }
    return null;
}

// --- NHÁNH NÓN DỰ BÁO (nhiều nón cùng chung 1 điểm gốc) ---
// "Điểm gốc nón" = điểm quá khứ cuối cùng (pastPoints cuối), khi track đã có
// ít nhất 1 điểm dự báo (futurePoints) — tức là đã có 1 cái nón đang tồn tại.
//
// FIX: track KHÔNG có track quá khứ (pastPoints rỗng) — ví dụ bão mới được vẽ
// thẳng bằng các điểm dự báo, chưa từng có điểm quá khứ nào — vẫn cần có gốc
// để tách nhánh. Trường hợp này dùng futurePoints[0] (điểm dự báo ĐẦU TIÊN,
// coi như "vị trí hiện tại") làm gốc thay thế. Trước đây hàm này luôn đòi
// pastPoints.length > 0, nên với track kiểu này trackHasForecastCone() luôn
// trả về false → Shift+chuột phải không bao giờ tách được nhánh mới, chỉ nối
// vào nhánh đang chọn như chuột phải thường (xem addForecastBranchWithPoint
// bị bỏ qua trong nhánh mouseup).
function getConeOriginPoint(track) {
    if (!track || !Array.isArray(track.pastPoints) || !Array.isArray(track.futurePoints)) return null;
    if (track.pastPoints.length > 0 && track.futurePoints.length > 0) {
        return track.pastPoints[track.pastPoints.length - 1];
    }
    if (track.pastPoints.length === 0 && track.futurePoints.length > 0) {
        return track.futurePoints[0];
    }
    return null;
}

function trackHasForecastCone(track) {
    return getConeOriginPoint(track) !== null;
}

// Shift + chuột phải khi đang đặt điểm dự báo: tách ngay 1 nhánh nón mới,
// dùng chung điểm gốc (điểm quá khứ cuối cùng) với nhánh chính/các nhánh cũ,
// và điểm vừa click trở thành điểm đầu tiên của nhánh đó. Nhánh mới lập tức
// được đặt làm nhánh "đang chọn".
function addForecastBranchWithPoint(track, point) {
    saveState();
    if (!Array.isArray(track.futureBranches)) track.futureBranches = [];
    const branch = [point];
    track.futureBranches.push(branch);
    appState.activeForecastBranch = branch;
    appState.activeNodeRef = point;
    saveState();
    requestRedraw();
}

// Thêm 1 điểm dự báo (chuột phải, không giữ shift) — nối vào nhánh đang
// "được chọn" (appState.activeForecastBranch, chọn bằng cách click vào 1 điểm
// thuộc nhánh đó — xem mousedown). Nếu không có nhánh nào đang chọn (mặc định,
// hoặc điểm được chọn thuộc nhánh chính) thì rơi về hành vi cũ: nối vào
// futurePoints (nhánh chính).
function insertForecastPoint(track, newPoint) {
    const branches = Array.isArray(track.futureBranches) ? track.futureBranches : [];
    const targetIsBranch = appState.activeForecastBranch && branches.includes(appState.activeForecastBranch);

    if (targetIsBranch) {
        const branch = appState.activeForecastBranch;
        const idx = appState.activeNodeRef ? branch.indexOf(appState.activeNodeRef) : -1;
        saveState();
        if (idx !== -1) branch.splice(idx + 1, 0, newPoint);
        else branch.push(newPoint);
        appState.activeNodeRef = newPoint;
        saveState();
        return;
    }
    insertPointToTrack(track, newPoint, false);
}

function insertPointToTrack(track, newPoint, isPast) {
    saveState();
    if (!appState.activeNodeRef) {
        if (isPast) track.pastPoints.push(newPoint);
        else track.futurePoints.push(newPoint);
        appState.activeNodeRef = newPoint;
        saveState();
        return;
    }

    let idxPast = track.pastPoints.indexOf(appState.activeNodeRef);
    let idxFut = track.futurePoints.indexOf(appState.activeNodeRef);

    if (idxPast !== -1) {
        if (isPast) track.pastPoints.splice(idxPast + 1, 0, newPoint);
        else {
            let moved = track.pastPoints.splice(idxPast + 1);
            track.futurePoints = [newPoint, ...moved, ...track.futurePoints];
        }
    } else if (idxFut !== -1) {
        if (!isPast) track.futurePoints.splice(idxFut + 1, 0, newPoint);
        else {
            let moved = track.futurePoints.splice(0, idxFut + 1);
            track.pastPoints.push(...moved, newPoint);
        }
    } else {
        if (isPast) track.pastPoints.push(newPoint);
        else track.futurePoints.push(newPoint);
    }
    appState.activeNodeRef = newPoint;
    saveState();
}

let mousePos = null;
let worldMousePos = null;
let isPanning = false;
let startPan = { x: 0, y: 0, screenX: 0, screenY: 0 };
let hasMoved = false;

let isRadiusDragging = false;
let radiusTargetType = 34; // ngưỡng gió đang kéo: 34 / 50 (Ctrl) / 64 (Shift)

window.addEventListener('contextmenu', (e) => e.preventDefault());

// Keyboard zoom: - zooms out; + or = zooms in.
// Use the canvas center as the anchor so keyboard zoom is predictable and does not
// depend on the mouse position. Numpad +/- are supported as well.
window.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;

    const zoomIn = e.key === '+' || e.key === '=' || e.code === 'NumpadAdd';
    const zoomOut = e.key === '-' || e.code === 'NumpadSubtract';
    if (!zoomIn && !zoomOut) return;

    const modalIds = ['helpModal', 'logModal', 'settingsModal', 'readmeModal', 'welcomeModal'];
    if (modalIds.some(id => { const el = document.getElementById(id); return el && el.style.display === 'flex'; })) return;

    e.preventDefault();
    cancelSmoothZoom();
    const viewW = canvas.clientWidth || canvas.width;
    const viewH = canvas.clientHeight || canvas.height;
    const oldZoom = appState.cameraZoom;
    const factor = zoomIn ? 1.12 : 0.88;
    let newZoom = oldZoom * factor;
    newZoom = Math.max(MIN_ZOOM, Math.min(30, newZoom));

    // Keep the canvas center fixed in screen space.
    const centerX = viewW / 2;
    const centerY = viewH / 2;
    appState.cameraOffset.x = centerX - (centerX - appState.cameraOffset.x) * (newZoom / oldZoom);
    appState.cameraOffset.y = centerY - (centerY - appState.cameraOffset.y) * (newZoom / oldZoom);
    appState.cameraZoom = newZoom;

    // Manual zoom should not break follow mode: the next follow frame keeps the
    // newly selected zoom while re-centering the storm.
    if (typeof clampCamera === 'function') clampCamera();
    if (typeof requestRedraw === 'function') requestRedraw();
}, { passive: false });

// Smooth Zoom (Settings > Map & Camera): mỗi nấc cuộn chỉ đặt zoom ĐÍCH; một vòng rAF riêng nội suy
// zoom hiện tại tới đích theo kiểu ease, giữ điểm dưới con trỏ đứng yên.
// Cuộn liên tiếp thì đích được nhân dồn và hoạt ảnh bắt đầu lại từ zoom hiện tại.
const SMOOTH_ZOOM_SEC = 0.1;
let smoothZoomAnim = null, smoothZoomRaf = 0;

function cancelSmoothZoom() {
    smoothZoomAnim = null;
    if (smoothZoomRaf) { cancelAnimationFrame(smoothZoomRaf); smoothZoomRaf = 0; }
}

function smoothZoomStep() {
    smoothZoomRaf = 0;
    const a = smoothZoomAnim;
    if (!a) return;
    const t = Math.max(0, Math.min(1, (performance.now() - a.startTime) / (SMOOTH_ZOOM_SEC * 1000)));
    const eased = 1 - Math.pow(1 - t, 3);   // ease-out cubic, giống hoạt ảnh ngắn của Auto Zoom
    const zoom = a.startZoom + (a.targetZoom - a.startZoom) * eased;
    appState.cameraZoom = zoom;
    appState.cameraOffset.x = a.mouseX - a.worldX * zoom;
    appState.cameraOffset.y = a.mouseY - a.worldY * zoom;
    clampCamera();
    requestRedraw();
    if (t < 1) smoothZoomRaf = requestAnimationFrame(smoothZoomStep);
    else smoothZoomAnim = null;
}

(function setupSmoothZoom() {
    const el = document.getElementById('smoothZoomSelect');
    if (!el) return;
    el.value = appState.smoothZoom ? 'on' : 'off';
    el.addEventListener('change', () => {
        appState.smoothZoom = (el.value === 'on');
        try { localStorage.setItem('smoothZoom', appState.smoothZoom ? 'on' : 'off'); } catch (err) {}
        if (!appState.smoothZoom) cancelSmoothZoom();
    });
})();

canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.12 : 0.88;
    const mouseX = e.offsetX;
    const mouseY = e.offsetY;

    if (appState.smoothZoom) {
        const baseZoom = smoothZoomAnim ? smoothZoomAnim.targetZoom : appState.cameraZoom;
        let target = baseZoom * zoomFactor;
        if (target < MIN_ZOOM) target = MIN_ZOOM;
        if (target > 30) target = 30;
        const curZoom = appState.cameraZoom || 1;
        smoothZoomAnim = {
            startTime: performance.now(),
            startZoom: curZoom,
            targetZoom: target,
            mouseX, mouseY,
            // điểm bản đồ đang nằm dưới con trỏ: giữ cố định trong suốt hoạt ảnh
            worldX: (mouseX - appState.cameraOffset.x) / curZoom,
            worldY: (mouseY - appState.cameraOffset.y) / curZoom
        };
        if (!smoothZoomRaf) smoothZoomRaf = requestAnimationFrame(smoothZoomStep);
        return;
    }

    let newZoom = appState.cameraZoom * zoomFactor;
    if (newZoom < MIN_ZOOM) newZoom = MIN_ZOOM;
    if (newZoom > 30) newZoom = 30;

    appState.cameraOffset.x = mouseX - (mouseX - appState.cameraOffset.x) * (newZoom / appState.cameraZoom);
    appState.cameraOffset.y = mouseY - (mouseY - appState.cameraOffset.y) * (newZoom / appState.cameraZoom);
    appState.cameraZoom = newZoom;

    clampCamera();
    requestRedraw();
}, { passive: false });

canvas.addEventListener('mousemove', (e) => {
    mousePos = { x: e.offsetX, y: e.offsetY };
    worldMousePos = toWorldCoords(e.offsetX, e.offsetY);

    if (isPanning) {
        if (Math.hypot(e.offsetX - startPan.screenX, e.offsetY - startPan.screenY) > 3) hasMoved = true;
        appState.cameraOffset.x = e.offsetX - startPan.x;
        appState.cameraOffset.y = e.offsetY - startPan.y;
        clampCamera();
        requestRedraw();
        return;
    }

    if (appState.draggedPoint) {
        if (Math.hypot(e.offsetX - startPan.screenX, e.offsetY - startPan.screenY) > 3) hasMoved = true;

        if (isRadiusDragging) {
            const dp = appState.draggedPoint;
            let dx = worldMousePos.x - dp.x;
            if (isBgLoaded && bgImage.width > 0 && Math.abs(dx) > bgImage.width / 2) dx -= Math.sign(dx) * bgImage.width;
            const dy = worldMousePos.y - dp.y;
            const dist = Math.hypot(dx, dy);
            // Góc phần tư theo hướng kéo: NE(0) SE(1) SW(2) NW(3)
            const quad = dx >= 0 ? (dy < 0 ? 0 : 1) : (dy >= 0 ? 2 : 3);
            WindField.migrateLegacy(dp);
            if (!dp.rq) dp.rq = {};
            if (!dp.rqSrc) dp.rqSrc = {};
            if (!dp.rq[radiusTargetType]) dp.rq[radiusTargetType] = [0, 0, 0, 0];
            if (!dp.rqSrc[radiusTargetType]) dp.rqSrc[radiusTargetType] = [];
            dp.rq[radiusTargetType][quad] = dist;
            dp.rqSrc[radiusTargetType][quad] = 'MANUAL';
        } else {
            appState.draggedPoint.x = worldMousePos.x;

            // --- GIỚI HẠN BÁN CẦU KHI KÉO ĐIỂM ---
            const trk = appState.tracksList[appState.activeTrackIndex];
            if (trk) {
                const hemi = getTrackHemisphere(trk);
                const equatorY = bgImage.height / 2;
                const margin = 2; // Khoảng đệm nhỏ tránh đè sát xích đạo

                if (hemi === 1) {
                    // Track thuộc Bắc bán cầu -> Giữ y ở nửa trên (y <= equatorY)
                    appState.draggedPoint.y = Math.min(worldMousePos.y, equatorY - margin);
                } else if (hemi === -1) {
                    // Track thuộc Nam bán cầu -> Giữ y ở nửa dưới (y >= equatorY)
                    appState.draggedPoint.y = Math.max(worldMousePos.y, equatorY + margin);
                } else {
                    appState.draggedPoint.y = worldMousePos.y;
                }
            } else {
                appState.draggedPoint.y = worldMousePos.y;
            }
        }
        requestRedraw();
        return;
    }

    {
        const hover = getPointUnderMouse(worldMousePos);
        const nextHover = hover ? hover.point : null;
        const hoverChanged = nextHover !== appState.hoverNodeRef;
        appState.hoverNodeRef = nextHover;

        if (hoverChanged && nextHover) {
            document.getElementById('intensitySelect').value = normalizePointIntensityForSelect(nextHover.intensity);
            const statusEl = document.getElementById('statusSelect');
            if (statusEl) statusEl.value = normalizePointStatus(nextHover);
        }
        if (hoverChanged) {
            canvas.style.cursor = nextHover ? 'pointer' : 'grab';
            requestRedraw();
        }
    }
});

canvas.addEventListener('mousedown', (e) => {
    cancelSmoothZoom();
    const wPos = toWorldCoords(e.offsetX, e.offsetY);
    hasMoved = false;
    startPan = { x: e.offsetX - appState.cameraOffset.x, y: e.offsetY - appState.cameraOffset.y, screenX: e.offsetX, screenY: e.offsetY };

    const hit = getPointUnderMouse(wPos);
    if (hit) {
        const hitTrack = appState.tracksList[hit.trackIndex];

        appState.activeTrackIndex = hit.trackIndex;
        appState.activeNodeRef = hit.point;
        appState.draggedPoint = hit.point;
        document.getElementById('intensitySelect').value = normalizePointIntensityForSelect(hit.point.intensity);
        const statusEl = document.getElementById('statusSelect');
        if (statusEl) statusEl.value = normalizePointStatus(hit.point);

        // Click vào 1 điểm sẽ luôn "chọn" đúng nhánh chứa điểm đó — nhánh phụ
        // nếu điểm nằm trong futureBranches, hoặc null (= nhánh chính/futurePoints)
        // nếu không. Nhánh đang chọn là nhánh sẽ nhận điểm dự báo tiếp theo
        // (chuột phải, không giữ shift) và được vẽ sáng hơn các nhánh khác.
        const clickedBranch = Array.isArray(hitTrack.futureBranches)
            ? hitTrack.futureBranches.find(b => Array.isArray(b) && b.includes(hit.point))
            : null;
        appState.activeForecastBranch = clickedBranch || null;

        if (e.button === 2) {
            isRadiusDragging = true;
            radiusTargetType = e.shiftKey ? 64 : (e.ctrlKey ? 50 : 34);
        } else if (e.button === 0) {
            isRadiusDragging = false;
        }
    } else {
        if (e.button === 0) {
            isPanning = true;
        }
    }
    requestRedraw();
});

canvas.addEventListener('mouseup', (e) => {
    const wPos = toWorldCoords(e.offsetX, e.offsetY);

    if (isPanning) {
        isPanning = false;
    }

    if (!hasMoved && !isRadiusDragging ) {
        // Double-click on empty space = deselect the active track.
        // Double-click on a point is ignored (no point-creation side effect).
        if (e.detail >= 2) {
            appState.draggedPoint = null;
            isRadiusDragging = false;
            if (!getPointUnderMouse(wPos)) {
                deselectActiveTrack();
            }
            return;
        }

        const hit = getPointUnderMouse(wPos);

        if (!hit) {
            if (appState.activeTrackIndex === -1) createNewTrack();
            const currentTrack = appState.tracksList[appState.activeTrackIndex];

            // --- BẮT ĐẦU: LOGIC KIỂM TRA VƯỢT XÍCH ĐẠO ---
            if (isBgLoaded) {
                const trackHemi = getTrackHemisphere(currentTrack);
                const equatorY = bgImage.height / 2;
                const newPointHemi = wPos.y < equatorY ? 1 : -1;

                // Nếu cơn bão đã xác định bán cầu (trackHemi !== 0)
                // và người dùng cố tình click đặt điểm sang bán cầu đối diện
                if (trackHemi !== 0 && trackHemi !== newPointHemi) {
                    showEquatorModal(); // Hiển thị popup cảnh báo

                    // Reset trạng thái kéo chuột và hủy việc đặt điểm
                    appState.draggedPoint = null;
                    isRadiusDragging = false;
                    return;
                }
            }
            // --- KẾT THÚC: LOGIC KIỂM TRA VƯỢT XÍCH ĐẠO ---

            const currentIntensity = document.getElementById('intensitySelect').value;
            const statusEl = document.getElementById('statusSelect');
            const currentStatus = statusEl ? statusEl.value : 'TROPICAL';
            const newPt = createTrackPoint(wPos.x, wPos.y, currentIntensity, currentStatus);
            // Giữ Shift khi đặt node = node CHƯA CÓ GIỜ (noTime). Giờ của nó chỉ được điền
            // lúc Merge vào track khác (xem fillTimelessRuns / mergeTracks).
            if (e.shiftKey) newPt.noTime = true;

            if (e.button === 0) {
                // Left click = normal/past track point.
                appState.activeForecastBranch = null;
                insertPointToTrack(currentTrack, newPt, true);
            } else if (e.button === 2) {
                if (e.shiftKey && trackHasForecastCone(currentTrack)) {
                    // Giữ Shift khi đặt điểm dự báo = tách 1 nhánh nón MỚI ngay
                    // tại điểm này (dùng chung gốc với nhánh chính/các nhánh cũ).
                    // Nhánh mới lập tức trở thành nhánh "đang chọn".
                    addForecastBranchWithPoint(currentTrack, newPt);
                } else {
                    // Right click (không giữ shift) = nối điểm vào nhánh đang
                    // chọn (xem insertForecastPoint) — mặc định là nhánh chính.
                    insertForecastPoint(currentTrack, newPt);
                }
            }
            // 2 điểm đầu của track tự vẽ luôn là L.
            enforceManualTrackStartLow(currentTrack);
        }
    }

    appState.draggedPoint = null;
    isRadiusDragging = false;
    requestRedraw();
});

document.getElementById('intensitySelect').addEventListener('change', (e) => {
    applyIntensityToHoverPoint(e.target.value);
});
const statusSelectEl = document.getElementById('statusSelect');
if (statusSelectEl) {
    statusSelectEl.addEventListener('change', (e) => {
        applyStatusToHoverPoint(e.target.value);
    });
}

// Trả về: 1 (Bắc bán cầu), -1 (Nam bán cầu), 0 (Track chưa có điểm nào)
function getTrackHemisphere(track) {
    const allPoints = [...track.pastPoints, ...track.futurePoints];
    if (allPoints.length === 0 || !isBgLoaded) return 0;
    const equatorY = bgImage.height / 2;
    // Tìm điểm đầu tiên không phải điểm đang kéo để làm chuẩn
    const basePoint = allPoints.find(p => p !== appState.draggedPoint) || allPoints[0];
    return basePoint.y < equatorY ? 1 : -1;
}

function getConeRatio(value) {
    if (value >= 0.06 && value <= 0.35) return 0.25;
    if (value > 0.35 && value <= 0.9) return 0.50;
    if (value > 0.9) return 1.00;
    return 0;
}

function createConePath(pointsList, mapW, realNodes) {
    if (pointsList.length < 2) return null;
    let localPoints = [{ ...pointsList[0] }];
    let currOffsetX = 0;

    if (mapW) {
        for (let i = 1; i < pointsList.length; i++) {
            let prev = localPoints[i - 1];
            let curr = pointsList[i];
            let diff = curr.x + currOffsetX - prev.x;
            if (diff > mapW / 2) currOffsetX -= mapW;
            else if (diff < -mapW / 2) currOffsetX += mapW;
            localPoints.push({
                x: curr.x + currOffsetX, y: curr.y, intensity: curr.intensity,
                // Giữ lại segIndexA/segT (nếu điểm này đến từ spline nội suy) — cần để
                // tính "chỉ số node thật" cho chế độ mở nón theo Node, không phụ thuộc
                // vào việc đường track đang bật hay tắt Curved Spline.
                segIndexA: curr.segIndexA, segT: curr.segT
            });
        }
    } else {
        localPoints = pointsList;
    }

    let totalDist = 0;
    let nodes = [];

    // "Điểm neo chỉ số node" — dùng để quy chỉ số node của localPoints[0] về 0,
    // BẤT KỂ localPoints[0] đến từ đâu trong track gốc. Khi bật Curved Spline,
    // segIndexA của các điểm nội suy là chỉ số TOÀN CỤC trong mảng gốc
    // [...pastPoints, ...futurePoints] (xem getSmoothSplinePoints) — nếu track có
    // càng nhiều điểm quá khứ thì segIndexA của điểm đầu tiên trong localPoints
    // (thường là điểm quá khứ cuối cùng, nối vào để nón liền mạch) càng lớn.
    // Trước đây code dùng thẳng segIndexA đó làm "chỉ số node thật" nên nón bị
    // cộng dồn theo SỐ ĐIỂM QUÁ KHỨ phía trước — càng nhiều track quá khứ, nón
    // càng phình to ngay từ node đầu, thậm chí nhảy vọt ngay ở node thứ 2 (do
    // node đầu bị ép cứng radius=2 rồi node kế tiếp bung ra kích thước "thật",
    // gây hình đầu to như con nòng nọc). Trừ đi điểm neo này để chỉ số node
    // luôn bắt đầu lại từ 0 tại localPoints[0], giống hệt cách chế độ tắt Curved
    // Spline vẫn tính (i=0 tại điểm bắt đầu của đoạn đang vẽ nón).
    const nodeIndexAnchor = (typeof localPoints[0]?.segIndexA === 'number')
        ? localPoints[0].segIndexA + (localPoints[0].segT || 0)
        : 0;

    // FIX "nón tự cộng thêm bán kính khi bật Curved + đặt điểm mới": chế độ mở
    // nón theo totalDist (nhánh else bên dưới) trước đây cộng dồn khoảng cách
    // giữa các MẪU SPLINE đã nội suy. Catmull-Rom dùng điểm nhìn trước (p3) để
    // tính tiếp tuyến, nên hễ thêm 1 điểm dự báo mới, đoạn cong CUỐI CÙNG (ngay
    // trước điểm mới) đổi hình dạng RETROACTIVELY dù các node cũ không hề dịch
    // chuyển — kéo theo totalDist của các mẫu trong đoạn đó đổi theo. Vì
    // getConeRatio() có ngưỡng bậc thang (0.25/0.50/1.00), chỉ cần totalDist
    // nhích qua 1 ngưỡng là bán kính cả đoạn nhảy vọt — nhìn như nón cũ "tự
    // phình ra". Tắt Curved thì hết vì lúc đó totalDist cộng thẳng trên các
    // node thật (ổn định, không qua spline).
    //
    // Fix: nếu có `realNodes` (mảng node THẬT — không qua spline, cùng hệ chỉ
    // số toàn cục với segIndexA), tính lại "quãng đường đã đi" bằng cách nội
    // suy trên khoảng cách ĐƯỜNG THẲNG giữa các node thật — giá trị này chỉ
    // phụ thuộc vị trí node thật, không đổi khi đường cong đổi hình dạng. Hình
    // dạng nón vẫn vẽ đúng theo đường cong (localPoints); chỉ công thức BÁN
    // KÍNH đổi nguồn dữ liệu sang thứ ổn định hơn.
    let realNodeDistAt = null;
    let realNodeAnchorDist = 0;
    if (Array.isArray(realNodes) && realNodes.length > 1) {
        const table = [0];
        for (let k = 1; k < realNodes.length; k++) {
            const dxr = realNodes[k].x - realNodes[k - 1].x;
            const dyr = realNodes[k].y - realNodes[k - 1].y;
            table.push(table[k - 1] + Math.hypot(dxr, dyr));
        }
        realNodeDistAt = (absIdx) => {
            const lo = Math.max(0, Math.min(table.length - 1, Math.floor(absIdx)));
            const hi = Math.min(table.length - 1, lo + 1);
            const frac = Math.max(0, Math.min(1, absIdx - lo));
            return table[lo] + (table[hi] - table[lo]) * frac;
        };
        realNodeAnchorDist = realNodeDistAt(nodeIndexAnchor);
    }

    // FIX "mở nón theo Node bị phình/bóp bất thường ở đoạn cong / spline dày":
    // công thức cũ tính "chỉ số node thật" bằng segIndexA + segT — segT là THAM
    // SỐ SPLINE (t chạy đều 0..1 qua SAMPLES_PER_SEGMENT mẫu/đoạn), KHÔNG PHẢI tỉ
    // lệ khoảng cách thật đã đi. Ở những đoạn track cong nhiều, các mẫu spline dồn
    // rất sát nhau về khoảng cách PIXEL dù segT vẫn tăng đều đặn từng bước như mọi
    // nơi khác — nghĩa là trên một đoạn cực ngắn (vài pixel), bán kính vẫn cộng
    // thêm đúng lượng "mỗi mẫu +nodeGrowth×50" y như đoạn thẳng bình thường, tạo
    // ra một vòng tròn mới lớn hơn hẳn ngay sát vòng trước — chính là cục phình/
    // bóp bất thường mà bro chỉ ra, và là NGUYÊN NHÂN GỐC của "cục bướu" từ đầu.
    //
    // Sửa: nội suy "chỉ số node thật" theo TỈ LỆ QUÃNG ĐƯỜNG CUNG THẬT đã đi
    // trong từng đoạn (giữa node thật k và k+1), thay vì theo segT. Cách này chỉ
    // quan tâm 2 node thật ở 2 đầu đoạn: quãng đường cung thật của TOÀN đoạn
    // (tổng khoảng cách pixel giữa các mẫu spline liên tiếp trong đoạn đó) làm
    // mẫu số, quãng đường đã đi tính từ đầu đoạn tới mẫu hiện tại làm tử số — nên
    // dù mẫu có dồn dày cỡ nào ở 1 khúc cong, phần bán kính cộng thêm tại đó vẫn
    // tỉ lệ ĐÚNG với khoảng cách pixel thật đã di chuyển, không còn phụ thuộc vào
    // số lượng mẫu/spline dày hay thưa nữa.
    let sampleArcDist = [0];
    for (let i = 1; i < localPoints.length; i++) {
        let dx = localPoints[i].x - localPoints[i - 1].x;
        let dy = localPoints[i].y - localPoints[i - 1].y;
        sampleArcDist.push(sampleArcDist[i - 1] + Math.hypot(dx, dy));
    }
    let segArcStart = new Map();
    let segArcEnd = new Map();
    {
        let prevSeg = null;
        const segRelStart = new Map(); // chỉ số node (tương đối) của mẫu ĐẦU TIÊN trong mỗi đoạn
        let lastIdxRel = 0;
        for (let i = 0; i < localPoints.length; i++) {
            let idx = (typeof localPoints[i].segIndexA === 'number')
                ? (localPoints[i].segIndexA + (localPoints[i].segT || 0)) - nodeIndexAnchor
                : i;
            let segK = Math.floor(idx + 1e-9);
            if (segK !== prevSeg) {
                segArcStart.set(segK, sampleArcDist[i]);
                segRelStart.set(segK, idx);
                if (prevSeg !== null) segArcEnd.set(prevSeg, sampleArcDist[i]);
                prevSeg = segK;
            }
            lastIdxRel = idx;
        }
        if (prevSeg !== null) {
            let endArc = sampleArcDist[sampleArcDist.length - 1];
            // Đoạn CUỐI có thể mới chỉ được vẽ MỘT PHẦN (mẫu cuối chưa chạm biên đoạn kế). Nếu coi mẫu cuối
            // là điểm kết thúc của cả đoạn (frac = 1) thì realNodeIndex bị làm tròn LÊN thành node kế tiếp
            // và bán kính đầu nón nhảy bậc. Với đoạn chưa trọn vẹn, ngoại suy quãng đường CUNG của cả đoạn
            // theo tỉ lệ tham số đã đi được để frac phản ánh đúng tiến độ thật. Đoạn đầy đủ thì không đổi.
            const startRel = segRelStart.get(prevSeg);
            const fullLen = (prevSeg + 1) - startRel;
            const doneLen = lastIdxRel - startRel;
            if (doneLen > 1e-6 && lastIdxRel < prevSeg + 1 - 1e-6 && fullLen > doneLen) {
                endArc = segArcStart.get(prevSeg) + (endArc - segArcStart.get(prevSeg)) * (fullLen / doneLen);
            }
            segArcEnd.set(prevSeg, endArc);
        }
    }

    for (let i = 0; i < localPoints.length; i++) {
        if (i > 0) {
            let dx = localPoints[i].x - localPoints[i-1].x;
            let dy = localPoints[i].y - localPoints[i-1].y;
            totalDist += Math.sqrt(dx * dx + dy * dy);
        }

        let widthMul = (typeof appState.coneWidthMultiplier === 'number' && appState.coneWidthMultiplier > 0) ? appState.coneWidthMultiplier : 1.0;
        let radius;
        // Đầu nón nhọn về 0: phần cộng cố định 3px trước đây làm bán kính nhảy vọt ngay
        // sau node đầu. Giờ nó tăng TUYẾN TÍNH từ 0 -> 3 theo quãng đường cung từ đầu nón
        // (TIP_RAMP_LEN px), nên các vòng tròn lớn dần đều từ 0.
        const TIP_RAMP_LEN = 60;
        const tipOffset = 3 * Math.min(1, sampleArcDist[i] / TIP_RAMP_LEN);

        if (appState.coneNodeWidthEnabled) {
            // Chế độ mở nón THEO NODE — TÁCH BIỆT HOÀN TOÀN khỏi chế độ theo totalDist
            // bên dưới (else). Hai chế độ là loại trừ lẫn nhau (exclusive), không cộng
            // dồn vào nhau: bán kính ở đây CHỈ phụ thuộc vị trí thật trên track (theo
            // khoảng cách), không đọc baseValue/ratio/totalDist ở nhánh else.
            let nodeGrowth = (typeof appState.coneNodeWidthGrowth === 'number' && appState.coneNodeWidthGrowth >= 0) ? appState.coneNodeWidthGrowth : 0;
            // "Chỉ số node thật" — phần nguyên là số thứ tự đoạn (segment) giữa 2 node
            // thật, phần thập phân là TỈ LỆ KHOẢNG CÁCH CUNG THẬT đã đi trong đoạn đó
            // (xem sampleArcDist/segArcStart/segArcEnd ở trên) — KHÔNG dùng segT nữa.
            let idxRaw = (typeof localPoints[i].segIndexA === 'number')
                ? (localPoints[i].segIndexA + (localPoints[i].segT || 0)) - nodeIndexAnchor
                : i;
            let segK = Math.floor(idxRaw + 1e-9);
            let segStart = segArcStart.has(segK) ? segArcStart.get(segK) : sampleArcDist[i];
            let segEnd = segArcEnd.has(segK) ? segArcEnd.get(segK) : segStart;
            let segSpan = segEnd - segStart;
            let fracByDist = segSpan > 1e-6 ? Math.max(0, Math.min(1, (sampleArcDist[i] - segStart) / segSpan)) : 0;
            let realNodeIndex = segK + fracByDist;
            // Nhân với SAMPLES_PER_SEGMENT (=50) để độ "to" của nón theo Node giữ
            // đúng cảm giác cũ lúc Curved Spline còn tăng dần qua cả trăm mẫu/đoạn
            // (chứ không chỉ 1 bước/node thật) — xem thêm control 'coneNodeWidthControl'
            // trong editor.js: nhãn hiển thị (valConeNodeWidth) đã được cập nhật để
            // hiện ĐÚNG số px thật mỗi node sẽ tăng (nodeGrowth × 50), khớp với giá trị
            // dùng ở đây, thay vì hiện thẳng giá trị thô của slider (từng lệch 50 lần
            // so với thực tế). Điểm ĐẦU vẫn ép cứng r=2 (node gốc), nên bước nhảy từ
            // node gốc sang node kế tiếp vẫn sẽ lớn hơn các bước sau nếu track có rất ít
            // node thật — đó là hành vi mong muốn (đầu nón nhỏ, mở nhanh dần), không
            // còn phải là bug hình học (đã fix riêng ở buildContinuousOuterEnvelope).
            const SAMPLES_PER_SEGMENT = TRACK_SPLINE_SAMPLES_PER_SEGMENT;
            let nodeWidthValue = realNodeIndex * nodeGrowth * SAMPLES_PER_SEGMENT;
            radius = ((i === 0) ? 0 : (tipOffset + nodeWidthValue)) * widthMul;
        } else {
            // Chế độ mở nón THEO TOTALDIST (cũ) — chỉ chạy khi chế độ Node đang TẮT.
            // Dùng "quãng đường thật" (ổn định, xem realNodeDistAt ở trên) thay cho
            // totalDist cộng dồn theo mẫu cong nếu có realNodes; nếu không có
            // (VD: không bật Curved Spline nên localPoints vốn đã là node thật) thì
            // totalDist cộng dồn trực tiếp vẫn đúng và được giữ nguyên như cũ.
            let stableTotalDist = totalDist;
            if (realNodeDistAt && typeof localPoints[i].segIndexA === 'number') {
                const absIdx = localPoints[i].segIndexA + (localPoints[i].segT || 0);
                stableTotalDist = realNodeDistAt(absIdx) - realNodeAnchorDist;
            }
            let baseValue = stableTotalDist * 0.1;
            let ratio = getConeRatio(baseValue);
            radius = ((i === 0) ? 0 : (tipOffset + baseValue * ratio)) * widthMul;
        }

        // Chặn bước nhảy bán kính giữa 2 node liên tiếp không vượt quá khoảng cách
        // giữa chúng — tránh lỗi hình học đường bao (tangent) khi 1 vòng tròn gần như
        // "nuốt" vòng tròn kế bên (rDiff ~ d), là nguyên nhân chính gây méo/lệch nón.
        // FIX "đầu nón vẫn còn 1 cục u/kink dù đã fix node bị rời": ngưỡng 0.95 cũ vẫn
        // cho phép rDiff áp sát 95% khoảng cách — tức góc tiếp tuyến (alpha, xem
        // buildContinuousOuterEnvelope) áp sát ~72°, RẤT gần vùng suy biến 90° (lúc đó
        // 2 vòng tròn gần như tiếp xúc nhau ở 1 điểm, tiếp tuyến gần như vuông góc với
        // hướng track). Khi bật "to như cũ" (nodeGrowth×50), mức tăng mong muốn mỗi
        // đoạn hầu như LUÔN vượt quá khoảng cách sẵn có -> hầu hết các đoạn đều bị ép
        // sát luôn ở ngưỡng 0.95 này suốt dọc track, chứ không chỉ 1 chỗ — một trạng
        // thái "cưỡi sát rìa hình học" rất dễ vỡ: chỉ cần lệch nhỏ về khoảng cách giữa
        // 2 mẫu (VD mẫu spline dồn cụm gần đầu nón, xem comment ở buildSmoothedBranchGeometry)
        // là đủ gây ra cục bướu/kink nhìn thấy được. Hạ ngưỡng xuống 0.8 (alpha tối đa
        // ~53° thay vì ~72°) để luôn có biên an toàn hình học, không đổi được TỔNG kích
        // thước nón bao nhiêu (vẫn đạt đúng bán kính mục tiêu, chỉ mất thêm 1 chút
        // khoảng cách để "đuổi kịp" thay vì bám sát rìa suy biến).
        if (i > 0) {
            let prevR = nodes[i - 1].r;
            let dx2 = localPoints[i].x - localPoints[i - 1].x;
            let dy2 = localPoints[i].y - localPoints[i - 1].y;
            let segDist = Math.sqrt(dx2 * dx2 + dy2 * dy2);
            let maxJump = segDist * 0.8;
            if (radius - prevR > maxJump) radius = prevR + maxJump;
        }

        nodes.push({ x: localPoints[i].x, y: localPoints[i].y, r: radius, tip: i === 0 });
    }

    if (appState.isSmoothTrackInEditMode && nodes.length > 2) {
        // FIX "nón mở rộng không đều (đuôi thắt + đầu phình như giọt nước)":
        // bộ lọc cũ là trung bình trượt (rPrev + 2*rCurr + rNext)/4 theo CHỈ SỐ MẢNG,
        // với 2 đầu mút bị "kẹp" (clamp index) — tức là node đầu/cuối tự lấy chính
        // nó làm hàng xóm. Lặp 5 lần thì 2 đầu bị kéo phẳng lại (đạo hàm về 0):
        // bán kính gần như đứng yên ở đoạn đầu (thân nón song song như cái đuôi),
        // rồi bung mạnh ở giữa, rồi lại dẹt ở đoạn cuối (đầu tròn phình ra). Ngay cả
        // khi bán kính vốn tăng TUYẾN TÍNH theo quãng đường, sau lọc nó thành chữ S.
        //
        // Bộ lọc mới bảo toàn xu hướng tuyến tính: mỗi node được trộn 50/50 với giá
        // trị nội suy tuyến tính từ 2 hàng xóm TẠI ĐÚNG VỊ TRÍ (khoảng cách) của nó
        // — nên dốc tuyến tính đi qua nguyên vẹn (kể cả khi khoảng cách giữa các
        // mẫu không đều, VD mẫu cuối do subsample stride), còn "bậc thang" của
        // getConeRatio() vẫn được làm mượt như trước. 2 node đầu mút được giữ
        // nguyên (không bị kéo phẳng nữa).
        for (let k = 0; k < 5; k++) {
            const smoothed = nodes.map(n => n.r);
            for (let i = 1; i < nodes.length - 1; i++) {
                const dp = Math.hypot(nodes[i].x - nodes[i - 1].x, nodes[i].y - nodes[i - 1].y);
                const dn = Math.hypot(nodes[i + 1].x - nodes[i].x, nodes[i + 1].y - nodes[i].y);
                const span = dp + dn;
                const rLinear = span > 1e-6
                    ? nodes[i - 1].r + (nodes[i + 1].r - nodes[i - 1].r) * (dp / span)
                    : nodes[i].r;
                smoothed[i] = nodes[i].r * 0.5 + rLinear * 0.5;
            }
            for (let i = 0; i < nodes.length; i++) nodes[i].r = smoothed[i];
        }
    }

    // Chặn lại bước nhảy bán kính giữa 2 node liền kề LẦN NỮA, SAU KHI làm mượt
    // (bộ lọc trung bình trượt 5 lần ở trên). Lượt clamp ĐẦU (lúc tính radius thô,
    // phía trên) chỉ áp dụng trước khi làm mượt — nhưng chính bộ lọc làm mượt lại
    // có thể phá vỡ điều kiện đó: nó trộn bán kính theo TRỌNG SỐ Ở CHỈ SỐ MẢNG,
    // không quan tâm khoảng cách vật lý thật giữa các mẫu. Ngay sát 2 đầu mút
    // đường cong (đặc biệt là node cuối), các mẫu spline (centripetal Catmull-Rom)
    // dồn lại RẤT SÁT nhau về khoảng cách, nên chỉ cần rò rỉ một chút bán kính từ
    // mẫu lân cận (vốn cách xa hơn) qua bộ lọc làm mượt là đủ khiến |Δbán kính|
    // vượt quá khoảng cách giữa 2 mẫu đó — đúng điều kiện suy biến hình học tiếp
    // tuyến ngoài (asin bị ép sát ±90°) — tạo ra vệt phình/gãy ngay tại đầu nón,
    // dù lượt clamp lúc đầu đã chặn đúng. Clamp lại 2 CHIỀU (xuôi rồi ngược) ở đây
    // để đảm bảo MỌI cặp node liền kề, kể cả sau khi làm mượt, luôn thoả điều kiện
    // an toàn cho buildContinuousOuterEnvelope bên dưới. Dùng chung ngưỡng 0.8 (thay
    // vì 0.95 cũ) với clamp lúc tính radius thô ở trên — 0.95 vẫn cho alpha áp sát
    // ~72°, quá gần vùng suy biến 90°; 0.8 cho biên an toàn hơn hẳn (~53°).
    for (let i = 1; i < nodes.length; i++) {
        let d = Math.hypot(nodes[i].x - nodes[i - 1].x, nodes[i].y - nodes[i - 1].y);
        let maxJump = d * 0.8;
        if (nodes[i].r - nodes[i - 1].r > maxJump) nodes[i].r = nodes[i - 1].r + maxJump;
    }
    for (let i = nodes.length - 2; i >= 0; i--) {
        let d = Math.hypot(nodes[i].x - nodes[i + 1].x, nodes[i].y - nodes[i + 1].y);
        let maxJump = d * 0.8;
        if (nodes[i].r - nodes[i + 1].r > maxJump) nodes[i].r = nodes[i + 1].r + maxJump;
    }

    // 3D: globe.js dựng nón trên cầu từ chính các node (x,y,r) này — lưu cạnh Path2D (WeakMap, không tốn khi path bị GC).
    const _conePath = buildContinuousOuterEnvelope(nodes);
    if (_conePath) window.__coneNodes.set(_conePath, nodes.map(n => ({ x: n.x, y: n.y, r: n.r })));
    return _conePath;
}
window.__coneNodes = window.__coneNodes || new WeakMap();

function buildContinuousOuterEnvelope(nodes) {
    if (!nodes || nodes.length === 0) return null;
    // Node đầu (tip) có r = 0 => đầu nón nhọn về 0; vẫn phải giữ lại để tiếp tuyến nối vào nó.
    let validNodes = nodes.filter(n => n.tip || n.r > 0.1);
    if (validNodes.length === 0) return null;

    // FIX "đầu nón phình ra rời rạc, tiếp tuyến không nối vào": bản cũ khi gặp
    // 2 điểm liên tiếp gần trùng nhau (d < 0.001 — RẤT hay xảy ra ở sát 2 đầu
    // đường cong, nơi mẫu spline dồn cực sát nhau, xem comment ở createConePath)
    // thì `continue` bỏ hẳn cặp đó khỏi leftTangents/rightTangents. Nếu cặp bị
    // bỏ rơi đúng vào node CUỐI (đầu nón), `lastLeft.endNode`/`lastRight.endNode`
    // dùng để đóng nón (bên dưới) sẽ trỏ nhầm vào node áp chót — vòng cung đóng
    // nón vẽ sai vị trí, còn vòng tròn bán kính lớn của node đầu thật thì không
    // được tiếp tuyến nào bao quanh, "trôi" tự do ra ngoài phần đã vẽ -> nhìn
    // như cái đầu tự nhiên phình ra và tách rời khỏi thân nón.
    // Sửa: gộp các node gần trùng nhau LẠI THÀNH MỘT trước khi dựng tiếp tuyến
    // (giữ bán kính lớn hơn — nón không bao giờ nên hẹp lại khi đi tới), để mọi
    // node valid đều chắc chắn có mặt trong leftTangents/rightTangents, không
    // node nào bị "biến mất" giữa chừng.
    // FIX "vỏ lồi (hull) làm mất luôn chỗ track bẻ cong, nón thành hình cái diều
    // 2 cạnh thẳng": bản vá trước dùng thuật toán vỏ lồi đầy đủ (Graham scan kiểu
    // tiếp tuyến) để loại bỏ MỌI node bị "nuốt" trong bao tiếp tuyến của 2 node xa
    // hơn — về mặt hình học không sai (không làm mất phần diện tích), nhưng nó
    // coi những node nằm giữa 1 khúc cong THẬT của track cũng là "thừa" y hệt như
    // node bị lỗi do mẫu spline dồn cụm, nên cắt thẳng luôn qua chỗ cong, làm nón
    // không còn bám theo hình dạng track nữa. Gốc rễ thật sự của cái bướu ban đầu
    // KHÔNG phải là "cần vỏ lồi toàn cục", mà là 2 node kề nhau ở RẤT SÁT nhau về
    // khoảng cách (mẫu spline dồn cụm gần đầu/cuối đường cong — xem comment ở
    // createConePath) trong khi bán kính lại chênh lệch đáng kể — cặp gần-trùng-
    // nhau này gây suy biến góc tiếp tuyến (alpha gần ±90°) dù ngưỡng dedupe cũ
    // (dd < 0.001, tức chưa tới 1 phần nghìn pixel) gần như không bao giờ bắt được
    // các cặp "gần trùng nhưng không trùng hẳn" đó.
    // Sửa: NÂNG ngưỡng gộp lên một khoảng đủ để bắt các cụm mẫu dồn sát (constant
    // nhỏ, không phụ thuộc bán kính, vì đây là hiện tượng lấy mẫu — không phải
    // hiện tượng hình học của nón) — 1.5px là đủ diệt các cụm mẫu dồn cực sát mà
    // vẫn không đụng tới khoảng cách giữa các node track thật (luôn lớn hơn nhiều
    // lần 1.5px ở mọi zoom hợp lý). Việc dựng tiếp tuyến quay lại làm THEO TỪNG
    // CẶP NODE LIÊN TIẾP như code gốc (không dùng vỏ lồi nữa) để nón luôn bám sát
    // hình dạng cong thật của track.
    // FIX "nón sụp thành 1 vòng tròn duy nhất, mất hẳn cả đầu track": bản cũ so
    // `curr` với `prev` — tức là ĐIỂM VỪA ĐƯỢC GIỮ LẦN TRƯỚC, mà điểm đó có thể
    // chính nó đã là kết quả gộp của bước trước đó. So kiểu "domino" thế này
    // không có gì chặn một CHUỖI DÀI các điểm, mỗi cặp kề nhau lệch chưa tới
    // NODE_MERGE_EPS, nhưng cộng dồn qua hàng chục/trăm điểm thì tổng khoảng
    // cách đầu-cuối chuỗi lại rất lớn — hoàn toàn có thể xảy ra khi bản thân
    // TRACK THẬT có các node kề nhau cách nhau chỉ vài-vài-chục đơn vị toạ độ
    // (track "bò" chậm, đặt điểm sát nhau), không cần phải là mẫu spline dồn
    // cụm bất thường. Domino kiểu này từng gộp mất SẠCH cả trăm mẫu xuống còn
    // ĐÚNG 1 node duy nhất (rơi vào nhánh validNodes.length === 1 bên dưới),
    // vẽ ra 1 vòng tròn cô lập gần cuối track — mất hẳn phần đầu/thân track,
    // đúng như trường hợp bro báo cáo (track có pastPoints, các node dự báo
    // đặt tương đối gần nhau).
    // Sửa: so khoảng cách với "điểm neo" (anchor) — vị trí của điểm ĐẦU TIÊN
    // trong nhóm đang gộp — thay vì so với điểm được giữ lần trước. Một nhóm
    // gộp giờ chỉ có thể lan rộng tối đa NODE_MERGE_EPS quanh 1 điểm neo cố
    // định (đúng ý định ban đầu: diệt cụm mẫu THỰC SỰ đứng gần như trùng
    // nhau), không còn trôi dạt cộng dồn qua hàng loạt điểm kề nhau nữa.
    const NODE_MERGE_EPS = 1.5;
    let dedupedNodes = [validNodes[0]];
    let mergeAnchor = validNodes[0];
    for (let i = 1; i < validNodes.length; i++) {
        let curr = validNodes[i];
        let dd = Math.hypot(curr.x - mergeAnchor.x, curr.y - mergeAnchor.y);
        if (dd < NODE_MERGE_EPS) {
            // Trùng vị trí: giữ lại node có bán kính LỚN hơn (không đánh mất
            // node đầu thật nếu nó chính là node cuối cùng của track).
            let prevKept = dedupedNodes[dedupedNodes.length - 1];
            if (!prevKept.tip) {
                dedupedNodes[dedupedNodes.length - 1] = (curr.r > prevKept.r) ? curr : prevKept;
            }
        } else {
            dedupedNodes.push(curr);
            mergeAnchor = curr;
        }
    }
    validNodes = dedupedNodes;

    if (validNodes.length === 1) {
        let path = new Path2D();
        path.arc(validNodes[0].x, validNodes[0].y, validNodes[0].r, 0, Math.PI * 2);
        registerPathBoundsFromCircles(path, validNodes);
        return path;
    }

    // Dựng tiếp tuyến ngoài THEO TỪNG CẶP NODE LIÊN TIẾP (giữ đúng hình dạng cong
    // của track — không dùng vỏ lồi toàn cục, xem comment ở NODE_MERGE_EPS phía
    // trên để biết lý do). Cặp node kề nhau giờ đã được đảm bảo cách nhau tối
    // thiểu NODE_MERGE_EPS nên góc tiếp tuyến (alpha) không còn rơi vào vùng suy
    // biến gần ±90° do khoảng cách gần-bằng-0 nữa.
    let leftTangents = [];
    let rightTangents = [];
    for (let i = 0; i < validNodes.length - 1; i++) {
        let c1 = validNodes[i];
        let c2 = validNodes[i + 1];
        let dx = c2.x - c1.x, dy = c2.y - c1.y;
        let d = Math.hypot(dx, dy);
        if (d < 1e-6) continue;

        let angle = Math.atan2(dy, dx);
        let ratio = Math.max(-1, Math.min(1, (c1.r - c2.r) / d));
        let alpha = Math.asin(ratio) || 0;
        let aL1 = angle - Math.PI / 2 + alpha;
        let aR1 = angle + Math.PI / 2 - alpha;

        leftTangents.push({
            startNode: c1, endNode: c2, a1: aL1, a2: aL1,
            p1: { x: c1.x + c1.r * Math.cos(aL1), y: c1.y + c1.r * Math.sin(aL1) },
            p2: { x: c2.x + c2.r * Math.cos(aL1), y: c2.y + c2.r * Math.sin(aL1) }
        });
        rightTangents.push({
            startNode: c1, endNode: c2, a1: aR1, a2: aR1,
            p1: { x: c1.x + c1.r * Math.cos(aR1), y: c1.y + c1.r * Math.sin(aR1) },
            p2: { x: c2.x + c2.r * Math.cos(aR1), y: c2.y + c2.r * Math.sin(aR1) }
        });
    }

    if (leftTangents.length === 0) return null;

    let path = new Path2D();
    let firstSeg = leftTangents[0];
    path.moveTo(firstSeg.p1.x, firstSeg.p1.y);

    for (let i = 0; i < leftTangents.length; i++) {
        let seg = leftTangents[i];
        if (i > 0) {
            let prevSeg = leftTangents[i - 1];
            let node = seg.startNode;
            path.arc(node.x, node.y, node.r, prevSeg.a2, seg.a1, false);
        }
        path.lineTo(seg.p2.x, seg.p2.y);
    }

    let lastLeft = leftTangents[leftTangents.length - 1];
    let lastRight = rightTangents[rightTangents.length - 1];
    path.arc(lastLeft.endNode.x, lastLeft.endNode.y, lastLeft.endNode.r, lastLeft.a2, lastRight.a2, false);

    for (let i = rightTangents.length - 1; i >= 0; i--) {
        let seg = rightTangents[i];
        if (i < rightTangents.length - 1) {
            let nextSeg = rightTangents[i + 1];
            path.arc(seg.endNode.x, seg.endNode.y, seg.endNode.r, nextSeg.a1, seg.a2, false);
        }
        path.lineTo(seg.p1.x, seg.p1.y);
    }

    let firstRight = rightTangents[0];
    path.arc(firstSeg.startNode.x, firstSeg.startNode.y, firstSeg.startNode.r, firstRight.a1, firstSeg.a1, false);
    path.closePath();
    registerPathBoundsFromCircles(path, validNodes);
    return path;
}

function drawSegmentWrapped(p1, p2, strokeStyle, lineWidth, isDashed, mapW, dashOffset) {
    if (!mapW) { drawLine(p1.x, p1.y, p2.x, p2.y, strokeStyle, lineWidth, isDashed, dashOffset); return; }
    let dx = p2.x - p1.x;
    if (Math.abs(dx) > mapW / 2) {
        if (dx > 0) {
            let p2Wrapped = { x: p2.x - mapW, y: p2.y };
            let splitY = p1.y + (p2.y - p1.y) * (0 - p1.x) / (p2Wrapped.x - p1.x);
            const seg1Len = Math.hypot(0 - p1.x, splitY - p1.y);
            drawLine(p1.x, p1.y, 0, splitY, strokeStyle, lineWidth, isDashed, dashOffset);
            drawLine(mapW, splitY, p2.x, p2.y, strokeStyle, lineWidth, isDashed, dashOffset !== undefined ? dashOffset + seg1Len : undefined);
        } else {
            let p2Wrapped = { x: p2.x + mapW, y: p2.y };
            let splitY = p1.y + (p2.y - p1.y) * (mapW - p1.x) / (p2Wrapped.x - p1.x);
            const seg1Len = Math.hypot(mapW - p1.x, splitY - p1.y);
            drawLine(p1.x, p1.y, mapW, splitY, strokeStyle, lineWidth, isDashed, dashOffset);
            drawLine(0, splitY, p2.x, p2.y, strokeStyle, lineWidth, isDashed, dashOffset !== undefined ? dashOffset + seg1Len : undefined);
        }
    } else {
        drawLine(p1.x, p1.y, p2.x, p2.y, strokeStyle, lineWidth, isDashed, dashOffset);
    }
}

function drawLine(x1, y1, x2, y2, strokeStyle, lineWidth, dashStyle, dashOffset) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;

    // Track line styles:
    //   forecast = regular forecast dash
    //   ex       = longer dash for EX / extratropical
    //   short    = short dash for LOW (L) / REM (Z) — see getIntensityDashStyle()
    //              in track-render.js, which is the ONLY producer of this value.
    //   dot      = legacy alias kept for backward compatibility, same as 'short'.
    // Keep boolean true compatible with the existing forecast callers.
    //
    // FIX (historical): getIntensityDashStyle() emits 'short' (not 'dot'), so this
    // switch used to fall through 'short' into the generic truthy branch below and
    // draw L/Z with the denser forecast-style dash [5,4] instead of the intended
    // sparse short dash. Kept in sync with getCanvasDashArray() in track-render.js.
    // k = hệ số độ dày polyline (Settings) / zoom: nét đứt co giãn cùng độ dày (khớp getCanvasDashArray).
    const k = (Number(appState.polyWidth) > 0 ? Number(appState.polyWidth) : 1) / appState.cameraZoom;
    if (dashStyle === 'dot' || dashStyle === 'short') {
        ctx.lineCap = 'round';
        ctx.setLineDash([3 * k, 6 * k]);
    } else if (dashStyle === 'ex') {
        ctx.lineCap = 'butt';
        ctx.setLineDash([10 * k, 7 * k]);
    } else if (dashStyle) {
        ctx.lineCap = 'butt';
        ctx.setLineDash([5 * k, 4 * k]);
    } else {
        ctx.lineCap = 'butt';
        ctx.setLineDash([]);
    }

    // Passing the cumulative distance travelled so far as a POSITIVE
    // lineDashOffset (pha bắt đầu = quãng đường đã đi) keeps the dash pattern's phase continuous across separate
    // stroke() calls, exactly as if they were one uninterrupted path.
    ctx.lineDashOffset = dashOffset !== undefined ? dashOffset : 0;

    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
}

let isRedrawPending = false;
function requestRedraw() {
    if (!isRedrawPending) {
        isRedrawPending = true;
        requestAnimationFrame(() => {
            isRedrawPending = false;
            // redrawScene nằm trong scene-render.js (nạp SAU editor.js): nếu 1 khung hình rơi vào giữa lúc các script
            // đang nạp thì hàm chưa tồn tại -> hoãn tới khi trang nạp xong thay vì ném ReferenceError.
            if (typeof redrawScene !== 'function') { window.addEventListener('load', requestRedraw, { once: true }); return; }
            redrawScene();
        });
    }
}

function getTrackSwathPaths(pointsList, mapW) {
    if (appState.windDisplayMode === 'none' || pointsList.length === 0) return null;
    let localPoints = [{ ...pointsList[0] }];
    let currOffsetX = 0;

    if (mapW) {
        for (let i = 1; i < pointsList.length; i++) {
            let prev = localPoints[i - 1];
            let curr = pointsList[i];
            let diff = (curr.x + currOffsetX) - prev.x;
            if (diff > mapW / 2) currOffsetX -= mapW;
            else if (diff < -mapW / 2) currOffsetX += mapW;
            localPoints.push({ ...curr, x: curr.x + currOffsetX, y: curr.y });
        }
    } else { localPoints = pointsList; }

    // Mỗi ngưỡng gió: hình 4 góc phần tư tại từng node + hình thang nối 2 node liền kề
    // (dùng bán kính trung bình 4 góc cho phần nối).
    function createSwathPath(points, rqKey) {
        const path = new Path2D();
        let hasPath = false;
        let bMinX = Infinity, bMinY = Infinity, bMaxX = -Infinity, bMaxY = -Infinity;
        const rOf = (p) => {
            const rq = WindField.getRq(p);
            const arr = rq && rq[rqKey];
            if (!arr || arr.length !== 4) return null;
            if (Number.isFinite(Number(p.windKt)) && Number(p.windKt) < WindField.LEVELS.find(l => l.rqKey === rqKey).kt) return null;
            return arr.some(v => v > 0) ? arr.map(v => Number(v) || 0) : null;
        };
        const A = [-Math.PI / 2, 0, Math.PI / 2, Math.PI, Math.PI * 1.5];
        let prev = null, rPrevAvg = 0;
        for (let i = 0; i < points.length; i++) {
            const p = points[i];
            const r4 = rOf(p);
            const r = r4 ? (r4[0] + r4[1] + r4[2] + r4[3]) / 4 : 0;
            if (r4) {
                const m = Math.max(...r4);
                bMinX = Math.min(bMinX, p.x - m); bMinY = Math.min(bMinY, p.y - m);
                bMaxX = Math.max(bMaxX, p.x + m); bMaxY = Math.max(bMaxY, p.y + m);
                path.moveTo(p.x, p.y - r4[0]);
                for (let q = 0; q < 4; q++) path.arc(p.x, p.y, r4[q], A[q], A[q + 1]);
                path.closePath();
                hasPath = true;
            }
            if (prev && r4 && rPrevAvg > 0 && r > 0) {
                const dx = p.x - prev.x, dy = p.y - prev.y, dist = Math.hypot(dx, dy);
                if (dist > 0.001) {
                    const angle = Math.atan2(dy, dx);
                    const ratio = Math.max(-1, Math.min(1, (rPrevAvg - r) / dist));
                    const alpha = Math.asin(ratio) || 0;
                    const aL1 = angle - Math.PI / 2 + alpha;
                    const aR1 = angle + Math.PI / 2 - alpha;
                    path.moveTo(prev.x + rPrevAvg * Math.cos(aL1), prev.y + rPrevAvg * Math.sin(aL1));
                    path.lineTo(p.x + r * Math.cos(aL1), p.y + r * Math.sin(aL1));
                    path.lineTo(p.x + r * Math.cos(aR1), p.y + r * Math.sin(aR1));
                    path.lineTo(prev.x + rPrevAvg * Math.cos(aR1), prev.y + rPrevAvg * Math.sin(aR1));
                    path.closePath();
                }
            }
            prev = p; rPrevAvg = r;
        }
        if (hasPath && bMinX <= bMaxX) registerPathBounds(path, bMinX, bMinY, bMaxX, bMaxY);
        return hasPath ? path : null;
    }

    const levels = [];
    for (const lv of WindField.LEVELS) {
        if (!WindField.isLevelEnabled(lv.key)) continue;
        const path = createSwathPath(localPoints, lv.rqKey);
        if (path) levels.push({ path, color: WindField.levelColor(lv) });
    }
    return { levels };
}

function drawPrebuiltSwaths(swaths) {
    if (!swaths || !swaths.levels) return;
    // Vẽ ngưỡng thấp (ngoài cùng) trước, ngưỡng cao đè lên.
    for (const lv of swaths.levels) {
        ctx.save();
        ctx.globalAlpha = appState.windFieldOpacity;
        ctx.fillStyle = lv.color;
        ctx.fill(lv.path);
        ctx.restore();
        if (appState.windOutlineEnabled) strokeOuterOutline(lv.path, lv.color, 1, 1.5);
    }
}

// ==================== Manual Storm Node Editor ====================
// VMin của TD = 24 mph (cả vẽ tay lẫn import IBTrACS), lấy từ AppConfig.
const TD_VMIN_KT = window.AppConfig.TD_VMIN_KT;
const MANUAL_NODE_WIND_RANGES_KT = Object.freeze({
    LOW: [0, 33.999], TD: [TD_VMIN_KT, 33.999], SD: [TD_VMIN_KT, 33.999], TS: [34, 63], SS: [34, 63],
    CAT1: [64, 82], CAT2: [83, 95], CAT3: [96, 112], CAT4: [113, 136], CAT5: [137, Infinity]
});
const MAX_GENERATED_WIND_KPH = 345;
const MAX_GENERATED_WIND_KT = MAX_GENERATED_WIND_KPH / 1.852;
let nodeEditorTrackIndex = -1;
let nodeEditorReturnToLog = false;
let nodeEditorGuidanceOn = true;

function nodeEditorPoints(track) {
    const points = [...(track?.pastPoints || []), ...(track?.futurePoints || [])];
    if (track?.stormMeta?.source === 'MANUAL') {
        points.forEach(p => { if (!p.trackPointSource) p.trackPointSource = 'MANUAL_TRACK'; });
    }
    return points;
}
function nodeEditorCategory(p) { return String(p?.intensity || 'LOW').toUpperCase(); }
function nodeEditorRange(cat) {
    const key = String(cat || 'LOW').toUpperCase();
    // LOW and REM are non-escalating states and use the LOW v2 wind ceiling.
    // EX is intentionally special: its wind is left unconstrained by the SS
    // scale, matching the existing EX behavior.
    if (key === 'EX') return [0, Infinity];
    // REM follows the same wind ceiling as LOW v2: it is a non-escalating
    // remnant state and must stay below tropical-storm strength.
    if (key === 'REM') return MANUAL_NODE_WIND_RANGES_KT.LOW;
    if (Object.prototype.hasOwnProperty.call(MANUAL_NODE_WIND_RANGES_KT, key)) {
        return MANUAL_NODE_WIND_RANGES_KT[key];
    }
    // Never fall back to the generated ceiling for a low-intensity node.
    // That made LOW display the 345 km/h interpolation ceiling (~186 kt).
    return [0, 33.999];
}

function nodeEditorValidWindForCat(cat, kt) {
    const key = String(cat || '').toUpperCase();
    if (key === 'EX') return true;
    if (key === 'REM') {
        const [lo, hi] = MANUAL_NODE_WIND_RANGES_KT.LOW;
        const w = Number(kt);
        return Number.isFinite(w) && w >= lo - 1e-9 && w <= hi + 1e-9;
    }
    const [lo, hi] = nodeEditorRange(key); const w = Number(kt);
    return Number.isFinite(w) && w >= lo - 1e-9 && w <= hi + 1e-9;
}
function nodeEditorSuggestedRequired(points) {
    const n = points.length;
    if (!n) return new Set();
    const count = Math.min(5, n);
    const set = new Set();
    for (let i = 0; i < count; i++) {
        set.add(Math.round(i * (n - 1) / Math.max(1, count - 1)));
    }
    return set;
}

function nodeEditorPeakCandidates(points) {
    const candidates = new Set();
    let i = 0;
    while (i < points.length) {
        const cat = nodeEditorCategory(points[i]);
        let j = i + 1;
        while (j < points.length && nodeEditorCategory(points[j]) === cat) j++;
        const len = j - i;

        // A CAT5 node is always a possible peak. For CAT4 we only ask for
        // confirmation when there is a run long enough to hide a peak.
        if (cat === 'CAT5') candidates.add(Math.floor((i + j - 1) / 2));
        else if (cat === 'CAT4' && len >= 2) candidates.add(Math.floor((i + j - 1) / 2));
        i = j;
    }

    // If there is no explicit CAT4/CAT5 run, still surface the strongest
    // existing high-intensity node as a possible peak when appropriate.
    if (!candidates.size && points.length >= 5) {
        const rank = { LOW:1, TD:2, TS:3, CAT1:4, CAT2:5, CAT3:6, CAT4:7, CAT5:8 };
        let best = -1, bestRank = -1;
        points.forEach((p, idx) => {
            const r = rank[nodeEditorCategory(p)] || 0;
            if (r > bestRank) { bestRank = r; best = idx; }
        });
        if (best >= 0 && bestRank >= 7) candidates.add(best);
    }
    return candidates;
}

function nodeEditorTimeValue(track, idx) {
    const p = nodeEditorPoints(track)[idx];
    if (p?.noTime && !Number.isFinite(p.timeMs)) return '';   // node Shift: chưa có giờ
    if (Number.isFinite(p?.timeMs)) return new Date(p.timeMs).toISOString().slice(0,16);
    if (p?.ibtracsTime) {
        const t = Date.parse(p.ibtracsTime);
        if (Number.isFinite(t)) return new Date(t).toISOString().slice(0,16);
    }
    const base = track?.startTime ? new Date(track.startTime).getTime() : Date.now();
    const ms = base + idx * ((appState.hoursPerTrackSegment || 6) * 3600000);
    return new Date(ms).toISOString().slice(0,16);
}

// Nguồn best track thật (IBTrACS, JMA RSMC Tokyo, JTWC, NaTyphoon/ATCF): gió/áp/bán kính của các node này được coi là anchor thật
// trong Node Editor (chỉ nội suy giữa chúng, không bịa đỉnh), giống track IBTrACS.
function isRealBestTrackSource(src) {
    // Mọi nguồn khác rỗng đều là neo (NHC, JMA, ...), trừ giá trị do app tự sinh / suy ra.
    // MANUAL được xét riêng ở các chỗ gọi.
    return !!src && !/^(MANUAL|INTERPOLATED|GENERATED|ESTIMATED.*|.*_DERIVED)$/.test(src);
}
function isRealBestTrackImport(track) {
    const src = String(track?.source || '').toUpperCase();
    return src.includes('IBTRACS') || src.includes('JMA') || src.includes('JTWC') || src.includes('NATYPHOON')
        || src.includes('NHC') || src.includes('WIKIPEDIA')
        || !!track?.ibtracsSid || !!track?.ibtracsBasin;
}

function nodeEditorIsAnchor(p, key) {
    if (!p) return false;
    if (key === 'windKt') return p.windSource === 'MANUAL' || (isRealBestTrackSource(p.windSource) && Number(p.windKt) > 0);
    if (key === 'pressureMb') return p.pressureSource === 'MANUAL' || isRealBestTrackSource(p.pressureSource);
    return false;
}
// ---- Bán kính gió 4 góc (p.rq[rqKey] = [NE,SE,SW,NW] pixel; p.rqSrc[rqKey][q] = nguồn) ----
let nodeEditorWindLevel = 1; // chỉ số trong WindField.LEVELS đang hiện (mặc định 34kt)
function nodeEditorRqAnchor(p, rqKey, q) {
    const s = p?.rqSrc?.[rqKey]?.[q];
    return (s === 'MANUAL' || isRealBestTrackSource(s)) && Number(p?.rq?.[rqKey]?.[q]) > 0;
}
function nodeEditorRqAllowed(p, level) {
    const wind = Number(p?.windKt);
    return Number.isFinite(wind) && wind >= level.kt;
}
function nodeEditorSetRq(p, rqKey, q, px, src) {
    if (!p.rq) p.rq = {};
    if (!p.rqSrc) p.rqSrc = {};
    if (!p.rq[rqKey]) p.rq[rqKey] = [0, 0, 0, 0];
    if (!p.rqSrc[rqKey]) p.rqSrc[rqKey] = [];
    p.rq[rqKey][q] = px > 0 ? px : 0;
    p.rqSrc[rqKey][q] = px > 0 ? src : undefined;
    if (!p.rq[rqKey].some(v => v > 0)) { delete p.rq[rqKey]; delete p.rqSrc[rqKey]; }
    if (!Object.keys(p.rq).length) { delete p.rq; delete p.rqSrc; }
}
function nodeEditorManualAnchors(points, key) {
    return points.map((p, i) => ({ i, v: Number(p?.[key]) }))
        .filter(o =>
            Number.isFinite(o.v) &&
            o.v > 0 &&
            nodeEditorIsAnchor(points[o.i], key)
        );
}

function nodeEditorSmoothstep(t) {
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
}

// FIX BUG: khi 1 đại lượng (gió/áp suất/bán kính) chỉ có ĐÚNG 1 anchor trên
// toàn track, mọi node khác đều rơi vào nhánh "!left" hoặc "!right" của các
// hàm nội suy bên dưới, và trước đây bị gán CỨNG y nguyên giá trị của anchor
// đó — tức 1 giá trị nhập tay duy nhất bị spam ra toàn bộ track (xem báo cáo:
// nhập 1 bán kính ở 1 node rồi bấm nội suy → cả track thành giá trị đó).
// Sửa: với đúng 1 anchor, giảm dần ảnh hưởng của nó theo khoảng cách (số
// node) tới `target` — 1 baseline hợp lý riêng cho từng node — thay vì giữ
// nguyên 1 hằng số áp đặt cho cả cơn bão.
function nodeEditorDecaySingleAnchor(anchorValue, target, index, anchorIndex, halfLifeSteps = 4) {
    const distance = Math.abs(index - anchorIndex);
    const weight = Math.pow(0.5, distance / Math.max(1, halfLifeSteps));
    return target + (anchorValue - target) * weight;
}

function nodeEditorCatPenaltyTarget(cat, fallback) {
    const [lo, hi] = nodeEditorRange(cat);
    const finiteHi = Number.isFinite(hi) ? hi : MAX_GENERATED_WIND_KT;
    if (cat === 'CAT5') return Math.max(lo, Math.min(finiteHi, fallback));
    return Math.max(lo, Math.min(finiteHi, fallback));
}

function nodeEditorRoundWind(value) {
    // Giữ 2 chữ số thập phân (thay vì làm tròn về số nguyên) để việc quy đổi
    // qua lại giữa kt/kph/mph không bị lệch khi hiển thị (làm tròn 1 chữ số).
    return Number.isFinite(Number(value)) ? Math.round(Number(value) * 100) / 100 : value;
}

function nodeEditorPointTimeMs(p, index, points) {
    if (Number.isFinite(p?.timeMs)) return p.timeMs;
    if (p?.ibtracsTime) {
        const t = Date.parse(p.ibtracsTime);
        if (Number.isFinite(t)) return t;
    }
    const first = points?.[0];
    if (Number.isFinite(first?.timeMs)) return first.timeMs + index * ((appState.hoursPerTrackSegment || 6) * 3600000);
    const base = first?.ibtracsTime ? Date.parse(first.ibtracsTime) : (Date.parse(appState.tracksList?.[nodeEditorTrackIndex]?.startTime || '') || Date.now());
    return base + index * ((appState.hoursPerTrackSegment || 6) * 3600000);
}

// Hai đầu track thiếu anchor (VD import bị thiếu ở cuối / ở đầu): thay vì giữ PHẲNG
// giá trị anchor gần nhất, gió giảm dần khi tan / tăng dần khi hình thành (áp suất
// ngược lại), theo cường độ node đầu/cuối — xem AppConfig.computeEdgeFill().
let nodeEditorEdgeSeed = 'storm';
function nodeEditorEdgeFill(points, anchors, index, key, kind) {
    if (!window.AppConfig || !AppConfig.computeEdgeFill) return null;
    const set = new Set(anchors.map(a => points[a.i]));
    const fill = AppConfig.computeEdgeFill(points, key, kind, nodeEditorEdgeSeed, p => set.has(p));
    const v = fill[index];
    return Number.isFinite(v) ? v : null;
}

// Giá trị nội suy THÔ (chưa bị kẹp theo dải Category) tại node `index`.
// Tách riêng để bước "remap theo dải Category" (nodeEditorRemapRunsIntoBands) dùng được:
// trước đây hàm nội suy kẹp (clamp) luôn từng node vào dải của Category của nó, nên mọi node
// mà đường cong anchor-anchor đi ra ngoài dải (VD đoạn TD nằm giữa 2 anchor L = 10 kt) đều
// bị dính CỨNG vào cận dưới/cận trên (20.86 kt) -> cả đoạn phẳng lì, không tăng/giảm gì cả.
function nodeEditorRawInterpolatedValue(points, index, key) {
    const anchors = nodeEditorManualAnchors(points, key);
    if (!anchors.length) return null;

    let left = null, right = null;
    for (const a of anchors) {
        if (a.i < index) left = a;
        if (a.i > index) { right = a; break; }
    }

    if (anchors.length < 2) {
        // Chỉ 1 anchor cho cả track: hội tụ về trung tâm dải Category của
        // NODE ĐÍCH (không phải anchor) thay vì flatline nguyên giá trị anchor.
        const only = anchors[0];
        const cat = nodeEditorCategory(points[index]);
        const [lo, hi] = nodeEditorRange(cat);
        const finiteHi = Number.isFinite(hi) ? hi : MAX_GENERATED_WIND_KT;
        const target = (lo + finiteHi) / 2;
        return nodeEditorDecaySingleAnchor(only.v, target, index, only.i);
    }
    if (!left || !right) {
        const edge = key === 'windKt' ? nodeEditorEdgeFill(points, anchors, index, key, 'wind') : null;
        return Number.isFinite(edge) ? edge : (!left ? anchors[0].v : anchors[anchors.length - 1].v);
    }
    const pointTime = nodeEditorPointTimeMs(points[index], index, points);
    const leftTime = nodeEditorPointTimeMs(points[left.i], left.i, points);
    const rightTime = nodeEditorPointTimeMs(points[right.i], right.i, points);
    const span = rightTime - leftTime;
    const t = span > 0 ? (pointTime - leftTime) / span : (index - left.i) / (right.i - left.i);
    return left.v + (right.v - left.v) * nodeEditorSmoothstep(t);
}

function nodeEditorClampWindToCat(points, index, value, capGenerated) {
    const cat = nodeEditorCategory(points[index]);
    const [lo, hi] = nodeEditorRange(cat);
    const finiteHi = Number.isFinite(hi) ? hi : MAX_GENERATED_WIND_KT;
    value = nodeEditorCatPenaltyTarget(cat, value);
    if (capGenerated) value = Math.min(value, MAX_GENERATED_WIND_KT);
    value = Math.max(lo, Math.min(finiteHi, value));
    value = nodeEditorRoundWind(value);
    return Math.max(lo, Math.min(finiteHi, value));
}

// Remap theo dải Category — thay cho "kẹp từng node" (gây đoạn phẳng).
// `raw[i]` = đường cong anchor-anchor chưa kẹp (anchor thì là giá trị thật);
// `isAnchor(i)` = node cố định; `bandOf(point)` = [lo, hi] hợp lệ của node đó.
// Mỗi đoạn liên tiếp các node KHÔNG phải anchor cùng Category:
//  - nếu cả đoạn nằm trong dải -> giữ nguyên đường thô (không đổi gì so với trước);
//  - nếu có node ra ngoài dải -> dựng lại đoạn đó bằng 1 đường mượt TRONG dải:
//      · 2 đầu = giá trị của node liền kề (kẹp vào dải) -> nối liền mạch với đoạn trước/sau;
//      · nếu 2 đầu gần ngang nhau (VD TD nằm giữa 2 anchor L) thì có 1 "bướng" (sin) hướng
//        vào giữa dải -> TD tăng rồi giảm đều, không kẹt ở cận;
//      · nếu 2 đầu chênh nhau (VD L -> TD -> TS) thì dốc đều từ đầu này sang đầu kia.
// `tag` + `seed` cho biên độ bướng tất định (bấm lại nhiều lần ra cùng kết quả).
function nodeEditorRemapRunsIntoBands(points, raw, isAnchor, bandOf, seed, tag, maxBulge) {
    const n = points.length;
    const out = raw.slice();
    const clampTo = (band, v) => Math.max(band[0], Math.min(band[1], v));
    const ease = (s) => s + 0.5 * (nodeEditorSmoothstep(s) - s);   // nửa tuyến tính nửa smoothstep: đầu mút KHÔNG có đạo hàm 0 -> không tạo bậc thang
    let i = 0;
    while (i < n) {
        if (isAnchor(i) || !Number.isFinite(raw[i])) { i++; continue; }
        const cat = nodeEditorCategory(points[i]);
        let j = i;
        while (j + 1 < n && !isAnchor(j + 1) && Number.isFinite(raw[j + 1]) && nodeEditorCategory(points[j + 1]) === cat) j++;
        const band = bandOf(points[i]);
        const [lo, hi] = band;
        let violates = false, sum = 0;
        for (let k = i; k <= j; k++) { sum += raw[k]; if (raw[k] < lo - 1e-9 || raw[k] > hi + 1e-9) violates = true; }
        if (violates && hi > lo) {
            const mean = sum / (j - i + 1);
            const hint = (idx, fallback) => (idx < 0 || idx >= n || !Number.isFinite(raw[idx]))
                ? fallback : (isAnchor(idx) ? raw[idx] : clampTo(bandOf(points[idx]), raw[idx]));
            const a = clampTo(band, hint(i - 1, raw[i]));
            const b = clampTo(band, hint(j + 1, raw[j]));
            const len = j - i + 1;
            const center = (lo + hi) / 2;
            const dir = center >= (a + b) / 2 ? 1 : -1;
            const noise = nodeEditorDeterministicNoise(i, `${seed}:${tag}:bulge`);
            // chỉ làm bướng khi 2 đầu gần ngang nhau (đoạn "mọc lên" hoặc "lõm xuống" giữa 2 bên cùng 1 phía)
            const flat = Math.abs(b - a) < 0.35 * (hi - lo);
            const amp = flat ? Math.min(maxBulge, (hi - lo) * (0.30 + 0.25 * noise)) : 0;
            for (let k = i; k <= j; k++) {
                const s = (k - i + 1) / (len + 1);
                const v = a + (b - a) * ease(s) + dir * amp * Math.sin(Math.PI * s);
                out[k] = clampTo(band, v);
            }
        } else {
            for (let k = i; k <= j; k++) out[k] = raw[k];
        }
        i = j + 1;
    }
    return out;
}

// Chuyển đổi bán kính vùng gió 4 góc giữa hải lý (nm, đơn vị hiển thị trong
// Node Editor — cùng chuẩn với USA_R34/USA_R64 của IBTrACS) và pixel "thế giới"
// (đơn vị lưu thật trong p.rq, độc lập với zoom/pan hiện tại của canvas —
// xem nmToPixels() tương ứng trong ibtracs.js, công thức giữ đồng bộ với ở đây).
function nodeEditorPxToNm(px, lat) {
    const v = Number(px);
    if (!Number.isFinite(v) || v <= 0 || !isBgLoaded || !bgImage.width) return 0;
    // Equirectangular: 1 nm = 1/60 độ vĩ độ = bgImage.height/180/60 px ở MỌI vĩ độ
    // (trục dọc không co giãn theo vĩ độ) -> không cần cosLat. `lat` giữ lại cho
    // tương thích chỗ gọi.
    const pxPerDegLat = bgImage.height / 180;
    return v * 60 / pxPerDegLat;
}
function nodeEditorNmToPx(nm, lat) {
    const v = Number(nm);
    if (!Number.isFinite(v) || v <= 0 || !isBgLoaded || !bgImage.width) return 0;
    const pxPerDegLat = bgImage.height / 180;
    return v / 60 * pxPerDegLat;
}

// Nội suy bán kính gió 4 góc giữa các node "anchor", riêng từng ngưỡng × từng góc phần tư.
// Node có gió dưới ngưỡng luôn có bán kính 0 (kể cả khi đã nhập) và không làm anchor.
// Nội suy ở đơn vị hải lý (bất biến theo vĩ độ) rồi mới đổi ra px theo từng node đích.
function nodeEditorInterpolateRadii(track) {
    const points = nodeEditorPoints(track);
    if (!points.length) return;
    points.forEach(p => WindField.migrateLegacy(p));
    for (const level of WindField.LEVELS) {
        const key = level.rqKey;
        for (const p of points) {
            if (!nodeEditorRqAllowed(p, level) && p.rq?.[key]) {
                for (let q = 0; q < 4; q++) nodeEditorSetRq(p, key, q, 0);
            }
        }
        for (let q = 0; q < 4; q++) {
            const anchorsNm = points
                .map((p, i) => ({ i, v: nodeEditorPxToNm(p.rq?.[key]?.[q], p.lat) }))
                .filter(o => Number.isFinite(o.v) && o.v > 0 && nodeEditorRqAnchor(points[o.i], key, q) && nodeEditorRqAllowed(points[o.i], level));
            if (!anchorsNm.length) continue;
            for (let i = 0; i < points.length; i++) {
                if (nodeEditorRqAnchor(points[i], key, q)) continue;
                if (!nodeEditorRqAllowed(points[i], level)) continue;
                let vNm;
                if (anchorsNm.length < 2) {
                    // 1 lần đo duy nhất: giảm dần về 0 theo khoảng cách, không spam ra cả track.
                    const only = anchorsNm[0];
                    vNm = nodeEditorDecaySingleAnchor(only.v, 0, i, only.i, 3);
                } else {
                    let left = null, right = null;
                    for (const a of anchorsNm) {
                        if (a.i < i) left = a;
                        if (a.i > i) { right = a; break; }
                    }
                    if (!left) vNm = anchorsNm[0].v;
                    else if (!right) vNm = anchorsNm[anchorsNm.length - 1].v;
                    else {
                        const pointTime = nodeEditorPointTimeMs(points[i], i, points);
                        const leftTime = nodeEditorPointTimeMs(points[left.i], left.i, points);
                        const rightTime = nodeEditorPointTimeMs(points[right.i], right.i, points);
                        const span = rightTime - leftTime;
                        const t = span > 0 ? (pointTime - leftTime) / span : (i - left.i) / (right.i - left.i);
                        vNm = left.v + (right.v - left.v) * nodeEditorSmoothstep(t);
                    }
                }
                nodeEditorSetRq(points[i], key, q, Math.max(0, nodeEditorNmToPx(vNm, points[i].lat)), 'INTERPOLATED');
            }
        }
    }
}

function pIsManual(p, key) {
    return p && (key === 'windKt' ? p.windSource === 'MANUAL' : p.pressureSource === 'MANUAL');
}
function pIsWindAnchor(p) {
    return !!p && (p.windSource === 'MANUAL' || (isRealBestTrackSource(p.windSource) && Number(p.windKt) > 0));
}
function pIsPressureAnchor(p) {
    return !!p && (p.pressureSource === 'MANUAL' || isRealBestTrackSource(p.pressureSource));
}
function pIsManualTrackPoint(p) {
    return p?.trackPointSource === 'MANUAL_TRACK';
}

function nodeEditorDeterministicNoise(index, seedText = '') {
    let h = 2166136261 >>> 0;
    const s = `${seedText}:${index}`;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    h += h << 13; h ^= h >>> 7; h += h << 3; h ^= h >>> 17; h += h << 5;
    return ((h >>> 0) % 10000) / 10000;
}

function nodeEditorStormSeed(track) {
    return `${track?.sid || track?.name || 'storm'}:${track?.startTime || ''}`;
}

function nodeEditorNormalizeCategoryFromWind(points) {
    // Intensity is a HARD NODE CONSTRAINT in the manual editor.  Never let
    // recalculation turn an existing TS node into CAT1 (or any other CAT)
    // merely because an interpolated wind crosses a threshold.  CAT changes
    // happen only when the user explicitly changes the node's Category.
    //
    // LOW / REM (displayed as X in the legacy map legend) / EX are likewise
    // preserved. EX is special because it is outside the SS intensity ladder.
    return;
}

function nodeEditorApplyCategoryConstraints(points) {
    for (const p of points) {
        if (pIsWindAnchor(p)) continue;
        const w = Number(p.windKt);
        if (!Number.isFinite(w)) continue;
        const [lo, hi] = nodeEditorRange(nodeEditorCategory(p));
        const finiteHi = Number.isFinite(hi) ? hi : MAX_GENERATED_WIND_KT;
        p.windKt = nodeEditorRoundWind(Math.max(lo, Math.min(finiteHi, w)));
        if (p.windSource !== 'ESTIMATED_PEAK') p.windSource = 'INTERPOLATED';
        p.windGeneratedKph = p.windKt * 1.852;
    }
}

function nodeEditorFormatWindNumber(n) {
    // Làm tròn tới 1 chữ số thập phân, bỏ ".0" thừa (64 thay vì 64.0)
    const r = Math.round(n * 10) / 10;
    return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

function nodeEditorDisplayWindValue(windKt) {
    const v = Number(windKt);
    if (!Number.isFinite(v)) return '';
    if (appState.windDisplayUnit === 'mph') return nodeEditorFormatWindNumber(v * 1.15077945);
    if (appState.windDisplayUnit === 'kph') return nodeEditorFormatWindNumber(v * 1.852);
    return nodeEditorFormatWindNumber(v);
}

function nodeEditorDisplayWindRange(kt) {
    const v = Number(kt);
    if (!Number.isFinite(v)) return '';
    if (appState.windDisplayUnit === 'mph') return nodeEditorFormatWindNumber(v * 1.15077945);
    if (appState.windDisplayUnit === 'kph') return nodeEditorFormatWindNumber(v * 1.852);
    return nodeEditorFormatWindNumber(v);
}

function nodeEditorInputWindToKt(displayValue) {
    const v = Number(displayValue);
    if (!Number.isFinite(v)) return null;
    const kt = appState.windDisplayUnit === 'mph' ? v / 1.15077945 : (appState.windDisplayUnit === 'kph' ? v / 1.852 : v);
    return nodeEditorRoundWind(kt);
}

// Không có node nào được nhập tay / import (0 anchor): không có gì để nội
// suy GIỮA các mốc cả. Trước đây bấm nút trong trường hợp này không làm gì
// (return sớm). Theo yêu cầu: thay vì im lặng, tự sinh 1 đường cong gió MỚI
// HOÀN TOÀN — ngẫu nhiên nhưng có seed theo track (bấm lại nhiều lần cho
// cùng 1 track ra cùng kết quả, không nhảy loạn mỗi lần bấm), và vẫn tôn
// trọng dải Category mà người dùng đã chọn sẵn cho từng node ở cột "Cat"
// (mỗi node có thể khác Category nhau), rồi làm mượt qua vài lượt trung bình
// trượt để tránh răng cưa phi vật lý giữa các node liền kề.
function nodeEditorGenerateFreshWindCurve(points, seed) {
    const n = points.length;
    if (!n) return;

    for (let i = 0; i < n; i++) {
        const cat = nodeEditorCategory(points[i]);
        const [lo, hi] = nodeEditorRange(cat);
        const finiteHi = Number.isFinite(hi) ? hi : MAX_GENERATED_WIND_KT;
        const noise = nodeEditorDeterministicNoise(i, `${seed}:fresh`);
        points[i].windKt = nodeEditorRoundWind(lo + (finiteHi - lo) * noise);
        points[i].windSource = 'GENERATED';
    }

    // Làm mượt 2 lượt bằng trung bình trượt 3 điểm; mỗi lượt phải re-clamp
    // lại về đúng dải Category riêng của từng node (không thể làm mượt xong
    // bỏ mặc, vì node liền kề có thể thuộc Category khác nhau).
    for (let pass = 0; pass < 2; pass++) {
        const prev = points.map(p => Number(p.windKt));
        for (let i = 0; i < n; i++) {
            const left = prev[Math.max(0, i - 1)];
            const right = prev[Math.min(n - 1, i + 1)];
            const blended = prev[i] * 0.5 + left * 0.25 + right * 0.25;
            const cat = nodeEditorCategory(points[i]);
            const [lo, hi] = nodeEditorRange(cat);
            const finiteHi = Number.isFinite(hi) ? hi : MAX_GENERATED_WIND_KT;
            points[i].windKt = nodeEditorRoundWind(Math.max(lo, Math.min(finiteHi, blended)));
        }
    }
    for (const p of points) p.windGeneratedKph = p.windKt * 1.852;
}

// Gió: nhiều node liên tiếp ra CÙNG 1 giá trị (giữa 2 anchor bằng nhau, đoạn đầu/cuối track,
// đỉnh bị kẹp cận dải Category...). Hàm này tìm các "bậc phẳng" (>= 3 node chênh nhau < EPS kt) và
// với các node KHÔNG phải anchor trong đó thì thêm 1 gợn mượt tất định (sin, 2 đầu = 0 để nối liền
// với anchor) + nhiễu mượt nhỏ, luôn nằm TRONG dải Category của từng node (Category không đổi),
// rồi ép khoảng cách tối thiểu giữa 2 node liền kề để hiển thị (1 chữ số thập phân) không còn trùng.
function nodeEditorBreakWindPlateaus(points, seed) {
    const n = points.length;
    if (n < 3) return;
    const EPS = 0.06, MIN_STEP = 0.7;
    const w = points.map(p => Number(p?.windKt));
    const fixed = points.map(p => pIsWindAnchor(p));
    const band = (i) => {
        const [lo, hi] = nodeEditorRange(nodeEditorCategory(points[i]));
        return [lo, Number.isFinite(hi) ? Math.min(hi, MAX_GENERATED_WIND_KT) : MAX_GENERATED_WIND_KT];
    };
    const clamp = (i, v) => { const [lo, hi] = band(i); return Math.max(lo, Math.min(hi, v)); };
    const out = w.slice();
    let i = 0;
    while (i < n) {
        let j = i;
        while (j + 1 < n && Number.isFinite(w[j]) && Number.isFinite(w[j + 1]) && Math.abs(w[j + 1] - w[j]) < EPS) j++;
        if (j - i + 1 >= 3) {
            let k = i;
            while (k <= j) {
                if (fixed[k]) { k++; continue; }
                let m = k;
                while (m + 1 <= j && !fixed[m + 1]) m++;
                const len = m - k + 1;
                let mean = 0, roomUp = Infinity, roomDown = Infinity;
                for (let t = k; t <= m; t++) {
                    const [lo, hi] = band(t);
                    mean += w[t] / len;
                    roomUp = Math.min(roomUp, hi - w[t]);
                    roomDown = Math.min(roomDown, w[t] - lo);
                }
                const noise = nodeEditorDeterministicNoise(k, `${seed}:wind-plateau`);
                let dir = noise >= 0.5 ? 1 : -1;
                if ((dir > 0 ? roomUp : roomDown) < 0.6) dir = -dir;
                const room = dir > 0 ? roomUp : roomDown;
                const amp = Math.min(Math.max(1.2, 0.05 * mean), 6, 0.9 * room);
                if (amp >= 0.3) {
                    for (let t = k; t <= m; t++) {
                        const s = (t - k + 1) / (len + 1);
                        const env = Math.sin(Math.PI * s);
                        const jit = (nodeEditorSmoothNoise(t, `${seed}:wind-plateau-j`, 2) - 0.5) * 2 * Math.min(amp * 0.35, 1.0);
                        out[t] = clamp(t, w[t] + dir * amp * env + jit * (0.5 + 0.5 * env));
                    }
                }
                k = m + 1;
            }
        }
        i = j + 1;
    }
    // Khoảng cách tối thiểu giữa 2 node liền kề (chỉ chỉnh node không phải anchor).
    for (let t = 1; t < n; t++) {
        if (fixed[t] || !Number.isFinite(out[t]) || !Number.isFinite(out[t - 1])) continue;
        if (Math.abs(out[t] - w[t]) < 1e-9 && Math.abs(w[t] - w[t - 1]) >= EPS) continue; // không thuộc bậc phẳng
        if (Math.abs(out[t] - out[t - 1]) < MIN_STEP) {
            let sg = out[t] - out[t - 1] >= 0 ? 1 : -1;
            if (out[t] === out[t - 1]) sg = nodeEditorDeterministicNoise(t, `${seed}:wind-step`) >= 0.5 ? 1 : -1;
            let v = clamp(t, out[t - 1] + sg * MIN_STEP);
            if (Math.abs(v - out[t - 1]) < MIN_STEP * 0.99) v = clamp(t, out[t - 1] - sg * MIN_STEP);
            out[t] = v;
        }
    }
    for (let t = 0; t < n; t++) {
        if (fixed[t] || !Number.isFinite(out[t]) || Math.abs(out[t] - w[t]) < 1e-9) continue;
        points[t].windKt = nodeEditorRoundWind(out[t]);
        points[t].windGeneratedKph = points[t].windKt * 1.852;
        if (points[t].windSource !== 'ESTIMATED_PEAK') points[t].windSource = 'INTERPOLATED';
    }
}

// Giới hạn BƯỚC NHẢY gió giữa 2 node liền kề (chỉ node KHÔNG phải anchor mới bị chỉnh).
// Lỗi cũ: bước "đỉnh" (ESTIMATED_PEAK) đặt CAT5 = 137 + 49*(0.18..0.40) ~ 146-157 kt bất kể
// node bên cạnh, còn node CAT4 liền kề chỉ bị kéo 18% -> 128 kt (anchor) nhảy thẳng lên ~156 kt
// trong 1 bước; tương tự đoạn CAT3 110 -> CAT4 136 (đỉnh CAT4 bị localBase kéo lên cận trên dải).
// Cách làm: lặp (Gauss-Seidel) -> mỗi node tự do chỉ được lệch tối đa D so với 2 láng giềng
// (D = NODE_EDITOR_MAX_WIND_STEP_KT_PER_6H theo khoảng thời gian thật giữa 2 node). Dải Category
// luôn thắng: nếu dải ép buộc bước lớn hơn D (VD CAT2 -> CAT5 liền kề) thì chọn giá trị trong dải
// gần cửa sổ cho phép nhất (bước tối thiểu có thể), không đổi Category. Anchor không bao giờ bị đụng.
const NODE_EDITOR_MAX_WIND_STEP_KT_PER_6H = 10;
function nodeEditorLimitWindSteps(points, maxStepPer6h = NODE_EDITOR_MAX_WIND_STEP_KT_PER_6H) {
    const n = points.length;
    if (n < 3) return;
    const w = points.map(p => Number(p?.windKt));
    const orig = w.slice();
    const fixed = points.map(p => pIsWindAnchor(p));
    const band = (i) => {
        const [lo, hi] = nodeEditorRange(nodeEditorCategory(points[i]));
        return [lo, Number.isFinite(hi) ? Math.min(hi, MAX_GENERATED_WIND_KT) : MAX_GENERATED_WIND_KT];
    };
    // D[i] = bước tối đa giữa node i và i+1 (theo giờ thật, sàn 2.5 kt)
    const D = new Array(n - 1).fill(maxStepPer6h);
    for (let i = 0; i + 1 < n; i++) {
        const dh = (nodeEditorPointTimeMs(points[i + 1], i + 1, points) - nodeEditorPointTimeMs(points[i], i, points)) / 3600000;
        if (Number.isFinite(dh) && dh > 0) D[i] = Math.max(2.5, maxStepPer6h * dh / 6);
    }
    for (let pass = 0; pass < 400; pass++) {
        let moved = 0;
        const order = pass % 2 ? [...Array(n).keys()].reverse() : [...Array(n).keys()];
        for (const i of order) {
            if (fixed[i] || !Number.isFinite(w[i])) continue;
            let lo = -Infinity, hi = Infinity;
            if (i > 0 && Number.isFinite(w[i - 1])) { lo = Math.max(lo, w[i - 1] - D[i - 1]); hi = Math.min(hi, w[i - 1] + D[i - 1]); }
            if (i + 1 < n && Number.isFinite(w[i + 1])) { lo = Math.max(lo, w[i + 1] - D[i]); hi = Math.min(hi, w[i + 1] + D[i]); }
            let v = lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, w[i]));
            const [bl, bh] = band(i);
            v = Math.max(bl, Math.min(bh, v));
            if (Math.abs(v - w[i]) > 0.005) { w[i] = v; moved++; }
        }
        if (!moved) break;
    }
    for (let i = 0; i < n; i++) {
        if (fixed[i] || !Number.isFinite(w[i]) || Math.abs(w[i] - orig[i]) < 0.005) continue;
        points[i].windKt = nodeEditorRoundWind(w[i]);
        points[i].windGeneratedKph = points[i].windKt * 1.852;
        if (points[i].windSource !== 'ESTIMATED_PEAK') points[i].windSource = 'INTERPOLATED';
    }
}

function nodeEditorGenerateWinds(track) {
    const points = nodeEditorPoints(track);
    if (!points.length) return;
    nodeEditorEdgeSeed = track?.sid || track?.name || 'storm';

    const anchors = nodeEditorManualAnchors(points, 'windKt');
    if (!anchors.length) {
        nodeEditorGenerateFreshWindCurve(points, nodeEditorStormSeed(track));
        return;
    }

    // Track nhập từ IBTrACS đã có anchor thật (windSource==='IBTRACS') làm
    // "sự thật". Bước "estimated peak" bên dưới vốn để hỗ trợ vẽ tay (bịa
    // 1 đỉnh gió hợp lý cho user xác nhận) — áp dụng nó lên track lịch sử sẽ
    // ghi đè các node còn thiếu dữ liệu bằng số bịa ngẫu nhiên (có seed),
    // tạo ra kiểu răng cưa CAT4/CAT5 xen kẽ dù dữ liệu gốc tăng/giảm đều.
    // Với track IBTrACS: chỉ nội suy mượt giữa 2 anchor thật, không bịa đỉnh.
    const isIbtracs = isRealBestTrackImport(track);

    // First pass: a smooth, piecewise curve through the user's anchors.
    // Đường thô (chưa kẹp) -> remap từng đoạn Category vào dải của nó (xem
    // nodeEditorRemapRunsIntoBands) thay vì kẹp từng node: tránh cả đoạn TD / TS ... dính cứng
    // ở 1 giá trị khi anchor 2 bên nằm ngoài dải Category của đoạn đó.
    const windSeed = nodeEditorStormSeed(track);
    const rawWind = points.map((p, i) => pIsWindAnchor(p) ? Number(p.windKt)
        : nodeEditorRawInterpolatedValue(points, i, 'windKt'));
    const windBand = (p) => {
        const [lo, hi] = nodeEditorRange(nodeEditorCategory(p));
        return [lo, Number.isFinite(hi) ? Math.min(hi, MAX_GENERATED_WIND_KT) : MAX_GENERATED_WIND_KT];
    };
    const mappedWind = nodeEditorRemapRunsIntoBands(points, rawWind, i => pIsWindAnchor(points[i]), windBand, windSeed, 'wind', 15);
    for (let i = 0; i < points.length; i++) {
        if (pIsWindAnchor(points[i])) continue;
        if (!Number.isFinite(mappedWind[i])) continue;
        const v = nodeEditorClampWindToCat(points, i, mappedWind[i], true);
        points[i].windKt = nodeEditorRoundWind(v);
        points[i].windSource = 'INTERPOLATED';
        points[i].windGeneratedKph = v * 1.852;
    }

    nodeEditorNormalizeCategoryFromWind(points);

    // Second pass: high-intensity runs get a deterministic, bounded peak.
    // Manual values remain untouched, even if the user deliberately entered
    // a value above the generated 345 km/h ceiling.
    // Skipped entirely for IBTrACS imports — see comment above.
    const peaks = isIbtracs ? new Set() : nodeEditorPeakCandidates(points);
    const seed = nodeEditorStormSeed(track);
    for (const center of peaks) {
        if (pIsWindAnchor(points[center])) continue;

        const cat = nodeEditorCategory(points[center]);
        const [lo, hi] = nodeEditorRange(cat);
        const finiteHi = Number.isFinite(hi) ? hi : MAX_GENERATED_WIND_KT;
        const left = Math.max(0, center - 3);
        const right = Math.min(points.length - 1, center + 3);
        const surrounding = [];
        for (let k = left; k <= right; k++) {
            if (Number.isFinite(points[k].windKt)) surrounding.push(points[k].windKt);
        }
        const localBase = surrounding.length ? Math.max(...surrounding) : lo;
        const noise = nodeEditorDeterministicNoise(center, seed);
        const preferred = cat === 'CAT5'
            ? lo + (finiteHi - lo) * (0.18 + noise * 0.22)
            : lo + (finiteHi - lo) * (0.20 + noise * 0.25);
        const peak = Math.min(MAX_GENERATED_WIND_KT, finiteHi, Math.max(lo, localBase, preferred));

        points[center].windKt = nodeEditorRoundWind(peak);
        points[center].windSource = 'ESTIMATED_PEAK';
        points[center].windGeneratedKph = peak * 1.852;

        // Shape the approach/decay gently around the peak without touching
        // manual anchors. This prevents a long CAT5 run from becoming flat.
        for (let k = left; k <= right; k++) {
            if (k === center || pIsWindAnchor(points[k])) continue;
            const distance = Math.abs(k - center);
            const influence = Math.max(0, 1 - distance / 4);
            const base = Number(points[k].windKt);
            if (!Number.isFinite(base)) continue;
            const blended = base + (peak - base) * (0.18 * influence);
            const [nodeLo, nodeHi] = nodeEditorRange(nodeEditorCategory(points[k]));
            const nodeFiniteHi = Number.isFinite(nodeHi) ? nodeHi : MAX_GENERATED_WIND_KT;
            points[k].windKt = nodeEditorRoundWind(Math.max(nodeLo, Math.min(nodeFiniteHi, Math.min(MAX_GENERATED_WIND_KT, blended))));
            points[k].windSource = 'INTERPOLATED';
            points[k].windGeneratedKph = points[k].windKt * 1.852;
        }
    }

    nodeEditorApplyCategoryConstraints(points);
    nodeEditorLimitWindSteps(points);
    nodeEditorBreakWindPlateaus(points, seed);
    nodeEditorLimitWindSteps(points);

    // Category is a hard constraint.  Recalculation may change generated
    // WIND values to fit the existing category, but it must never rewrite
    // the category from the resulting wind.  This is what lets a TS track
    // remain TS even when interpolation would otherwise cross 64 kt.
    // Existing CAT4/CAT5 nodes therefore remain explicit peak constraints,
    // while LOW / REM(X) / EX remain non-escalating states.
}

// Pressure is deliberately NOT derived from wind with a single formula.
// Real tropical cyclones can have different wind/pressure relationships, and
// maximum wind and minimum pressure do not have to occur at the same node.
// Missing pressure is therefore estimated with a soft, deterministic prior
// from the node's explicit intensity/category plus the surrounding pressure
// anchors. The result is stable between recalculations, but not artificially
// locked to a linear wind->pressure conversion.
const NODE_PRESSURE_PRIOR_HPA = Object.freeze({
    LOW:  [1004, 1016],
    TD:   [1000, 1011],
    SD:   [1000, 1011],
    TS:   [995,  1007],
    SS:   [995,  1007],
    CAT1: [980,  1005],
    CAT2: [965,  995],
    CAT3: [945,  985],
    CAT4: [925,  970],
    CAT5: [880,  950],
    REM:  [1000, 1015],
    EX:   [980,  1015]
});

function nodeEditorPressurePrior(cat) {
    const key = String(cat || 'LOW').toUpperCase();
    return NODE_PRESSURE_PRIOR_HPA[key] || NODE_PRESSURE_PRIOR_HPA.LOW;
}

function nodeEditorPressureAnchorBaseline(points, index, anchors) {
    if (!anchors.length) return null;
    if (anchors.length < 2) {
        // Cùng lỗi flatline như gió/bán kính ở trên: 1 mốc áp suất duy nhất
        // không nên áp đặt y nguyên cho toàn bộ track. Hội tụ về mức áp suất
        // "prior" của Category từng node theo khoảng cách tới mốc đó.
        const only = anchors[0];
        const cat = nodeEditorCategory(points[index]);
        const [priorLo, priorHi] = nodeEditorPressurePrior(cat);
        const target = (priorLo + priorHi) / 2;
        return nodeEditorDecaySingleAnchor(only.v, target, index, only.i);
    }
    let left = null, right = null;
    for (const a of anchors) {
        if (a.i < index) left = a;
        if (a.i > index) { right = a; break; }
    }
    if (!left || !right) {
        const edge = nodeEditorEdgeFill(points, anchors, index, 'pressureMb', 'pressure');
        if (Number.isFinite(edge)) return edge;
        return !left ? anchors[0].v : anchors[anchors.length - 1].v;
    }

    const pointTime = nodeEditorPointTimeMs(points[index], index, points);
    const leftTime = nodeEditorPointTimeMs(points[left.i], left.i, points);
    const rightTime = nodeEditorPointTimeMs(points[right.i], right.i, points);
    const span = rightTime - leftTime;
    const t = span > 0 ? (pointTime - leftTime) / span : (index - left.i) / (right.i - left.i);
    return left.v + (right.v - left.v) * nodeEditorSmoothstep(t);
}

// Nhiễu áp suất MƯỢT theo chỉ số node (nội suy giữa các mốc ngẫu nhiên cách nhau ~3 node)
// thay cho nhiễu độc lập từng node -> đường áp suất không còn răng cưa 1005 / 1005.5 / 1002 / 1003.
function nodeEditorSmoothNoise(index, seedText, step = 3) {
    const k = Math.floor(index / step);
    const f = (index - k * step) / step;
    const a = nodeEditorDeterministicNoise(k, seedText);
    const b = nodeEditorDeterministicNoise(k + 1, seedText);
    return a + (b - a) * nodeEditorSmoothstep(f);
}

// Gió / áp suất phải NGƯỢC chiều nhau giữa 2 node liền kề: gió tăng -> áp giảm, gió giảm -> áp tăng.
// Áp suất ở dưới được dựng theo thời gian + dải prior của Category, không nhìn gió node kế bên nên
// có thể ra kiểu TS 45 kt / 998 -> TS 52 kt / 1001. Bước này chỉ sửa node KHÔNG phải anchor
// (anchor nhập tay giữ nguyên).
// Cách làm: mỗi node có 1 khoảng cho phép [lo, hi]; lan truyền ràng buộc "ngược chiều" từ 2 phía
// (trái->phải rồi phải->trái) để khoảng của mọi node đều khả thi với láng giềng, rồi chọn giá trị
// gần giá trị cũ nhất từ trái sang phải. Ràng buộc nào làm khoảng rỗng (vd 2 anchor tự mâu thuẫn
// nhau) thì bỏ qua ràng buộc đó, không ép.
function nodeEditorEnforceWindPressureCoherence(points) {
    const n = points.length;
    const w = points.map(p => Number(p?.windKt)), pr = points.map(p => Number(p?.pressureMb));
    const fixed = points.map(p => pIsPressureAnchor(p));
    if (n < 2 || pr.every(v => !Number.isFinite(v))) return;
    const orig = pr.slice();
    // dir[i] = hướng ràng buộc giữa node i và i+1: +1 gió tăng (áp phải giảm), -1 gió giảm (áp phải tăng), 0 không ép
    const dir = new Array(n).fill(0), need = new Array(n).fill(0);
    for (let i = 0; i + 1 < n; i++) {
        if (!Number.isFinite(w[i]) || !Number.isFinite(w[i + 1]) || !Number.isFinite(pr[i]) || !Number.isFinite(pr[i + 1])) continue;
        const dW = w[i + 1] - w[i];
        if (Math.abs(dW) < 1) continue;                          // gió gần như ngang: không ép
        dir[i] = dW > 0 ? 1 : -1;
        need[i] = Math.min(6, Math.max(0.4, Math.abs(dW) * 0.12));
    }
    // Khoảng cơ sở: node nằm giữa 2 anchor áp suất thì chỉ được dịch trong [min, max] của 2 anchor
    // (mở rộng để chứa giá trị hiện có của chính nó), giữ quy tắc cũ "CAT1 972 ... 968 không vọt ra 987-989".
    const lo = new Array(n).fill(-Infinity), hi = new Array(n).fill(Infinity);
    const nextAnchor = new Array(n).fill(-1);
    for (let i = n - 1, nx = -1; i >= 0; i--) { if (fixed[i]) nx = i; nextAnchor[i] = nx; }
    for (let i = 0, prev = -1; i < n; i++) {
        if (!Number.isFinite(pr[i])) continue;
        if (fixed[i]) { lo[i] = hi[i] = pr[i]; prev = i; continue; }
        const r = nextAnchor[i];
        if (prev >= 0 && r >= 0 && Number.isFinite(pr[prev]) && Number.isFinite(pr[r])) {
            lo[i] = Math.min(pr[prev], pr[r], pr[i]); hi[i] = Math.max(pr[prev], pr[r], pr[i]);
        }
    }
    const tighten = (i, nlo, nhi) => {
        if (fixed[i]) return false;
        const L = Math.max(lo[i], nlo), H = Math.min(hi[i], nhi);
        if (L > H + 1e-9) return false;                          // sẽ rỗng -> bỏ ràng buộc này
        const ch = L !== lo[i] || H !== hi[i]; lo[i] = L; hi[i] = H; return ch;
    };
    for (let it = 0; it < 6; it++) {
        let ch = false;
        for (let i = 0; i + 1 < n; i++) {                        // trái -> phải
            if (!dir[i]) continue;
            if (dir[i] > 0) ch = tighten(i + 1, -Infinity, hi[i] - need[i]) || ch;
            else ch = tighten(i + 1, lo[i] + need[i], Infinity) || ch;
        }
        for (let i = n - 2; i >= 0; i--) {                       // phải -> trái
            if (!dir[i]) continue;
            if (dir[i] > 0) ch = tighten(i, lo[i + 1] + need[i], Infinity) || ch;
            else ch = tighten(i, -Infinity, hi[i + 1] - need[i]) || ch;
        }
        if (!ch) break;
    }
    // Chọn giá trị gần giá trị cũ nhất, từ trái sang phải, thoả ràng buộc với node đứng trước.
    const out = pr.slice();
    for (let i = 0; i < n; i++) {
        if (fixed[i] || !Number.isFinite(out[i])) continue;
        let L = lo[i], H = hi[i];
        if (i > 0 && dir[i - 1] && Number.isFinite(out[i - 1])) {
            const nl = dir[i - 1] > 0 ? -Infinity : out[i - 1] + need[i - 1];
            const nh = dir[i - 1] > 0 ? out[i - 1] - need[i - 1] : Infinity;
            if (Math.max(L, nl) <= Math.min(H, nh) + 1e-9) { L = Math.max(L, nl); H = Math.min(H, nh); }
        }
        out[i] = Math.max(L, Math.min(H, out[i]));
    }
    for (let i = 0; i < n; i++) {
        if (fixed[i] || !Number.isFinite(out[i])) continue;
        const v = Math.round(out[i] * 10) / 10;
        if (v !== Math.round(orig[i] * 10) / 10) { points[i].pressureMb = v; points[i].pressureSource = 'INTERPOLATED'; }
    }
}

// Tham chiếu gió -> áp suất (dạng bảng Dvorak). CHỈ dùng làm "hình dạng" đường cong: độ lệch so với bảng
// được hiệu chỉnh theo chính các anchor áp suất của người dùng (xem nodeEditorWprResidualAt), nên anchor
// nhập tay vẫn giữ nguyên và mỗi bão vẫn có quan hệ gió/áp riêng, nhưng node nội suy không còn
// bị áp suất "cao" so với gió.
const NODE_WPR_TABLE = Object.freeze([
    [20, 1010], [25, 1008], [30, 1004], [35, 1000], [45, 996], [55, 991], [65, 984], [77, 976],
    [90, 966], [102, 954], [115, 941], [127, 927], [140, 914], [155, 898], [170, 879], [185, 860]
]);
function nodeEditorWprPressure(windKt) {
    const w = Number(windKt);
    if (!Number.isFinite(w)) return null;
    const T = NODE_WPR_TABLE;
    if (w <= T[0][0]) return Math.min(1016, T[0][1] + (T[0][0] - w) * 0.15);
    const last = T[T.length - 1];
    if (w >= last[0]) return Math.max(820, last[1] - (w - last[0]) * 1.3);
    for (let k = 1; k < T.length; k++) {
        if (w <= T[k][0]) {
            const [w0, p0] = T[k - 1], [w1, p1] = T[k];
            return p0 + (p1 - p0) * (w - w0) / (w1 - w0);
        }
    }
    return last[1];
}
// Độ lệch (anchor áp suất - bảng WPR theo gió tại node đó), nội suy theo thời gian giữa các anchor.
function nodeEditorWprResidualAt(points, index, anchors) {
    const res = [];
    for (const a of anchors) {
        const ref = nodeEditorWprPressure(points[a.i]?.windKt);
        if (ref == null) continue;
        res.push({ i: a.i, r: Math.max(-20, Math.min(20, a.v - ref)) });
    }
    if (!res.length) return 0;
    let left = null, right = null;
    for (const a of res) { if (a.i <= index) left = a; if (a.i > index) { right = a; break; } }
    if (!left) return right.r;
    if (!right) return left.r;
    const tl = nodeEditorPointTimeMs(points[left.i], left.i, points);
    const tr = nodeEditorPointTimeMs(points[right.i], right.i, points);
    const tp = nodeEditorPointTimeMs(points[index], index, points);
    const t = tr > tl ? (tp - tl) / (tr - tl) : (index - left.i) / Math.max(1, right.i - left.i);
    return left.r + (right.r - left.r) * nodeEditorSmoothstep(t);
}

function nodeEditorGeneratePressure(track) {
    const points = nodeEditorPoints(track);
    const anchors = nodeEditorManualAnchors(points, 'pressureMb');
    if (!anchors.length) return;
    nodeEditorEdgeSeed = track?.sid || track?.name || 'storm';

    const seed = nodeEditorStormSeed(track);
    // Đường áp suất thô qua các anchor, rồi remap từng đoạn Category vào dải "prior" của nó
    // (thay cho kẹp từng node ở cuối -> đoạn TD nằm giữa 2 anchor ngoài dải bị dính cứng 1011 / 1000).
    const rawPressure = points.map((p, i) => pIsPressureAnchor(p) ? Number(p.pressureMb)
        : nodeEditorPressureAnchorBaseline(points, i, anchors));
    const pressureBand = (p) => nodeEditorPressurePrior(nodeEditorCategory(p));
    const mappedPressure = nodeEditorRemapRunsIntoBands(points, rawPressure, i => pIsPressureAnchor(points[i]), pressureBand, seed, 'pressure', 8);
    const categoryRank = {
        LOW: 1, TD: 2, SD: 2, TS: 3, SS: 3, CAT1: 4, CAT2: 5,
        CAT3: 6, CAT4: 7, CAT5: 8, REM: 1, EX: 0
    };

    // Find the nearest pressure anchors around a missing node.  Their pressure
    // values remain the backbone of the estimate; category is only allowed to
    // bend that curve locally.  This is important for tracks such as
    // CAT2 -> CAT3 -> CAT2: the CAT3 node should form a pressure trough instead
    // of producing the physically backwards CAT2/967 -> CAT3/971 -> CAT2/983.
    function pressureAnchorPair(index) {
        let left = null, right = null;
        for (const a of anchors) {
            if (a.i < index) left = a;
            if (a.i > index) { right = a; break; }
        }
        return { left, right };
    }

    function rankOf(point) {
        return categoryRank[String(nodeEditorCategory(point) || 'LOW').toUpperCase()] ?? 1;
    }

    function localCategoryShape(index, pair) {
        const current = rankOf(points[index]);
        if (!pair.left || !pair.right) return { current, left: null, right: null, peak: false, valley: false };

        const leftCat = rankOf(points[pair.left.i]);
        const rightCat = rankOf(points[pair.right.i]);
        const leftTime = nodeEditorPointTimeMs(points[pair.left.i], pair.left.i, points);
        const rightTime = nodeEditorPointTimeMs(points[pair.right.i], pair.right.i, points);
        const pointTime = nodeEditorPointTimeMs(points[index], index, points);
        const span = rightTime - leftTime;
        const t = span > 0 ? Math.max(0, Math.min(1, (pointTime - leftTime) / span))
            : (index - pair.left.i) / Math.max(1, pair.right.i - pair.left.i);
        const expected = leftCat + (rightCat - leftCat) * t;
        const deviation = current - expected;
        return {
            current, left: leftCat, right: rightCat,
            peak: current > leftCat && current > rightCat,
            valley: current < leftCat && current < rightCat,
            deviation
        };
    }

    for (let i = 0; i < points.length; i++) {
        if (pIsPressureAnchor(points[i])) continue;

        const cat = nodeEditorCategory(points[i]);
        const [priorLo, priorHi] = nodeEditorPressurePrior(cat);
        const priorCenter = (priorLo + priorHi) / 2;
        const baseline = mappedPressure[i];
        if (!Number.isFinite(baseline)) continue;

        const pair = pressureAnchorPair(i);

        // Node nằm giữa 2 mốc áp suất CÙNG Category với nó (vd CAT1 972 ... CAT1 968):
        // chính 2 mốc đó là bằng chứng Category này có áp suất như vậy, nên dải "prior"
        // KHÔNG được kéo/kẹp đoạn giữa (lỗi cũ: 972 -> 987 -> 989 -> 968 dù gió tăng đều).
        // Áp suất đi theo tiến trình của gió giữa 2 mốc (gió tăng -> áp giảm), không bướng, không kẹp prior.
        if (pair.left && pair.right
            && nodeEditorCategory(points[pair.left.i]) === cat
            && nodeEditorCategory(points[pair.right.i]) === cat) {
            const timeBase = nodeEditorPressureAnchorBaseline(points, i, anchors);
            const wl = Number(points[pair.left.i]?.windKt), wr = Number(points[pair.right.i]?.windKt), wi = Number(points[i]?.windKt);
            let est = timeBase;
            if (Number.isFinite(wl) && Number.isFinite(wr) && Number.isFinite(wi) && Math.abs(wr - wl) >= 1) {
                const tw = (wi - wl) / (wr - wl);
                if (tw >= 0 && tw <= 1) est = pair.left.v + (pair.right.v - pair.left.v) * tw;
            }
            if (Number.isFinite(est)) {
                points[i].pressureMb = Math.round(est * 10) / 10;
                points[i].pressureSource = 'INTERPOLATED';
                continue;
            }
        }

        // Node đã có gió: áp suất = bảng WPR(gió) + độ lệch nội suy từ các anchor áp suất (+ nhiễu mượt ±1 hPa).
        {
            const wref = nodeEditorWprPressure(points[i]?.windKt);
            if (wref != null) {
                const jit = (nodeEditorSmoothNoise(i, `${seed}:pressure`) - 0.5) * 2 * 1.0;
                const v = wref + nodeEditorWprResidualAt(points, i, anchors) + jit;
                points[i].pressureMb = Math.round(Math.max(850, Math.min(1016, v)) * 10) / 10;
                points[i].pressureSource = 'INTERPOLATED';
                continue;
            }
        }
        const shape = localCategoryShape(i, pair);

        // The category prior is intentionally weak.  It provides plausibility,
        // but it must not drag the estimate away from real pressure anchors.
        const priorWeight = ({
            LOW: 0.08, TD: 0.10, SD: 0.10, TS: 0.14, SS: 0.14, CAT1: 0.17, CAT2: 0.20,
            CAT3: 0.22, CAT4: 0.24, CAT5: 0.26, REM: 0.08, EX: 0.06
        })[cat] ?? 0.10;

        const noise = nodeEditorSmoothNoise(i, `${seed}:pressure`);
        const jitter = (noise - 0.5) * 2 * 1.2; // deterministic, mượt, ±1.2 hPa
        let estimate = baseline * (1 - priorWeight) + priorCenter * priorWeight + jitter;

        // Category is allowed to create a *local* pressure trough/crest when
        // the category itself is a local peak/valley.  This does not claim a
        // universal wind-pressure law; it simply keeps the two displayed curves
        // directionally coherent when the user explicitly set the category.
        if (pair.left && pair.right) {
            const localSpan = Math.abs(pair.right.v - pair.left.v);
            const shapeStrength = Math.max(0, Math.min(1, Math.abs(shape.deviation) / 2));
            const bend = Math.min(7, 2.5 + localSpan * 0.08) * shapeStrength;
            if (shape.peak && shape.deviation > 0) estimate -= bend;
            else if (shape.valley && shape.deviation < 0) estimate += bend;
        }

        // If a missing node is explicitly stronger than both neighbouring
        // pressure anchors' categories, it must not end up with a pressure
        // higher than the weaker/less intense side simply because the linear
        // anchor curve happened to slope upward.  Give it a small, local trough.
        if (pair.left && pair.right && shape.peak) {
            const anchorMin = Math.min(pair.left.v, pair.right.v);
            const maxPeakLift = Math.min(8, 2 + Math.max(0, shape.current - Math.max(shape.left, shape.right)) * 2);
            if (estimate >= anchorMin) estimate = anchorMin - maxPeakLift;
        } else if (pair.left && pair.right && shape.valley) {
            const anchorMax = Math.max(pair.left.v, pair.right.v);
            const maxValleyLift = Math.min(6, 2 + Math.max(0, Math.min(shape.left, shape.right) - shape.current) * 1.5);
            if (estimate <= anchorMax) estimate = anchorMax + maxValleyLift;
        }

        // Keep the generated value inside a soft category envelope.  This is a
        // plausibility guard, not a claim that category uniquely determines pressure.
        estimate = Math.max(priorLo, Math.min(priorHi, estimate));

        // Limit abrupt jumps against immediately available pressure values.
        const neighbours = [];
        if (i > 0 && Number.isFinite(Number(points[i - 1]?.pressureMb))) neighbours.push(Number(points[i - 1].pressureMb));
        if (i + 1 < points.length && Number.isFinite(Number(points[i + 1]?.pressureMb))) neighbours.push(Number(points[i + 1].pressureMb));
        if (neighbours.length) {
            const local = neighbours.reduce((a, b) => a + b, 0) / neighbours.length;
            const maxStep = cat === 'CAT5' ? 18 : (cat === 'CAT4' ? 15 : 12);
            estimate = Math.max(local - maxStep, Math.min(local + maxStep, estimate));
        }

        points[i].pressureMb = Math.round(estimate * 10) / 10;
        points[i].pressureSource = 'INTERPOLATED';
    }
    nodeEditorEnforceWindPressureCoherence(points);
}

function nodeEditorSyncStormMeta(track) {
    const points = nodeEditorPoints(track);
    const winds = points.map(p => Number(p?.windKt)).filter(Number.isFinite);
    const pressures = points.map(p => Number(p?.pressureMb)).filter(Number.isFinite);
    if (!track.stormMeta) track.stormMeta = {};
    // Giữ 2 chữ số thập phân (như windKt của từng điểm) — làm tròn về kt nguyên rồi đổi sang kph
    // sẽ lệch (vd 64 kph = 34.56 kt -> 35 kt -> hiện 65 kph).
    track.stormMeta.vmaxKt = winds.length ? nodeEditorRoundWind(Math.max(...winds)) : null;
    track.stormMeta.pminMb = pressures.length ? Math.round(Math.min(...pressures)) : null;
}

function nodeEditorValidate(track) {
    const points = nodeEditorPoints(track);
    const required = nodeEditorSuggestedRequired(points);
    const peaks = nodeEditorPeakCandidates(points);
    const manual = points.filter(p => pIsManual(p, 'windKt')).length;
    const imported = points.filter(p => isRealBestTrackSource(p?.windSource) && Number.isFinite(Number(p.windKt))).length;
    const anchors = points.filter(p => pIsWindAnchor(p) && Number.isFinite(Number(p.windKt))).length;
    const isIbtracs = isRealBestTrackImport(track);
    const missingPeaks = isIbtracs ? [] : [...peaks].filter(i => !Number.isFinite(Number(points[i]?.windKt)));
    const invalid = points.map((p, i) => ({ p, i }))
        .filter(o => {
            // Real IBTrACS observations can legitimately carry a WMO/USA wind
            // value that does not numerically sit inside the category supplied
            // by USA_SSHS.  Do not reject the imported observation for that
            // cross-agency difference.  Once the user edits its category or
            // wind, categorySource becomes MANUAL and the normal hard
            // constraint applies again.
            if (isRealBestTrackSource(o.p?.windSource) && o.p?.categorySource !== 'MANUAL') return false;
            return pIsWindAnchor(o.p) && !nodeEditorValidWindForCat(nodeEditorCategory(o.p), o.p.windKt);
        });
    return { points, required, peaks, manual, imported, anchors, isIbtracs, missingPeaks, invalid, ok: invalid.length === 0 };
}
let nodeEditorDraft = null;

function nodeEditorCurrentTrack() {
    return nodeEditorDraft;
}

function openNodeEditor(idx) {
    const track = appState.tracksList[idx];
    if (!track) return;
    nodeEditorTrackIndex = idx;
    // Edit a deep draft, not the live track. This makes the modal transactional:
    // X / Close discards changes; Save changes is the only commit point.
    nodeEditorDraft = JSON.parse(JSON.stringify(track));
    const logModal = document.getElementById('logModal');
    nodeEditorReturnToLog = !!logModal && getComputedStyle(logModal).display !== 'none';
    if (logModal) logModal.style.display = 'none';
    document.getElementById('nodeEditorModal').style.display = 'flex';
    renderNodeEditor();
}

let nodeEditorWarnTimer = null;
function showNodeEditorWarning(msg, opts) {
    const box = document.getElementById('nodeEditorWarning');
    const text = document.getElementById('nodeEditorWarningText');
    if (!box || !text) return;
    text.textContent = msg;
    box.style.display = 'flex';
    if (nodeEditorWarnTimer) clearTimeout(nodeEditorWarnTimer);
    const autoHideMs = (opts && opts.autoHideMs) || 4000;
    if (autoHideMs > 0) {
        nodeEditorWarnTimer = setTimeout(hideNodeEditorWarning, autoHideMs);
    }
}
function hideNodeEditorWarning() {
    const box = document.getElementById('nodeEditorWarning');
    if (box) box.style.display = 'none';
    if (nodeEditorWarnTimer) { clearTimeout(nodeEditorWarnTimer); nodeEditorWarnTimer = null; }
}
document.getElementById('btnCloseNodeEditorWarning')?.addEventListener('click', hideNodeEditorWarning);

function nodeEditorEscAttr(v) {
    return String(v ?? '').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
}
// Giá trị đang được kế thừa tại điểm i (hiện làm placeholder): lấy từ các điểm phía
// trước; nếu chưa điểm nào đặt thì dùng mặc định của track.
function nodeEditorInheritedOv(track, points, i, field) {
    const prev = resolveStormNameFields(points, i - 1);
    let v = prev[field];
    if (v === undefined) {
        if (field === 'name') v = track?.name || '';
        else if (field === 'tdNumber') v = track?.stormMeta?.tdNumber ?? '';
        else if (field === 'pagasa') v = track?.stormMeta?.pagasaName || '';
        else if (field === 'nchmf') v = track?.stormMeta?.nchmfName || '';
    }
    return (v === '' || v == null) ? '—' : String(v);
}

function renderNodeEditor() {
    const track=nodeEditorCurrentTrack(); if(!track) return;
    const points=nodeEditorPoints(track), required=nodeEditorSuggestedRequired(points), peaks=nodeEditorPeakCandidates(points);
    points.forEach(pt=>WindField.migrateLegacy(pt));
    document.getElementById('nodeEditorTitle').textContent=`${track.name||'Storm'} — Node Editor`;
    const status=nodeEditorValidate(track);
    const el=document.getElementById('nodeEditorStatus');
    el.className='node-editor-status '+(status.ok?'ok':'warn');
    el.textContent=status.ok ? mergeL('✓ Tất cả giá trị gió hợp lệ', '✓ All wind values valid') : mergeL(`⚠ ${status.invalid.length} giá trị gió/cấp không hợp lệ`, `⚠ ${status.invalid.length} invalid wind/category value(s)`);
    const tms=points.map((pt,k)=>nodeEditorPointTimeMs(pt,k,points));
    const xnFields=(appState.extraNameFields||[]).filter(f=>f.on!==false);
    const rows=points.map((p,i)=>{
        const cat=nodeEditorCategory(p), manual=pIsManual(p,'windKt'), importedAnchor=isRealBestTrackSource(p?.windSource), trackManual=pIsManualTrackPoint(p), isPeak=peaks.has(i), isReq=required.has(i), muted=nodeEditorGuidanceOn&&!manual&&!importedAnchor&&!isPeak&&!isReq;
        const marker=isPeak?'★':manual?'●':importedAnchor?'I':isReq?'◆':trackManual?'◇':'·';
        const [lo,hi]=nodeEditorRange(cat); const hiText=Number.isFinite(hi)?hi.toFixed(0):'∞';
        const wLevel=WindField.LEVELS[nodeEditorWindLevel]||WindField.LEVELS[1];
        const rqCells=[0,1,2,3].map(q=>{
            const nm=nodeEditorPxToNm(p.rq?.[wLevel.rqKey]?.[q], p.lat);
            const anc=nodeEditorRqAnchor(p,wLevel.rqKey,q), der=p.rqSrc?.[wLevel.rqKey]?.[q]==='INTERPOLATED';
            const dis=nodeEditorRqAllowed(p,wLevel)?'':' disabled';
            return `<td><input class="node-rq-input ${anc?'wind-manual':(der?'wind-derived':'')}" data-node="${i}" data-q="${q}" type="number" step="1" min="0" value="${nm>0?Math.round(nm):''}" placeholder="nm" title="${wLevel.label} ${WindField.QUAD_NAMES[q]} ${mergeL('bán kính, hải lý','radius, nautical miles')}${dis?mergeL(' (gió dưới ngưỡng)',' (wind below threshold)'):''}"${dis}></td>`;
        }).join('');
        return `<tr class="${isPeak?'node-peak ':''}${isReq?'node-required ':''}${manual?'node-manual ':''}${importedAnchor?'node-imported ':''}${!manual&&!importedAnchor?'node-muted':''}" data-node-row="${i}">
<td class="node-marker ${isPeak?'marker-peak':manual?'marker-manual':importedAnchor?'marker-imported':isReq?'marker-required':''}">${marker}</td><td>${i+1}</td><td><input class="node-time-input ${i>0&&tms[i]<=tms[i-1]?'wind-invalid':''}" data-node="${i}" type="datetime-local" step="60" value="${nodeEditorTimeValue(track,i)}" title="${mergeL('Thời gian (UTC) của node này — phải nằm giữa node trước và node sau','Time (UTC) of this node — must lie between the previous and next node')}"></td>
<td><select class="node-cat-input" data-node="${i}" ${(isManualDrawnTrack(track)&&i<MANUAL_START_LOW_COUNT)?('disabled title="'+mergeL('2 điểm đầu của track tự vẽ luôn là L','The first 2 points of a hand-drawn track are always L')+'"'):''}>${['UNK','TD','TS','CAT1','CAT2','CAT3','CAT4','CAT5'].map(c=>`<option value="${c}" ${c===normalizePointIntensityForSelect(cat)?'selected':''}>${c}</option>`).join('')}</select></td>
<td><select class="node-status-input" data-node="${i}">${[['TROPICAL', mergeL('Nhiệt đới','Tropical')], ['SUBTROPICAL', mergeL('Cận nhiệt','Subtropical')], ['EXTRATROPICAL', mergeL('Ngoại nhiệt đới','Extratropical')]].map(([v,lbl])=>`<option value="${v}" ${v===normalizePointStatus(p)?'selected':''}>${lbl}</option>`).join('')}</select></td>
<td><input class="node-ov-input node-name-ov" data-node="${i}" type="text" maxlength="24" autocomplete="off" value="${nodeEditorEscAttr(p.nameOv||'')}" placeholder="${nodeEditorEscAttr(nodeEditorInheritedOv(track, points, i, 'name'))}"></td>
<td><input class="node-ov-input node-tdnum-ov" data-node="${i}" type="text" maxlength="12" autocomplete="off" value="${nodeEditorEscAttr(p.tdNumOv||'')}" placeholder="${nodeEditorEscAttr(nodeEditorInheritedOv(track, points, i, 'tdNumber'))}"></td>
<td><input class="node-ov-input node-pagasa-ov" data-node="${i}" type="text" maxlength="24" autocomplete="off" value="${nodeEditorEscAttr(p.pagasaOv||'')}" placeholder="${nodeEditorEscAttr(nodeEditorInheritedOv(track, points, i, 'pagasa'))}"></td>
<td><input class="node-ov-input node-nchmf-ov" data-node="${i}" type="text" maxlength="24" autocomplete="off" value="${nodeEditorEscAttr(p.nchmfOv||'')}" placeholder="${nodeEditorEscAttr(nodeEditorInheritedOv(track, points, i, 'nchmf'))}"></td>
${xnFields.map(f=>`<td><input class="node-ov-input node-xn-ov" data-node="${i}" data-xid="${nodeEditorEscAttr(f.id)}" type="text" maxlength="32" autocomplete="off" value="${nodeEditorEscAttr((p.xnOv&&p.xnOv[f.id])||'')}" placeholder="${nodeEditorEscAttr(i>0?(resolveExtraNameValues(points,i-1,[f],track.stormMeta&&track.stormMeta.extraNames)[f.id]||''):((track.stormMeta&&track.stormMeta.extraNames&&track.stormMeta.extraNames[f.id])||''))}"></td>`).join('')}
<td><input class="node-wind-input ${manual?'wind-manual':''}" data-node="${i}" type="number" step="0.1" min="0" value="${nodeEditorDisplayWindValue(p.windKt)}" placeholder="${nodeEditorDisplayWindRange(lo)}–${hiText === '∞' ? '∞' : nodeEditorDisplayWindRange(Number(hiText))}"></td>
<td><input class="node-iconscale-input" data-node="${i}" type="number" step="0.1" min="0.2" max="5" value="${p.iconScale!=null&&Number.isFinite(Number(p.iconScale))?Number(p.iconScale):''}" placeholder="1" title="${mergeL('Icon scale tại node này (mặc định 1). Giữa 2 node icon phóng to/thu nhỏ mượt; nhân với Storm Icon / Name Scale trong Settings.','Icon scale at this node (default 1). The icon grows/shrinks smoothly between nodes; multiplied by Storm Icon / Name Scale in Settings.')}"></td>
<td><input class="node-pressure-input" data-node="${i}" type="number" step="1" min="0" value="${Number.isFinite(Number(p.pressureMb))?Number(p.pressureMb).toFixed(0):''}" placeholder="${appState.pressureDisplayUnit || 'hPa'}"></td>
${rqCells}
<td class="node-source">${manual?'MANUAL':(importedAnchor?String(p.windSource):(p.windSource|| (trackManual ? 'TRACK' : '—')))}</td></tr>`;
    }).join('');
    const windUnitLabel = appState.windDisplayUnit === 'mph' ? 'mph' : (appState.windDisplayUnit === 'kph' ? 'kph' : 'kt');
    const pressureUnitLabel = appState.pressureDisplayUnit === 'mb' ? 'mb' : 'hPa';
    const windLvHead=WindField.LEVELS[nodeEditorWindLevel]||WindField.LEVELS[1];
    const windTabs=`<div class="node-wind-tabs" style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 8px;"><span style="font-size:12px;opacity:.8;">${mergeL('Bán kính gió (4 góc phần tư):','Wind radii (4 quadrants):')}</span>${WindField.LEVELS.map((lv,li)=>{
        const has=points.some(pt=>pt.rq?.[lv.rqKey]?.some(v=>v>0));
        const col=WindField.levelColor(lv);
        return `<button type="button" class="btn-secondary node-wind-tab" data-lv="${li}" style="padding:2px 8px;${li===nodeEditorWindLevel?'outline:2px solid '+col+';':''}"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${col};margin-right:4px;${has?'':'opacity:.3;'}"></span>${lv.label}</button>`;
    }).join('')}</div>`;
    document.getElementById('nodeEditorTable').innerHTML=windTabs+`<table class="node-editor-table"><thead><tr><th></th><th>Node</th><th>${mergeL('Giờ','Time')}</th><th>${mergeL('Cấp','Cat')}</th><th>${mergeL('Loại','Type')}</th><th title="${mergeL('Đổi tên từ điểm này. Để trống = kế thừa, \'-\' = ẩn','Rename from this point. Blank = inherit, \'-\' = hide')}">${mergeL('Tên','Name')}</th><th title="${mergeL('Số ATNĐ từ điểm này. Để trống = kế thừa, \'-\' = ẩn','TD number from this point. Blank = inherit, \'-\' = hide')}">${mergeL('Số ATNĐ','TD #')}</th><th title="${mergeL('Tên PAGASA từ điểm này. Để trống = kế thừa, \'-\' = ẩn','PAGASA name from this point. Blank = inherit, \'-\' = hide')}">PAGASA</th><th title="${mergeL('Tên NCHMF từ điểm này. Để trống = kế thừa, \'-\' = ẩn','NCHMF name from this point. Blank = inherit, \'-\' = hide')}">NCHMF</th>${xnFields.map(f=>`<th title="${nodeEditorEscAttr(f.label||'Extra')} ${mergeL(' từ điểm này. Để trống = kế thừa, \'-\' = ẩn',' from this point. Blank = inherit, \'-\' = hide')}">${nodeEditorEscAttr(f.label||'Extra')}</th>`).join('')}<th>${mergeL('Gió','Wind')} (${windUnitLabel})</th><th title="${mergeL('Icon scale (x). Để trống = 1. Nội suy mượt giữa các node.','Icon scale (x). Blank = 1. Interpolated smoothly between nodes.')}">Icon ×</th><th>${mergeL('Áp suất','Pressure')} (${pressureUnitLabel})</th>${['NE','SE','SW','NW'].map(n=>`<th title="${windLvHead.label} ${n} (nm)">${n} (nm)</th>`).join('')}<th>${mergeL('Nguồn','Source')}</th></tr></thead><tbody>${rows}</tbody></table>`;
    const table=document.getElementById('nodeEditorTable');
    [['.node-name-ov','nameOv'],['.node-tdnum-ov','tdNumOv'],['.node-pagasa-ov','pagasaOv'],['.node-nchmf-ov','nchmfOv']].forEach(([sel,key])=>{
        if(key==='nameOv'||key==='pagasaOv'||key==='nchmfOv'){
            table.querySelectorAll(sel).forEach(input=>input.addEventListener('input',e=>{
                const el=e.target, pos=el.selectionStart;
                const up=el.value.toLocaleUpperCase('vi-VN');
                if(up!==el.value){ el.value=up; try{ el.setSelectionRange(pos,pos); }catch(_){} }
            }));
        }
        table.querySelectorAll(sel).forEach(input=>input.addEventListener('change',e=>{
            const i=Number(e.target.dataset.node), p=points[i];
            let raw=e.target.value.trim();
            if((key==='nameOv'||key==='pagasaOv') && raw!=='' && raw!=='-') raw=normalizeStormName(raw);
            if(key==='nchmfOv' && raw!=='' && raw!=='-') raw=normalizeNchmfName(raw);
            if(key==='tdNumOv' && raw!=='' && raw!=='-'){
                // Số -> số nguyên dương; chữ -> giữ chữ (in hoa), không hậu tố basin.
                if(/^\d+$/.test(raw)){ const n=Math.floor(Number(raw)); raw=n>0?String(n):''; }
                else raw=raw.toLocaleUpperCase('vi-VN');
            }
            if(raw==='') delete p[key]; else p[key]=raw;
            renderNodeEditor();
            if(typeof requestRedraw==='function') requestRedraw();
        }));
    });
    // Tên phụ tuỳ biến theo từng node (Settings > Extra Names): p.xnOv[id]; rỗng = kế thừa, '-' = ẩn từ node này.
    table.querySelectorAll('.node-xn-ov').forEach(input=>input.addEventListener('change',e=>{
        const i=Number(e.target.dataset.node), p=points[i], id=e.target.dataset.xid, raw=e.target.value.trim();
        if(raw===''){ if(p.xnOv){ delete p.xnOv[id]; if(!Object.keys(p.xnOv).length) delete p.xnOv; } }
        else { if(!p.xnOv) p.xnOv={}; p.xnOv[id]=raw; }
        renderNodeEditor();
        if(typeof requestRedraw==='function') requestRedraw();
    }));
    table.querySelectorAll('.node-time-input').forEach(input=>input.addEventListener('change',e=>{
        const i=Number(e.target.dataset.node), raw=e.target.value.trim();
        const ms=Date.parse(raw+(raw.length===16?':00':'')+'Z');
        if(raw===''||!Number.isFinite(ms)){ renderNodeEditor(); return; }
        // Chốt mốc giờ hiện tại của MỌI node trước (node nào chưa có timeMs sẽ bị trôi theo
        // công thức index*bước nếu chỉ sửa 1 node), rồi mới đổi node này.
        const times=points.map((pt,k)=>nodeEditorPointTimeMs(pt,k,points));
        points.forEach((pt,k)=>{ if(!Number.isFinite(pt.timeMs)) pt.timeMs=times[k]; });
        points[i].timeMs=ms;
        delete points[i].noTime;   // người dùng tự nhập giờ → node này thành mốc thật
        if(points[i].ibtracsTime) points[i].ibtracsTime=new Date(ms).toISOString();
        if(i===0) track.startTime=new Date(ms).toISOString();
        renderNodeEditor();
        if(typeof requestRedraw==='function') requestRedraw();
    }));
    table.querySelectorAll('.node-wind-input').forEach(input=>input.addEventListener('change',e=>{
        const i=Number(e.target.dataset.node), p=points[i], raw=e.target.value.trim();
        if(raw===''){ delete p.windKt; p.windSource=undefined; p.windGeneratedKph=undefined; renderNodeEditor(); return; }
        const v=nodeEditorInputWindToKt(raw), cat=nodeEditorCategory(p);
        if(!Number.isFinite(v)||v<0){ renderNodeEditor(); return; }
        if(!nodeEditorValidWindForCat(cat,v)){ e.target.classList.add('wind-invalid'); const [vlo,vhi]=nodeEditorRange(cat); const displayLo=nodeEditorDisplayWindRange(vlo), displayHi=Number.isFinite(vhi)?nodeEditorDisplayWindRange(vhi):'∞'; const unit=appState.windDisplayUnit==='mph'?'mph':(appState.windDisplayUnit==='kph'?'kph':'kt'); showNodeEditorWarning(`${cat} requires wind in ${displayLo}–${displayHi} ${unit}.`); return; }
        e.target.classList.remove('wind-invalid'); hideNodeEditorWarning();
        p.windKt=v; p.windSource='MANUAL'; p.windGeneratedKph=undefined; p.categorySource='MANUAL'; renderNodeEditor();
    }));
    table.querySelectorAll('.node-cat-input').forEach(input=>input.addEventListener('change',e=>{
        const i=Number(e.target.dataset.node), p=points[i], cat=e.target.value;
        if (isManualDrawnTrack(track) && i<MANUAL_START_LOW_COUNT) { p.intensity='LOW'; renderNodeEditor(); return; }
        p.intensity=cat; p.categorySource='MANUAL';
        // Keep the imported wind intact when the user changes category;
        // validation will flag the mismatch until the user also adjusts the
        // wind.  Never silently delete imported observations.
        renderNodeEditor();
        // The category dropdown lives in the modal table only — without an
        // explicit redraw, the main map polyline/icon keeps the color of the
        // OLD category until some unrelated repaint happens (e.g. panning).
        requestRedraw();
    }));
    table.querySelectorAll('.node-status-input').forEach(input=>input.addEventListener('change',e=>{
        const i=Number(e.target.dataset.node), p=points[i];
        p.status=e.target.value;
        renderNodeEditor();
        requestRedraw();
    }));
    table.querySelectorAll('.node-iconscale-input').forEach(input=>input.addEventListener('change',e=>{
        const i=Number(e.target.dataset.node), p=points[i], raw=e.target.value.trim(), v=Number(raw);
        if(raw===''||!Number.isFinite(v)||v<=0||Math.abs(v-1)<1e-9) delete p.iconScale;   // trống / 1 = mặc định, không lưu
        else p.iconScale=Math.max(0.2,Math.min(5,Math.round(v*100)/100));
        renderNodeEditor();
        if(typeof requestRedraw==='function') requestRedraw();
    }));
    table.querySelectorAll('.node-pressure-input').forEach(input=>input.addEventListener('change',e=>{ const i=Number(e.target.dataset.node), raw=e.target.value.trim(); if(raw===''){delete points[i].pressureMb; points[i].pressureSource=undefined;} else {points[i].pressureMb=Number(raw); points[i].pressureSource='MANUAL';} renderNodeEditor(); }));
    table.querySelectorAll('.node-wind-tab').forEach(btn=>btn.addEventListener('click',()=>{ nodeEditorWindLevel=Number(btn.dataset.lv); renderNodeEditor(); }));
    table.querySelectorAll('.node-rq-input').forEach(input=>input.addEventListener('change',e=>{
        const i=Number(e.target.dataset.node), q=Number(e.target.dataset.q), p=points[i], raw=e.target.value.trim();
        const level=WindField.LEVELS[nodeEditorWindLevel];
        if(raw===''){ nodeEditorSetRq(p,level.rqKey,q,0); renderNodeEditor(); return; }
        const nm=Number(raw); if(!Number.isFinite(nm)||nm<0){ renderNodeEditor(); return; }
        nodeEditorSetRq(p,level.rqKey,q,nodeEditorRqAllowed(p,level)?nodeEditorNmToPx(nm,p.lat):0,'MANUAL');
        renderNodeEditor();
    }));
}
function closeNodeEditor(){
    hideNodeEditorWarning();
    nodeEditorDraft = null;
    document.getElementById('nodeEditorModal').style.display = 'none';
    nodeEditorTrackIndex = -1;
    if (nodeEditorReturnToLog) {
        const logModal = document.getElementById('logModal');
        if (logModal) logModal.style.display = 'flex';
    }
    nodeEditorReturnToLog = false;
}

document.getElementById('btnCloseNodeEditor')?.addEventListener('click',closeNodeEditor);
document.getElementById('nodeEditorGuidance')?.addEventListener('change',e=>{nodeEditorGuidanceOn=e.target.checked;renderNodeEditor();});
document.getElementById('btnInterpolateNodeRadii')?.addEventListener('click',()=>{const t=nodeEditorCurrentTrack();if(!t)return;nodeEditorInterpolateRadii(t);renderNodeEditor();});
document.getElementById('btnGenerateNodeWinds')?.addEventListener('click',()=>{const t=nodeEditorCurrentTrack();if(!t)return;nodeEditorGenerateWinds(t);nodeEditorGeneratePressure(t);nodeEditorInterpolateRadii(t);nodeEditorSyncStormMeta(t);renderNodeEditor();});
document.getElementById('btnSaveNodeEditor')?.addEventListener('click',()=>{const draft=nodeEditorCurrentTrack();if(!draft)return;{const pts=nodeEditorPoints(draft);const ts=pts.map((pt,k)=>nodeEditorPointTimeMs(pt,k,pts));const bad=ts.findIndex((t,k)=>k>0&&t<=ts[k-1]);if(bad>=0){showNodeEditorWarning(`Node ${bad+1}'s time must be later than node ${bad} — fix the red Time cell before saving.`,{autoHideMs:6000});return;}}const v=nodeEditorValidate(draft);if(!v.ok){showNodeEditorWarning('Some wind values are invalid for their Category — fix the red cells before saving.', {autoHideMs:6000});return;}hideNodeEditorWarning();nodeEditorGenerateWinds(draft);nodeEditorGeneratePressure(draft);nodeEditorInterpolateRadii(draft);nodeEditorSyncStormMeta(draft);appState.tracksList[nodeEditorTrackIndex]=draft;saveState();renderLogList();requestRedraw();closeNodeEditor();});
