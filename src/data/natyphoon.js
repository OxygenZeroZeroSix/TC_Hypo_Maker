
(function () {
    'use strict';

    const INVEST_ROOT = 'https://www.natyphoon.top/atcf/invest';
    const BASINS = ['AL', 'EP', 'CP', 'WP', 'IO', 'SH', 'SI', 'SP'];
    const BF = window.TcmBulkFilter;
    const BASIN_NAMES = {
        vi: {
            AL:'Bắc Đại Tây Dương', EP:'Đông Bắc Thái Bình Dương', CP:'Trung tâm Thái Bình Dương',
            WP:'Tây Bắc Thái Bình Dương', IO:'Bắc Ấn Độ Dương', SH:'Nam Bán Cầu',
            SI:'Nam Ấn Độ Dương', SP:'Nam Thái Bình Dương'
        },
        en: {
            AL:'North Atlantic', EP:'Eastern Pacific', CP:'Central Pacific',
            WP:'Western Pacific', IO:'North Indian Ocean', SH:'Southern Hemisphere',
            SI:'South Indian Ocean', SP:'South Pacific'
        }
    };

    const TEXT = {
        vi: {
            btn:'NaTyphoon',
            title:'Nhập best track ATCF từ NaTyphoon',
            modal:'NaTyphoon — ATCF Best Track',
            note:'Nguồn: NOAA ATCF qua NaTyphoon • cùng dạng dữ liệu được dùng trong nhiều track map của Wikipedia/WikiProject Tropical cyclones.',
            year:'Năm', basin:'Basin', number:'Số bão',
            numberHint:'Ví dụ WP23 → nhập 23',
            load:'Tải Best Track',
            loading:'Đang tải ATCF…',
            loaded:n=>`Đã đọc ${n} node BEST.`,
            invalid:'Hãy nhập số bão từ 1–99.',
            noData:'Không tìm thấy BEST track cho mã này.',
            invest:'Invest',
            investFind:'Tìm invest',
            investSearchPlaceholder:'Lọc theo tên/mã…',
            investEmpty:'Không tìm thấy invest nào cho basin/mùa này.',
            investStatusOpening:y=>`Đang mở danh sách invest mùa ${y}…`,
            investStatusFound:(n,y,b)=>`${n} invest cho ${b} ${y}.`,
            investStatusFetchingStorm:name=>`Đang tải ${name}…`,
            typeAll:'Tất cả', typeNamed:'Ẩn invest (chỉ bão có tên/số)', typeInvest:'Chỉ invest',
            typeTitle:'Lọc theo loại', shownCount:(a,b)=>`Hiện ${a}/${b}`,
            error:e=>`Không tải được NaTyphoon: ${e || ''}`,
            import:'Nhập Best Track',
            imported:'✓ Đã nhập',
            close:'Đóng',
            preview:'Đang chọn',
            source:'NOAA ATCF / NaTyphoon',
            points:n=>`${n} node`,
            maxWind:w=>`Gió mạnh nhất: ${Math.round(w)} kt`,
            range:(a,b)=>`${a} → ${b}`,
            direct:'URL dữ liệu',
            importFile:'Import dat',
            importFileTitle:'Nhập trực tiếp file .dat (định dạng ATCF) từ máy',
            fileLoading:'Đang đọc file…',
            fileNoData:'Không tìm thấy BEST track hợp lệ trong file này.',
            fileError:e=>`Không đọc được file: ${e || ''}`,
            fileSourceLabel:'File cục bộ',
            selectAll:'Chọn tất cả', clearAll:'Bỏ chọn',
            batchCount:n=>`Đã tick ${n}`,
            importN:n=>`Nhập ${n} Best Track`,
            batchFetching:(i,n,name)=>`Đang tải ${i}/${n}: ${name}…`,
            batchDone:(ok,fail,skip)=>`Đã nhập ${ok} track${skip?`, bỏ qua ${skip} (không khớp bộ lọc gió/áp suất/phân loại)`:''}${fail?`, lỗi ${fail}`:''}.`,
            bulkNeedYears:'Chế độ hàng loạt: hãy nhập năm đầu và năm cuối (có ít nhất 1 năm khớp chẵn/lẻ).',
            bulkOpening:(y,i,n)=>`Đang mở danh sách mùa ${y} (${i}/${n})…`,
            bulkFound:(n,ny,bad)=>`Tìm thấy ${n} mục trong ${ny} năm${bad?` (${bad} năm không tải được — bấm tìm để thử lại)`:''}. Đã tick sẵn tất cả; bộ lọc gió/áp suất/phân loại sẽ áp lúc import.`,
            bulkConfirm:n=>`Sẽ tải và kiểm tra ${n} track từ NaTyphoon (có thể mất vài phút). Tiếp tục?`,
            batchFilesPreview:n=>`${n} file .dat đã đọc, sẵn sàng nhập hàng loạt`,
            batchFilesSkipped:n=>`${n} file bị bỏ qua (không có BEST track hợp lệ)`
        },
        en: {
            btn:'NaTyphoon',
            title:'Import ATCF best track from NaTyphoon',
            modal:'NaTyphoon — ATCF Best Track',
            note:'Source: NOAA ATCF via NaTyphoon • the same data format used by many Wikipedia/WikiProject Tropical cyclones track maps.',
            year:'Year', basin:'Basin', number:'Storm number',
            numberHint:'Example WP23 → enter 23',
            load:'Load Best Track',
            loading:'Loading ATCF…',
            loaded:n=>`Read ${n} BEST nodes.`,
            invalid:'Enter a storm number from 1–99.',
            noData:'No BEST track was found for this ID.',
            invest:'Invest',
            investFind:'Find invests',
            investSearchPlaceholder:'Filter by name/code…',
            investEmpty:'No invests found for this basin/season.',
            investStatusOpening:y=>`Opening the ${y} invest season list…`,
            investStatusFound:(n,y,b)=>`${n} invests for ${b} ${y}.`,
            investStatusFetchingStorm:name=>`Loading ${name}…`,
            typeAll:'All', typeNamed:'Hide invests (named/numbered only)', typeInvest:'Invests only',
            typeTitle:'Filter by type', shownCount:(a,b)=>`Showing ${a}/${b}`,
            error:e=>`Could not load NaTyphoon: ${e || ''}`,
            import:'Import Best Track',
            imported:'✓ Imported',
            close:'Close',
            preview:'Selected',
            source:'NOAA ATCF / NaTyphoon',
            points:n=>`${n} nodes`,
            maxWind:w=>`Maximum wind: ${Math.round(w)} kt`,
            range:(a,b)=>`${a} → ${b}`,
            direct:'Data URL',
            importFile:'Import dat',
            importFileTitle:'Import a local .dat file (ATCF format) directly',
            fileLoading:'Reading file…',
            fileNoData:'No valid BEST track was found in this file.',
            fileError:e=>`Could not read file: ${e || ''}`,
            fileSourceLabel:'Local file',
            selectAll:'Select all', clearAll:'Clear',
            batchCount:n=>`${n} ticked`,
            importN:n=>`Import ${n} Best Tracks`,
            batchFetching:(i,n,name)=>`Loading ${i}/${n}: ${name}…`,
            batchDone:(ok,fail,skip)=>`Imported ${ok} track(s)${skip?`, skipped ${skip} (not matching the wind/pressure/class filter)`:''}${fail?`, ${fail} failed`:''}.`,
            bulkNeedYears:'Bulk mode: enter a first and last year (at least one year must match even/odd).',
            bulkOpening:(y,i,n)=>`Opening the ${y} season list (${i}/${n})…`,
            bulkFound:(n,ny,bad)=>`${n} entries found across ${ny} years${bad?` (${bad} years failed to load — press search to retry)`:''}. All are ticked; the wind/pressure/class filters apply at import time.`,
            bulkConfirm:n=>`This will fetch and check ${n} tracks from NaTyphoon (may take a few minutes). Continue?`,
            batchFilesPreview:n=>`${n} .dat files read, ready for batch import`,
            batchFilesSkipped:n=>`${n} file(s) skipped (no valid BEST track)`
        }
    };

    const cache = new Map();
    let selected = null;
    let lastStatus = null;
    let currentInvestStorms = [];
    let typeFilter = 'all';
    try { const v = localStorage.getItem('tcm.natyphoon.typeFilter'); if (v === 'named' || v === 'invest') typeFilter = v; } catch {}
    const checkedUrls = new Set();
    let batchFiles = [];

    function lang() {
        return (typeof appState !== 'undefined' && appState.currentLang === 'vi') ? 'vi' : 'en';
    }
    function t() { return TEXT[lang()]; }
    function esc(s) {
        return String(s ?? '').replace(/[&<>"']/g, c => ({
            '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
        }[c]));
    }
    function clean(v) { return String(v ?? '').trim(); }
    function num(v) {
        const n = Number(String(v ?? '').replace(/[^0-9.+-]/g, ''));
        return Number.isFinite(n) ? n : null;
    }

    function withTimeout(ms) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(new Error(`Timeout (${ms}ms)`)), ms);
        return { signal: controller.signal, clear: () => clearTimeout(timer) };
    }

    const PUBLIC_PROXIES = [
        u => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
        u => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
        u => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`
    ];

    let goodRoute = -1;
    async function fetchText(url) {
        if (cache.has(url)) return cache.get(url);

        const candidates = [];
        const sharedProxy = (window.AppConfig && AppConfig.NCICS_PROXY_URL || '').trim();
        if (sharedProxy) candidates.push(`${sharedProxy.replace(/\/+$/, '')}/?url=${encodeURIComponent(url)}`);
        PUBLIC_PROXIES.forEach(build => candidates.push(build(url)));
        candidates.push(url);

        let lastErr = null;
        const order = candidates.map((_, i) => i);
        if (goodRoute >= 0 && goodRoute < order.length) order.unshift(...order.splice(goodRoute, 1));
        for (const idx of order) {
            const candidate = candidates[idx];
            const ctl = withTimeout(idx === goodRoute ? 15000 : 9000);
            try {
                const response = await fetch(candidate, { cache:'no-store', signal:ctl.signal });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const text = await response.text();
                if (!text || text.length < 20) throw new Error('Empty/invalid response');
                cache.set(url, text);
                goodRoute = idx;
                return text;
            } catch (e) {
                lastErr = e;
            } finally {
                ctl.clear();
            }
        }
        throw lastErr || new Error('No available fetch route');
    }

    function decodeCoord(v, isLat) {
        const s = clean(v).toUpperCase();
        const m = s.match(/^(\d+(?:\.\d+)?)([NSEW])$/);
        if (!m) return null;
        let value = Number(m[1]);
        if (!Number.isFinite(value)) return null;
        value /= 10;
        if ((isLat && value > 90) || (!isLat && value > 180)) return null;
        if (m[2] === 'S' || m[2] === 'W') value = -value;
        return value;
    }

    function parseAtcfDate(v) {
        const s = clean(v);
        if (!/^\d{10}(\d{2})?$/.test(s)) return null;
        const y = Number(s.slice(0,4)), mo = Number(s.slice(4,6)), d = Number(s.slice(6,8));
        const h = Number(s.slice(8,10)), mi = s.length === 12 ? Number(s.slice(10,12)) : 0;
        const ms = Date.UTC(y, mo - 1, d, h, mi);
        return Number.isFinite(ms) ? ms : null;
    }

    function splitAtcf(line) {
        return line.split(',').map(v => v.trim());
    }

    function intensityFromWind(wind, type) {
        const nature = clean(type).toUpperCase();
        if (nature === 'ET' || nature === 'EX') return 'EX';
        if (nature === 'SD') return 'SD';
        if (nature === 'SS') return 'SS';
        if (Number.isFinite(wind)) {
            if (wind >= 137) return 'CAT5';
            if (wind >= 113) return 'CAT4';
            if (wind >= 96) return 'CAT3';
            if (wind >= 83) return 'CAT2';
            if (wind >= 64) return 'CAT1';
            if (wind >= 34) return 'TS';
            if (wind >= AppConfig.TD_VMIN_KT) return 'TD';
        }
        if (nature === 'DB' || nature === 'WV' || nature === 'LO') return 'LOW';
        if (nature === 'TD' || nature === 'TS') return 'TD';
        return 'LOW';
    }

    function markRemnantLows(points) {
        if (!Array.isArray(points) || points.length < 2) return;
        const isTropical = (c) => c && c !== 'LOW' && c !== 'REM' && c !== 'EX';
        let first = -1;
        for (let i = 0; i < points.length; i++) if (isTropical(points[i].intensity)) { first = i; break; }
        if (first < 0) return;
        for (let i = first + 1; i < points.length; i++) {
            if (points[i].intensity === 'LOW') points[i].intensity = 'REM';
        }
    }

    function nmToPixels(nm, lat) {
        if (!Number.isFinite(nm) || nm <= 0 || typeof isBgLoaded === 'undefined' || !isBgLoaded || !bgImage?.width) return 0;
        const pxLat = bgImage.height / 180;
        return nm / 60 * pxLat;
    }

    function geoToPoint(lat, lon) {
        if (typeof geoToWorld !== 'function') return null;
        return geoToWorld(lat, lon);
    }

    function normalizeStormNumber(v) {
        const s = clean(v).toUpperCase();
        return /^\d+$/.test(s) ? s.padStart(2, '0') : s;
    }

    function finalizeTrackPoints(points, seedPrefix) {
        markRemnantLows(points);

        for (let i = 0; i < Math.min(2, points.length); i++) points[i].intensity = 'LOW';

        (function spreadOverlappingNodes(pts) {
            const EPS = 1e-6;
            const sameSpot = (a, b) => Math.abs(a.lat - b.lat) < EPS && Math.abs(a.lon - b.lon) < EPS;
            let i = 0;
            while (i < pts.length) {
                let j = i + 1;
                while (j < pts.length && sameSpot(pts[j], pts[i])) j++;
                const runLen = j - i;
                if (runLen > 1) {
                    const before = i > 0 ? pts[i - 1] : null;
                    const after = j < pts.length ? pts[j] : null;
                    if (before && after) {
                        const span = after.timeMs - before.timeMs;
                        for (let k = i; k < j; k++) {
                            const frac = span > 0
                                ? (pts[k].timeMs - before.timeMs) / span
                                : (k - i + 1) / (runLen + 1);
                            const lat = before.lat + (after.lat - before.lat) * frac;
                            const lon = before.lon + (after.lon - before.lon) * frac;
                            pts[k].lat = lat;
                            pts[k].lon = lon;
                            const world = geoToPoint(lat, lon);
                            if (world) { pts[k].x = world.x; pts[k].y = world.y; }
                        }
                    }
                }
                i = j;
            }
        })(points);

        function fillMissingScalarNearest(pts, key, sourceKey) {
            const n = pts.length;
            const prevVal = new Array(n).fill(null);
            const prevDist = new Array(n).fill(Infinity);
            let lastVal = null, lastIdx = -Infinity;
            for (let i = 0; i < n; i++) {
                if (Number.isFinite(pts[i][key])) { lastVal = pts[i][key]; lastIdx = i; }
                prevVal[i] = lastVal;
                prevDist[i] = lastVal == null ? Infinity : i - lastIdx;
            }
            let nextVal = null, nextIdx = Infinity;
            for (let i = n - 1; i >= 0; i--) {
                if (Number.isFinite(pts[i][key])) { nextVal = pts[i][key]; nextIdx = i; continue; }
                const nextDist = nextVal == null ? Infinity : nextIdx - i;
                if (prevDist[i] <= nextDist && prevVal[i] != null) {
                    pts[i][key] = prevVal[i];
                    if (sourceKey) pts[i][sourceKey] = 'INTERPOLATED';
                } else if (nextVal != null) {
                    pts[i][key] = nextVal;
                    if (sourceKey) pts[i][sourceKey] = 'INTERPOLATED';
                }
            }
        }
        {
            const edgeSeed = seedPrefix + ':' + (points[0] && points[0].timeMs);
            AppConfig.fillTrackEdges(points, 'windKt', 'windSource', 'wind', edgeSeed);
            AppConfig.fillTrackEdges(points, 'pressureMb', 'pressureSource', 'pressure', edgeSeed);
        }
        fillMissingScalarNearest(points, 'windKt', 'windSource');
        fillMissingScalarNearest(points, 'pressureMb', 'pressureSource');
    }

    function parseAtcfCore(text, matchRow) {
        const groups = new Map();
        let basinSeen = null, numberSeen = null;

        for (const raw of String(text).split(/\r?\n/)) {
            const line = raw.trim();
            if (!line || line.startsWith('#')) continue;
            const f = splitAtcf(line);
            if (f.length < 10) continue;

            const basin = clean(f[0]).toUpperCase();
            const rawNumber = clean(f[1]);
            const timeMs = parseAtcfDate(f[2]);
            const tech = clean(f[4]).toUpperCase();
            const lat = decodeCoord(f[6], true);
            const lon = decodeCoord(f[7], false);
            const vmaxRaw = num(f[8]);
            const mslpRaw = num(f[9]);
            const vmax = (vmaxRaw === 0) ? null : vmaxRaw;
            const mslp = (mslpRaw === 0) ? null : mslpRaw;
            const type = clean(f[10]).toUpperCase();
            const rowName = f.length > 27 ? clean(f[27]).toUpperCase() : '';

            if (!matchRow(basin, rawNumber)) continue;
            if (!Number.isFinite(timeMs) || lat == null || lon == null) continue;

            if (tech !== 'BEST') continue;

            basinSeen = basin;
            numberSeen = rawNumber;

            const key = String(timeMs);
            if (!groups.has(key)) groups.set(key, {
                timeMs, lat, lon, windKt: Number.isFinite(vmax) ? vmax : null,
                pressureMb: Number.isFinite(mslp) ? mslp : null,
                nature: type, r6Nm: 0, r10Nm: 0, quadNm: {}, stormName: ''
            });

            const g = groups.get(key);
            if (rowName) g.stormName = rowName;
            const radiusThreshold = num(f[11]);
            if (radiusThreshold === 34 || radiusThreshold === 50 || radiusThreshold === 64) {
                const q4 = f.slice(13,17).map(num);
                if (q4.length === 4 && q4.every(Number.isFinite) && q4.some(v => v > 0)) g.quadNm[radiusThreshold] = q4;
            }
            if (radiusThreshold === 34 || radiusThreshold === 64) {
                const vals = f.slice(13,17).map(num).filter(Number.isFinite).filter(v => v > 0);
                if (vals.length) {
                    const avg = vals.reduce((a,b) => a+b,0) / vals.length;
                    if (radiusThreshold === 34) g.r6Nm = Math.max(g.r6Nm, avg);
                    if (radiusThreshold === 64) g.r10Nm = Math.max(g.r10Nm, avg);
                }
            }
        }

        const rows = [...groups.values()].sort((a,b)=>a.timeMs-b.timeMs);
        if (rows.length < 2) return null;

        const points = [];
        for (const r of rows) {
            const world = geoToPoint(r.lat, r.lon);
            if (!world) continue;
            const wind = Number.isFinite(r.windKt) ? r.windKt : undefined;
            points.push({
                x: world.x, y: world.y,
                lat:r.lat, lon:r.lon, timeMs:r.timeMs,
                intensity:intensityFromWind(wind, r.nature),
                rq: (() => {
                    if (!Number.isFinite(wind)) return undefined;
                    const o = {};
                    for (const kt of [34, 50, 64]) {
                        if (wind >= kt && r.quadNm[kt]) o[kt] = r.quadNm[kt].map(nm => nmToPixels(nm, r.lat));
                    }
                    return Object.keys(o).length ? o : undefined;
                })(),
                rqSrc: (() => {
                    if (!Number.isFinite(wind)) return undefined;
                    const o = {};
                    for (const kt of [34, 50, 64]) if (wind >= kt && r.quadNm[kt]) o[kt] = r.quadNm[kt].map(n => n > 0 ? 'NATYPHOON' : undefined);
                    return Object.keys(o).length ? o : undefined;
                })(),
                windKt:wind, windSource:'NATYPHOON',
                pressureMb:Number.isFinite(r.pressureMb) ? r.pressureMb : undefined,
                pressureSource:Number.isFinite(r.pressureMb) ? 'NATYPHOON' : undefined,
                nature:r.nature,
                categorySource:'NATYPHOON_DERIVED',
                atcfTime:new Date(r.timeMs).toISOString()
            });
        }

        const badScan = window.TcmBadStorm ? window.TcmBadStorm.scan(points) : null;
        finalizeTrackPoints(points, 'nat');

        if (points.length < 2) return null;
        let fileStormName = null;
        for (let i = rows.length - 1; i >= 0; i--) {
            if (rows[i].stormName && rows[i].stormName !== 'INVEST') { fileStormName = rows[i].stormName; break; }
        }
        return {
            basin: basinSeen,
            number: numberSeen,
            points,
            badScan,
            startMs:points[0].timeMs,
            endMs:points.at(-1).timeMs,
            maxWind:Math.max(...points.map(p=>p.windKt ?? 0)),
            fileStormName
        };
    }

    function parseAtcf(text, expectedBasin, expectedNumber) {
        const wantNumber = normalizeStormNumber(expectedNumber);
        const built = parseAtcfCore(text, (basin, rawNumber) =>
            basin === expectedBasin && normalizeStormNumber(rawNumber) === wantNumber);
        if (!built) return null;
        return { ...built, basin: expectedBasin, number: wantNumber };
    }

    function parseAtcfByBasin(text, expectedBasin) {
        return parseAtcfCore(text, (basin) => basin === expectedBasin);
    }

    function basinOptions() {
        const names = BASIN_NAMES[lang()];
        return BASINS.map(k => `<option value="${k}" ${k==='WP'?'selected':''}>${k} — ${esc(names[k])}</option>`).join('');
    }

    function status(fn, error=false) {
        lastStatus = { fn, error };
        const e = document.getElementById('natyphoonStatus');
        if (e) {
            e.textContent = fn(t());
            e.classList.toggle('error', error);
        }
    }

    function ensureUI() {
        if (document.getElementById('natyphoonModal')) return;

        const tx = t();
        const modal=document.createElement('div');
        modal.id='natyphoonModal'; modal.className='modal';
        modal.innerHTML=`
          <div class="modal-content natyphoon-modal-content">
            <button class="close-btn" id="natyphoonClose" title="${esc(tx.close)}">&times;</button>
            <h3 id="natyphoonTitle">${esc(tx.modal)}</h3>
            <div class="natyphoon-note">${esc(tx.note)}</div>
            <div class="natyphoon-grid">
              <div class="setting-group">
                <label id="natyphoonYearLabel">${esc(tx.year)}</label>
                <input id="natyphoonYear" type="number" min="1979" max="2100" value="${new Date().getUTCFullYear()}">
              </div>
              <div class="setting-group">
                <label id="natyphoonBasinLabel">${esc(tx.basin)}</label>
                <select id="natyphoonBasin">${basinOptions()}</select>
              </div>
            </div>
            <div id="natyphoonBulk"></div>
            <div class="natyphoon-input-row">
              <button id="natyphoonLoad" class="btn-primary">${esc(tx.investFind)}</button>
              <button id="natyphoonImportFileBtn" class="btn-secondary" title="${esc(tx.importFileTitle)}">${esc(tx.importFile)}</button>
              <input id="natyphoonFileInput" type="file" accept=".dat,.txt" multiple style="display:none">
            </div>
            <div class="ibtracs-search-row" id="natyphoonInvestRow">
              <input id="natyphoonInvestSearch" placeholder="${esc(tx.investSearchPlaceholder)}">
              <select id="natyphoonTypeFilter" title="${esc(tx.typeTitle)}">
                <option value="all">${esc(tx.typeAll)}</option>
                <option value="named">${esc(tx.typeNamed)}</option>
                <option value="invest">${esc(tx.typeInvest)}</option>
              </select>
            </div>
            <div class="natyphoon-batch-row">
              <button id="natyphoonSelectAll" class="btn-secondary" type="button">${esc(tx.selectAll)}</button>
              <button id="natyphoonClearAll" class="btn-secondary" type="button">${esc(tx.clearAll)}</button>
              <span id="natyphoonBatchCount"></span>
              <span id="natyphoonShownCount" style="margin-left:auto;opacity:.7"></span>
            </div>
            <div id="natyphoonInvestList" class="ibtracs-storm-list"></div>
            <div id="natyphoonStatus" class="ibtracs-status"></div>
            <div id="natyphoonPreview" class="ibtracs-preview"></div>
            <div class="ibtracs-footer">
              <button id="natyphoonImport" class="btn-primary" disabled>${esc(tx.import)}</button>
            </div>
          </div>`;
        document.body.appendChild(modal);

        document.getElementById('natyphoonClose').onclick=closeModal;
        let downOnBackdrop = false;
        modal.addEventListener('mousedown', e => { downOnBackdrop = (e.target === modal); });
        modal.onclick=e=>{ if (e.target===modal && downOnBackdrop) closeModal(); downOnBackdrop = false; };
        const findBtn = document.getElementById('natyphoonLoad');
        findBtn.addEventListener('mousedown', e => e.preventDefault());
        findBtn.onclick=refreshInvestStorms;
        document.getElementById('natyphoonYear').onchange=refreshInvestStorms;
        document.getElementById('natyphoonYear').addEventListener('keydown', e => {
            if (e.key === 'Enter') { e.preventDefault(); refreshInvestStorms(); }
        });
        document.getElementById('natyphoonBasin').onchange=()=>{ syncBulkSchemes(); refreshInvestStorms(); };
        if (BF) {
            const syncBulkUI=()=>{ const y=document.getElementById('natyphoonYear'); if(y) y.disabled=bulkOn(); };
            bulk=BF.mount(document.getElementById('natyphoonBulk'),{ lang, loadHint:true, minYear:1979, maxYear:new Date().getUTCFullYear(), onToggle:syncBulkUI, onChange:syncBulkUI });
            syncBulkSchemes();
        }
        document.getElementById('natyphoonImport').onclick=importSelected;
        document.getElementById('natyphoonImportFileBtn').onclick=()=>document.getElementById('natyphoonFileInput').click();
        document.getElementById('natyphoonFileInput').onchange=onFileChosen;
        document.getElementById('natyphoonInvestSearch').oninput=renderInvestList;
        const typeSel = document.getElementById('natyphoonTypeFilter');
        typeSel.value = typeFilter;
        typeSel.onchange = () => {
            typeFilter = typeSel.value;
            try { localStorage.setItem('tcm.natyphoon.typeFilter', typeFilter); } catch {}
            const vis = new Set(visibleInvests().map(s => s.url));
            for (const u of [...checkedUrls]) if (!vis.has(u)) checkedUrls.delete(u);
            renderInvestList();
        };
        document.getElementById('natyphoonSelectAll').onclick=()=>{
            visibleInvests().forEach(s=>checkedUrls.add(s.url));
            batchFiles=[]; renderInvestList(); updateBatchUI();
        };
        document.getElementById('natyphoonClearAll').onclick=()=>{
            checkedUrls.clear(); batchFiles=[]; renderInvestList(); updateBatchUI();
        };

        status(tx=>tx.investFind);
    }

    function investSeasonUrl(year) {
        return `${INVEST_ROOT}/${year}invest/${year}.htm`;
    }

    function parseInvestSeasonPage(html, year, pageUrl) {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const fileRe = /([A-Za-z]{2})\/([A-Za-z0-9])\/b([a-z]{2})([a-z0-9]+)(\d{4})\.dat(?:[?#].*)?$/i;
        const out = [];
        const seen = new Set();
        for (const a of doc.querySelectorAll('a[href]')) {
            const href = a.getAttribute('href') || '';
            const m = href.match(fileRe);
            if (!m) continue;
            const basin = m[1].toUpperCase();
            if (!BASINS.includes(basin)) continue;
            if (m[5] !== String(year)) continue;
            let url;
            try { url = new URL(href, pageUrl).href; } catch { continue; }
            if (seen.has(url)) continue;
            seen.add(url);
            const letter = m[2].toUpperCase();
            const code = m[4].toLowerCase();
            const codeLabel = clean(a.textContent) || `${basin}${code.toUpperCase()}`;

            const row = a.closest('tr');
            const cells = row ? [...row.children] : [];
            const briefCell = cells.length > 1 ? clean(cells[cells.length - 2].textContent) : '';
            const remarksCell = cells.length ? clean(cells[cells.length - 1].textContent) : '';
            let brief = briefCell;
            const namedMatch = remarksCell.match(/named\s+([A-Za-z][A-Za-z\-]*)/i);
            if (namedMatch && /invest/i.test(brief)) {
                brief = brief.replace(/invest/i, namedMatch[1].toUpperCase());
            } else if (!brief && namedMatch) {
                brief = namedMatch[1].toUpperCase();
            }
            const name = brief && brief !== codeLabel ? brief : codeLabel;

            const isInvest = !brief || /invest/i.test(brief);
            out.push({ basin, letter, code, year, name, codeLabel, url, isInvest });
        }
        return out;
    }

    async function loadInvestSeason(year) {
        const pageUrl = investSeasonUrl(year);
        const html = await fetchText(pageUrl);
        return parseInvestSeasonPage(html, year, pageUrl);
    }

    function renderInvestList() {
        const tx = t();
        const list = document.getElementById('natyphoonInvestList');
        if (!list) return;
        const visible = visibleInvests();
        const shownEl = document.getElementById('natyphoonShownCount');
        if (shownEl) shownEl.textContent = currentInvestStorms.length ? tx.shownCount(visible.length, currentInvestStorms.length) : '';
        list.innerHTML = visible.length ? visible.map(s =>
            `<button class="ibtracs-storm-item ${selected && selected.url===s.url ? 'selected':''}" data-url="${esc(s.url)}">`+
            `<input type="checkbox" class="natyphoon-check" ${checkedUrls.has(s.url)?'checked':''} title="${esc(tx.selectAll)}">`+
            `<span class="ibtracs-storm-name">${esc(s.name)}</span>`+
            `<span class="ibtracs-storm-meta">${esc(s.codeLabel)} • ${esc(s.letter)}</span>`+
            `</button>`
        ).join('') : `<div class="ibtracs-empty">${esc(tx.investEmpty)}</div>`;
        list.querySelectorAll('.ibtracs-storm-item').forEach(b => {
            const url = b.dataset.url;
            const cb = b.querySelector('.natyphoon-check');
            cb.onclick = ev => {
                ev.stopPropagation();
                if (cb.checked) checkedUrls.add(url); else checkedUrls.delete(url);
                batchFiles = [];
                updateBatchUI();
            };
            b.onclick = () => selectInvestEntry(url);
        });
        updateBatchUI();
    }

    function visibleInvests() {
        const searchEl = document.getElementById('natyphoonInvestSearch');
        const q = clean(searchEl && searchEl.value).toLowerCase();
        return currentInvestStorms.filter(s =>
            (typeFilter === 'all' || (typeFilter === 'invest' ? s.isInvest : !s.isInvest)) &&
            (!q || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q) || s.codeLabel.toLowerCase().includes(q)));
    }

    function batchSize() { return batchFiles.length > 1 ? batchFiles.length : checkedUrls.size; }
    function updateBatchUI() {
        const n = batchSize();
        const cnt = document.getElementById('natyphoonBatchCount');
        if (cnt) cnt.textContent = n ? t().batchCount(n) : '';
        const imp = document.getElementById('natyphoonImport');
        if (imp && !importing) {
            if (n > 1 || (n === 1 && !selected?.points?.length)) { imp.textContent = t().importN(n); imp.disabled = false; }
            else { imp.textContent = t().import; imp.disabled = !selected?.points?.length; }
        }
    }

    let bulk = null;
    const bulkOn = () => !!(bulk && bulk.filter.on);
    function syncBulkSchemes() {
        if (!bulk) return;
        const b = (document.getElementById('natyphoonBasin') || {}).value;
        bulk.setSchemes(b === 'SH' ? ['SI', 'SP'] : [BF.schemeKey(b)]);
    }
    function peakLon(points) {
        let best = null;
        for (const p of points) if (Number.isFinite(p.lon) && (!best || (p.windKt ?? 0) > (best.windKt ?? 0))) best = p;
        if (!best) return NaN;
        return best.lon < 0 ? best.lon + 360 : best.lon;
    }
    function statsOfSel(entry, sel) {
        const v = sel.points.map(p => p.pressureMb).filter(x => Number.isFinite(x) && x > 0);
        return { year: entry.year, maxWind: sel.maxWind, minPres: v.length ? Math.min(...v) : null, scheme: BF.schemeKey(entry.basin, peakLon(sel.points)) };
    }
    function bulkPass(sel) {
        if (!bulkOn() || !sel || !sel.points?.length) return true;
        const year = Number.isFinite(sel.startMs) ? new Date(sel.startMs).getUTCFullYear() : NaN;
        return BF.matches(statsOfSel({ year, basin: sel.basin }, sel), bulk.filter);
    }
    async function refreshBulk() {
        const f = bulk.filter, basin = document.getElementById('natyphoonBasin').value;
        const years = BF.yearList(f, 1979, new Date().getUTCFullYear(), 60);
        const mySeq = ++investRefreshSeq;
        currentInvestStorms = []; checkedUrls.clear(); batchFiles = []; selected = null;
        document.getElementById('natyphoonImport').disabled = true;
        document.getElementById('natyphoonPreview').innerHTML = '';
        renderInvestList();
        if (!years.length) { status(tx => tx.bulkNeedYears, true); return; }
        const results = new Array(years.length);
        let next = 0, done = 0, bad = 0;
        const worker = async () => {
            while (next < years.length) {
                const i = next++;
                try { results[i] = (await loadInvestSeason(years[i])).filter(s => s.basin === basin); }
                catch (e) { console.error(e); results[i] = null; bad++; }
                done++;
                if (mySeq === investRefreshSeq) status(tx => tx.bulkOpening(years[i], done, years.length));
            }
        };
        await Promise.all(Array.from({ length: Math.min(3, years.length) }, worker));
        if (mySeq !== investRefreshSeq) return;
        currentInvestStorms = results.filter(Boolean).flat();
        visibleInvests().forEach(s => checkedUrls.add(s.url));
        status(tx => tx.bulkFound(currentInvestStorms.length, years.length - bad, bad), bad > 0 && !currentInvestStorms.length);
        renderInvestList();
    }

    let investRefreshSeq = 0;
    async function refreshInvestStorms() {
        if (bulkOn()) return refreshBulk();
        const year = Number(document.getElementById('natyphoonYear').value);
        const basin = document.getElementById('natyphoonBasin').value;
        const mySeq = ++investRefreshSeq;
        currentInvestStorms = [];
        checkedUrls.clear(); batchFiles = [];
        selected = null;
        document.getElementById('natyphoonImport').disabled = true;
        document.getElementById('natyphoonPreview').innerHTML = '';
        renderInvestList();
        status(tx => tx.investStatusOpening(year));
        try {
            const all = await loadInvestSeason(year);
            if (mySeq !== investRefreshSeq) return;
            currentInvestStorms = all.filter(s => s.basin === basin);
            status(tx => tx.investStatusFound(currentInvestStorms.length, year, basin));
            renderInvestList();
        } catch (e) {
            if (mySeq !== investRefreshSeq) return;
            console.error(e);
            status(tx => tx.error(e.message || e), true);
        }
    }

    async function selectInvestEntry(url) {
        const entry = currentInvestStorms.find(s => s.url === url);
        if (!entry) return;

        selected = null;
        document.getElementById('natyphoonImport').disabled = true;
        document.getElementById('natyphoonPreview').innerHTML = '';
        renderInvestList();
        status(tx => tx.investStatusFetchingStorm(entry.name));

        try {
            const text = await fetchText(entry.url);
            const built = parseAtcfByBasin(text, entry.basin);
            if (!built) throw new Error(t().noData);
            const numberLabel = normalizeStormNumber(built.number || entry.code);
            const shortName = `${entry.basin}${numberLabel}`;
            const brief = built.fileStormName || entry.name;
            selected = { ...built, number: numberLabel, url: entry.url, name: shortName, brief };

            const a = new Date(selected.startMs).toISOString();
            const b = new Date(selected.endMs).toISOString();
            document.getElementById('natyphoonPreview').innerHTML =
                `<b>${esc(selected.brief)}</b> <span>${esc(entry.codeLabel)} • ${esc(t().source)}</span><br>` +
                `${esc(t().points(selected.points.length))} • ${esc(t().range(a,b))}<br>` +
                `${esc(t().maxWind(selected.maxWind))}<br>` +
                `<a href="${esc(entry.url)}" target="_blank" rel="noopener">${esc(t().direct)}</a>`;

            status(tx => tx.loaded(selected.points.length));
            document.getElementById('natyphoonImport').disabled = false;
            renderInvestList();
        } catch (e) {
            console.error(e);
            status(tx => tx.error(e.message || e), true);
        }
    }

    function openModal() {
        ensureUI();
        document.getElementById('natyphoonModal').style.display='flex';
        if (bulkOn()) status(tx=>tx.investFind); else refreshInvestStorms();
    }
    function closeModal() {
        const m=document.getElementById('natyphoonModal');
        if(m)m.style.display='none';
    }

    function detectBasin(text) {
        for (const raw of String(text).split(/\r?\n/)) {
            const line = raw.trim();
            if (!line || line.startsWith('#')) continue;
            const f = splitAtcf(line);
            if (f.length < 10) continue;
            const basin = clean(f[0]).toUpperCase();
            if (BASINS.includes(basin)) return basin;
        }
        return null;
    }

    function readFileText(file) {
        return new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onerror = () => reject(r.error || new Error('read error'));
            r.onload = () => resolve(String(r.result || ''));
            r.readAsText(file);
        });
    }

    function buildFromText(text, fileName) {
        const basin = detectBasin(text);
        if (!basin) return null;
        const built = parseAtcfByBasin(text, basin);
        if (!built) return null;
        const numberLabel = normalizeStormNumber(built.number);
        return { ...built, number:numberLabel, url:null, name:`${basin}${numberLabel}`,
                 brief:built.fileStormName||null, fileName };
    }

    function previewFileTrack(sel) {
        const a=new Date(sel.startMs).toISOString();
        const b=new Date(sel.endMs).toISOString();
        document.getElementById('natyphoonPreview').innerHTML=
            (sel.brief
                ? `<b>${esc(sel.brief)}</b> <span>${esc(sel.name)} • ${esc(t().fileSourceLabel)}</span><br>`
                : `<b>${esc(sel.name)}</b> <span>${esc(t().fileSourceLabel)}</span><br>`)+
            `${esc(t().points(sel.points.length))} • ${esc(t().range(a,b))}<br>`+
            `${esc(t().maxWind(sel.maxWind))}<br>`+
            `${esc(sel.fileName||'')}`;
    }

    async function onFileChosen(e) {
        const files = Array.from((e.target.files) || []);
        e.target.value = '';
        if (!files.length) return;

        selected=null; batchFiles=[]; checkedUrls.clear();
        renderInvestList();
        document.getElementById('natyphoonImport').disabled=true;
        document.getElementById('natyphoonPreview').innerHTML='';
        status(tx=>tx.fileLoading);

        const ok = []; let skipped = 0; let lastErr = null;
        for (const file of files) {
            try {
                const built = buildFromText(await readFileText(file), file.name);
                if (built) ok.push(built); else skipped++;
            } catch (err) { console.error(err); lastErr = err; skipped++; }
        }
        if (!ok.length) {
            status(tx=>lastErr ? tx.fileError(lastErr.message||lastErr) : tx.fileNoData, true);
            updateBatchUI();
            return;
        }
        if (ok.length === 1) {
            selected = ok[0];
            const basinSel = document.getElementById('natyphoonBasin');
            if (basinSel) basinSel.value = selected.basin;
            previewFileTrack(selected);
            status(tx=>tx.loaded(selected.points.length));
            document.getElementById('natyphoonImport').disabled=false;
            if (skipped) status(tx=>tx.batchFilesSkipped(skipped), true);
            updateBatchUI();
            return;
        }
        batchFiles = ok;
        document.getElementById('natyphoonPreview').innerHTML =
            `<b>${esc(t().batchFilesPreview(ok.length))}</b><br>` +
            ok.map(x => `${esc(x.brief || x.name)} <span>(${esc(x.name)} • ${esc(t().points(x.points.length))})</span>`).join('<br>');
        status(tx=> skipped ? tx.batchFilesSkipped(skipped) : tx.batchFilesPreview(ok.length), skipped>0);
        updateBatchUI();
    }

    function addTrackFrom(sel) {
        const points=sel.points.map(p=>(typeof AppConfig!=='undefined'&&AppConfig.normalizeLegacyWikiPoint)
            ? AppConfig.normalizeLegacyWikiPoint({...p}) : {...p});
        const importedStartTime=new Date(points[0].timeMs).toISOString();
        const track={
            name:sel.brief && !/invest/i.test(sel.brief) ? `${sel.brief}` : (sel.brief && !/^disturbance invest$/i.test(sel.brief) ? `${sel.brief} (${sel.name})` : `${sel.name}`),
            pastPoints:points,
            futurePoints:[],
            startTime:importedStartTime,
            isFinished:true,
            source:'NOAA ATCF / NaTyphoon',
            atcfId:sel.name,
            atcfBasin:sel.basin,
            atcfNumber:sel.number,
            natyphoonUrl:sel.url,
            stormMeta:{
                vmaxKt:Number.isFinite(sel.maxWind)?sel.maxWind:null,
                pminMb:(()=> {
                    const v=points.map(p=>p.pressureMb).filter(x=>Number.isFinite(x)&&x>0);
                    return v.length?Math.min(...v):null;
                })(),
                category:(()=>{
                    const order=['LOW','TD','SD','TS','SS','CAT1','CAT2','CAT3','CAT4','CAT5'];
                    const vals=points.map(p=>p.intensity).filter(Boolean);
                    return vals.length?vals.reduce((a,b)=>order.indexOf(b)>order.indexOf(a)?b:a,vals[0]):null;
                })(),
                nature:points.map(p=>p.nature).find(Boolean)||null,
                basin:sel.basin,
                source:'NOAA ATCF / NaTyphoon'
            }
        };
        appState.tracksList.push(track);
        appState.activeTrackIndex=appState.tracksList.length-1;
        appState.activeNodeRef=null;
        appState.hoverNodeRef=null;
        appState.draggedPoint=null;
    }

    function afterImportRefresh() {
        if(typeof saveState==='function') saveState();
        if(typeof updateStormNamesAndNumbers==='function') updateStormNamesAndNumbers();
        if(typeof renderLogList==='function' && typeof logModal!=='undefined' && logModal.style.display==='flex') renderLogList();
        if(typeof requestRedraw==='function') requestRedraw();
    }

    function flashImported() {
        const btn=document.getElementById('natyphoonImport');
        if(!btn) return;
        btn.textContent=t().imported;
        btn.disabled=true;
        setTimeout(()=>{ importing=false; updateBatchUI(); },1200);
    }

    let importing = false;

    async function importBatch() {
        if (importing) return;
        if (batchFiles.length <= 1) {
            const n = currentInvestStorms.filter(x => checkedUrls.has(x.url)).length;
            if (n > 100 && !(await window.AppDialog.confirm({ title: 'NaTyphoon', message: t().bulkConfirm(n) }))) return;
        }
        importing = true;
        const imp = document.getElementById('natyphoonImport');
        if (imp) imp.disabled = true;
        const plan = window.TcmImportMode ? await window.TcmImportMode.begin() : { apply() { } };
        if (!plan) { importing = false; updateBatchUI(); return; }
        let ok = 0, fail = 0, skipped = 0;
        const badSession = window.TcmBadStorm ? window.TcmBadStorm.session() : null;
        const skipBad = !!(bulk && bulk.filter.skipBad);
        try {
            if (typeof saveState==='function') saveState();
            let items;
            if (batchFiles.length > 1) {
                items = batchFiles.map(x => ({ ready:x }));
            } else {
                items = currentInvestStorms.filter(s => checkedUrls.has(s.url)).map(entry => ({ entry }));
            }
            const results = new Array(items.length);
            let next = 0, done = 0;
            const run = window.TcmBulkRun.start({ total: items.length, lang, onClose: () => { if (badSession) badSession.report(); } });
            const rec = (it, sel, st, extra) => {
                const entry = it.entry || {}, src = sel || it.ready || {};
                const pv = sel && sel.points ? sel.points.map(p => p.pressureMb).filter(x => Number.isFinite(x) && x > 0) : [];
                const scheme = sel && sel.points ? BF.schemeKey(entry.basin || sel.basin, peakLon(sel.points)) : '';
                run.record(Object.assign({ name: entry.name || src.brief || src.name || '?', id: entry.codeLabel || src.name || '', year: entry.year,
                    status: st, maxWind: sel ? sel.maxWind : NaN, minPres: pv.length ? Math.min(...pv) : NaN, cls: sel && scheme ? (BF.classOf(scheme, sel.maxWind) || '') : '' }, extra || {}));
            };
            const whyFiltered = (it, sel) => {
                const entry = it.entry || { year: Number.isFinite(sel.startMs) ? new Date(sel.startMs).getUTCFullYear() : NaN, basin: sel.basin };
                return window.TcmBulkRun.explain(statsOfSel(entry, sel), bulk.filter, BF, lang()).join('; ');
            };
            const worker = async () => {
                while (next < items.length && !run.cancelled) {
                    const i = next++;
                    const it = items[i];
                    run.step(done + 1, (it.entry && it.entry.name) || (it.ready && it.ready.name) || '');
                    try {
                        let sel = it.ready;
                        if (sel && !bulkPass(sel)) { results[i] = { skip:true }; done++; rec(it, sel, 'filtered', { reason: whyFiltered(it, sel) }); status(tx=>tx.batchFetching(done, items.length, sel.name)); continue; }
                        if (!sel) {
                            const entry = it.entry;
                            const text = await fetchText(entry.url);
                            const built = parseAtcfByBasin(text, entry.basin);
                            if (!built) throw new Error(t().noData);
                            const numberLabel = normalizeStormNumber(built.number || entry.code);
                            sel = { ...built, number:numberLabel, url:entry.url,
                                    name:`${entry.basin}${numberLabel}`, brief: built.fileStormName || entry.name };
                            if (bulkOn() && sel.points?.length && !BF.matches(statsOfSel(entry, sel), bulk.filter)) { results[i] = { skip:true }; done++; rec(it, sel, 'filtered', { reason: whyFiltered(it, sel) }); status(tx=>tx.batchFetching(done, items.length, entry.name)); continue; }
                        }
                        if (!sel.points?.length) throw new Error(t().noData);
                        results[i] = sel;
                        rec(it, sel, (skipBad && sel.badScan && sel.badScan.bad) ? 'bad_skipped' : 'imported', { bad: !!(sel.badScan && sel.badScan.bad) });
                    } catch (err) { console.error(err); results[i] = null; rec(it, null, 'failed', { reason: String((err && err.message) || err) }); }
                    done++;
                    const label = it.entry ? it.entry.name : '';
                    status(tx=>tx.batchFetching(done, items.length, label));
                }
            };
            const pool = Math.min(10, items.length);
            await Promise.all(Array.from({ length: pool }, worker));
            for (const sel of results) {
                if (sel && sel.skip) skipped++;
                else if (sel) {
                    if (badSession && sel.badScan && sel.badScan.bad) {
                        badSession.add({ name: sel.brief || sel.name, id: sel.name }, sel.badScan, skipBad);
                        if (skipBad) continue;
                    }
                    plan.apply(); addTrackFrom(sel); ok++;
                } else if (sel === null) fail++;
            }
            run.finish();
        } finally {
            if (ok) afterImportRefresh();
            status(tx=>tx.batchDone(ok, fail, skipped), fail>0 && !ok);
            checkedUrls.clear(); batchFiles = [];
            renderInvestList();
            if (ok) flashImported(); else { importing = false; updateBatchUI(); }
        }
    }

    async function importSelected() {
        if (importing) return;
        if(typeof isBgLoaded !== 'undefined' && !isBgLoaded) {
            if(typeof showNotification==='function') showNotification((typeof appState !== 'undefined' && appState.currentLang === 'vi') ? 'Hãy đợi bản đồ nền tải xong.' : 'Please wait until the background map has loaded.');
            return;
        }
        if (batchSize() > 1 || (batchSize() === 1 && !selected?.points?.length)) { importBatch(); return; }
        if(!selected?.points?.length) return;
        if (!bulkPass(selected)) { status(tx=>tx.batchDone(0, 0, 1)); return; }

        const badSession = window.TcmBadStorm ? window.TcmBadStorm.session() : null;
        const skipBad = !!(bulk && bulk.filter.skipBad);
        if (badSession && selected.badScan && selected.badScan.bad) {
            badSession.add({ name: selected.brief || selected.name, id: selected.name }, selected.badScan, skipBad);
            if (skipBad) { badSession.report(); return; }
        }
        const sel = selected;
        importing = true;
        const plan = window.TcmImportMode ? await window.TcmImportMode.begin() : { apply() { } };
        if (!plan) { importing = false; return; }
        plan.apply();
        if(typeof saveState==='function') saveState();
        addTrackFrom(sel);
        afterImportRefresh();
        flashImported();
        status(tx=>tx.loaded(sel.points.length));
        if (badSession) badSession.report();
    }

    window.refreshNaTyphoonLanguage=function(){
        if(!document.getElementById('natyphoonModal')) return;
        const tx=t();
        if(window.ImportHub) window.ImportHub.refresh();
        document.getElementById('natyphoonTitle').textContent=tx.modal;
        document.getElementById('natyphoonYearLabel').textContent=tx.year;
        document.getElementById('natyphoonBasinLabel').textContent=tx.basin;
        document.getElementById('natyphoonLoad').textContent=tx.investFind;
        const investSearch=document.getElementById('natyphoonInvestSearch');
        if(investSearch) investSearch.placeholder=tx.investSearchPlaceholder;
        renderInvestList();
        const imp=document.getElementById('natyphoonImport');
        if(imp)imp.textContent=tx.import;
        const impFile=document.getElementById('natyphoonImportFileBtn');
        if(impFile){impFile.textContent=tx.importFile;impFile.title=tx.importFileTitle;}
        const ts=document.getElementById('natyphoonTypeFilter');
        if(ts){ts.title=tx.typeTitle;ts.options[0].textContent=tx.typeAll;ts.options[1].textContent=tx.typeNamed;ts.options[2].textContent=tx.typeInvest;}
        const sa=document.getElementById('natyphoonSelectAll'); if(sa) sa.textContent=tx.selectAll;
        if(bulk) bulk.refreshText();
        const ca=document.getElementById('natyphoonClearAll'); if(ca) ca.textContent=tx.clearAll;
        updateBatchUI();
        if(lastStatus) status(lastStatus.fn,lastStatus.error);
        const sel=document.getElementById('natyphoonBasin');
        if(sel){
            const prev=sel.value;
            sel.innerHTML=basinOptions();
            sel.value=prev;
        }
    };

    window.TcmTrackTools = { parseAtcfCore, normalizeStormNumber, finalizeTrackPoints, geoToPoint, nmToPixels, intensityFromWind };

    if (window.ImportHub) window.ImportHub.register({
        id: 'natyphoon', label: 'NaTyphoon',
        desc: { vi: 'Best track ATCF theo năm/basin • gồm cả áp thấp invest, hoặc nhập từ file .dat', en: 'ATCF best tracks by year/basin • includes invest disturbances, or import a .dat file' },
        open: openModal
    });
    ensureUI();
})();
