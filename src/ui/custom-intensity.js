(function () {
    const hudSelect = document.getElementById('intensitySelect');
    const nameEl = document.getElementById('ciName');
    const colorEl = document.getElementById('ciColor');
    const swatchEl = document.getElementById('ciSwatches');
    const afterEl = document.getElementById('ciAfter');
    const minEl = document.getElementById('ciMinKt');
    const maxEl = document.getElementById('ciMaxKt');
    const addBtn = document.getElementById('btnCiAdd');
    const listEl = document.getElementById('ciList');
    if (!hudSelect || !afterEl || !listEl) return;

    const BASE_LABEL_ID = { UNK: 'optUNK', TD: 'optTD', TS: 'optTS', CAT1: 'optCat1', CAT2: 'optCat2', CAT3: 'optCat3', CAT4: 'optCat4', CAT5: 'optCat5' };
    const LEGEND_BOX_ID = { UNK: 'legUNKbox', TD: 'legTDbox', TS: 'legTSbox', CAT1: 'legC1box', CAT2: 'legC2box', CAT3: 'legC3box', CAT4: 'legC4box', CAT5: 'legC5box' };

    function levelLabel(key) {
        if (AppConfig.isCustomKey(key)) return AppConfig.customName(key);
        const el = document.getElementById(BASE_LABEL_ID[key]);
        return el ? el.textContent : key;
    }

    function syncHud() {
        const prev = hudSelect.value;
        hudSelect.querySelectorAll('option[data-custom]').forEach(o => o.remove());
        const order = AppConfig.getIntensityOrder();
        for (const key of order) {
            let opt = hudSelect.querySelector('option[value="' + key + '"]');
            if (!opt) {
                opt = document.createElement('option');
                opt.value = key;
                opt.dataset.custom = '1';
            }
            if (AppConfig.isCustomKey(key)) opt.textContent = AppConfig.customName(key);
            hudSelect.appendChild(opt);
        }
        if (order.includes(prev)) hudSelect.value = prev;
    }

    function syncLegend() {
        document.querySelectorAll('.legend-item[data-custom]').forEach(e => e.remove());
        const cfg = AppConfig.INTENSITY_CONFIG;
        let prev = null;
        for (const key of AppConfig.getIntensityOrder()) {
            if (!AppConfig.isCustomKey(key)) {
                const box = document.getElementById(LEGEND_BOX_ID[key]);
                prev = box ? box.closest('.legend-item') : prev;
                continue;
            }
            const item = document.createElement('div');
            item.className = 'legend-item';
            item.dataset.custom = '1';
            const box = document.createElement('div');
            box.className = 'color-box';
            box.style.background = cfg[key].color;
            const label = document.createElement('span');
            label.textContent = AppConfig.customName(key);
            item.append(box, document.createTextNode(' '), label);
            if (prev) prev.after(item);
            else {
                const first = document.getElementById(LEGEND_BOX_ID.UNK);
                if (first) first.closest('.legend-item').before(item);
            }
            prev = item;
        }
    }

    function syncSwatches() {
        swatchEl.innerHTML = '';
        const cfg = AppConfig.INTENSITY_CONFIG;
        for (const key of AppConfig.getIntensityOrder()) {
            const c = cfg[key] && cfg[key].color;
            if (!c || !/^#[0-9a-fA-F]{6}$/.test(c)) continue;
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ci-swatch';
            b.style.background = c;
            b.title = levelLabel(key);
            b.addEventListener('click', () => { colorEl.value = c.toLowerCase(); });
            swatchEl.appendChild(b);
        }
    }

    let afterInit = false;

    function syncAfter() {
        const prev = afterEl.value;
        afterEl.innerHTML = '';
        const first = document.createElement('option');
        first.value = '';
        first.textContent = mergeL('(đầu danh sách)', '(top of list)');
        afterEl.appendChild(first);
        const order = AppConfig.getIntensityOrder();
        for (const key of order) {
            const o = document.createElement('option');
            o.value = key;
            o.textContent = levelLabel(key);
            afterEl.appendChild(o);
        }
        afterEl.value = afterInit ? (order.includes(prev) || prev === '' ? prev : order[order.length - 1]) : order[order.length - 1];
        afterInit = true;
    }

    function syncList() {
        listEl.innerHTML = '';
        const order = AppConfig.getIntensityOrder();
        for (const c of AppConfig.getCustomIntensities()) {
            const row = document.createElement('div');
            row.className = 'ci-item';
            const box = document.createElement('div');
            box.className = 'color-box';
            box.style.background = c.color;
            const name = document.createElement('span');
            name.className = 'ci-item-name';
            name.textContent = c.name;
            const meta = document.createElement('span');
            meta.className = 'ci-item-meta';
            const pos = order.indexOf(c.key);
            const prevKey = pos > 0 ? order[pos - 1] : null;
            const range = (c.minKt === null && c.maxKt === null) ? '' : ' · ' + (c.minKt === null ? 0 : c.minKt) + '–' + (c.maxKt === null ? '∞' : c.maxKt) + ' kt';
            meta.textContent = (prevKey ? mergeL('sau ', 'after ') + levelLabel(prevKey) : mergeL('đầu danh sách', 'top of list')) + range;
            const del = document.createElement('button');
            del.type = 'button';
            del.className = 'btn-secondary';
            del.textContent = '×';
            del.title = mergeL('Xóa cường độ này', 'Delete this intensity');
            del.addEventListener('click', () => removeCustom(c.key));
            row.append(box, name, meta, del);
            listEl.appendChild(row);
        }
    }

    function refresh() {
        syncHud();
        syncLegend();
        syncSwatches();
        syncAfter();
        syncList();
        document.dispatchEvent(new Event('tcm:intensities-changed'));
    }
    window.refreshCustomIntensityUI = refresh;

    function remapPoints(fromKey, toKey) {
        const fix = pts => { if (Array.isArray(pts)) pts.forEach(p => { if (p && p.intensity === fromKey) p.intensity = toKey; }); };
        for (const trk of appState.tracksList) {
            fix(trk.pastPoints);
            fix(trk.futurePoints);
            if (Array.isArray(trk.futureBranches)) trk.futureBranches.forEach(b => fix(Array.isArray(b) ? b : (b && b.points)));
        }
    }

    async function removeCustom(key) {
        const ok = await window.AppDialog.confirm({
            message: mergeL('Xóa cường độ "' + AppConfig.customName(key) + '"? Các node đang dùng sẽ chuyển về cấp liền trước.', 'Delete intensity "' + AppConfig.customName(key) + '"? Nodes using it will fall back to the previous level.'),
            danger: true
        });
        if (!ok) return;
        saveState();
        const res = AppConfig.removeCustomIntensity(key);
        if (!res) return;
        remapPoints(key, res.fallback);
        if (hudSelect.value === key) hudSelect.value = res.fallback;
        refresh();
        requestRedraw();
    }

    addBtn.addEventListener('click', () => {
        const name = nameEl.value.replace(/\s+/g, ' ').trim();
        if (!name) { tcToast(mergeL('Hãy nhập tên cường độ', 'Enter a name for the intensity')); nameEl.focus(); return; }
        const minKt = minEl.value === '' ? null : Number(minEl.value);
        const maxKt = maxEl.value === '' ? null : Number(maxEl.value);
        if (minKt !== null && maxKt !== null && minKt > maxKt) { tcToast(mergeL('Gió tối thiểu phải nhỏ hơn hoặc bằng tối đa', 'Min wind must not exceed max wind')); return; }
        const key = AppConfig.addCustomIntensity({ name, color: colorEl.value, after: afterEl.value, minKt, maxKt });
        if (!key) return;
        nameEl.value = '';
        minEl.value = '';
        maxEl.value = '';
        refresh();
        afterEl.value = key;
        requestRedraw();
    });

    const origUpdateLanguage = window.updateLanguage;
    if (typeof origUpdateLanguage === 'function') {
        window.updateLanguage = function () {
            const r = origUpdateLanguage.apply(this, arguments);
            refresh();
            return r;
        };
    }
    refresh();
})();
