(function () {
    'use strict';

    const PENDING_TS_INTENSITY = '__PENDING_TS__';

    const NCICS_ROOT = 'https://ncics.org/ibtracs/index.php';
    const YEAR_PAGE = year => `${NCICS_ROOT}?name=YearBasin-${encodeURIComponent(year)}`;
    const BASINS = ['NA', 'EP', 'WP', 'NI', 'SI', 'SP'];
    const BF = window.TcmBulkFilter;
    const BASIN_NAMES = {
        vi: { NA: 'Bắc Đại Tây Dương', EP: 'Đông Thái Bình Dương', WP: 'Tây Bắc Thái Bình Dương', NI: 'Bắc Ấn Độ Dương', SI: 'Nam Ấn Độ Dương', SP: 'Nam Thái Bình Dương' },
        en: { NA: 'Northern Atlantic', EP: 'Eastern Pacific', WP: 'Western Pacific', NI: 'Northern Indian', SI: 'Southern Indian', SP: 'Southern Pacific' }
    };

    const IBT_TEXT = {
        vi: {
            btnLabel: 'IBTrACS',
            btnTitle: 'Nhập best track lịch sử từ NCICS IBTrACS',
            modalTitle: 'NCICS — Best Track IBTrACS',
            note: 'Nguồn: ncics.org/ibtracs • đi theo đúng luồng Năm → Vùng biển → Chi tiết bão',
            labelYear: 'Năm',
            labelBasin: 'Vùng biển',
            searchPlaceholder: 'Tìm tên bão / SID...',
            findBtn: 'Tìm bão',
            importBtn: 'Nhập Best Track',
            importedBtn: '✓ Đã nhập',
            closeTitle: 'Đóng',
            statusPressFind: 'Bấm "Tìm bão" để bắt đầu.',
            statusOpeningYear: year => `Đang mở NCICS năm ${year}…`,
            statusStormsFound: (n, year, basin) => `Tìm thấy ${n} bão trong năm ${year} / ${basin}. Bấm vào 1 bão để đọc best track.`,
            statusLoadYearError: msg => `Không đọc được NCICS (đã thử qua CORS proxy). Có thể proxy đang quá tải, thử lại sau ít phút. ${msg || ''}`,
            statusFetchingStorm: name => `Đang lấy best track "${name}" từ NCICS…`,
            statusReadStorm: n => `Đã đọc ${n} quan trắc từ trang NCICS.`,
            statusReadError: msg => `Lỗi đọc dữ liệu bão: ${msg || ''}`,
            statusImported: name => `Đã thêm "${name}" vào Storm Log. Có thể chọn bão khác để nhập tiếp, hoặc bấm Đóng.`,
            noTable: name => `Không tìm thấy bảng Position and Intensity Table của ${name}.`,
            notEnoughData: name => `${name}: không đủ dữ liệu best-track.`,
            emptyStorms: 'Không có bão nào.',
            importedTag: 'Đã nhập',
            previewPoints: n => `${n} điểm dữ liệu`,
            previewRange: (a, b) => `${a} → ${b}`,
            previewMaxWind: kt => `Gió mạnh nhất: ${kt} kt`,
            previewOpenLink: 'Mở trang bão trên NCICS',
            selectAllLabel: 'Chọn tất cả',
            importBtnMulti: n => `Nhập ${n} cơn đã chọn`,
            statusImportingMulti: (name, i, n) => `Đang nhập ${i}/${n}: "${name}"…`,
            statusImportedMulti: (ok, n, fail, skip) => `Đã nhập ${ok}/${n} cơn bão đã chọn` + (skip ? `, bỏ qua ${skip} (không khớp bộ lọc gió/áp suất/phân loại)` : '') + (fail > 0 ? ` (${fail} lỗi)` : '') + '. Có thể chọn thêm bão khác, hoặc bấm Đóng.',
            statusBulkNeedYears: 'Chế độ hàng loạt: hãy nhập năm đầu và năm cuối (có ít nhất 1 năm khớp chẵn/lẻ).',
            statusBulkOpening: (y, i, n) => `Đang mở NCICS năm ${y} (${i}/${n})…`,
            statusBulkFound: (n, ny, bad) => `Tìm thấy ${n} bão trong ${ny} năm` + (bad ? ` (${bad} năm không tải được — bấm Tìm bão để thử lại)` : '') + '. Đã tick sẵn tất cả; bộ lọc gió/áp suất/phân loại sẽ áp lúc import.',
            bulkConfirm: n => `Sẽ tải và kiểm tra ${n} cơn bão qua NCICS (có thể mất vài phút). Tiếp tục?`,
            jmaNumLabel: 'Lấy số JMA (vd 202412) vào trường phụ "Number"',
            jmaNumTitle: 'Kiểm tra chéo với best track JMA (RSMC Tokyo); chỉ có số cho bão trong vùng của JMA. Trường phụ "Number" tự tạo nếu chưa có, nếu có rồi thì chỉ điền số, giữ nguyên cài đặt.',
            jmaNumFail: 'Không tải được best track JMA nên bão được nhập mà không có số JMA.'
        },
        en: {
            btnLabel: 'IBTrACS',
            btnTitle: 'Import historical best track from NCICS IBTrACS',
            modalTitle: 'NCICS — IBTrACS Best Track',
            note: 'Source: ncics.org/ibtracs • follows the Year → Basin → Storm detail navigation',
            labelYear: 'Year',
            labelBasin: 'Basin',
            searchPlaceholder: 'Search storm name / SID...',
            findBtn: 'Find storms',
            importBtn: 'Import Best Track',
            importedBtn: '✓ Imported',
            closeTitle: 'Close',
            statusPressFind: 'Press "Find storms" to begin.',
            statusOpeningYear: year => `Opening NCICS ${year}…`,
            statusStormsFound: (n, year, basin) => `${n} storms found in ${year} / ${basin}. Click a storm to read its best track.`,
            statusLoadYearError: msg => `Could not read NCICS (tried via CORS proxy). The proxy may be overloaded, try again in a few minutes. ${msg || ''}`,
            statusFetchingStorm: name => `Fetching best track for "${name}" from NCICS…`,
            statusReadStorm: n => `Read ${n} observations from the NCICS page.`,
            statusReadError: msg => `Error reading storm data: ${msg || ''}`,
            statusImported: name => `Added "${name}" to the Storm Log. Pick another storm to import more, or press Close.`,
            noTable: name => `Could not find the Position and Intensity Table for ${name}.`,
            notEnoughData: name => `${name}: not enough best-track data.`,
            emptyStorms: 'No storms found.',
            importedTag: 'Imported',
            previewPoints: n => `${n} data points`,
            previewRange: (a, b) => `${a} → ${b}`,
            previewMaxWind: kt => `Max wind: ${kt} kt`,
            previewOpenLink: 'Open NCICS storm page',
            selectAllLabel: 'Select all',
            importBtnMulti: n => `Import ${n} selected`,
            statusImportingMulti: (name, i, n) => `Importing ${i}/${n}: "${name}"…`,
            statusImportedMulti: (ok, n, fail, skip) => `Imported ${ok}/${n} selected storms` + (skip ? `, skipped ${skip} (not matching the wind/pressure/class filter)` : '') + (fail > 0 ? ` (${fail} failed)` : '') + '. Pick more storms, or press Close.',
            statusBulkNeedYears: 'Bulk mode: enter a first and last year (at least one year must match even/odd).',
            statusBulkOpening: (y, i, n) => `Opening NCICS ${y} (${i}/${n})…`,
            statusBulkFound: (n, ny, bad) => `${n} storms found across ${ny} years` + (bad ? ` (${bad} years failed to load — press Find to retry)` : '') + '. All are ticked; the wind/pressure/class filters apply at import time.',
            bulkConfirm: n => `This will fetch and check ${n} storms from NCICS (may take a few minutes). Continue?`,
            jmaNumLabel: 'Add JMA number (e.g. 202412) to the "Number" extra field',
            jmaNumTitle: 'Cross-checks against the JMA (RSMC Tokyo) best track; only storms inside JMA\'s area get a number. The "Number" extra field is created if missing; if it already exists only the number is filled in and its settings are kept.',
            jmaNumFail: 'Could not download the JMA best track, so storms were imported without a JMA number.'
        }
    };
    function lang() { return (typeof appState !== 'undefined' && appState.currentLang === 'vi') ? 'vi' : 'en'; }
    function t() { return IBT_TEXT[lang()]; }

    let currentStorms = [];
    let selectedStorm = null;
    let lastStatus = null;
    const importedSids = new Set();
    const outcomes = new Map();
    const checkedSids = new Set();
    let isBulkImporting = false;
    let bulk = null, bulkSeq = 0;
    const bulkOn = () => !!(bulk && bulk.filter.on);
    const JMA_NUM_KEY = 'ibtracsJmaNumber';
    const jmaNumOn = () => { const el = document.getElementById('ibtracsJmaNum'); if (el) return !!el.checked; try { return localStorage.getItem(JMA_NUM_KEY) !== '0'; } catch (e) { return true; } };
    let jmaFailShown = false;
    async function lookupJmaNumber(points) {
        if (!window.TcmJmaNumber || !window.TcmJmaNumber.hasSource()) return null;
        try {
            const r = await Promise.race([
                window.TcmJmaNumber.lookup(points),
                new Promise((_, rej) => setTimeout(() => rej(new Error('JMA timeout')), 15000))
            ]);
            return r ? r.number : null;
        }
        catch (e) {
            console.warn('[ibtracs] JMA number lookup failed', e);
            if (!jmaFailShown) { jmaFailShown = true; if (typeof showNotification === 'function') showNotification(t().jmaNumFail); }
            return null;
        }
    }
    function ensureNumberField() {
        if (typeof appState === 'undefined') return null;
        const fields = appState.extraNameFields || (appState.extraNameFields = []);
        let f = fields.find(x => String(x.label || '').trim().toLowerCase() === 'number');
        if (!f) {
            f = typeof normalizeExtraNameField === 'function' ? normalizeExtraNameField({ label: 'Number' }) : { id: 'xn' + Math.random().toString(36).slice(2, 8), label: 'Number', on: true };
            fields.push(f);
            if (typeof saveExtraNameFields === 'function') saveExtraNameFields();
        }
        return f;
    }
    function applyJmaNumber(trk, number) {
        if (!trk || !number) return;
        const f = ensureNumberField();
        if (!f) return;
        if (!trk.stormMeta) trk.stormMeta = {};
        if (!trk.stormMeta.extraNames) trk.stormMeta.extraNames = {};
        trk.stormMeta.extraNames[f.id] = String(number);
    }
    const basinScheme = () => { const el = document.getElementById('ibtracsBasin'); return el ? el.value : 'WP'; };
    const pageCache = new Map();
    const deadHosts = new Map();
    const DEAD_COOLDOWN_MS = 45000;
    // IBTrACS xếp mùa bão Nam Bán Cầu (SI/SP) theo năm kết thúc: mùa 2026-27 = "2027" (bắt đầu từ ~tháng 7).
    // Nên danh sách năm tự thêm năm sau từ tháng 7 trở đi, và tự đổi theo đồng hồ máy.
    function seasonMaxYear() { const d = new Date(); return d.getUTCFullYear() + (d.getUTCMonth() >= 6 ? 1 : 0); }

    function esc(s) {
        return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    }
    function clean(v) { return String(v ?? '').replace(/\s+/g, ' ').trim(); }
    function num(v) { const n = Number(String(v ?? '').replace(/[^0-9.+-]/g, '')); return Number.isFinite(n) ? n : null; }
    function parseTime(v, previousMs = null) {
        const s = clean(v);
        if (!s) return null;
        if (/^\d{2}:\d{2}(?::\d{2})?$/.test(s)) {
            if (!Number.isFinite(previousMs)) return null;
            const d = new Date(previousMs);
            const parts = s.split(':').map(Number);
            d.setUTCHours(parts[0], parts[1] || 0, parts[2] || 0, 0);
            let t = d.getTime();
            if (t <= previousMs) t += 24 * 60 * 60 * 1000;
            return t;
        }
        const normalized = s.includes('T') ? s : s.replace(' ', 'T');
        const t = Date.parse(/[zZ]$/.test(normalized) ? normalized : normalized + 'Z');
        return Number.isFinite(t) ? t : null;
    }
    function parseLat(v) { const n = num(v); return n; }
    function parseLon(v) { const n = num(v); return n; }
    function firstNumber(v) {
        const m = String(v ?? '').match(/-?\d+(?:\.\d+)?/);
        return m ? Number(m[0]) : null;
    }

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

    const PUBLIC_CORS_PROXIES = [
        u => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
        u => `https://corsproxy.io/?url=${encodeURIComponent(u)}`,
        u => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`,
    ];
    const PER_CANDIDATE_TIMEOUT_MS = 15000;

    function withTimeout(ms) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(new Error(tcmL(`Hết thời gian chờ (${ms}ms)`, `Timed out (${ms}ms)`))), ms);
        return { signal: controller.signal, clear: () => clearTimeout(timer) };
    }

    async function fetchText(url) {
        if (pageCache.has(url)) return pageCache.get(url);

        const candidates = [];
        const sharedProxy = (window.AppConfig && AppConfig.NCICS_PROXY_URL || '').trim();
        if (sharedProxy) {
            candidates.push(`${sharedProxy.replace(/\/+$/, '')}/?url=${encodeURIComponent(url)}`);
        }
        PUBLIC_CORS_PROXIES.forEach(build => candidates.push(build(url)));
        candidates.push(url);

        let lastErr = null, anyTried = false;
        for (const candidate of candidates) {
            const host = candidate.replace(/^(https?:\/\/[^/?]+).*/, '$1');
            if ((deadHosts.get(host) || 0) > Date.now()) continue;
            const isShared = !!sharedProxy && candidate.startsWith(sharedProxy.replace(/\/+$/, ''));
            const t = withTimeout(isShared ? 35000 : PER_CANDIDATE_TIMEOUT_MS);
            anyTried = true;
            try {
                const response = await fetch(candidate, { cache: 'no-store', signal: t.signal });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const text = await response.text();
                if (!text || text.length < 200) throw new Error(tcmL('Phản hồi rỗng hoặc không hợp lệ', 'Empty or invalid response'));
                pageCache.set(url, text);
                return text;
            } catch (e) {
                lastErr = e;
                if (!/^HTTP 4(04|10)$/.test(String(e && e.message))) deadHosts.set(host, Date.now() + DEAD_COOLDOWN_MS);
            } finally {
                t.clear();
            }
        }
        if (!anyTried) { deadHosts.clear(); return fetchText(url); }
        throw new Error(tcmL(`Không tải được trang NCICS qua bất kỳ proxy nào (đã thử ${candidates.length} cách). `, `Could not load the NCICS page through any proxy (tried ${candidates.length} routes). `) + (lastErr?.message || ''));
    }

    function parseYearPage(html, year) {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const anchors = [...doc.querySelectorAll('a[href]')];
        const storms = [];
        const basinLabels = Object.values(BASIN_NAMES.en).map(clean);

        let basinTable = null;
        let basinHeaderRow = null;
        for (const table of doc.querySelectorAll('table')) {
            for (const tr of table.querySelectorAll('tr')) {
                const cells = [...tr.children].map(x => clean(x.textContent));
                const hits = basinLabels.filter(label => cells.some(c => c === label)).length;
                if (hits >= 4) { basinTable = table; basinHeaderRow = tr; break; }
            }
            if (basinTable) break;
        }

        let headerCells = basinHeaderRow ? [...basinHeaderRow.children].map(x => clean(x.textContent)) : [];
        const headerToBasin = new Map();
        headerCells.forEach((label, i) => {
            const key = Object.entries(BASIN_NAMES.en).find(([,v]) => clean(v) === label)?.[0];
            if (key) headerToBasin.set(i, key);
        });

        for (const a of anchors) {
            const href = a.getAttribute('href') || '';
            const match = href.match(/[?&]name=(v\d+r\d+-[^&#]+)/i);
            if (!match) continue;

            const sid = decodeURIComponent(match[1]);
            const name = clean(a.textContent) || sid;
            let basin = null;

            const cell = a.closest('td,th');
            const row = cell?.parentElement;
            if (row && basinTable?.contains(row)) {
                const cells = [...row.children];
                const col = cells.indexOf(cell);
                basin = headerToBasin.get(col) || null;
            }

            const detailUrl = new URL(href, NCICS_ROOT).href;
            if (!storms.some(s => s.sid === sid)) {
                storms.push({ sid, name, href: detailUrl, basin, year });
            }
        }
        return storms;
    }

    function findTableWithHeaders(doc, required) {
        const wanted = required.map(x => x.toUpperCase());
        for (const table of doc.querySelectorAll('table')) {
            const text = clean(table.textContent).toUpperCase();
            if (wanted.every(h => text.includes(h))) return table;
        }
        return null;
    }

    function tableRows(table) {
        if (!table) return [];
        const trs = [...table.querySelectorAll('tr')];
        if (!trs.length) return [];
        let headerIndex = -1;
        let headers = [];
        for (let i = 0; i < trs.length; i++) {
            const hs = [...trs[i].querySelectorAll('th,td')].map(x => clean(x.textContent));
            const upper = hs.map(x => x.toUpperCase());
            if (upper.includes('ISO_TIME_________') || (upper.includes('ISO_TIME') && upper.includes('LAT') && upper.includes('LON'))) {
                headerIndex = i;
                headers = hs;
                break;
            }
        }
        if (headerIndex < 0) return [];

        const normalized = headers.map(h => h.toUpperCase().replace(/_+$/, ''));
        const idx = {};
        normalized.forEach((h, i) => {
            const aliases = [h, h.replace(/_+$/, ''), h.split(' ')[0]];
            aliases.forEach(k => { if (!(k in idx)) idx[k] = i; });
        });
        const get = (cells, key) => {
            const i = idx[key];
            return i == null ? '' : clean(cells[i]);
        };

        const rows = [];
        let previousTimeMs = null;
        for (const tr of trs.slice(headerIndex + 1)) {
            const cells = [...tr.querySelectorAll('td,th')].map(x => clean(x.textContent));
            if (cells.length < 5) continue;
            const iso = get(cells, 'ISO_TIME');
            const lat = get(cells, 'LAT');
            const lon = get(cells, 'LON');
            const timeMs = parseTime(iso, previousTimeMs);
            if (timeMs == null || parseLat(lat) == null || parseLon(lon) == null) continue;
            previousTimeMs = timeMs;
            rows.push({
                BASIN: get(cells, 'BASIN'), ISO_TIME: iso, TIME_MS: timeMs, NATURE: get(cells, 'NATURE'),
                LAT: lat, LON: lon, WMO_WIND: get(cells, 'WMO WIND'), WMO_PRES: get(cells, 'WMO PRES'),
                WMO_AGENCY: get(cells, 'WMO AGENCY'),
                USA_WIND: get(cells, 'USA WIND'), USA_PRES: get(cells, 'USA PRES'),
                USA_SSHS: get(cells, 'USA SSHS'), USA_R34: get(cells, 'USA R34'), USA_R50: get(cells, 'USA R50'), USA_R64: get(cells, 'USA R64')
            });
        }
        return rows;
    }

    const WMO_WIND_TO_1MIN = Object.freeze({
        '1': 1, '1MIN': 1, '1-MIN': 1,
        '2': 1.01, '2MIN': 1.01, '2-MIN': 1.01,
        '3': 1.0302, '3MIN': 1.0302, '3-MIN': 1.0302,
        '10': 1.1359, '10MIN': 1.1359, '10-MIN': 1.1359
    });

    function wmoAgencyKey(v) {
        return clean(v).toUpperCase().replace(/[^A-Z0-9]+/g, '');
    }

    function wmoAveragingPeriodMinutes(agency) {
        const a = wmoAgencyKey(agency);
        if (!a) return null;
        if (a.includes('HURDAT') || a.includes('ATCF') || a.includes('NHC') || a.includes('JTWC') || a.includes('CPHC')) return 1;
        if (a.includes('NEWD') || a.includes('IMD') || a.includes('NEWDELHI')) return 3;
        if (a.includes('CMA') || a.includes('STI')) return 2;
        if (a.includes('TOKYO') || a.includes('JMA') || a.includes('REUNION') || a.includes('MFLR') ||
            a.includes('BOM') || a.includes('NADI') || a.includes('WELLINGTON') || a.includes('NZMS') ||
            a.includes('HKO') || a.includes('KMA')) return 10;
        return null;
    }

    function normalizeWmoWindTo1MinKt(windKt, agency) {
        const raw = firstNumber(windKt);
        if (raw == null) return { windKt: null, rawWindKt: null, averagingMinutes: null, factor: null };
        const minutes = wmoAveragingPeriodMinutes(agency);
        if (minutes == null) return { windKt: raw, rawWindKt: raw, averagingMinutes: null, factor: 1, conversionUnknown: true };
        const factor = WMO_WIND_TO_1MIN[String(minutes)] ?? 1;
        return { windKt: raw * factor, rawWindKt: raw, averagingMinutes: minutes, factor, conversionUnknown: false };
    }

    function intensityFromRow(r) {
        const nature = clean(r.NATURE).toUpperCase();
        if (nature === 'ET' || nature === 'EX') return 'EX';
        if (nature === 'DS') return 'LOW';
        const usaWind = firstNumber(r.USA_WIND);
        const normalized = normalizeWmoWindTo1MinKt(r.WMO_WIND, r.WMO_AGENCY);
        const wind = usaWind ?? normalized.windKt;
        if (nature === 'SS') return (wind != null && wind >= 34) ? 'SS' : 'SD';
        if (wind != null) {
            if (wind >= 137) return 'CAT5';
            if (wind >= 113) return 'CAT4';
            if (wind >= 96) return 'CAT3';
            if (wind >= 83) return 'CAT2';
            if (wind >= 64) return 'CAT1';
            if (wind >= 34) return 'TS';
            if (wind >= AppConfig.TD_VMIN_KT) return 'TD';
        }
        if (nature === 'NR' || nature === 'TD') return 'TD';
        if (nature === 'TS') return PENDING_TS_INTENSITY;
        return 'LOW';
    }

    function nmToPixels(nm, lat) {
        if (!Number.isFinite(nm) || nm <= 0 || !isBgLoaded || !bgImage.width) return 0;
        const pxPerDegLat = bgImage.height / 180;
        return nm / 60 * pxPerDegLat;
    }

    function radiusFromText(v) {
        const nums = String(v ?? '').match(/\d+(?:\.\d+)?/g)?.map(Number).filter(Number.isFinite) || [];
        return nums.length ? nums.reduce((a,b) => a+b, 0) / nums.length : 0;
    }

    function quadsFromText(v) {
        const nums = String(v ?? '').match(/\d+(?:\.\d+)?/g)?.map(Number).filter(Number.isFinite) || [];
        return (nums.length === 4 && nums.some(n => n > 0)) ? nums : null;
    }

    function rowToPoint(r) {
        const lat = parseLat(r.LAT), lon = parseLon(r.LON);
        const timeMs = Number.isFinite(r.TIME_MS) ? r.TIME_MS : parseTime(r.ISO_TIME);
        if (lat == null || lon == null || timeMs == null) return null;
        const world = geoToWorld(lat, lon);
        if (!world) return null;
        const wmo = normalizeWmoWindTo1MinKt(r.WMO_WIND, r.WMO_AGENCY);
        const usaWind = firstNumber(r.USA_WIND);
        const normalizedWind = usaWind ?? wmo.windKt;
        const windSource = (usaWind != null || wmo.windKt != null) ? 'IBTRACS' : undefined;
        const rq = {}, rqSrc = {};
        [[34, r.USA_R34], [50, r.USA_R50], [64, r.USA_R64]].forEach(([kt, txt]) => {
            if (!Number.isFinite(normalizedWind) || normalizedWind < kt) return;
            let q = quadsFromText(txt);
            if (!q) { const v = radiusFromText(txt); if (v > 0) q = [v, v, v, v]; }
            if (q) { rq[kt] = q.map(nm => nmToPixels(nm, lat)); rqSrc[kt] = q.map(n => n > 0 ? 'IBTRACS' : undefined); }
        });
        const rawPressureMb = firstNumber(r.WMO_PRES) ?? firstNumber(r.USA_PRES);
        const pressureMb = (rawPressureMb === 0) ? undefined : rawPressureMb;
        const finalWindKt = (Number.isFinite(normalizedWind) && normalizedWind !== 0) ? normalizedWind : undefined;
        return {
            x: world.x, y: world.y, lat, lon, timeMs,
            intensity: intensityFromRow(r),
            rq: Object.keys(rq).length ? rq : undefined,
            rqSrc: Object.keys(rq).length ? rqSrc : undefined,
            windKt: finalWindKt,
            windSource,
            rawWmoWindKt: wmo.rawWindKt,
            wmoAgency: clean(r.WMO_AGENCY),
            windAveragingMinutes: wmo.averagingMinutes,
            windConversionFactorTo1Min: wmo.factor,
            windConversionUnknown: !!wmo.conversionUnknown,
            pressureMb,
            pressureSource: Number.isFinite(pressureMb) ? 'IBTRACS' : undefined,
            nature: clean(r.NATURE),
            categorySource: (usaWind != null || wmo.windKt != null) ? 'IBTRACS_DERIVED' : 'IBTRACS_DERIVED',
            ibtracsTime: new Date(timeMs).toISOString()
        };
    }

    const INTENSITY_SCALE = ['LOW', 'TD', 'TS', 'CAT1', 'CAT2', 'CAT3', 'CAT4', 'CAT5'];
    function scaleIndex(code) {
        const i = INTENSITY_SCALE.indexOf(code);
        return i === -1 ? 0 : i;
    }

    function resolvePendingTsIntensity(points) {
        let i = 0;
        while (i < points.length) {
            if (points[i].intensity !== PENDING_TS_INTENSITY) { i++; continue; }
            let j = i;
            while (j < points.length && points[j].intensity === PENDING_TS_INTENSITY) j++;
            const runLen = j - i;
            const prevKnown = i > 0 ? points[i - 1].intensity : null;
            const nextKnown = j < points.length ? points[j].intensity : null;
            if (prevKnown != null && nextKnown != null) {
                const pStart = scaleIndex(prevKnown);
                const pEnd = scaleIndex(nextKnown);
                for (let k = 1; k <= runLen; k++) {
                    const rank = Math.round(pStart + (pEnd - pStart) * (k / (runLen + 1)));
                    const clamped = Math.max(0, Math.min(INTENSITY_SCALE.length - 1, rank));
                    points[i + k - 1].intensity = INTENSITY_SCALE[clamped];
                }
            } else if (nextKnown != null) {
                for (let k = i; k < j; k++) points[k].intensity = nextKnown;
            } else {
                for (let k = i; k < j; k++) points[k].intensity = 'LOW';
            }
            i = j;
        }
    }

    function fillBlankAgency(rows) {
        let last = '';
        for (const r of rows) {
            if (clean(r.WMO_AGENCY)) last = clean(r.WMO_AGENCY);
            else if (last) r.WMO_AGENCY = last;
        }
        let next = '';
        for (let i = rows.length - 1; i >= 0; i--) {
            if (clean(rows[i].WMO_AGENCY)) next = clean(rows[i].WMO_AGENCY);
            else if (next) rows[i].WMO_AGENCY = next;
        }
    }

    function collapseDuplicateTimestamps(points) {
        const out = [];
        for (const p of points) {
            const last = out[out.length - 1];
            if (last && last.timeMs === p.timeMs) {
                last.lat = (last.lat + p.lat) / 2;
                last.lon = (last.lon + p.lon) / 2;
                const world = geoToWorld(last.lat, last.lon);
                if (world) { last.x = world.x; last.y = world.y; }
                for (const k of ['windKt','pressureMb','rq','rqSrc','intensity']) {
                    if ((last[k] == null || last[k] === 0) && p[k] != null && p[k] !== 0) last[k] = p[k];
                }
            } else {
                out.push(p);
            }
        }
        return out;
    }

    function wrapLon180(lon) {
        return ((((lon + 180) % 360) + 360) % 360) - 180;
    }

    function shortestLonDelta(from, to) {
        let d = to - from;
        if (d > 180) d -= 360;
        else if (d < -180) d += 360;
        return d;
    }

    function spreadOverlappingNodes(points) {
        const EPS = 1e-6;
        const sameSpot = (a, b) => Math.abs(a.lat - b.lat) < EPS && Math.abs(a.lon - b.lon) < EPS;
        const applyOffset = (idx, t, target) => {
            const lat = points[idx].lat + (target.lat - points[idx].lat) * t;
            const lon = wrapLon180(points[idx].lon + shortestLonDelta(points[idx].lon, target.lon) * t);
            points[idx].lat = lat;
            points[idx].lon = lon;
            const world = geoToWorld(lat, lon);
            if (world) { points[idx].x = world.x; points[idx].y = world.y; }
        };
        let i = 0;
        while (i < points.length) {
            let j = i + 1;
            while (j < points.length && sameSpot(points[j], points[j - 1])) j++;
            const L = j - i;
            if (L > 1) {
                const before = i > 0 ? points[i - 1] : null;
                const after = j < points.length ? points[j] : null;
                if (before && after) {
                    const c = (L - 1) / 2;
                    const denom = (L + 1) / 2;
                    for (let k = i; k < j; k++) {
                        const d = (k - i) - c;
                        if (d === 0) continue;
                        applyOffset(k, Math.abs(d) / denom, d < 0 ? before : after);
                    }
                } else if (after && !before) {
                    for (let k = i + 1; k < j; k++) {
                        applyOffset(k, (k - i) / L, after);
                    }
                } else if (before && !after) {
                    for (let k = i; k < j - 1; k++) {
                        applyOffset(k, (j - 1 - k) / L, before);
                    }
                }
            }
            i = j;
        }
        return points;
    }

    function spreadNonAdjacentDuplicates(points) {
        const NUDGE_T = 0.12;
        const groups = new Map();
        points.forEach((p, idx) => {
            const key = `${p.lat.toFixed(6)}|${p.lon.toFixed(6)}`;
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(idx);
        });
        for (const idxs of groups.values()) {
            if (idxs.length < 2) continue;
            const idxSet = new Set(idxs);
            for (const idx of idxs) {
                let beforeIdx = idx - 1;
                while (beforeIdx >= 0 && idxSet.has(beforeIdx)) beforeIdx--;
                let afterIdx = idx + 1;
                while (afterIdx < points.length && idxSet.has(afterIdx)) afterIdx++;
                const before = beforeIdx >= 0 ? points[beforeIdx] : null;
                const after = afterIdx < points.length ? points[afterIdx] : null;
                if (!before && !after) continue;
                const useBefore = before && (!after || (idx - beforeIdx) <= (afterIdx - idx));
                const target = useBefore ? before : after;
                const lat = points[idx].lat + (target.lat - points[idx].lat) * NUDGE_T;
                const lon = wrapLon180(points[idx].lon + shortestLonDelta(points[idx].lon, target.lon) * NUDGE_T);
                points[idx].lat = lat;
                points[idx].lon = lon;
                const world = geoToWorld(lat, lon);
                if (world) { points[idx].x = world.x; points[idx].y = world.y; }
            }
        }
        return points;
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

    function unifyPressureSource(rows) {
        const valid = (v) => { const n = firstNumber(v); return Number.isFinite(n) && n > 0; };
        const nUsa = rows.filter(r => valid(r.USA_PRES)).length;
        const nWmo = rows.filter(r => valid(r.WMO_PRES)).length;
        if (!nUsa || !nWmo) return;
        const key = nUsa >= nWmo ? 'WMO_PRES' : 'USA_PRES';
        for (const r of rows) r[key] = '';
    }

    function buildStorm(storm, rows) {
        rows.sort((a,b) => {
            const ta = Number.isFinite(a.TIME_MS) ? a.TIME_MS : (parseTime(a.ISO_TIME) || 0);
            const tb = Number.isFinite(b.TIME_MS) ? b.TIME_MS : (parseTime(b.ISO_TIME) || 0);
            return ta - tb;
        });
        fillBlankAgency(rows);
        unifyPressureSource(rows);
        let points = rows.map(rowToPoint).filter(Boolean);
        points = collapseDuplicateTimestamps(points);
        points = spreadOverlappingNodes(points);
        points = spreadNonAdjacentDuplicates(points);
        const badScan = window.TcmBadStorm ? window.TcmBadStorm.scan(points) : null;
        resolvePendingTsIntensity(points);
        markRemnantLows(points);
        for (let i = 0; i < Math.min(2, points.length); i++) points[i].intensity = 'LOW';
        const edgeSeed = storm.sid || storm.name || 'storm';
        AppConfig.fillTrackEdges(points, 'windKt', 'windSource', 'wind', edgeSeed);
        AppConfig.fillTrackEdges(points, 'pressureMb', 'pressureSource', 'pressure', edgeSeed);
        fillMissingScalarNearest(points, 'windKt', 'windSource');
        fillMissingScalarNearest(points, 'pressureMb', 'pressureSource');
        if (points.length < 2) return null;
        const first = rows[0];
        const basin = clean(first.BASIN) || storm.basin || '';
        return {
            ...storm,
            basin,
            points,
            badScan,
            startMs: points[0].timeMs,
            endMs: points.at(-1).timeMs,
            maxWind: Math.max(...points.map(p => p.windKt ?? 0))
        };
    }

    async function loadYear(year) {
        return parseYearPage(await fetchText(YEAR_PAGE(year)), year);
    }

    async function loadStorm(storm, opts) {
        const html = await fetchText(storm.href);
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const table = findTableWithHeaders(doc, ['ISO_TIME', 'LAT', 'LON']);
        if (!table) throw new Error(t().noTable(storm.name));
        const rows = tableRows(table);
        const built = buildStorm(storm, rows);
        if (!built) throw new Error(t().notEnoughData(storm.name));
        if (jmaNumOn() && !(opts && opts.lazyJma)) built.jmaNumber = await lookupJmaNumber(built.points);
        return built;
    }

    function yearOptions() {
        const cur = new Date().getUTCFullYear();
        let out = '';
        for (let y = seasonMaxYear(); y >= 1842; y--) out += `<option value="${y}"${y === cur ? ' selected' : ''}>${y}</option>`;
        return out;
    }

    function ensureUI() {
        if (document.getElementById('ibtracsModal')) return;
        const tx = t();
        const modal = document.createElement('div');
        modal.id = 'ibtracsModal'; modal.className = 'modal';
        modal.innerHTML = `
          <div class="modal-content ibtracs-modal-content">
            <button class="close-btn" id="ibtracsClose" title="${esc(tx.closeTitle)}">&times;</button>
            <h3 id="ibtracsModalTitle">${esc(tx.modalTitle)}</h3>
            <div class="ibtracs-note" id="ibtracsNote">${esc(tx.note)}</div>
            <div class="ibtracs-controls">
              <div class="setting-group"><label id="ibtracsLabelYear">${esc(tx.labelYear)}</label><select id="ibtracsYear">${yearOptions()}</select></div>
              <div class="setting-group"><label id="ibtracsLabelBasin">${esc(tx.labelBasin)}</label><select id="ibtracsBasin">${basinOptions()}</select></div>
            </div>
            <div id="ibtracsBulk"></div>
            <label class="ibtracs-select-all" id="ibtracsJmaNumRow" title="${esc(tx.jmaNumTitle)}"><input type="checkbox" id="ibtracsJmaNum"><span id="ibtracsJmaNumLabel">${esc(tx.jmaNumLabel)}</span></label>
            <div class="ibtracs-search-row"><input id="ibtracsSearch" placeholder="${esc(tx.searchPlaceholder)}"><button id="ibtracsLoad" class="btn-primary">${esc(tx.findBtn)}</button></div>
            <div id="ibtracsStatus" class="ibtracs-status">${esc(tx.statusPressFind)}</div>
            <label class="ibtracs-select-all"><input type="checkbox" id="ibtracsSelectAll"><span id="ibtracsSelectAllLabel">${esc(tx.selectAllLabel)}</span></label>
            <div id="ibtracsStormList" class="ibtracs-storm-list"></div>
            <div id="ibtracsPreview" class="ibtracs-preview"></div>
            <div class="ibtracs-footer"><button id="ibtracsImport" class="btn-primary" disabled>${esc(tx.importBtn)}</button></div>
          </div>`;
        document.body.appendChild(modal);
        document.getElementById('ibtracsClose').onclick = closeModal;
        let downOnBackdrop = false;
        modal.addEventListener('mousedown', e => { downOnBackdrop = (e.target === modal); });
        modal.onclick = e => { if (e.target === modal && downOnBackdrop) closeModal(); downOnBackdrop = false; };
        document.getElementById('ibtracsLoad').onclick = refreshStorms;
        if (BF) {
            const syncBulkUI = () => { const y = document.getElementById('ibtracsYear'); if (y) y.disabled = bulkOn(); };
            bulk = BF.mount(document.getElementById('ibtracsBulk'), { lang, loadHint: true, minYear: 1842, maxYear: seasonMaxYear(), onToggle: syncBulkUI, onChange: syncBulkUI });
            bulk.setSchemes([basinScheme()]);
            document.getElementById('ibtracsBasin').addEventListener('change', () => bulk.setSchemes([basinScheme()]));
        }
        {
            const cb = document.getElementById('ibtracsJmaNum');
            let on = true; try { on = localStorage.getItem(JMA_NUM_KEY) !== '0'; } catch (e) {}
            cb.checked = on;
            cb.onchange = () => { jmaFailShown = false; try { localStorage.setItem(JMA_NUM_KEY, cb.checked ? '1' : '0'); } catch (e) {} };
        }
        document.getElementById('ibtracsSearch').oninput = renderStormList;
        document.getElementById('ibtracsImport').onclick = importSelected;
        document.getElementById('ibtracsSelectAll').onchange = e => {
            visibleStorms().forEach(s => {
                if (e.target.checked) checkedSids.add(s.sid); else checkedSids.delete(s.sid);
            });
            renderStormList();
        };
    }

    function visibleStorms() {
        const q = clean(document.getElementById('ibtracsSearch').value).toLowerCase();
        return currentStorms.filter(s => !q || s.name.toLowerCase().includes(q) || s.sid.toLowerCase().includes(q));
    }

    function basinOptions() {
        const names = BASIN_NAMES[lang()];
        return BASINS.map(k => `<option value="${k}" ${k==='WP'?'selected':''}>${k} — ${esc(names[k])}</option>`).join('');
    }

    function openModal() {
        ensureUI(); document.getElementById('ibtracsModal').style.display = 'flex';
        if (bulkOn()) status(tx => tx.statusPressFind); else refreshStorms();
    }
    function closeModal() { const m = document.getElementById('ibtracsModal'); if (m) m.style.display = 'none'; }

    function status(statusFn, error = false) {
        lastStatus = { fn: statusFn, error };
        const e = document.getElementById('ibtracsStatus');
        if (!e) return;
        e.textContent = statusFn(t());
        e.classList.toggle('error', error);
    }

    function outcomeTag(sid, imported) {
        const o = outcomes.get(sid);
        if (!o || (o.status === 'imported' && imported) || !window.TcmBulkRun) return '';
        const lbl = window.TcmBulkRun.TEXT[lang()][o.status] || o.status;
        const col = { imported: '#4ade80', filtered: '#fbbf24', bad_skipped: '#fb923c', failed: '#f87171' }[o.status] || '#aaa';
        return ` <span class="ibtracs-imported-tag" style="background:rgba(255,255,255,.06);color:${col}">${esc(lbl)}${Number.isFinite(o.maxWind) ? ' · ' + Math.round(o.maxWind) + ' kt' : ''}</span>`;
    }

    function renderStormList() {
        const tx = t();
        const list = document.getElementById('ibtracsStormList');
        const visible = visibleStorms();
        list.innerHTML = visible.length ? visible.map(s => {
            const imported = importedSids.has(s.sid);
            const checked = checkedSids.has(s.sid);
            return `<div class="ibtracs-storm-item ${selectedStorm?.sid === s.sid ? 'selected':''} ${checked?'checked':''}" data-sid="${esc(s.sid)}">
<input type="checkbox" class="ibtracs-storm-check" data-sid="${esc(s.sid)}" ${checked?'checked':''}>
<button type="button" class="ibtracs-storm-name-btn" data-sid="${esc(s.sid)}">
<span class="ibtracs-storm-name">${esc(s.name)}${imported ? ` <span class="ibtracs-imported-tag">${esc(tx.importedTag)}</span>` : ''}${outcomeTag(s.sid, imported)}</span>
<span class="ibtracs-storm-meta">${esc(s.basin || '?')} • ${esc(s.sid)}</span></button></div>`;
        }).join('') : `<div class="ibtracs-empty">${esc(tx.emptyStorms)}</div>`;
        list.querySelectorAll('.ibtracs-storm-name-btn').forEach(b => b.onclick = () => selectStorm(b.dataset.sid));
        list.querySelectorAll('.ibtracs-storm-check').forEach(cb => cb.onchange = () => {
            if (cb.checked) checkedSids.add(cb.dataset.sid); else checkedSids.delete(cb.dataset.sid);
            renderStormList();
        });
        updateSelectAllState(visible);
        updateImportFooter();
    }

    function updateSelectAllState(visible) {
        const box = document.getElementById('ibtracsSelectAll');
        if (!box) return;
        const importable = visible;
        const checkedCount = importable.filter(s => checkedSids.has(s.sid)).length;
        box.disabled = importable.length === 0 || isBulkImporting;
        box.checked = importable.length > 0 && checkedCount === importable.length;
        box.indeterminate = checkedCount > 0 && checkedCount < importable.length;
    }

    function updateImportFooter() {
        const tx = t();
        const importBtn = document.getElementById('ibtracsImport');
        if (!importBtn || isBulkImporting) return;
        if (checkedSids.size > 0) {
            importBtn.textContent = tx.importBtnMulti(checkedSids.size);
            importBtn.disabled = false;
        } else {
            importBtn.textContent = tx.importBtn;
            importBtn.disabled = !selectedStorm?.points?.length;
        }
    }

    async function selectStorm(sid) {
        const base = currentStorms.find(s => s.sid === sid); if (!base) return;
        selectedStorm = null; renderStormList();
        status(tx => tx.statusFetchingStorm(base.name));
        try {
            selectedStorm = await loadStorm(base, { lazyJma: true });
            status(tx => tx.statusReadStorm(selectedStorm.points.length));
            renderStormList(); renderPreview();
        } catch (e) { console.error(e); status(tx => tx.statusReadError(e.message || e), true); }
    }

    function renderPreview() {
        const tx = t();
        const e = document.getElementById('ibtracsPreview');
        if (!selectedStorm) { e.innerHTML = ''; return; }
        e.innerHTML = `<b>${esc(selectedStorm.name)}</b> <span>${esc(selectedStorm.sid)}</span><br>${esc(tx.previewPoints(selectedStorm.points.length))} • ${esc(tx.previewRange(new Date(selectedStorm.startMs).toISOString(), new Date(selectedStorm.endMs).toISOString()))}<br>${esc(tx.previewMaxWind(Math.round(selectedStorm.maxWind || 0)))}<br><a href="${esc(selectedStorm.href)}" target="_blank" rel="noopener">${esc(tx.previewOpenLink)}</a>`;
    }

    async function refreshBulk() {
        const f = bulk.filter, basin = document.getElementById('ibtracsBasin').value;
        const years = BF.yearList(f, 1842, seasonMaxYear(), 250);
        currentStorms = []; selectedStorm = null; checkedSids.clear(); outcomes.clear(); renderStormList();
        if (!years.length) { status(tx => tx.statusBulkNeedYears, true); return; }
        const seq = ++bulkSeq, results = new Array(years.length), loadBtn = document.getElementById('ibtracsLoad');
        let next = 0, done = 0, bad = 0;
        if (loadBtn) loadBtn.disabled = true;
        const worker = async () => {
            while (next < years.length) {
                const i = next++;
                try { results[i] = (await loadYear(years[i])).filter(s => s.basin === basin); }
                catch (e) { console.error(e); results[i] = null; bad++; }
                done++;
                if (seq === bulkSeq) status(tx => tx.statusBulkOpening(years[i], done, years.length));
            }
        };
        try { await Promise.all(Array.from({ length: Math.min(3, years.length) }, worker)); }
        finally { if (loadBtn && !isBulkImporting) loadBtn.disabled = false; }
        if (seq !== bulkSeq) return;
        currentStorms = results.filter(Boolean).flat();
        currentStorms.forEach(s => checkedSids.add(s.sid));
        status(tx => tx.statusBulkFound(currentStorms.length, years.length - bad, bad), bad > 0 && !currentStorms.length);
        renderStormList();
    }

    async function refreshStorms() {
        if (bulkOn()) return refreshBulk();
        bulkSeq++;
        const year = Number(document.getElementById('ibtracsYear').value);
        const basin = document.getElementById('ibtracsBasin').value;
        currentStorms = []; selectedStorm = null; checkedSids.clear(); outcomes.clear(); renderStormList();
        status(tx => tx.statusOpeningYear(year));
        try {
            const all = await loadYear(year);
            currentStorms = all.filter(s => s.basin === basin);
            status(tx => tx.statusStormsFound(currentStorms.length, year, basin));
            renderStormList();
        } catch (e) {
            console.error(e);
            status(tx => tx.statusLoadYearError(e.message || e), true);
        }
    }

    function addStormToState(built) {
        const points = built.points.map(p => (typeof AppConfig !== 'undefined' && AppConfig.normalizeLegacyWikiPoint)
            ? AppConfig.normalizeLegacyWikiPoint({ ...p }) : { ...p });
        const firstImportedTimeMs = Number.isFinite(points[0]?.timeMs)
            ? points[0].timeMs
            : Date.parse(points[0]?.ibtracsTime || '');
        const importedStartTime = Number.isFinite(firstImportedTimeMs)
            ? new Date(firstImportedTimeMs).toISOString()
            : '';

        appState.tracksList.push({
            name: (typeof normalizeStormName === 'function' ? normalizeStormName(built.name) : String(built.name || '').trim().toLocaleUpperCase('vi-VN')),
            pastPoints: points,
            futurePoints: [],
            startTime: importedStartTime,
            isFinished: true,
            source: 'NCICS IBTrACS ' + ((String(built.sid || '').match(/^v\d+r\d+/) || ['v04r01'])[0]),
            ibtracsSid: built.sid,
            ibtracsBasin: built.basin,
            ncicsUrl: built.href,
            stormMeta: {
                vmaxKt: Number.isFinite(built.maxWind) && built.maxWind > 0 ? built.maxWind : null,
                pminMb: (() => {
                    const vals = points.map(p => p.pressureMb).filter(v => Number.isFinite(v) && v > 0);
                    return vals.length ? Math.min(...vals) : null;
                })(),
                category: (() => {
                    const ranks = points.map(p => p.intensity).filter(Boolean);
                    const order = ['LOW','TD','SD','TS','SS','CAT1','CAT2','CAT3','CAT4','CAT5'];
                    return ranks.length ? ranks.reduce((a,b) => order.indexOf(b) > order.indexOf(a) ? b : a, ranks[0]) : null;
                })(),
                nature: (() => { const v = points.map(p => p.nature).find(Boolean); return v || null; })(),
                basin: built.basin || null,
                source: 'IBTrACS / NCICS'
            }
        });
        if (jmaNumOn() && built.jmaNumber) applyJmaNumber(appState.tracksList[appState.tracksList.length - 1], built.jmaNumber);
        appState.activeTrackIndex = appState.tracksList.length - 1;
        appState.activeNodeRef = null; appState.hoverNodeRef = null; appState.draggedPoint = null;
    }

    async function importSelected() {
        if (isBulkImporting) return;
        if (!isBgLoaded) { showNotification((typeof appState !== 'undefined' && appState.currentLang === 'vi') ? 'Hãy đợi bản đồ nền tải xong.' : 'Please wait until the background map has loaded.'); return; }

        if (checkedSids.size > 0) { importCheckedSequentially(); return; }

        if (!selectedStorm?.points?.length) return;
        if (jmaNumOn() && selectedStorm.jmaNumber === undefined && window.TcmJmaNumber && window.TcmJmaNumber.hasSource()) {
            const s0 = selectedStorm, btn0 = document.getElementById('ibtracsImport');
            if (btn0) btn0.disabled = true;
            lookupJmaNumber(s0.points).then(n => { s0.jmaNumber = n; if (selectedStorm === s0) importSelected(); else updateImportFooter(); });
            return;
        }
        if (bulkOn() && BF.hasStatFilter(bulk.filter) && !BF.statsOk({
            year: selectedStorm.year, maxWind: selectedStorm.maxWind, scheme: basinScheme(),
            minPres: (() => { const v = selectedStorm.points.map(p => p.pressureMb).filter(x => Number.isFinite(x) && x > 0); return v.length ? Math.min(...v) : null; })()
        }, bulk.filter)) { status(tx => tx.statusImportedMulti(0, 1, 0, 1)); return; }
        const badSession = window.TcmBadStorm ? window.TcmBadStorm.session() : null;
        const skipBad = !!(bulk && bulk.filter.skipBad);
        if (badSession && selectedStorm.badScan && selectedStorm.badScan.bad) {
            badSession.add({ name: selectedStorm.name + (selectedStorm.year ? ' (' + selectedStorm.year + ')' : ''), id: selectedStorm.sid }, selectedStorm.badScan, skipBad);
            if (skipBad) { badSession.report(); return; }
        }
        const storm = selectedStorm;
        isBulkImporting = true;
        const plan = window.TcmImportMode ? await window.TcmImportMode.begin() : { apply() { } };
        isBulkImporting = false;
        if (!plan) return;
        if (plan.apply()) importedSids.clear();
        saveState();
        addStormToState(storm);
        saveState();
        if (typeof updateStormNamesAndNumbers === 'function') updateStormNamesAndNumbers();
        if (typeof renderLogList === 'function' && typeof logModal !== 'undefined' && logModal.style.display === 'flex') renderLogList();
        if (typeof requestRedraw === 'function') requestRedraw();

        importedSids.add(storm.sid);
        status(tx => tx.statusImported(storm.name));
        renderStormList();
        if (badSession) badSession.report();
        const importBtn = document.getElementById('ibtracsImport');
        if (importBtn) {
            const tx = t();
            importBtn.textContent = tx.importedBtn;
            importBtn.disabled = true;
            setTimeout(() => {
                updateImportFooter();
            }, 1400);
        }
    }

    async function importCheckedSequentially() {
        const queue = currentStorms.filter(s => checkedSids.has(s.sid));
        if (!queue.length) return;
        if (queue.length > 100 && !(await window.AppDialog.confirm({ title: 'IBTrACS', message: t().bulkConfirm(queue.length) }))) return;
        isBulkImporting = true;
        const importBtn = document.getElementById('ibtracsImport');
        const loadBtn = document.getElementById('ibtracsLoad');
        const selectAllBox = document.getElementById('ibtracsSelectAll');
        if (importBtn) importBtn.disabled = true;
        if (loadBtn) loadBtn.disabled = true;
        if (selectAllBox) selectAllBox.disabled = true;

        const plan = window.TcmImportMode ? await window.TcmImportMode.begin() : { apply() { } };
        if (!plan) {
            isBulkImporting = false;
            if (loadBtn) loadBtn.disabled = false;
            if (selectAllBox) selectAllBox.disabled = false;
            updateImportFooter();
            return;
        }

        let ok = 0, fail = 0, skipped = 0;
        const badSession = window.TcmBadStorm ? window.TcmBadStorm.session() : null;
        const skipBad = !!(bulk && bulk.filter.skipBad);
        const run = window.TcmBulkRun.start({ total: queue.length, lang, onClose: () => { if (badSession) badSession.report(); } });
        outcomes.clear();
        const rec = (storm, status, built, extra) => {
            const pv = built ? built.points.map(p => p.pressureMb).filter(x => Number.isFinite(x) && x > 0) : [];
            const r = Object.assign({ name: storm.name, id: storm.sid, year: storm.year, status,
                maxWind: built ? built.maxWind : NaN, minPres: pv.length ? Math.min(...pv) : NaN,
                cls: built ? (BF.classOf(basinScheme(), built.maxWind) || '') : '' }, extra || {});
            run.record(r); outcomes.set(storm.sid, { status, maxWind: r.maxWind });
        };
        const CONCURRENCY = 10;
        const loads = new Array(queue.length);
        let nextToStart = 0;
        const startNext = () => {
            if (nextToStart >= queue.length) return;
            const idx = nextToStart++;
            loads[idx] = loadStorm(queue[idx]).then(
                v => ({ v }), e => ({ e })
            ).finally(startNext);
        };
        for (let k = 0; k < Math.min(CONCURRENCY, queue.length); k++) startNext();
        try {
            for (let i = 0; i < queue.length; i++) {
                if (run.cancelled) break;
                const storm = queue[i];
                run.step(i + 1, storm.name);
                status(tx => tx.statusImportingMulti(storm.name, i + 1, queue.length));
                try {
                    const res = await loads[i];
                    if (res.e) throw res.e;
                    const built = res.v;
                    if (bulkOn() && BF.hasStatFilter(bulk.filter) && !BF.statsOk({
                        year: storm.year, maxWind: built.maxWind, scheme: basinScheme(),
                        minPres: (() => { const v = built.points.map(p => p.pressureMb).filter(x => Number.isFinite(x) && x > 0); return v.length ? Math.min(...v) : null; })()
                    }, bulk.filter)) {
                        skipped++;
                        const stt = { year: storm.year, maxWind: built.maxWind, scheme: basinScheme(), minPres: (() => { const v = built.points.map(p => p.pressureMb).filter(x => Number.isFinite(x) && x > 0); return v.length ? Math.min(...v) : null; })() };
                        rec(storm, 'filtered', built, { reason: window.TcmBulkRun.explain(stt, bulk.filter, BF, lang()).join('; ') });
                    }
                    else if (badSession && built.badScan && built.badScan.bad && (badSession.add({ name: storm.name + (storm.year ? ' (' + storm.year + ')' : ''), id: storm.sid }, built.badScan, skipBad), skipBad)) {
                        rec(storm, 'bad_skipped', built);
                    }
                    else {
                        if (plan.apply()) importedSids.clear();
                        saveState();
                        addStormToState(built);
                        saveState();
                        importedSids.add(storm.sid);
                        ok++;
                        rec(storm, 'imported', built, { bad: !!(built.badScan && built.badScan.bad) });
                    }
                } catch (e) {
                    console.error(e);
                    fail++;
                    rec(storm, 'failed', null, { reason: String((e && e.message) || e) });
                }
                checkedSids.delete(storm.sid);
                renderStormList();
            }
        } finally {
            isBulkImporting = false;
            if (loadBtn) loadBtn.disabled = false;
        }
        if (typeof updateStormNamesAndNumbers === 'function') updateStormNamesAndNumbers();
        if (typeof renderLogList === 'function' && typeof logModal !== 'undefined' && logModal.style.display === 'flex') renderLogList();
        if (typeof requestRedraw === 'function') requestRedraw();
        status(tx => tx.statusImportedMulti(ok, queue.length, fail, skipped), fail > 0 && ok === 0);
        renderStormList();
        run.finish();
    }

    window.refreshIBTracsLanguage = function () {
        const tx = t();
        if (window.ImportHub) { registerWithHub(); window.ImportHub.refresh(); }
        const modal = document.getElementById('ibtracsModal');
        if (!modal) return;
        document.getElementById('ibtracsClose').title = tx.closeTitle;
        document.getElementById('ibtracsModalTitle').textContent = tx.modalTitle;
        document.getElementById('ibtracsNote').textContent = tx.note;
        document.getElementById('ibtracsLabelYear').textContent = tx.labelYear;
        document.getElementById('ibtracsLabelBasin').textContent = tx.labelBasin;
        document.getElementById('ibtracsSearch').placeholder = tx.searchPlaceholder;
        document.getElementById('ibtracsLoad').textContent = tx.findBtn;
        const basinSelect = document.getElementById('ibtracsBasin');
        if (basinSelect) { const prev = basinSelect.value; basinSelect.innerHTML = basinOptions(); basinSelect.value = prev; }
        const jmaLbl = document.getElementById('ibtracsJmaNumLabel'); if (jmaLbl) jmaLbl.textContent = tx.jmaNumLabel;
        const jmaRow = document.getElementById('ibtracsJmaNumRow'); if (jmaRow) jmaRow.title = tx.jmaNumTitle;
        const selectAllLabel = document.getElementById('ibtracsSelectAllLabel');
        if (selectAllLabel) selectAllLabel.textContent = tx.selectAllLabel;
        if (bulk) bulk.refreshText();
        if (lastStatus) status(lastStatus.fn, lastStatus.error); else status(tx2 => tx2.statusPressFind);
        renderStormList();
        renderPreview();
    };

    function injectStyles() {
        if (document.getElementById('ibtracs-inline-style')) return;
        const s = document.createElement('style'); s.id = 'ibtracs-inline-style';
        s.textContent = `.ibtracs-modal-content{width:min(720px,calc(100vw - 24px));max-width:720px}.ibtracs-note{font-size:10px;opacity:.65;margin:-4px 0 10px}.ibtracs-controls{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ibtracs-search-row{display:flex;gap:6px;margin-bottom:7px}.ibtracs-search-row input{flex:1}.ibtracs-status{font-size:10px;min-height:15px;margin:4px 0}.ibtracs-status.error{color:#fca5a5}.ibtracs-select-all{display:flex;align-items:center;gap:6px;font-size:11px;opacity:.85;margin:0 2px 5px;cursor:pointer;user-select:none}.ibtracs-select-all input{width:auto;margin:0;cursor:pointer}.ibtracs-storm-list{max-height:360px;overflow:auto;display:flex;flex-direction:column;gap:4px;border:1px solid var(--input-border);border-radius:6px;padding:5px}.ibtracs-storm-item{display:flex;align-items:center;gap:7px;width:100%;padding:5px 6px;background:var(--input-bg);border:1px solid var(--input-border);border-radius:5px;color:var(--text-color)}.ibtracs-storm-item:hover,.ibtracs-storm-item.selected{border-color:var(--modal-title);background:rgba(56,189,248,.1)}.ibtracs-storm-item.checked{border-color:#4ade80}.ibtracs-storm-check{width:auto;margin:0;flex:0 0 auto;cursor:pointer}.ibtracs-storm-name-btn{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;align-items:flex-start;text-align:left;gap:2px;padding:2px 3px;background:transparent;border:none;color:var(--text-color);cursor:pointer}.ibtracs-storm-name{font-weight:700;color:var(--modal-title)}.ibtracs-imported-tag{display:inline-block;margin-left:5px;padding:1px 5px;font-size:8px;font-weight:700;border-radius:3px;background:rgba(74,222,128,.18);color:#4ade80;vertical-align:middle}.ibtracs-storm-meta{font-size:9px;opacity:.72}.ibtracs-empty{text-align:center;padding:18px 8px;opacity:.6;font-size:11px}.ibtracs-preview{min-height:36px;padding:7px 8px;margin-top:7px;border:1px solid var(--input-border);border-radius:5px;font-size:10px;line-height:1.5}.ibtracs-preview span{opacity:.6;margin-left:5px}.ibtracs-footer{display:flex;justify-content:flex-end;margin-top:9px}@media(max-width:520px){.ibtracs-controls{grid-template-columns:1fr}}`;
        document.head.appendChild(s);
    }
    function registerWithHub() {
        if (!window.ImportHub) return;
        window.ImportHub.register({
            id: 'ibtracs', label: 'IBTrACS',
            desc: { vi: 'Toàn cầu, gộp nhiều trung tâm (NCICS) • có bán kính gió 4 góc', en: 'Global, merged from many agencies (NCICS) • includes 4-quadrant wind radii' },
            open: openModal
        });
    }
    injectStyles(); ensureUI(); registerWithHub();
})();
