(function () {
    const KB = window.Keybinds;
    const page = document.getElementById('settingsPage_keys');
    const listEl = document.getElementById('kbList');
    const hintEl = document.getElementById('kbHint');
    const resetAllBtn = document.getElementById('btnKbResetAll');
    if (!KB || !page || !listEl) return;

    const coarseOnly = window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches;
    if (coarseOnly) {
        if (window.SettingsMenu && window.SettingsMenu.removePage) window.SettingsMenu.removePage(page);
        else page.remove();
        return;
    }

    const L = (vi, en) => (typeof mergeL === 'function' ? mergeL(vi, en) : (appState.currentLang === 'vi' ? vi : en));
    const GROUP_TITLE = {
        general: ['Chung', 'General'],
        tools: ['Nút & cửa sổ', 'Buttons & windows'],
        status: ['Trạng thái (điểm đang rê chuột tới)', 'Status (hovered point)'],
        intensity: ['Cường độ (điểm đang rê chuột tới)', 'Intensity (hovered point)']
    };

    let recording = null;

    function stopRecording() {
        if (!recording) return;
        window.removeEventListener('keydown', recording.onKey, true);
        document.removeEventListener('mousedown', recording.onMouse, true);
        recording = null;
        KB.capturing = false;
        render();
    }

    function removeCombo(id, combo) {
        KB.set(id, KB.get(id).filter(c => c !== combo));
    }

    async function assign(id, oldCombo, combo) {
        const clash = KB.findConflict(combo, id);
        if (clash) {
            const ok = await window.AppDialog.confirm({
                message: L('Phím ' + KB.label(combo) + ' đang dùng cho "' + clash.vi + '". Chuyển sang đây?',
                    'The key ' + KB.label(combo) + ' is already used for "' + clash.en + '". Move it here?')
            });
            if (!ok) return;
            removeCombo(clash.id, combo);
        }
        const cur = KB.get(id);
        const next = (oldCombo && cur.includes(oldCombo)) ? cur.map(c => (c === oldCombo ? combo : c)) : cur.concat(combo);
        KB.set(id, next);
    }

    function startRecording(id, oldCombo, chip) {
        stopRecording();
        KB.capturing = true;
        chip.textContent = L('Nhấn phím… (Esc: hủy)', 'Press a key… (Esc: cancel)');
        chip.classList.add('rec');
        const onKey = (e) => {
            if (KB.isModifierEvent(e)) { e.preventDefault(); e.stopPropagation(); return; }
            e.preventDefault();
            e.stopPropagation();
            if (e.key === 'Escape') { stopRecording(); return; }
            const combo = KB.comboFromEvent(e);
            window.removeEventListener('keydown', onKey, true);
            document.removeEventListener('mousedown', onMouse, true);
            assign(id, oldCombo, combo).finally(() => { recording = null; KB.capturing = false; render(); });
        };
        const onMouse = (e) => { if (!chip.contains(e.target)) stopRecording(); };
        recording = { onKey, onMouse };
        window.addEventListener('keydown', onKey, true);
        document.addEventListener('mousedown', onMouse, true);
    }

    function makeChip(a, combo) {
        const wrap = document.createElement('span');
        wrap.className = 'kb-chip-wrap';
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'kb-chip';
        chip.textContent = KB.label(combo);
        chip.title = L('Bấm để đổi phím', 'Click to change');
        chip.addEventListener('click', () => startRecording(a.id, combo, chip));
        const x = document.createElement('button');
        x.type = 'button';
        x.className = 'kb-x';
        x.textContent = '×';
        x.title = L('Gỡ phím này', 'Remove this key');
        x.addEventListener('click', () => removeCombo(a.id, combo));
        wrap.append(chip, x);
        return wrap;
    }

    function makeRow(a) {
        const row = document.createElement('div');
        row.className = 'kb-row';
        if (a.group === 'intensity') {
            const dot = document.createElement('span');
            dot.className = 'kb-dot';
            const cfg = typeof AppConfig !== 'undefined' && AppConfig.INTENSITY_CONFIG && AppConfig.INTENSITY_CONFIG[a.key];
            dot.style.background = (cfg && cfg.color) || '#888';
            row.appendChild(dot);
        }
        const name = document.createElement('span');
        name.className = 'kb-name';
        name.textContent = L(a.vi, a.en);
        if (a.custom) {
            const tag = document.createElement('span');
            tag.className = 'kb-tag';
            tag.textContent = L('tùy chỉnh', 'custom');
            name.append(' ', tag);
        }
        const chips = document.createElement('span');
        chips.className = 'kb-chips';
        const combos = KB.get(a.id);
        if (!combos.length) {
            const none = document.createElement('span');
            none.className = 'kb-none';
            none.textContent = L('(chưa gán)', '(unassigned)');
            chips.appendChild(none);
        }
        combos.forEach(c => chips.appendChild(makeChip(a, c)));
        const add = document.createElement('button');
        add.type = 'button';
        add.className = 'kb-add';
        add.textContent = '+';
        add.title = L('Thêm phím', 'Add a key');
        add.addEventListener('click', () => startRecording(a.id, null, add));
        chips.appendChild(add);
        if (!KB.isDefault(a.id)) {
            const rs = document.createElement('button');
            rs.type = 'button';
            rs.className = 'kb-reset';
            rs.textContent = '↺';
            rs.title = L('Về mặc định', 'Reset to default');
            rs.addEventListener('click', () => KB.reset(a.id));
            chips.appendChild(rs);
        }
        row.append(name, chips);
        return row;
    }

    function render() {
        if (recording) return;
        if (hintEl) {
            hintEl.textContent = L(
                'Bấm vào ô phím để đổi, nút + để thêm phím phụ, × để gỡ, ↺ để về mặc định. Esc để hủy khi đang nhấn phím. Cường độ tùy chỉnh (vd. Cat 6) nằm cuối mục Cường độ.',
                'Click a key to change it, + to add another, × to remove, ↺ to restore the default. Press Esc to cancel while recording. Custom intensities (e.g. Cat 6) are listed in the Intensity group.'
            );
        }
        if (resetAllBtn) resetAllBtn.textContent = L('Khôi phục tất cả mặc định', 'Reset all to default');
        listEl.innerHTML = '';
        let lastGroup = null;
        for (const a of KB.actions()) {
            if (a.group !== lastGroup) {
                lastGroup = a.group;
                const h = document.createElement('div');
                h.className = 'kb-group';
                h.textContent = L(GROUP_TITLE[a.group][0], GROUP_TITLE[a.group][1]);
                listEl.appendChild(h);
            }
            listEl.appendChild(makeRow(a));
        }
    }

    function relabelHud() {
        const t = (typeof translations !== 'undefined' && translations[appState.currentLang]) || {};
        const stripPrefix = s => String(s || '').replace(/^.{1,2} - /, '');
        const withKey = (id, base) => {
            const k = KB.shortLabel(id);
            return k ? k + ' - ' + base : base;
        };
        const statusMap = { optStatusTropical: 'status:TROPICAL', optStatusSubtropical: 'status:SUBTROPICAL', optStatusExtratropical: 'status:EXTRATROPICAL' };
        for (const elId of Object.keys(statusMap)) {
            const el = document.getElementById(elId);
            if (el && t[elId]) el.textContent = withKey(statusMap[elId], stripPrefix(t[elId]));
        }
        const intMap = { optUNK: 'UNK', optTD: 'TD', optTS: 'TS', optCat1: 'CAT1', optCat2: 'CAT2', optCat3: 'CAT3', optCat4: 'CAT4', optCat5: 'CAT5' };
        for (const elId of Object.keys(intMap)) {
            const el = document.getElementById(elId);
            if (el && t[elId]) el.textContent = withKey('int:' + intMap[elId], stripPrefix(t[elId]));
        }
        document.querySelectorAll('#intensitySelect option[data-custom]').forEach(o => {
            const key = o.value;
            if (!AppConfig.isCustomKey(key)) return;
            o.textContent = withKey('int:' + key, AppConfig.customName(key));
        });
        const tips = [['btnSingleTrack', 'singleTrack', 'Bật/Tắt chế độ Track đơn', 'Toggle Single Track Mode'],
            ['btnUndo', 'undo', 'Hoàn tác', 'Undo'], ['btnRedo', 'redo', 'Làm lại', 'Redo']];
        for (const [elId, act, vi, en] of tips) {
            const el = document.getElementById(elId);
            if (!el) continue;
            const k = KB.shortLabel(act);
            el.title = L(vi, en) + (k ? ' (' + k + ')' : '');
        }
    }

    function refreshAll() {
        render();
        relabelHud();
    }

    KB.onChange(refreshAll);
    document.addEventListener('tcm:intensities-changed', refreshAll);

    if (resetAllBtn) {
        resetAllBtn.addEventListener('click', async () => {
            const ok = await window.AppDialog.confirm({
                message: L('Khôi phục toàn bộ phím tắt về mặc định? (Phím đã gán cho cường độ tùy chỉnh cũng bị xóa.)',
                    'Reset all key bindings to default? (Keys assigned to custom intensities are cleared too.)'),
                danger: true
            });
            if (ok) KB.resetAll();
        });
    }

    const prevUpdateLanguage = window.updateLanguage;
    if (typeof prevUpdateLanguage === 'function') {
        window.updateLanguage = function () {
            const r = prevUpdateLanguage.apply(this, arguments);
            refreshAll();
            return r;
        };
    }
    refreshAll();
})();
