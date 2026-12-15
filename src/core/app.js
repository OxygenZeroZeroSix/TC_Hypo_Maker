
(function bootstrapAppModules() {
    if (!window.AppI18n || !window.AppConfig) {
        throw new Error('Application modules failed to load.');
    }
})();

const translations = window.AppI18n.translations;
const INTENSITY_CONFIG = window.AppConfig.INTENSITY_CONFIG;

function showEquatorModal(msg) {
    const modal = document.getElementById('equator-modal');
    if (!modal) return;

    const msgElem = document.getElementById('modal-msg');
    if (msgElem) {
        msgElem.innerText = msg || translations[appState.currentLang].equatorMsg;
    }

    modal.classList.add('active');
}

/**
 * Đóng Popup Modal
 */
function closeEquatorModal() {
    const modal = document.getElementById('equator-modal');
    if (modal) {
        modal.classList.remove('active');
    }
}

// Bấm phím ESC trên bàn phím để đóng Modal
window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeEquatorModal();
    }
});

// Click ra ngoài khoảng xám (overlay) để đóng Modal
document.addEventListener('click', (e) => {
    const modal = document.getElementById('equator-modal');
    if (e.target === modal) {
        closeEquatorModal();
    }
});

        const welcomeModal = document.getElementById('welcomeModal');
        const welcomeLangSelect = document.getElementById('welcomeLangSelect');
        const btnStartApp = document.getElementById('btnStartApp');

        btnStartApp.addEventListener('click', () => {
            const selectedLang = welcomeLangSelect.value;
            updateLanguage(selectedLang);
            welcomeModal.style.display = 'none';
        });

        function openReadmeModal() {
            if (readmeModal) readmeModal.style.display = 'flex';
        }

        function closeReadmeModal() {
            if (readmeModal) readmeModal.style.display = 'none';
        }

        const btnHelpReadme = document.getElementById('btnHelpReadme');
        const btnCloseReadme = document.getElementById('btnCloseReadme');
        const btnCloseReadmeBottom = document.getElementById('btnCloseReadmeBottom');
        if (btnHelpReadme) btnHelpReadme.addEventListener('click', openReadmeModal);
        if (btnCloseReadme) btnCloseReadme.addEventListener('click', closeReadmeModal);
        if (btnCloseReadmeBottom) btnCloseReadmeBottom.addEventListener('click', closeReadmeModal);

        function showNotification(msg) {
            document.getElementById('notifMessage').textContent = msg;
            document.getElementById('notificationModal').style.display = 'flex';
        }

        function hideNotification() {
            document.getElementById('notificationModal').style.display = 'none';
        }

        document.getElementById('btnCloseNotification').addEventListener('click', hideNotification);
        document.getElementById('btnOkNotification').addEventListener('click', hideNotification);

        function worldToGeo(worldX, worldY) {
            if (!isBgLoaded || bgImage.width === 0 || bgImage.height === 0) {
                return { lat: 0, lon: 0 };
            }

            let normX = worldX / bgImage.width;
            normX = ((normX % 1) + 1) % 1;
            let lon = normX * 360 - 180;

            let normY = Math.max(0, Math.min(1, worldY / bgImage.height));
            let lat = 90 - normY * 180;

            return { lat, lon };
        }

        // Cached once instead of re-queried via getElementById on every animation frame
        // (this runs every redrawScene) — same elements, just looked up once. Populated lazily
        // since this file can run before all DOM nodes exist.
        let _coordsDisplayEls = null;
        function getCoordsDisplayEls() {
            if (!_coordsDisplayEls) {
                _coordsDisplayEls = {
                    lblLat: document.getElementById('lblLat'),
                    lblLon: document.getElementById('lblLon'),
                                coordEditRow: document.getElementById('coordEditRow'),
                    latInput: document.getElementById('coordLatInput'),
                    lonInput: document.getElementById('coordLonInput'),
                    nameEl: document.getElementById('coordsStormName'),
                    windEl: document.getElementById('coordsStatusWind'),
                    pressureEl: document.getElementById('coordsStatusPressure'),
                    phaseEl: document.getElementById('coordsStatusPhase'),
                    coordsHud: document.getElementById('coordsHud'),
                    applyBtn: document.getElementById('btnApplyCoords'),
                };
            }
            return _coordsDisplayEls;
        }

        // Badge nhỏ luôn hiện — hiển thị camera zoom hiện tại (appState.cameraZoom).
        let _zoomHudEl = null;
        function updateZoomHud() {
            if (_zoomHudEl === null) _zoomHudEl = document.getElementById('zoomHud') || false;
            if (!_zoomHudEl) return;
            const zoom = Number(appState.cameraZoom);
            const zt = `Zoom: ${Number.isFinite(zoom) ? zoom.toFixed(2) : '--'}x`;
            if (_zoomHudEl.textContent !== zt) _zoomHudEl.textContent = zt;
        }

        // Ghi textContent chỉ khi đổi (ghi lại cùng giá trị vẫn làm trình duyệt invalid layout mỗi khung).
        function _setTxt(el, v) { if (el && el.textContent !== v) el.textContent = v; }

        function updateSelectedCoordsDisplay() {
            const {
                lblLat, lblLon, coordEditRow, latInput, lonInput,
                nameEl, windEl, pressureEl, phaseEl, coordsHud, applyBtn
            } = getCoordsDisplayEls();
            const t = translations[appState.currentLang] || translations.en;
            const editMode = true;

            // The coordinate HUD is the single compact status panel; it reads the selected node.
            const canEditCoords = editMode && !!appState.activeNodeRef && isBgLoaded;
            if (coordsHud) {
                const _cd = editMode ? 'flex' : 'none';
                if (coordsHud.style.display !== _cd) coordsHud.style.display = _cd;
                coordsHud.classList.toggle('coord-hud-active', canEditCoords);
                coordsHud.classList.toggle('coord-hud-inactive', editMode && !canEditCoords);
            }

            if (coordEditRow) { const _ed = editMode ? 'flex' : 'none'; if (coordEditRow.style.display !== _ed) coordEditRow.style.display = _ed; }
            if (latInput) latInput.disabled = !canEditCoords;
            if (lonInput) lonInput.disabled = !canEditCoords;
            if (applyBtn) applyBtn.disabled = !canEditCoords;

            let displayPoint = null;
            let statusTrack = null;

            if (canEditCoords) {
                displayPoint = appState.activeNodeRef;
                statusTrack = appState.tracksList[appState.activeTrackIndex] || null;
            }

            if (!displayPoint || !isBgLoaded) {
                if (lblLat) lblLat.textContent = `${t.txtLat}: --`;
                if (lblLon) lblLon.textContent = `${t.txtLon}: --`;
                if (nameEl) nameEl.textContent = statusTrack?.name || 'STORM';
                if (windEl) windEl.textContent = '--';
                if (pressureEl) pressureEl.textContent = '--';
                if (phaseEl) phaseEl.textContent = 'UNKNOWN';
                if (latInput && document.activeElement !== latInput) latInput.value = '';
                if (lonInput && document.activeElement !== lonInput) lonInput.value = '';
                return;
            }

            const geo = worldToGeo(displayPoint.x, displayPoint.y);
            const latDir = geo.lat >= 0 ? 'N' : 'S';
            const lonDir = geo.lon >= 0 ? 'E' : 'W';

            _setTxt(lblLat, `${t.txtLat}: ${Math.abs(geo.lat).toFixed(2)}°${latDir}`);
            _setTxt(lblLon, `${t.txtLon}: ${Math.abs(geo.lon).toFixed(2)}°${lonDir}`);

            const wind = Number(displayPoint.windKt);
            const pressure = Number(displayPoint.pressureMb);
            const phase = (displayPoint.intensity ? String(displayPoint.intensity) : 'UNKNOWN');
            _setTxt(nameEl, statusTrack?.name || 'STORM');
            _setTxt(windEl, typeof formatWind === 'function' ? formatWind(wind) : (Number.isFinite(wind) ? `${Math.round(wind)} kt` : '--'));
            _setTxt(pressureEl, typeof formatPressure === 'function' ? formatPressure(pressure) : (Number.isFinite(pressure) ? `${Math.round(pressure)} hPa` : '--'));
            if (phaseEl) {
                _setTxt(phaseEl, `Status: ${String(phase).replace(/_/g, ' ')}`);
                const _pc = `coord-status-phase phase-${String(phase).toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '')}`;
                if (phaseEl.className !== _pc) phaseEl.className = _pc;
            }

            if (latInput && document.activeElement !== latInput && editMode) latInput.value = geo.lat.toFixed(2);
            if (lonInput && document.activeElement !== lonInput && editMode) lonInput.value = geo.lon.toFixed(2);
        }

        function geoToWorld(lat, lon) {
            if (!isBgLoaded || !bgImage.width || !bgImage.height) return null;
            const clampedLat = Math.max(-90, Math.min(90, lat));
            const wrappedLon = ((((lon + 180) % 360) + 360) % 360) - 180;
            const x = ((wrappedLon + 180) / 360) * bgImage.width;
            const y = ((90 - clampedLat) / 180) * bgImage.height;
            return { x: x >= bgImage.width ? 0 : x, y };
        }

        function applySelectedCoords() {
            if (!appState.activeNodeRef || !isBgLoaded) return;

            const latInput = document.getElementById('coordLatInput');
            const lonInput = document.getElementById('coordLonInput');
            if (!latInput || !lonInput) return;

            const lat = Number.parseFloat(latInput.value);
            const lon = Number.parseFloat(lonInput.value);
            if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
                updateSelectedCoordsDisplay();
                return;
            }

            // Giữ nguyên luật không cho track vượt Xích đạo.
            const trk = appState.tracksList[appState.activeTrackIndex];
            if (trk) {
                const hemi = getTrackHemisphere(trk);
                if ((hemi === 1 && lat <= 0) || (hemi === -1 && lat >= 0)) {
                    showEquatorModal();
                    updateSelectedCoordsDisplay();
                    return;
                }
            }

            const world = geoToWorld(lat, lon);
            if (!world) return;

            saveState();
            appState.activeNodeRef.x = world.x;
            appState.activeNodeRef.y = world.y;
            appState.draggedPoint = null;
            requestRedraw();
        }

        const btnApplyCoords = document.getElementById('btnApplyCoords');
        if (btnApplyCoords) btnApplyCoords.addEventListener('click', applySelectedCoords);

        ['coordLatInput', 'coordLonInput'].forEach((id) => {
            const input = document.getElementById(id);
            if (!input) return;
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    applySelectedCoords();
                }
            });
            input.addEventListener('change', () => applySelectedCoords());
        });

        window.addEventListener('keydown', (e) => {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;

            if (e.key === 'Escape') {
                helpModal.style.display = 'none';
                if (readmeModal && readmeModal.style.display === 'flex') {
                    closeReadmeModal();
                }
                logModal.style.display = 'none';
                settingsModal.style.display = 'none';
                hideNotification();
                return;
            }

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                const btnSave = document.getElementById('btnExportTxt');
                if (btnSave) btnSave.click();
                return;
            }

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
                e.preventDefault();
                const btnLoad = document.getElementById('btnImportTxt');
                if (btnLoad) btnLoad.click();
                return;
            }

            if (e.key === 'Enter') {
                e.preventDefault();
                deselectActiveTrack();
                return;
            }

            if (e.key.toLowerCase() === 'v') {
                toggleSingleTrackMode();
                return;
            }

            const key = e.key.toUpperCase();
            let targetIntensity = null;
            let targetStatus = null;

            if (key === 'U') targetIntensity = 'UNK';
            else if (key === 'D') targetIntensity = 'TD';
            else if (key === 'S') targetIntensity = 'TS';
            else if (['1', '2', '3', '4', '5'].includes(key)) targetIntensity = 'CAT' + key;
            else if (key === 'T') targetStatus = 'TROPICAL';
            else if (key === 'Z') targetStatus = 'SUBTROPICAL';
            else if (key === 'X') targetStatus = 'EXTRATROPICAL';

            if (targetIntensity && !e.ctrlKey && !e.metaKey) {
                const intEl = document.getElementById('intensitySelect');
                if (intEl) intEl.value = targetIntensity;
                applyIntensityToHoverPoint(targetIntensity);
            }
            if (targetStatus && !e.ctrlKey && !e.metaKey) {
                const stEl = document.getElementById('statusSelect');
                if (stEl) stEl.value = targetStatus;
                applyStatusToHoverPoint(targetStatus);
            }

            // Chỉ phím Delete mới xóa điểm. Backspace bị bỏ có chủ đích: dễ bấm nhầm
            // (nhất là khi vừa gõ xong ở ô nhập rồi rời focus) làm mất node ngoài ý muốn.
            if (e.key === 'Delete') {
                if (appState.activeNodeRef && appState.activeTrackIndex !== -1 && appState.tracksList[appState.activeTrackIndex]) {
                    saveState();
                    const trk = appState.tracksList[appState.activeTrackIndex];
                    trk.pastPoints = trk.pastPoints.filter(p => p !== appState.activeNodeRef);
                    trk.futurePoints = trk.futurePoints.filter(p => p !== appState.activeNodeRef);
                    if (Array.isArray(trk.futureBranches)) {
                        trk.futureBranches = trk.futureBranches
                            .map(branch => Array.isArray(branch) ? branch.filter(p => p !== appState.activeNodeRef) : branch)
                            // Giữ lại nhánh rỗng nếu nó đang là nhánh "hoạt động" (vừa
                            // tạo, chưa kịp đặt điểm nào) — chỉ dọn các nhánh rỗng khác.
                            .filter(branch => (Array.isArray(branch) && branch.length > 0) || branch === appState.activeForecastBranch);
                    }
                    if (appState.activeForecastBranch && !trk.futureBranches?.includes(appState.activeForecastBranch)) {
                        appState.activeForecastBranch = null;
                    }

                    enforceManualTrackStartLow(trk);

                    appState.activeNodeRef = null;
                    appState.hoverNodeRef = null;
                    appState.draggedPoint = null;

                    requestRedraw();
                }
            }

            if (e.ctrlKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
            if (e.ctrlKey && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); redo(); }
        });

        function deselectActiveTrack() {
            appState.activeTrackIndex = -1;
            appState.activeNodeRef = null;
            if (appState.isSingleTrackMode) {
                appState.isSingleTrackMode = false;
            }
            updateSingleTrackButtonState();
            requestRedraw();
        }

        function toggleSingleTrackMode() {
            if (appState.activeTrackIndex === -1 || !appState.tracksList[appState.activeTrackIndex]) {
                appState.isSingleTrackMode = false;
                updateSingleTrackButtonState();
                return;
            }

            appState.isSingleTrackMode = !appState.isSingleTrackMode;
            updateSingleTrackButtonState();
            requestRedraw();
        }

        let _btnSingleTrackEl = null;
        function updateSingleTrackButtonState() {
            const btn = _btnSingleTrackEl || (_btnSingleTrackEl = document.getElementById('btnSingleTrack'));
            const hasActiveTrack = appState.activeTrackIndex !== -1 && appState.tracksList[appState.activeTrackIndex];

            const t = translations[appState.currentLang] || translations.en;
            const stTxt = t.lblSingleTrack || 'Single Track';
            if (btn.textContent !== stTxt) btn.textContent = stTxt;

            if (!hasActiveTrack) {
                appState.isSingleTrackMode = false;
                btn.disabled = true;
                btn.classList.remove('btn-active');
            } else {
                btn.disabled = false;
                if (appState.isSingleTrackMode) {
                    btn.classList.add('btn-active');
                } else {
                    btn.classList.remove('btn-active');
                }
            }
        }

        document.getElementById('btnSingleTrack').addEventListener('click', toggleSingleTrackMode);

        function applyIntensityToHoverPoint(targetIntensity) {
            // Chỉ áp dụng cho điểm đang HOVER (di chuột qua). Nếu không có
            // điểm nào đang hover thì không làm gì cả — không còn fallback
            // sang điểm đang ĐƯỢC CHỌN (activeNodeRef) như trước đây, để tránh
            // vô tình đổi cường độ của điểm đã chọn khi con trỏ đã rời khỏi nó.
            const targetNode = appState.hoverNodeRef;
            if (targetNode && appState.activeTrackIndex !== -1 && appState.tracksList[appState.activeTrackIndex]) {
                const trk = appState.tracksList[appState.activeTrackIndex];
                const isPointInActiveTrack = trk.pastPoints.includes(targetNode) || trk.futurePoints.includes(targetNode) ||
                    (Array.isArray(trk.futureBranches) && trk.futureBranches.some(b => Array.isArray(b) && b.includes(targetNode)));

                if (isPointInActiveTrack) {
                    // 2 điểm đầu của track tự vẽ bị khóa ở L.
                    if (isManualStartLowPoint(trk, targetNode)) {
                        document.getElementById('intensitySelect').value = 'LOW';
                        return;
                    }
                    saveState();
                    targetNode.intensity = targetIntensity;
                    saveState();
                    requestRedraw();
                }
            }
        }

        function applyStatusToHoverPoint(targetStatus) {
            const targetNode = appState.hoverNodeRef;
            if (targetNode && appState.activeTrackIndex !== -1 && appState.tracksList[appState.activeTrackIndex]) {
                const trk = appState.tracksList[appState.activeTrackIndex];
                const isPointInActiveTrack = trk.pastPoints.includes(targetNode) || trk.futurePoints.includes(targetNode) ||
                    (Array.isArray(trk.futureBranches) && trk.futureBranches.some(b => Array.isArray(b) && b.includes(targetNode)));

                if (isPointInActiveTrack) {
                    saveState();
                    targetNode.status = targetStatus;
                    saveState();
                    requestRedraw();
                }
            }
        }

translations.en.pbTimeDefault = "00:00 - 01/01";
translations.en.btnPlayPauseTip = "Play / Pause";
translations.en.btnFollowStormTip = "Follow storm (camera tracks the storm center)";
translations.en.btnFollowStormTipOn = "Following storm — click to stop";
translations.en.pbSpeed = { s025: "0.25x", s05: "0.5x", s1: "1x", s2: "2x", s5: "5x", s10: "10x" };
translations.en.welcomeStart = "Start / Bắt Đầu";

translations.vi.pbTimeDefault = "00:00 - 01/01";
translations.vi.btnPlayPauseTip = "Phát / Tạm dừng";
translations.vi.btnFollowStormTip = "Theo dõi bão (camera tự bám theo tâm bão)";
translations.vi.btnFollowStormTipOn = "Đang theo dõi bão — bấm để dừng";
translations.vi.pbSpeed = { s025: "0.25x", s05: "0.5x", s1: "1x", s2: "2x", s5: "5x", s10: "10x" };
translations.vi.welcomeStart = "Bắt Đầu";

function updateUnitDependentLabels() {
    const windUnit = appState.windDisplayUnit === 'mph' ? 'mph' : (appState.windDisplayUnit === 'kph' ? 'kph' : 'kt');
    const pressureUnit = appState.pressureDisplayUnit === 'mb' ? 'mb' : 'hPa';
    const t = translations[appState.currentLang] || {};
    // Legend vùng gió: ngưỡng 34/50/64 kt đổi theo đơn vị gió đang chọn.
    const legThr = { legWind34: [34, 39, 63], legWind50: [50, 58, 93], legWind64: [64, 74, 119] };
    for (const id of Object.keys(legThr)) {
        const el = document.getElementById(id);
        if (!el) continue;
        const [kt, mph, kph] = legThr[id];
        el.textContent = windUnit === 'mph' ? `Wind ${mph} mph` : (windUnit === 'kph' ? `Wind ${kph} kph` : `Wind ${kt} kt`);
    }
    const logVmax = document.querySelector('[data-unit-label="log-vmax"]');
    if (logVmax) logVmax.textContent = `Vmax (${windUnit})`;
    const logPmin = document.querySelector('[data-unit-label="log-pmin"]');
    if (logPmin) logPmin.textContent = `Pmin (${pressureUnit})`;
}

function updateLanguage(lang) {
    appState.currentLang = lang;
    const t = translations[lang];

    // existing updates (keep your previous ones)...
    document.getElementById('langSelect').value = lang;
    document.getElementById('welcomeLangSelect').value = lang;

    const lblStatusEl = document.getElementById('lblStatus');
    if (lblStatusEl && t.lblStatus) lblStatusEl.textContent = t.lblStatus;
    document.getElementById('lblIntensity').textContent = t.lblIntensity;
    [['lblMode','lblMode'],['optModeNormal','optModeNormal'],['optModeForecast','optModeForecast']].forEach(([id,k]) => {
        const el = document.getElementById(id); if (el && t[k]) el.textContent = t[k];
    });
    const hptsLabel = document.getElementById('lblHoursPerTrackSegment');
    if (hptsLabel) hptsLabel.textContent = t.lblHoursPerTrackSegment;
    const showBasinLabel = document.getElementById('lblShowBasinBoundaries');
    if (showBasinLabel) showBasinLabel.textContent = t.lblShowBasinBoundaries;
    const showGratLabel = document.getElementById('lblShowGraticule');
    if (showGratLabel && t.lblShowGraticule) showGratLabel.textContent = t.lblShowGraticule;
    const showParLabel = document.getElementById('lblShowParBoundary');
    if (showParLabel && t.lblShowParBoundary) showParLabel.textContent = t.lblShowParBoundary;

    document.getElementById('btnHelp').title = t.btnHelpTip;
    document.getElementById('btnLog').title = t.btnLogTip;
    document.getElementById('btnSettings').title = t.btnSettingsTip;
    document.getElementById('btnNewTrack').title = t.btnNewTrackTip;
    document.getElementById('btnSingleTrack').title = t.btnSingleTrackTip;
    document.getElementById('btnUndo').title = t.btnUndoTip;
    document.getElementById('btnRedo').title = t.btnRedoTip;
    document.getElementById('btnExportTxt').title = t.btnExportTxtTip;
    document.getElementById('btnImportTxt').title = t.btnImportTxtTip;
    document.getElementById('btnReset').title = t.btnResetTip;
    // HUD visible labels (text mode; no icon-only buttons)
    const hudTextMap = {
        btnHudToggle: document.getElementById('btnHudToggle') ? (document.getElementById('hudControl')?.classList.contains('hud-panel-collapsed') ? t.hudShow : t.hudHide) : '',
        hudTitle: t.hudTitle,
        btnNewTrack: t.lblNewTrack,
        btnSingleTrack: t.lblSingleTrack,
        btnUndo: t.lblUndo,
        btnRedo: t.lblRedo,
        btnExportTxt: t.lblSaveTrack,
        btnImportTxt: t.lblLoadTrack,
        btnHelp: t.lblHelp,
        btnLog: t.lblStormLog,
        btnSettings: t.lblSettings,
        btnReset: t.lblReset
    };
    Object.entries(hudTextMap).forEach(([id, text]) => {
        const el = document.getElementById(id);
        if (el && text) el.textContent = text;
    });

    // status & intensity options
    ['optStatusTropical', 'optStatusSubtropical', 'optStatusExtratropical',
     'optUNK', 'optTD', 'optTS', 'optCat1', 'optCat2', 'optCat3', 'optCat4', 'optCat5'].forEach(id => {
        const el = document.getElementById(id);
        if (el && t[id]) el.textContent = t[id];
    });

    // modals / labels
    document.getElementById('helpTitle').textContent = t.helpTitle;
    document.getElementById('helpBodyContent').innerHTML = t.helpBody;
    document.getElementById('logTitle').textContent = t.logTitle;
    document.getElementById('notifTitle').textContent = t.notifTitle;

    document.getElementById('settingsTitle').textContent = t.settingsTitle;
    ['secGeneral', 'secUnits', 'secMap', 'secTrack', 'secWindCone'].forEach(function(id) {
        const el = document.getElementById(id);
        if (el && t[id]) el.textContent = t[id];
    });
    if (typeof window.applySettingsLayoutLang === 'function') window.applySettingsLayoutLang();   // tiêu đề tab / nhóm Settings
    const btnSettingsReadmeEl = document.getElementById('btnSettingsReadme');
    if (btnSettingsReadmeEl) btnSettingsReadmeEl.textContent = t.btnSettingsReadMore || (lang === 'vi' ? 'Đọc thêm' : 'Read More');
    document.getElementById('lblLang').textContent = t.lblLang;
    document.getElementById('lblTheme').textContent = t.lblTheme;
    document.getElementById('optThemeDark').textContent = t.optThemeDark;
    document.getElementById('optThemeLight').textContent = t.optThemeLight;
    document.getElementById('lblSmoothTrack').textContent = t.lblSmoothTrack;
    document.getElementById('optSmoothOff').textContent = t.optSmoothOff;
    document.getElementById('optSmoothOn').textContent = t.optSmoothOn;
    [['lblSmoothZoom', t.lblSmoothZoom], ['optSmoothZoomOff', t.optSmoothZoomOff], ['optSmoothZoomOn', t.optSmoothZoomOn]].forEach(([id, txt]) => {
        const el = document.getElementById(id);
        if (el && txt) el.textContent = txt;
    });
    document.getElementById('lblShowNodes').textContent = t.lblShowNodes;
    document.getElementById('optNodesShow').textContent = t.optNodesShow;
    document.getElementById('optNodesHide').textContent = t.optNodesHide;
    document.getElementById('lblBgImg').textContent = t.lblBgImg;
    document.getElementById('lblConeActive').textContent = t.lblConeActive;
    document.getElementById('lblConeInactive').textContent = t.lblConeInactive;
    const lblConeWidthEl = document.getElementById('lblConeWidth');
    if (lblConeWidthEl) lblConeWidthEl.textContent = t.lblConeWidth;
    ['lblToggleConeOutline', 'optConeOutlineOn', 'optConeOutlineOff'].forEach(function(id) {
        const el = document.getElementById(id);
        if (el && t[id]) el.textContent = t[id];
    });
    const lblToggleConeNodeWidthEl = document.getElementById('lblToggleConeNodeWidth');
    if (lblToggleConeNodeWidthEl) lblToggleConeNodeWidthEl.textContent = t.lblToggleConeNodeWidth;
    const optConeNodeWidthOffEl = document.getElementById('optConeNodeWidthOff');
    if (optConeNodeWidthOffEl) optConeNodeWidthOffEl.textContent = t.optConeNodeWidthOff;
    const optConeNodeWidthOnEl = document.getElementById('optConeNodeWidthOn');
    if (optConeNodeWidthOnEl) optConeNodeWidthOnEl.textContent = t.optConeNodeWidthOn;
    const lblConeNodeWidthEl = document.getElementById('lblConeNodeWidth');
    if (lblConeNodeWidthEl) lblConeNodeWidthEl.textContent = t.lblConeNodeWidth;
    const windUnitLabel = document.getElementById('lblWindDisplayUnit');
    if (windUnitLabel) windUnitLabel.textContent = t.lblWindDisplayUnit;
    const pressureUnitLabel = document.getElementById('lblPressureDisplayUnit');
    if (pressureUnitLabel) pressureUnitLabel.textContent = t.lblPressureDisplayUnit;

    const windUnitSelect = document.getElementById('windDisplayUnitSelect');
    if (windUnitSelect) windUnitSelect.value = appState.windDisplayUnit || 'kph';
    const pressureUnitSelect = document.getElementById('pressureDisplayUnitSelect');
    if (pressureUnitSelect) pressureUnitSelect.value = appState.pressureDisplayUnit || 'hPa';

    document.getElementById('btnResetCamModal').textContent = t.btnResetCamModal;

    document.getElementById('legendTitle').textContent = t.legendTitle;
    ['legUNK', 'legTD', 'legTS', 'legStatusTropical', 'legStatusSubtropical', 'legStatusExtratropical'].forEach(id => {
        const el = document.getElementById(id);
        if (el && t[id]) el.textContent = t[id];
    });
    updateUnitDependentLabels();

    // welcome modal
    const welcomeTitleEl = document.getElementById('welcomeTitle');
    if (welcomeTitleEl) welcomeTitleEl.textContent = t.welcomeTitle || (lang === 'vi' ? 'Chào Mừng' : 'Welcome');
    const welcomeMsgEl = document.getElementById('welcomeMsg');
    if (welcomeMsgEl) welcomeMsgEl.textContent = t.welcomeMsg || (lang === 'vi' ? 'Vui lòng chọn ngôn ngữ của bạn:' : 'Please select your preferred language:');

    // welcome modal Start button
    const btnStart = document.getElementById('btnStartApp');
    if (btnStart) btnStart.textContent = t.welcomeStart || (lang === 'vi' ? 'Bắt Đầu' : 'Start');
    const welcomeReadmeBodyEl = document.getElementById('welcomeReadmeBody');
    if (welcomeReadmeBodyEl) welcomeReadmeBodyEl.innerHTML = t.readmeBody || '';

    const btnHelpReadmeEl = document.getElementById('btnHelpReadme');
    if (btnHelpReadmeEl) btnHelpReadmeEl.textContent = t.helpReadMore || (lang === 'vi' ? 'Đọc hướng dẫn đầy đủ' : 'Read full guide');

    const readmeTitleEl = document.getElementById('readmeTitle');
    if (readmeTitleEl) readmeTitleEl.textContent = t.readmeTitle || '';
    const readmeBodyEl = document.getElementById('readmeBodyContent');
    if (readmeBodyEl) readmeBodyEl.innerHTML = t.readmeBody || '';
    const closeReadmeBottomEl = document.getElementById('btnCloseReadmeBottom');
    if (closeReadmeBottomEl) closeReadmeBottomEl.textContent = t.readmeClose || (lang === 'vi' ? 'Đóng' : 'Close');

    // update coords and log UI if open
    updateSelectedCoordsDisplay();
    if (logModal && logModal.style.display === 'flex') renderLogList();

            if (typeof updateNameBankLanguage === 'function') updateNameBankLanguage();
            if (typeof window.refreshIBTracsLanguage === 'function') window.refreshIBTracsLanguage();
            if (typeof window.refreshForecastLanguage === 'function') window.refreshForecastLanguage();
    if (window.AppI18n && window.AppI18n.applyStatic) window.AppI18n.applyStatic(lang);   // phần chữ tĩnh trong index.html chưa có key riêng
}

        document.getElementById('langSelect').addEventListener('change', (e) => updateLanguage(e.target.value));
        if (welcomeLangSelect) {
            welcomeLangSelect.addEventListener('change', (e) => updateLanguage(e.target.value));
        }

        // Sliding HUD toggle
        const btnCoordsToggle = document.getElementById('btnCoordsToggle');
        const coordsHud = document.getElementById('coordsHud');
        if (btnCoordsToggle && coordsHud) {
            btnCoordsToggle.addEventListener('click', () => {
                const collapsed = coordsHud.classList.toggle('coord-hud-collapsed');
                btnCoordsToggle.textContent = collapsed ? '>' : '<';
                btnCoordsToggle.title = appState.currentLang === 'vi' ? (collapsed ? 'Hiện tọa độ' : 'Ẩn tọa độ') : (collapsed ? 'Show coordinates' : 'Hide coordinates');
            });
        }

        const btnHudToggle = document.getElementById('btnHudToggle');
        const hudControl = document.getElementById('hudControl');
        if (btnHudToggle && hudControl) {
            btnHudToggle.addEventListener('click', () => {
                const collapsed = hudControl.classList.toggle('hud-panel-collapsed');
                btnHudToggle.textContent = collapsed
                    ? (typeof translations !== 'undefined' ? translations[appState.currentLang]?.hudShow : 'Menu')
                    : (typeof translations !== 'undefined' ? translations[appState.currentLang]?.hudHide : 'Hide');
            });
        }

