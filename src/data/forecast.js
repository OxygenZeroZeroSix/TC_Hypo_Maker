// Nhập DỰ BÁO số trị (GFS, ECMWF, HWRF, UKMET, GEFS ensemble, AI cyclone...) thành track chuẩn của app.
// 3 nguồn, cùng đổ vào một danh sách "ứng viên" rồi nhập chung:
//   1) ATCF a-deck  (NHC / UCAR / JTWC / file .dat[.gz] / URL)  — track có sẵn của nhiều mô hình
//   2) Lưới MSLP qua Open-Meteo (GFS, ECMWF IFS/AIFS, ICON, GEM...) + tracker tự dò tâm bão
//   3) File CSV / JSON (vd Weather Lab của Google DeepMind) hoặc ATCF tải về máy
// Phần parser/tracker là hàm thuần (ForecastCore) để test bằng Node; phần UI chỉ chạy khi có document.
(function (root) {
    'use strict';

    const KT_PER_MS = 1.943844;
    const HOUR = 3600000;

    function wrapLon180(lon) { return ((((lon + 180) % 360) + 360) % 360) - 180; }
    function num(v) { const n = parseFloat(String(v ?? '').trim()); return Number.isFinite(n) ? n : null; }
    function tdVminKt() { return (root.AppConfig && root.AppConfig.TD_VMIN_KT) || 20.86; }

    // ---------- gió -> cấp cường độ (khớp intensityFromRow của IBTrACS) ----------
    function intensityFrom(windKt, ty) {
        const t = String(ty || '').toUpperCase();
        if (t === 'EX' || t === 'ET') return 'EX';
        if (t === 'SS' || t === 'SD') return (windKt != null && windKt >= 34) ? 'SS' : 'SD';
        if (windKt != null && windKt > 0) {
            if (windKt >= 137) return 'CAT5';
            if (windKt >= 113) return 'CAT4';
            if (windKt >= 96) return 'CAT3';
            if (windKt >= 83) return 'CAT2';
            if (windKt >= 64) return 'CAT1';
            if (windKt >= 34) return 'TS';
            if (windKt >= tdVminKt()) return 'TD';
            return 'LOW';
        }
        if (t === 'TD') return 'TD';
        return 'LOW';
    }

    // ================= 1) ATCF a-deck =================
    function atcfLat(s) { const m = /^(\d+)\s*([NS])$/i.exec(String(s).trim()); if (!m) return null; const v = Number(m[1]) / 10; return m[2].toUpperCase() === 'S' ? -v : v; }
    function atcfLon(s) { const m = /^(\d+)\s*([EW])$/i.exec(String(s).trim()); if (!m) return null; const v = Number(m[1]) / 10; return Math.round(wrapLon180(m[2].toUpperCase() === 'W' ? -v : v) * 10) / 10; }
    function atcfDate(s) {
        const m = /^(\d{4})(\d{2})(\d{2})(\d{2})$/.exec(String(s).trim());
        return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4]) : null;
    }

    function looksLikeAtcf(text) {
        const lines = String(text).split(/\r?\n/).filter(l => l.trim()).slice(0, 5);
        return lines.length > 0 && lines.every(l => { const c = l.split(','); return c.length >= 8 && /^\d{10}$/.test((c[2] || '').trim()); });
    }

    // text -> mảng dòng đã chuẩn hoá. Dòng hỏng bị bỏ qua.
    function parseAtcf(text) {
        const out = [];
        for (const line of String(text).split(/\r?\n/)) {
            if (!line.trim()) continue;
            const c = line.split(',').map(x => x.trim());
            if (c.length < 8) continue;
            const init = atcfDate(c[2]), lat = atcfLat(c[6]), lon = atcfLon(c[7]), tau = num(c[5]);
            if (init == null || lat == null || lon == null || tau == null) continue;
            if (lat === 0 && lon === 0) continue;
            const rad = num(c[11]) || 0;
            let quad = null;
            if (rad > 0) {
                const q = [num(c[13]), num(c[14]), num(c[15]), num(c[16])].map(v => (v != null && v > 0) ? v : 0);
                if (String(c[12] || '').toUpperCase() === 'AAA' && q[0] > 0) quad = [q[0], q[0], q[0], q[0]]; // vòng tròn đầy đủ
                else if (q.some(v => v > 0)) quad = q; // [NE, SE, SW, NW] nm
            }
            out.push({
                basin: c[0], cy: c[1], init, tech: c[4], tau, lat, lon,
                vmax: (num(c[8]) > 0) ? num(c[8]) : null,
                mslp: (num(c[9]) > 100) ? num(c[9]) : null,
                ty: c[10] || '', rad, quad, name: (c[27] || '').trim()
            });
        }
        return out;
    }

    // dòng -> các nhóm (chu kỳ chạy x mô hình). BEST gộp theo thời điểm thật, không có tau.
    function groupAtcf(rows) {
        const groups = new Map();
        for (const r of rows) {
            const isBest = r.tech === 'BEST';
            const key = isBest ? 'BEST' : r.init + '|' + r.tech;
            let g = groups.get(key);
            if (!g) {
                g = { key, tech: r.tech, init: isBest ? null : r.init, basin: r.basin, cy: r.cy, name: '', byTime: new Map() };
                groups.set(key, g);
            }
            if (r.name) g.name = r.name;
            const timeMs = isBest ? r.init : r.init + r.tau * HOUR;
            let p = g.byTime.get(timeMs);
            if (!p) { p = { timeMs, tau: isBest ? 0 : r.tau, lat: r.lat, lon: r.lon, vmax: null, mslp: null, ty: '', rq: {} }; g.byTime.set(timeMs, p); }
            if (r.vmax != null) p.vmax = r.vmax;
            if (r.mslp != null) p.mslp = r.mslp;
            if (r.ty) p.ty = r.ty;
            if ([34, 50, 64].includes(r.rad) && r.quad) p.rq[r.rad] = r.quad;
        }
        const list = [];
        for (const g of groups.values()) {
            const pts = [...g.byTime.values()].sort((a, b) => a.timeMs - b.timeMs);
            if (pts.length >= 2) list.push({ key: g.key, tech: g.tech, init: g.init, basin: g.basin, cy: g.cy, name: g.name, points: pts });
        }
        return list;
    }

    const ENSEMBLE_RE = /^[A-Z]{1,3}\d{2}$/; // AP01.., EE01.. (member của GEFS/ECMWF ENS)
    const isEnsembleMember = tech => ENSEMBLE_RE.test(tech);

    // ================= 3) CSV / JSON tolerant =================
    function splitCsvLine(line, delim) {
        const out = []; let cur = '', q = false;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
            else if (ch === '"') q = true;
            else if (ch === delim) { out.push(cur); cur = ''; }
            else cur += ch;
        }
        out.push(cur);
        return out.map(s => s.trim());
    }
    function parseCsvRows(text) {
        const lines = String(text).split(/\r?\n/).filter(l => l.trim() && !l.trim().startsWith('#'));
        if (lines.length < 2) return [];
        const delim = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ';' : (lines[0].includes('\t') && !lines[0].includes(',') ? '\t' : ',');
        const head = splitCsvLine(lines[0], delim);
        return lines.slice(1).map(l => { const c = splitCsvLine(l, delim), o = {}; head.forEach((h, i) => { o[h] = c[i]; }); return o; });
    }
    // JSON: mảng dòng phẳng, hoặc {tracks|storms|forecasts:[{name|id, points|track|data:[...]}]}
    function parseJsonRows(text) {
        const j = JSON.parse(text);
        if (Array.isArray(j) && j.every(x => x && typeof x === 'object' && !Array.isArray(x))) {
            if (j.length && ['points', 'track', 'data', 'positions'].some(k => Array.isArray(j[0][k]))) return flattenNested(j);
            return j;
        }
        for (const k of ['tracks', 'storms', 'forecasts', 'features', 'data', 'rows']) if (Array.isArray(j?.[k])) return flattenNested(j[k]);
        return [];
    }
    function flattenNested(arr) {
        const out = [];
        arr.forEach((g, gi) => {
            const pts = g.points || g.track || g.data || g.positions;
            if (Array.isArray(pts)) pts.forEach(p => out.push(Object.assign({ track_id: g.id ?? g.name ?? g.track_id ?? ('track' + gi) }, p)));
            else out.push(g);
        });
        return out;
    }

    // Tự nhận cột theo tên (không phân biệt hoa thường). Trả về { cols, mapping, units }.
    function detectColumns(keys) {
        const norm = k => k.toLowerCase().replace(/[^a-z0-9]+/g, '_');
        const find = (...res) => keys.find(k => res.some(re => re.test(norm(k)))) || null;
        const cols = {
            time: find(/^(valid|forecast|datetime|date_time|timestamp|time|date)(_time|_utc)?$/, /^valid/, /(^|_)time(_utc)?$/),
            init: find(/^(init|initial|initialization|base|analysis|issue|run|cycle)(_time|_date)?$/, /^init/),
            lead: find(/^(lead|tau|fhr|forecast_hour|hours?|lead_time)(_hours?)?$/),
            lat: find(/^lat(itude)?$/, /^lat/),
            lon: find(/^(lon|lng|long)(gitude)?$/, /^lon/),
            wind: find(/(max|maximum).*(wind|sustained)/, /^(vmax|wind|wind_kt|wind_knots|max_wind)/, /wind/),
            pres: find(/(min|minimum|central).*(pres|mslp|slp)/, /^(mslp|pressure|pres|slp)/, /pres|mslp/),
            group: keys.filter(k => /(^|_)(track|storm|cyclone|sid|member|ensemble|model|ens|atcf)(_id|_name|_number)?$/.test(norm(k)) || /^(track_id|storm_id|cyclone_id|ensemble_member)$/.test(norm(k)))
        };
        const wn = cols.wind ? norm(cols.wind) : '';
        const windScale = /(^|_)(ms|mps|m_s)(_|$)/.test(wn) ? KT_PER_MS : /(kmh|km_h)/.test(wn) ? 1 / 1.852 : /mph/.test(wn) ? 1 / 1.15078 : 1;
        return { cols, windScale };
    }
    function toMs(v) {
        if (v == null || v === '') return null;
        const s = String(v).trim();
        if (/^\d{10}$/.test(s) && Number(s) > 1e9) return Number(s) * 1000;            // epoch giây
        if (/^\d{13}$/.test(s)) return Number(s);                                       // epoch ms
        if (/^\d{10}$/.test(s)) return atcfDate(s);                                      // YYYYMMDDHH
        const t = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s.replace(' ', 'T') + 'Z');
        return Number.isFinite(t) ? t : null;
    }

    // rows (CSV/JSON) -> cùng dạng nhóm như groupAtcf
    function groupGeneric(rows) {
        if (!rows.length) return { groups: [], error: 'File không có dòng dữ liệu.' };
        const keys = Object.keys(rows[0]);
        const { cols, windScale } = detectColumns(keys);
        if (!cols.lat || !cols.lon || !(cols.time || (cols.init && cols.lead))) {
            return { groups: [], error: 'Không nhận ra cột lat/lon/time. Các cột tìm thấy: ' + keys.join(', ') };
        }
        const groups = new Map();
        for (const r of rows) {
            const lat = num(r[cols.lat]), lon = num(r[cols.lon]);
            if (lat == null || lon == null) continue;
            const initMs = cols.init ? toMs(r[cols.init]) : null;
            let timeMs = cols.time ? toMs(r[cols.time]) : null;
            if (timeMs == null && initMs != null && cols.lead) { const h = num(r[cols.lead]); if (h != null) timeMs = initMs + h * HOUR; }
            if (timeMs == null) continue;
            let w = cols.wind ? num(r[cols.wind]) : null; if (w != null) w *= windScale;
            let p = cols.pres ? num(r[cols.pres]) : null; if (p != null && p > 50000) p /= 100; // Pa -> hPa
            const label = cols.group.map(k => r[k]).filter(v => v != null && v !== '').join(' ') || 'track';
            const key = label + '|' + (initMs ?? '');
            let g = groups.get(key);
            if (!g) { g = { key, tech: label, init: initMs, name: '', points: [] }; groups.set(key, g); }
            g.points.push({ timeMs, tau: initMs != null ? (timeMs - initMs) / HOUR : 0, lat, lon: wrapLon180(lon), vmax: (w != null && w > 0) ? w : null, mslp: (p != null && p > 100) ? p : null, ty: '', rq: {} });
        }
        const list = [];
        for (const g of groups.values()) {
            g.points.sort((a, b) => a.timeMs - b.timeMs);
            if (g.points.length >= 2) list.push(g);
        }
        return { groups: list, error: list.length ? null : 'Không dựng được track nào từ file (mỗi track cần >= 2 điểm).', mapping: cols };
    }

    // text bất kỳ -> { groups, error, format }
    function parseAnyForecast(text) {
        const t = String(text).replace(/^\uFEFF/, '').trim();
        if (!t) return { groups: [], error: 'File rỗng.' };
        if (looksLikeAtcf(t)) return { groups: groupAtcf(parseAtcf(t)), format: 'ATCF' };
        try {
            if (t[0] === '[' || t[0] === '{') return Object.assign({ format: 'JSON' }, groupGeneric(parseJsonRows(t)));
        } catch (e) { return { groups: [], error: 'JSON lỗi: ' + e.message }; }
        return Object.assign({ format: 'CSV' }, groupGeneric(parseCsvRows(t)));
    }

    // ================= 2) Tracker trên lưới MSLP =================
    // grid: { lats:[...tăng dần], lons:[...tăng dần, có thể vượt 180 để không gãy qua đường đổi ngày],
    //         nT, pres: (t, iLat, iLon) -> hPa | null, wind: (t, iLat, iLon) -> kt | null }
    // Trả về mảng { t, lat, lon, mslp, wind } — mỗi bước t là 1 node.
    function trackOnGrid(grid, start, opts) {
        const o = Object.assign({ searchDeg: 3, firstSearchDeg: 4, windRadDeg: 2.5, minDeficit: 1.5, distPenalty: 1.5 }, opts || {});
        const { lats, lons } = grid, nLa = lats.length, nLo = lons.length;
        const P = (t, i, j) => { if (i < 0 || j < 0 || i >= nLa || j >= nLo) return null; const v = grid.pres(t, i, j); return Number.isFinite(v) ? v : null; };
        const degDist = (la1, lo1, la2, lo2) => Math.hypot(la1 - la2, (lo1 - lo2) * Math.cos((la1 + la2) * Math.PI / 360));
        const step = (lats[nLa - 1] - lats[0]) / Math.max(1, nLa - 1);
        const out = []; let pos = { lat: start.lat, lon: start.lon }, vel = { lat: 0, lon: 0 }, fails = 0;

        for (let t = 0; t < grid.nT; t++) {
            const pred = { lat: pos.lat + vel.lat, lon: pos.lon + vel.lon };
            const R = out.length ? o.searchDeg : o.firstSearchDeg;
            let best = null;
            for (let i = 0; i < nLa; i++) {
                if (Math.abs(lats[i] - pred.lat) > R) continue;
                for (let j = 0; j < nLo; j++) {
                    const d = degDist(lats[i], lons[j], pred.lat, pred.lon);
                    if (d > R) continue;
                    const p = P(t, i, j); if (p == null) continue;
                    // cực tiểu cục bộ (<= 8 ô lân cận)
                    let isMin = true;
                    for (let di = -1; di <= 1 && isMin; di++) for (let dj = -1; dj <= 1; dj++) {
                        if (!di && !dj) continue;
                        const q = P(t, i + di, j + dj); if (q != null && q < p) { isMin = false; break; }
                    }
                    if (!isMin) continue;
                    const score = p + o.distPenalty * d;
                    if (!best || score < best.score) best = { i, j, p, score };
                }
            }
            if (!best) { if (++fails >= 2) break; pos = pred; continue; }
            // tinh chỉnh tâm: trọng số theo độ sâu so với ô lân cận cao nhất trong 3x3
            let pmax = -Infinity;
            for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const q = P(t, best.i + di, best.j + dj); if (q != null && q > pmax) pmax = q; }
            let sw = 0, sla = 0, slo = 0;
            for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
                const q = P(t, best.i + di, best.j + dj); if (q == null) continue;
                const w = (pmax - q) + 1e-6; sw += w; sla += w * lats[best.i + di]; slo += w * lons[best.j + dj];
            }
            const cLat = sla / sw, cLon = slo / sw;
            // độ sâu so với vành môi trường 4-6 độ quanh tâm
            // (ô tìm nhỏ nên vành 4-6° thiếu ô -> dùng mọi ô cách tâm >= 2°). Bước đầu cũng phải qua kiểm tra,
            // để vị trí không có bão không bị bám vào cực tiểu nhiễu.
            let rs = 0, rn = 0, as = 0, an = 0;
            for (let i = 0; i < nLa; i++) for (let j = 0; j < nLo; j++) {
                const d = degDist(lats[i], lons[j], cLat, cLon);
                const q = d >= 2 ? P(t, i, j) : null; if (q == null) continue;
                as += q; an++;
                if (d >= 4 && d <= 6) { rs += q; rn++; }
            }
            const envMean = rn >= 4 ? rs / rn : (an ? as / an : null);
            const deficit = envMean == null ? 0 : envMean - best.p;
            if (deficit < o.minDeficit) { if (++fails >= 2) break; pos = pred; continue; }
            // gió max trong bán kính
            let wmax = null;
            for (let i = 0; i < nLa; i++) for (let j = 0; j < nLo; j++) {
                if (degDist(lats[i], lons[j], cLat, cLon) > o.windRadDeg) continue;
                const w = grid.wind ? grid.wind(t, i, j) : null; if (Number.isFinite(w) && (wmax == null || w > wmax)) wmax = w;
            }
            fails = 0;
            out.push({ t, lat: cLat, lon: cLon, mslp: best.p, wind: wmax });
            vel = out.length > 1 ? { lat: cLat - pos.lat, lon: cLon - pos.lon } : { lat: 0, lon: 0 };
            pos = { lat: cLat, lon: cLon };
        }
        void step;
        return out;
    }

    // ---------- dựng điểm track của app từ điểm chuẩn hoá ----------
    function fillScalar(pts, key) {
        const n = pts.length; let any = pts.some(p => Number.isFinite(p[key])); if (!any) return;
        for (let i = 0; i < n; i++) {
            if (Number.isFinite(pts[i][key])) continue;
            let a = i - 1, b = i + 1;
            while (a >= 0 && !Number.isFinite(pts[a][key])) a--;
            while (b < n && !Number.isFinite(pts[b][key])) b++;
            pts[i][key] = (a >= 0 && (b >= n || i - a <= b - i)) ? pts[a][key] : pts[b][key];
        }
    }

    // geo: { geoToWorld(lat,lon)->{x,y}|null, nmToPx(nm,lat) } — truyền vào để test được ngoài app
    function buildAppPoints(group, geo) {
        const pts = [];
        for (const s of group.points) {
            const w = geo.geoToWorld(s.lat, s.lon); if (!w) continue;
            const rq = {}, rqSrc = {};
            for (const kt of [34, 50, 64]) {
                const q = s.rq && s.rq[kt]; if (!q || !(s.vmax >= kt)) continue;
                rq[kt] = q.map(nm => geo.nmToPx(nm, s.lat)); rqSrc[kt] = q.map(nm => nm > 0 ? 'IBTRACS' : undefined);
            }
            pts.push({
                x: w.x, y: w.y, lat: s.lat, lon: s.lon, timeMs: s.timeMs,
                windKt: s.vmax != null ? s.vmax : undefined, windSource: s.vmax != null ? 'FORECAST' : undefined,
                pressureMb: s.mslp != null ? s.mslp : undefined, pressureSource: s.mslp != null ? 'FORECAST' : undefined,
                rq: Object.keys(rq).length ? rq : undefined, rqSrc: Object.keys(rq).length ? rqSrc : undefined,
                nature: s.ty || '', forecastTau: s.tau, _ty: s.ty
            });
        }
        fillScalar(pts, 'windKt'); fillScalar(pts, 'pressureMb');
        pts.forEach(p => { p.intensity = intensityFrom(p.windKt, p._ty); delete p._ty; });
        return pts;
    }

    const Core = { intensityFrom, parseAtcf, groupAtcf, parseAnyForecast, looksLikeAtcf, trackOnGrid, buildAppPoints, isEnsembleMember, wrapLon180, KT_PER_MS };
    root.ForecastCore = Core;
    if (typeof module !== 'undefined' && module.exports) module.exports = Core;
    if (typeof document === 'undefined') return;

    // ======================================================================
    //                                UI
    // ======================================================================
    const TXT = {
        vi: {
            btn: 'Forecast', btnTitle: 'Nhập dự báo mô hình (GFS, ECMWF, ATCF, AI...)', title: 'Nhập dự báo mô hình',
            tabAtcf: 'ATCF a-deck', tabGrid: 'Lưới GFS/ECMWF', tabFile: 'File CSV/JSON (AI)',
            src: 'Nguồn', list: 'Quét lại', url: 'URL file .dat / .dat.gz', load: 'Tải', open: 'Mở file trên máy…', filter: 'Lọc theo mã bão (vd al09, wp12)…',
            cycle: 'Chu kỳ chạy', ens: 'Hiện ensemble member (AP01…)', all: 'Chọn hết', none: 'Bỏ chọn', main: 'Chỉ mô hình chính',
            model: 'Mô hình', lat: 'Vĩ độ tâm', lon: 'Kinh độ tâm', half: 'Nửa cạnh ô tìm (°)', stepDeg: 'Bước lưới (°)', days: 'Số ngày', run: 'Chạy tracker', gridNote: 'Nhập vị trí tâm bão hiện tại. Tracker tự bám cực tiểu MSLP. Lưới thô nên áp suất/gió bị yếu hơn thực tế — dùng làm hướng đi, không phải cường độ.',
            fileNote: 'Chọn file CSV/JSON (vd tải từ Weather Lab) hoặc ATCF. App tự nhận cột lat/lon/time/wind/pressure.',
            candidates: 'Track tìm được', importSel: n => `Nhập ${n} track`, none0: 'Chưa có track nào.',
            pts: n => `${n} điểm`, noWind: 'không có gió', importedN: n => `Đã nhập ${n} track vào Storm Log.`,
            fetching: 'Đang tải…', parsed: (n, f) => `Đọc được ${n} track (${f}).`, fail: m => `Lỗi: ${m}`, pickFile: 'Chọn file trong danh sách rồi bấm Tải.', filesFound: n => `${n} file.`, wait: 'Chờ nền bản đồ tải xong.'
        },
        en: {
            btn: 'Forecast', btnTitle: 'Import model forecasts (GFS, ECMWF, ATCF, AI...)', title: 'Import model forecasts',
            tabAtcf: 'ATCF a-deck', tabGrid: 'GFS/ECMWF grid', tabFile: 'CSV/JSON file (AI)',
            src: 'Source', list: 'Rescan', url: '.dat / .dat.gz file URL', load: 'Load', open: 'Open local file…', filter: 'Filter by storm id (e.g. al09, wp12)…',
            cycle: 'Model cycle', ens: 'Show ensemble members (AP01…)', all: 'Select all', none: 'Clear', main: 'Main models only',
            model: 'Model', lat: 'Center lat', lon: 'Center lon', half: 'Search box half-size (°)', stepDeg: 'Grid step (°)', days: 'Days', run: 'Run tracker', gridNote: 'Enter the storm\'s current center. The tracker follows the MSLP minimum. The coarse grid underestimates pressure/wind — use it for the path, not intensity.',
            fileNote: 'Pick a CSV/JSON file (e.g. from Weather Lab) or ATCF. lat/lon/time/wind/pressure columns are auto-detected.',
            candidates: 'Tracks found', importSel: n => `Import ${n} track(s)`, none0: 'No tracks yet.',
            pts: n => `${n} pts`, noWind: 'no wind', importedN: n => `Imported ${n} track(s) into the Storm Log.`,
            fetching: 'Loading…', parsed: (n, f) => `Read ${n} track(s) (${f}).`, fail: m => `Error: ${m}`, pickFile: 'Pick a file from the list, then press Load.', filesFound: n => `${n} file(s).`, wait: 'Wait for the background map to load.'
        }
    };
    Object.assign(TXT.vi, {
        tabAtcf: 'A · Bão đang có', tabGrid: 'B · Dò từ lưới', tabFile: 'C · Từ file',
        intro: 'Nhập dự báo của mô hình thành track trong Storm Log: (1) chọn cách A/B/C, (2) tick track ở dưới, (3) bấm Nhập.',
        hintAtcf: 'Danh sách bão và vùng thấp (invest) đang được theo dõi, lấy từ NHC (Đại Tây Dương/Đông TBD) hoặc UCAR (mọi vùng, gồm Tây TBD). Tick hệ thống muốn nhập rồi bấm Nhập. Nếu danh sách trống, bấm "Quét lại".',
        hintGrid: 'Dùng khi chưa có file ATCF (vùng thấp mới): app tải lưới khí áp Open-Meteo rồi tự bám tâm thấp. Có giới hạn lượt gọi miễn phí nên mặc định để lưới thưa.',
        hintFile: 'Dùng khi bạn đã có file CSV/JSON (vd Weather Lab) hoặc file ATCF tải sẵn. App tự nhận cột lat/lon/time/wind/pressure.',
        useActive: 'Lấy vị trí cuối của track đang chọn', noActive: 'Chưa có track đang chọn trong app.', gotActive: 'Đã điền vị trí cuối của track đang chọn.',
        advanced: 'Nâng cao', stepLight: '1.0° (nhẹ, khuyên dùng)', stepHeavy: '0.5° (nặng, dễ bị 429)',
        cost: (n, c, m, k) => `Ước tính: ${n} điểm lưới ≈ ${c} lượt gọi, ${k} lần tải, khoảng ${m} phút (giới hạn miễn phí 600/phút · 5000/giờ · 10000/ngày).`,
        costBig: (c, m) => `Lần chạy này khoảng ${c} lượt gọi (~${m} phút) và ăn nhiều hạn mức miễn phí. Vẫn chạy?`,
        rateWait: s => `Giãn tốc độ để không bị 429, chờ ${s}s…`,
        rate429: s => `Open-Meteo báo giới hạn theo phút (429). Chờ ${s}s rồi tự thử lại…`,
        rateHour: 'Hết hạn mức Open-Meteo theo GIỜ. Đợi khoảng 1 tiếng rồi chạy lại (phần đã tải được giữ lại, không tốn lại).',
        rateDay: 'Hết hạn mức Open-Meteo theo NGÀY. Thử lại vào ngày mai, hoặc giảm lưới (nửa cạnh nhỏ hơn, bước 1.0°).',
        rateGiveUp: 'Vẫn bị giới hạn (429) sau nhiều lần thử. Đợi vài phút rồi bấm chạy lại — phần đã tải được giữ lại.',
        cachedN: n => `${n} đợt lấy từ bộ nhớ (không tốn quota)`,
        pickBtn: '🎯 Bấm vào bản đồ chọn vùng thấp', pickHint: 'Cách nhanh nhất: bấm nút trên, rồi bấm thẳng vào vùng thấp / bão trên bản đồ. App tự tải dự báo (mô hình + số ngày ở tab B) và nhập thành track mới.',
        pickBanner: 'Bấm vào vùng thấp trên bản đồ để tải dự báo (kéo chuột để di chuyển bản đồ · Esc để huỷ)',
        pickRun: (la, lo) => `Đang tải dự báo cho ${la}°, ${lo}°… (có thể mất vài chục giây)`,
        pickDone: n => `Đã tải dự báo và thêm ${n} track vào Storm Log.`, pickFail: m => `Không tải được dự báo: ${m}`, pickNoBg: 'Chờ nền bản đồ tải xong rồi thử lại.',
        actTab: 'A · Bão / vùng thấp đang có', scan: 'Quét lại', actNone: 'Chưa thấy bão/vùng thấp nào gần đây. Thử đổi nguồn (NHC / UCAR) rồi quét lại.',
        actScanning: (a, b) => `Đang đọc thông tin ${a}/${b} hệ thống…`, actFound: n => `Có ${n} hệ thống đang hoạt động (mới cập nhật gần đây).`,
        actMode: 'Nhập gì', modeMain: 'Mô hình chính (chu kỳ mới nhất)', modeBest: 'Chỉ track thực tế (BEST)', modeAll: 'Tất cả mô hình (chu kỳ mới nhất)',
        actImport: n => `Nhập ${n} hệ thống đã chọn`, actDetail: 'Chọn mô hình…', invest: 'Vùng thấp', updated: 'cập nhật', noNew: 'Hệ thống này không có track nào để nhập.'
    });
    Object.assign(TXT.en, {
        tabAtcf: 'A · Active storms', tabGrid: 'B · Grid tracker', tabFile: 'C · From file',
        intro: 'Import a model forecast as a track in the Storm Log: (1) pick A/B/C, (2) tick tracks below, (3) press Import.',
        hintAtcf: 'Use when the storm already has an ATCF id (a-deck). NHC = Atlantic/E. Pacific; UCAR = all basins incl. W. Pacific. Click a storm file, pick the model cycle, tick models.',
        hintGrid: 'Use when there is no ATCF file yet (new low): the app downloads Open-Meteo pressure grids and follows the low. The free API is rate-limited, so the default grid is coarse.',
        hintFile: 'Use when you already have a CSV/JSON (e.g. Weather Lab) or a downloaded ATCF file. lat/lon/time/wind/pressure columns are auto-detected.',
        useActive: 'Use last position of the selected track', noActive: 'No track selected in the app.', gotActive: 'Filled in the last position of the selected track.',
        advanced: 'Advanced', stepLight: '1.0° (light, recommended)', stepHeavy: '0.5° (heavy, easily hits 429)',
        cost: (n, c, m, k) => `Estimate: ${n} grid points ≈ ${c} API units, ${k} requests, about ${m} min (free limit 600/min · 5000/h · 10000/day).`,
        costBig: (c, m) => `This run costs about ${c} API units (~${m} min) and uses a lot of the free quota. Run anyway?`,
        rateWait: s => `Pacing requests to avoid 429, waiting ${s}s…`,
        rate429: s => `Open-Meteo minutely limit (429). Waiting ${s}s, then retrying…`,
        rateHour: 'Open-Meteo HOURLY quota used up. Wait ~1 hour and run again (chunks already downloaded are kept).',
        rateDay: 'Open-Meteo DAILY quota used up. Try again tomorrow, or use a smaller grid (smaller half-size, 1.0° step).',
        rateGiveUp: 'Still rate-limited (429) after several retries. Wait a few minutes and run again; downloaded chunks are kept.',
        cachedN: n => `${n} chunk(s) came from memory (no quota used)`,
        pickBtn: '🎯 Click the map to pick a low', pickHint: 'Fastest way: press the button, then click a low / storm on the map. The app downloads the forecast (model + days from tab B) and imports it as a new track.',
        pickBanner: 'Click a low on the map to download its forecast (drag to pan · Esc to cancel)',
        pickRun: (la, lo) => `Downloading forecast for ${la}°, ${lo}°… (may take a while)`,
        pickDone: n => `Forecast downloaded; ${n} track(s) added to the Storm Log.`, pickFail: m => `Could not download forecast: ${m}`, pickNoBg: 'Wait for the background map to load, then try again.',
        actTab: 'A · Active storms / lows', scan: 'Rescan', actNone: 'No recent storms/lows found. Try another source (NHC / UCAR) and rescan.',
        actScanning: (a, b) => `Reading system info ${a}/${b}…`, actFound: n => `${n} active system(s) (recently updated).`,
        actMode: 'Import', modeMain: 'Main models (latest cycle)', modeBest: 'Observed track only (BEST)', modeAll: 'All models (latest cycle)',
        actImport: n => `Import ${n} selected system(s)`, actDetail: 'Pick models…', invest: 'Invest', updated: 'updated', noNew: 'This system has no track to import.'
    });
    const lang = () => (typeof appState !== 'undefined' && appState.currentLang === 'vi') ? 'vi' : 'en';
    const T = () => TXT[lang()];
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const PRESETS = [
        { id: 'nhc', label: 'NHC aid_public (Atlantic / E. Pacific)', url: 'https://ftp.nhc.noaa.gov/atcf/aid_public/' },
        { id: 'ucar', label: 'UCAR RAL a-decks (all basins, incl. W. Pacific)', url: 'https://hurricanes.ral.ucar.edu/repository/data/adecks_open/' },
        { id: 'custom', label: 'Custom URL…', url: '' }
    ];
    const OPENMETEO_MODELS = [
        ['gfs_global', 'GFS'], ['ecmwf_ifs025', 'ECMWF IFS 0.25°'], ['ecmwf_aifs025_single', 'ECMWF AIFS (AI)'],
        ['icon_global', 'DWD ICON'], ['gem_global', 'CMC GEM'], ['jma_gsm', 'JMA GSM']
    ];
    const MAIN_TECH = new Set(['OFCL', 'JTWC', 'GFSO', 'AVNO', 'AVNI', 'GFSI', 'EMX', 'EMXI', 'ECMF', 'EGRR', 'UKX', 'UKXI', 'UKM', 'CMC', 'CMCI', 'HWRF', 'HWFI', 'HMON', 'HMNI', 'NVGM', 'NVGI', 'TVCN', 'TVCX', 'CTCX', 'GDMI', 'FNV3', 'FNV3P2', 'AEMN', 'EEMN', 'JGSM', 'JGSI', 'COAMPS', 'COTI']);

    const state = { cands: [], checked: new Set(), tab: 'atcf', atcfGroups: [], files: [], busy: false };

    function status(msg, err) { const e = document.getElementById('fcStatus'); if (e) { e.textContent = msg; e.classList.toggle('error', !!err); } }
    // Web: Open-Meteo có CORS nên gọi thẳng; NHC/UCAR không có CORS nên đi qua Cloudflare Worker của app
    // (AppConfig.NCICS_PROXY_URL), rồi tới các CORS proxy công cộng.
    async function fetchText(url) {
        const proxy = (window.AppConfig && AppConfig.NCICS_PROXY_URL || '').trim().replace(/\/+$/, '');
        const direct = /^https:\/\/api\.open-meteo\.com\//.test(url);
        const cands = direct ? [url] : [
            proxy && `${proxy}/?url=${encodeURIComponent(url)}`,
            `https://corsproxy.io/?url=${encodeURIComponent(url)}`,
            `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
            url
        ].filter(Boolean);
        let lastErr = null;
        for (const c of cands) {
            const ctl = new AbortController();
            const timer = setTimeout(() => ctl.abort(), direct ? 45000 : 20000);
            try {
                const resp = await fetch(c, { cache: 'no-store', signal: ctl.signal });
                const text = await resp.text();
                if (!resp.ok) {
                    let reason = '';
                    try { const j = JSON.parse(text); reason = j.reason || j.error_description || ''; } catch (_) { /* body không phải JSON */ }
                    const e = new Error(reason || ('HTTP ' + resp.status));
                    e.status = resp.status; e.retryAfter = Number(resp.headers.get('Retry-After')) || 0; e.reason = reason;
                    throw e;
                }
                return text;
            } catch (e) {
                lastErr = e;
                if (direct) throw e;
            } finally { clearTimeout(timer); }
        }
        throw lastErr || new Error('No fetch route');
    }
    function geoHelpers() {
        return {
            geoToWorld: (la, lo) => geoToWorld(la, lo),
            nmToPx: (nm, lat) => (!nm || nm <= 0 || typeof isBgLoaded === 'undefined' || !isBgLoaded || !bgImage.width) ? 0 : nm / 60 * (bgImage.height / 180)
        };
    }
    const fmtInit = ms => ms == null ? 'BEST' : new Date(ms).toISOString().slice(0, 13).replace('T', ' ') + 'Z';

    // ---- danh sách ứng viên (dùng chung 3 tab) ----
    function setCandidates(groups, opts) {
        const o = opts || {};
        state.cands = groups.map((g, i) => ({ id: 'c' + i, group: g, label: o.label ? o.label(g) : `${g.tech}`, sub: g.init != null ? fmtInit(g.init) : 'best track' }));
        state.checked = new Set(state.cands.filter(c => o.preselect ? o.preselect(c.group) : true).map(c => c.id));
        renderCands();
    }
    function maxWind(g) { const v = g.points.map(p => p.vmax).filter(Number.isFinite); return v.length ? Math.max(...v) : null; }
    function renderCands() {
        const tx = T(), box = document.getElementById('fcCands'); if (!box) return;
        box.innerHTML = state.cands.length ? state.cands.map(c => {
            const w = maxWind(c.group);
            return `<label class="fc-row"><input type="checkbox" data-id="${c.id}" ${state.checked.has(c.id) ? 'checked' : ''}><b>${esc(c.label)}</b><span>${esc(c.sub)} • ${esc(tx.pts(c.group.points.length))} • ${w != null ? Math.round(w) + ' kt' : esc(tx.noWind)}</span></label>`;
        }).join('') : `<div class="ibtracs-empty">${esc(tx.none0)}</div>`;
        box.querySelectorAll('input[type=checkbox]').forEach(cb => cb.onchange = () => { cb.checked ? state.checked.add(cb.dataset.id) : state.checked.delete(cb.dataset.id); updateImportBtn(); });
        updateImportBtn();
    }
    function updateImportBtn() { const b = document.getElementById('fcImport'); if (b) { b.textContent = T().importSel(state.checked.size); b.disabled = !state.checked.size; } }

    // ---- tab ATCF ----
    function showCycle() {
        const sel = document.getElementById('fcCycle'), showEns = document.getElementById('fcEns').checked;
        const init = sel.value === 'BEST' ? null : Number(sel.value);
        const gs = state.atcfGroups.filter(g => (g.init == null ? sel.value === 'BEST' : g.init === init) && (showEns || !isEnsembleMember(g.tech)));
        gs.sort((a, b) => a.tech.localeCompare(b.tech));
        setCandidates(gs, { label: g => `${g.tech}${g.name ? ' · ' + g.name : ''}`, preselect: g => MAIN_TECH.has(g.tech) });
    }
    function loadAtcfText(text, srcLabel) {
        const res = parseAnyForecast(text);
        if (res.error || !res.groups.length) throw new Error(res.error || 'Không có track nào.');
        state.atcfGroups = res.groups;
        const inits = [...new Set(res.groups.map(g => g.init == null ? 'BEST' : String(g.init)))].sort((a, b) => (a === 'BEST') - (b === 'BEST') || Number(b) - Number(a));
        const sel = document.getElementById('fcCycle');
        sel.innerHTML = inits.map(v => `<option value="${v}">${v === 'BEST' ? 'BEST (best track)' : fmtInit(Number(v))}</option>`).join('');
        const cr = document.getElementById('fcCycleRow'); if (cr) cr.style.display = '';
        showCycle();
        status(T().parsed(res.groups.length, res.format + (srcLabel ? ' • ' + srcLabel : '')));
    }
    async function listFiles() {
        const base = document.getElementById('fcBase').value.trim(); if (!base || state.listing) return;
        state.listing = true; status(T().fetching);
        try {
            const html = await fetchText(base);
            const re = /href="([^"]*?a[a-z]{2}\d{6}\.dat(?:\.gz)?)"/gi, seen = new Set(); let m; const files = [];
            while ((m = re.exec(html))) {
                const u = new URL(m[1], base).href;
                if (!seen.has(u)) {
                    seen.add(u);
                    const tail = html.slice(re.lastIndex, re.lastIndex + 250), dm = /(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(tail) || /(\d{1,2}-[A-Za-z]{3}-\d{4})\s+(\d{2}:\d{2})/.exec(tail);
                    const mod = dm ? Date.parse(dm[1] + ' ' + dm[2] + ' UTC') : NaN;
                    files.push({ url: u, name: u.split('/').pop(), mod: Number.isFinite(mod) ? mod : null });
                }
            }
            state.files = files.sort((a, b) => b.name.localeCompare(a.name));
            renderFiles(); status(T().filesFound(files.length));
            scanActive();
        } catch (e) { status(T().fail(e.message), true); }
        finally { state.listing = false; }
    }
    function renderFiles() {
        const q = document.getElementById('fcFilter').value.trim().toLowerCase();
        const list = document.getElementById('fcFiles');
        list.innerHTML = state.files.filter(f => !q || f.name.toLowerCase().includes(q)).slice(0, 300)
            .map(f => `<button type="button" class="fc-file" data-url="${esc(f.url)}">${esc(f.name)}</button>`).join('');
        list.querySelectorAll('.fc-file').forEach(b => b.onclick = () => { document.getElementById('fcUrl').value = b.dataset.url; loadUrl(); });
    }
    async function loadUrl() {
        const url = document.getElementById('fcUrl').value.trim(); if (!url) { status(T().pickFile); return; }
        status(T().fetching);
        try { loadAtcfText(await fetchText(url), url.split('/').pop()); } catch (e) { status(T().fail(e.message), true); }
    }

    // ---- danh sách bão / vùng thấp đang hoạt động (tab A) ----
    const ACT = { items: [], sel: new Set(), cache: new Map(), token: 0 };
    function fileYear(n) { const m = /(\d{4})\.dat/.exec(n); return m ? +m[1] : null; }
    function sysTitle(it) {
        const t = T(), cy = Number(it.cy), inv = cy >= 90 && cy <= 99;
        const id = (it.basin || '') + (it.cy || '');
        return inv && !it.name ? `${t.invest} ${id}` : `${id}${it.name ? ' · ' + it.name : ''}`;
    }
    function summarize(file, text) {
        const res = parseAnyForecast(text); if (res.error || !res.groups.length) return null;
        const gs = res.groups, fc = gs.filter(g => g.init != null), best = gs.find(g => g.tech === 'BEST');
        const latestInit = fc.length ? Math.max(...fc.map(g => g.init)) : null;
        const any = gs[0];
        const name = (gs.find(g => g.name) || {}).name || '';
        const ref = best ? best.points[best.points.length - 1] : (fc.find(g => g.init === latestInit) || any).points[0];
        const upd = Math.max(latestInit || 0, best ? best.points[best.points.length - 1].timeMs : 0, file.mod || 0);
        return { file, groups: gs, latestInit, basin: any.basin, cy: any.cy, name, lat: ref.lat, lon: ref.lon, wind: ref.vmax, mslp: ref.mslp, upd, text };
    }
    async function scanActive() {
        if (!document.getElementById('fcActive') || ACT.scanning) return;
        const now = Date.now(), yr = new Date(now).getUTCFullYear(), mo = new Date(now).getUTCMonth();
        let files = state.files.filter(f => { const y = fileYear(f.name); return y === yr || (mo < 2 && y === yr - 1); });
        const dated = files.filter(f => f.mod != null);
        if (dated.length) files = dated.filter(f => now - f.mod < 5 * 86400000).sort((a, b) => b.mod - a.mod);
        files = files.slice(0, 30);
        ACT.scanning = true; const tok = ++ACT.token; ACT.items = []; ACT.sel.clear();
        try {
            let done = 0, idx = 0;
            const worker = async () => {
                while (idx < files.length && tok === ACT.token) {
                    const f = files[idx++];
                    try {
                        let text = ACT.cache.get(f.url);
                        if (!text) { text = await fetchText(f.url); ACT.cache.set(f.url, text); }
                        const it = summarize(f, text); if (it) ACT.items.push(it);
                    } catch (e) { /* bỏ qua file lỗi */ }
                    status(T().actScanning(++done, files.length));
                }
            };
            await Promise.all([worker(), worker(), worker(), worker()]);
            if (tok !== ACT.token) return;
            ACT.items.sort((a, b) => b.upd - a.upd);
            renderActive();
            status(ACT.items.length ? T().actFound(ACT.items.length) : T().actNone);
        } finally { ACT.scanning = false; }
    }
    function renderActive() {
        const t = T(), box = document.getElementById('fcActive'); if (!box) return;
        const fmtLL = (la, lo) => `${Math.abs(la).toFixed(1)}${la >= 0 ? 'N' : 'S'} ${Math.abs(lo).toFixed(1)}${lo >= 0 ? 'E' : 'W'}`;
        box.innerHTML = ACT.items.length ? ACT.items.map((it, i) => `<label class="fc-row"><input type="checkbox" data-i="${i}" ${ACT.sel.has(i) ? 'checked' : ''}><b>${esc(sysTitle(it))}</b><span>${esc(fmtLL(it.lat, it.lon))}${it.wind != null ? ' • ' + Math.round(it.wind) + ' kt' : ''}${it.mslp != null ? ' • ' + Math.round(it.mslp) + ' hPa' : ''} • ${esc(t.updated)} ${esc(fmtInit(it.upd))}</span><button type="button" class="fc-mini" data-d="${i}">${esc(t.actDetail)}</button></label>`).join('') : `<div class="ibtracs-empty">${esc(t.actNone)}</div>`;
        box.querySelectorAll('input[type=checkbox]').forEach(cb => cb.onchange = () => { const i = +cb.dataset.i; cb.checked ? ACT.sel.add(i) : ACT.sel.delete(i); updateActBtn(); });
        box.querySelectorAll('button[data-d]').forEach(b => b.onclick = e => { e.preventDefault(); e.stopPropagation(); const it = ACT.items[+b.dataset.d]; try { loadAtcfText(it.text, it.file.name); } catch (er) { status(T().fail(er.message), true); } });
        updateActBtn();
    }
    function updateActBtn() { const b = document.getElementById('fcActImport'); if (b) { b.textContent = T().actImport(ACT.sel.size); b.disabled = !ACT.sel.size; } }
    function importActive() {
        if (typeof isBgLoaded !== 'undefined' && !isBgLoaded) { status(T().wait, true); return; }
        const mode = document.getElementById('fcActMode').value, picked = [];
        for (const i of ACT.sel) {
            const it = ACT.items[i]; if (!it) continue;
            let gs;
            if (mode === 'best') gs = it.groups.filter(g => g.tech === 'BEST');
            else {
                gs = it.groups.filter(g => g.init != null && g.init === it.latestInit && !isEnsembleMember(g.tech));
                if (mode === 'main') { const mn = gs.filter(g => MAIN_TECH.has(g.tech)); if (mn.length) gs = mn; }
                if (!gs.length) gs = it.groups.filter(g => g.tech === 'BEST');
            }
            picked.push(...gs.map(g => Object.assign({}, g, { name: g.name || it.name })));
        }
        if (!picked.length) { status(T().noNew, true); return; }
        setCandidates(picked, {});
        importChecked();
    }

    // ---- tab Lưới (Open-Meteo) ----
    // Giữ dưới 600 lượt/phút của bản miễn phí: tự giãn nhịp, nhớ kết quả đã tải, gặp 429 thì chờ rồi thử lại (hết giờ/ngày thì dừng, không spam).
    const OM = { budget: 350, win: [], cache: new Map(), TTL: 30 * 60 * 1000 };
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const omUnits = (nLoc, days) => Math.ceil(nLoc * Math.max(1, days / 7));
    async function omThrottle(cost, onMsg) {
        for (;;) {
            const now = Date.now(); OM.win = OM.win.filter(e => now - e.t < 60000);
            const used = OM.win.reduce((a, e) => a + e.c, 0);
            if (!OM.win.length || used + cost <= OM.budget) { OM.win.push({ t: now, c: cost }); return; }
            onMsg(Math.ceil((60000 - (now - OM.win[0].t)) / 1000) + 1);
            await sleep(1000);
        }
    }
    async function omFetch(url, cost, onMsg) {
        const hit = OM.cache.get(url);
        if (hit && Date.now() - hit.t < OM.TTL) return { text: hit.text, cached: true };
        for (let tries = 0; ; tries++) {
            await omThrottle(cost, sec => onMsg(T().rateWait(sec)));
            try {
                const text = await fetchText(url);
                OM.cache.set(url, { t: Date.now(), text });
                if (OM.cache.size > 60) OM.cache.delete(OM.cache.keys().next().value);
                return { text, cached: false };
            } catch (e) {
                const msg = String(e.reason || e.message || '');
                const is429 = e.status === 429 || /limit exceeded|too many/i.test(msg);
                if (!is429) { if (tries >= 2) throw e; await sleep(1500 * (tries + 1)); continue; }
                if (/hourly/i.test(msg)) throw new Error(T().rateHour);
                if (/daily/i.test(msg)) throw new Error(T().rateDay);
                if (tries >= 3) throw new Error(T().rateGiveUp);
                const wait = Math.max(e.retryAfter || 0, 62);
                for (let sec = wait; sec > 0; sec--) { onMsg(T().rate429(sec)); await sleep(1000); }
                OM.win = [];
            }
        }
    }
    function gridPlan() {
        const g = id => Number(document.getElementById(id).value);
        const half = g('fcHalf'), stepDeg = g('fcStep'), days = g('fcDays'), lat0 = g('fcLat');
        if (![half, stepDeg, days, lat0].every(Number.isFinite) || stepDeg <= 0) return null;
        const nLa = Math.floor((Math.min(60, lat0 + half) - Math.max(-60, lat0 - half)) / stepDeg + 1e-9) + 1, nLo = Math.floor(2 * half / stepDeg + 1e-9) + 1;
        const total = nLa * nLo, chunks = Math.ceil(total / 100), cost = omUnits(total, days);
        return { total, chunks, cost, mins: Math.max(1, Math.ceil(cost / OM.budget)) };
    }
    function updateCost() { const e = document.getElementById('fcCost'), pl = gridPlan(); if (e) e.textContent = pl ? T().cost(pl.total, pl.cost, pl.mins, pl.chunks) : ''; }
    function useActiveTrack() {
        const tr = appState.tracksList && appState.tracksList[appState.activeTrackIndex];
        const pts = tr ? (tr.pastPoints || []).concat(tr.futurePoints || []) : [];
        const last = pts[pts.length - 1];
        if (!last || !Number.isFinite(last.lat) || !Number.isFinite(last.lon)) { status(T().noActive, true); return; }
        document.getElementById('fcLat').value = (+last.lat).toFixed(1); document.getElementById('fcLon').value = (+last.lon).toFixed(1);
        updateCost(); status(T().gotActive);
    }
    async function runGridTracker(opts) {
        opts = (opts && typeof opts === 'object' && !(opts instanceof Event)) ? opts : {};
        const g = id => Number(document.getElementById(id).value);
        if (Number.isFinite(opts.lat) && Number.isFinite(opts.lon)) {
            document.getElementById('fcLat').value = opts.lat.toFixed(1); document.getElementById('fcLon').value = opts.lon.toFixed(1);
        }
        const lat0 = g('fcLat'), lon0 = g('fcLon'), half = g('fcHalf'), stepDeg = g('fcStep'), days = g('fcDays');
        const model = document.getElementById('fcModel').value;
        if (![lat0, lon0, half, stepDeg, days].every(Number.isFinite)) { status(T().fail('thông số không hợp lệ'), true); return false; }
        const lats = [], lons = [];
        for (let la = Math.max(-60, lat0 - half); la <= Math.min(60, lat0 + half) + 1e-9; la += stepDeg) lats.push(+la.toFixed(4));
        for (let lo = lon0 - half; lo <= lon0 + half + 1e-9; lo += stepDeg) lons.push(+lo.toFixed(4)); // không wrap: liền mạch qua 180
        const nLa = lats.length, nLo = lons.length, total = nLa * nLo;
        const coords = []; lats.forEach((la, i) => lons.forEach((lo, j) => coords.push({ i, j, la, lo: wrapLon180(lo) })));
        const CHUNK = 100, nChunks = Math.ceil(total / CHUNK);
        const runCost = omUnits(total, days), chunkCost = omUnits(CHUNK, days); let nCached = 0;
        if (state.busy) return false;
        if (runCost > 1500 && !(await window.AppDialog.confirm({ title: 'Forecast', message: T().costBig(runCost, Math.max(1, Math.ceil(runCost / OM.budget))) }))) return;
        state.busy = true; { const rb = document.getElementById('fcRun'); if (rb) rb.disabled = true; }
        const series = new Array(total); let times = null;
        try {
            for (let c = 0; c < nChunks; c++) {
                status(`${T().fetching} ${c + 1}/${nChunks} (${total} điểm lưới)`);
                const part = coords.slice(c * CHUNK, (c + 1) * CHUNK);
                const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + part.map(p => p.la).join(',') + '&longitude=' + part.map(p => p.lo.toFixed(2)).join(',') +
                    `&hourly=pressure_msl,wind_speed_10m&models=${model}&forecast_days=${Math.min(16, Math.max(1, days))}&timezone=GMT&timeformat=unixtime&wind_speed_unit=kn`;
                const fr = await omFetch(url, Math.min(chunkCost, omUnits(part.length, days)), m => status(m)); const txt = fr.text; if (fr.cached) nCached++;
                const j = JSON.parse(txt); const arr = Array.isArray(j) ? j : [j];
                arr.forEach((loc, k) => {
                    if (loc.error) throw new Error(loc.reason || 'Open-Meteo lỗi');
                    if (!times) times = loc.hourly.time;
                    series[c * CHUNK + k] = { p: loc.hourly.pressure_msl, w: loc.hourly.wind_speed_10m };
                });
            }
            // 6 giờ một node, bắt đầu từ mốc 6h gần nhất không vượt quá hiện tại
            const nowMs = Date.now(), six = 6 * HOUR, t0ms = Math.floor(nowMs / six) * six;
            const idx = []; times.forEach((s, k) => { if (s * 1000 >= t0ms && ((s * 1000 - t0ms) % six === 0)) idx.push(k); });
            const at = (arr, t) => arr ? arr[idx[t]] : null;
            const grid = { lats, lons, nT: idx.length, pres: (t, i, j) => at(series[i * nLo + j]?.p, t), wind: (t, i, j) => at(series[i * nLo + j]?.w, t) };
            const trk = trackOnGrid(grid, { lat: lat0, lon: lon0 });
            if (trk.length < 2) throw new Error('Tracker không bám được bão (thử đổi vị trí tâm hoặc tăng nửa cạnh ô tìm).');
            const label = (OPENMETEO_MODELS.find(m => m[0] === model) || [0, model])[1];
            const grp = {
                key: 'grid-' + model, tech: label, init: t0ms, name: '', source: 'Open-Meteo grid tracker',
                points: trk.map(s => ({ timeMs: idx.length ? t0ms + s.t * six : 0, tau: s.t * 6, lat: s.lat, lon: wrapLon180(s.lon), vmax: s.wind > 0 ? s.wind : null, mslp: s.mslp, ty: '', rq: {} }))
            };
            setCandidates([grp], { label: g2 => g2.tech + ' (tracker)' });
            status(T().parsed(1, 'Open-Meteo') + (nCached ? ' · ' + T().cachedN(nCached) : ''));
            return true;
        } catch (e) { console.error(e); status(T().fail(e.message || e), true); if (opts.throwErr) throw e; return false; }
        finally { state.busy = false; const rb = document.getElementById('fcRun'); if (rb) rb.disabled = false; }
    }

    // ---- bấm vào bản đồ chọn vùng thấp -> tự tải dự báo -> tự nhập thành track ----
    const pick = { on: false, down: null };
    function pickBanner(msg, kind) {
        let b = document.getElementById('fcPickBanner');
        if (!msg) { if (b) b.remove(); return; }
        if (!b) { b = document.createElement('div'); b.id = 'fcPickBanner'; document.body.appendChild(b); }
        b.textContent = msg; b.className = kind || '';
    }
    function notify(msg) { if (typeof showNotification === 'function') showNotification(msg); else pickBanner(msg); }
    function startPick() {
        if (state.busy) return;
        if (typeof isBgLoaded !== 'undefined' && !isBgLoaded) { status(T().pickNoBg, true); return; }
        pick.on = true; pick.down = null;
        document.getElementById('forecastModal').style.display = 'none';
        if (typeof canvas !== 'undefined') canvas.style.cursor = 'crosshair';
        pickBanner(T().pickBanner);
    }
    function stopPick() {
        pick.on = false; pick.down = null;
        if (typeof canvas !== 'undefined') canvas.style.cursor = '';
        const b = document.getElementById('fcPickBanner'); if (b && b.className !== 'busy' && b.className !== 'err') b.remove();
    }
    async function pickAt(sx, sy) {
        const w = toWorldCoords(sx, sy), geo = worldToGeo(w.x, w.y);
        const lat = Math.max(-55, Math.min(55, geo.lat)), lon = wrapLon180(geo.lon);
        stopPick();
        pickBanner(T().pickRun(lat.toFixed(1), lon.toFixed(1)), 'busy');
        let ok = false;
        try { ok = await runGridTracker({ lat, lon }); } catch (e) { ok = false; }
        if (ok && state.cands.length) {
            state.checked = new Set(state.cands.map(c => c.id));
            const before = appState.tracksList.length; importChecked();
            const n = appState.tracksList.length - before;
            pickBanner(null);
            if (n > 0) { notify(T().pickDone(n)); return; }
        }
        // lỗi: mở lại cửa sổ Forecast để thấy thông báo lỗi chi tiết
        const st = document.getElementById('fcStatus'), msg = st ? st.textContent : '';
        pickBanner(null);
        const m = document.getElementById('forecastModal'); if (m) m.style.display = 'flex';
        status(msg || T().pickFail('?'), true);
    }
    function installPickHandlers() {
        if (typeof canvas === 'undefined' || !canvas) return;
        canvas.addEventListener('mousedown', e => { if (pick.on && e.button === 0) pick.down = { x: e.offsetX, y: e.offsetY }; }, true);
        canvas.addEventListener('mouseup', e => {
            if (!pick.on || e.button !== 0 || !pick.down) return;
            const moved = Math.hypot(e.offsetX - pick.down.x, e.offsetY - pick.down.y) > 4;
            pick.down = null;
            if (moved) return; // kéo bản đồ: để editor xử lý như bình thường
            e.stopImmediatePropagation(); e.preventDefault();
            try { isPanning = false; hasMoved = false; if (appState.draggedPoint) appState.draggedPoint = null; } catch (_) { /* biến của editor */ }
            pickAt(e.offsetX, e.offsetY);
        }, true);
        canvas.addEventListener('contextmenu', e => { if (pick.on) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
        document.addEventListener('keydown', e => { if (pick.on && e.key === 'Escape') { stopPick(); pickBanner(null); const m = document.getElementById('forecastModal'); if (m) m.style.display = 'flex'; } });
    }

    // ---- tab File ----
    function onLocalFile(file) {
        const rd = new FileReader();
        rd.onload = () => {
            try {
                let text = rd.result;
                if (typeof text === 'string' && text.charCodeAt(0) === 0x1f) throw new Error('File .gz: hãy giải nén trước, hoặc dùng tab ATCF với URL.');
                loadAtcfText(text, file.name);
            } catch (e) { status(T().fail(e.message), true); }
        };
        rd.readAsText(file);
    }

    // ---- nhập vào Storm Log ----
    function importChecked() {
        if (typeof isBgLoaded !== 'undefined' && !isBgLoaded) { status(T().wait, true); return; }
        const geo = geoHelpers(); let n = 0;
        saveState();
        for (const c of state.cands) {
            if (!state.checked.has(c.id)) continue;
            const g = c.group, points = buildAppPoints(g, geo); if (points.length < 2) continue;
            const stormName = g.name || (g.basin ? g.basin + (g.cy || '') : 'FORECAST');
            const nm = `${stormName} ${g.tech}`.trim();
            const vmax = Math.max(0, ...points.map(p => p.windKt || 0));
            const pres = points.map(p => p.pressureMb).filter(v => Number.isFinite(v) && v > 0);
            appState.tracksList.push({
                name: typeof normalizeStormName === 'function' ? normalizeStormName(nm) : nm.toUpperCase(),
                pastPoints: points, futurePoints: [], startTime: new Date(points[0].timeMs).toISOString(), isFinished: true,
                source: g.source || 'ATCF forecast', forecastTech: g.tech, forecastInitMs: g.init,
                stormMeta: { vmaxKt: vmax || null, pminMb: pres.length ? Math.min(...pres) : null, category: null, nature: null, basin: g.basin || null, source: 'Forecast / ' + g.tech }
            });
            n++;
        }
        if (n) {
            appState.activeTrackIndex = appState.tracksList.length - 1;
            appState.activeNodeRef = null; appState.hoverNodeRef = null; appState.draggedPoint = null;
            saveState();
            if (typeof updateStormNamesAndNumbers === 'function') updateStormNamesAndNumbers();
            if (typeof requestRedraw === 'function') requestRedraw();
        }
        status(T().importedN(n));
    }

    // ---- UI ----
    function setTab(tab) {
        state.tab = tab;
        document.querySelectorAll('#forecastModal .fc-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
        document.querySelectorAll('#forecastModal .fc-pane').forEach(p => p.style.display = p.dataset.tab === tab ? 'block' : 'none');
    }
    function ensureUI() {
        if (document.getElementById('forecastModal')) return;
        const tx = T();
        const hud = document.querySelector('.hud-actions');
        if (hud && !document.getElementById('btnForecast')) {
            const b = document.createElement('button'); b.id = 'btnForecast'; b.className = 'btn-info hud-action-btn';
            b.title = tx.btnTitle; b.textContent = tx.btn;
            b.onclick = () => { document.getElementById('forecastModal').style.display = 'flex'; if (state.tab === 'atcf' && !state.files.length && !state.listing) listFiles(); };
            hud.appendChild(b);
        }
        const m = document.createElement('div'); m.id = 'forecastModal'; m.className = 'modal';
        m.innerHTML = `<div class="modal-content ibtracs-modal-content">
          <button class="close-btn" id="fcClose">&times;</button>
          <h3 id="fcTitle">${esc(tx.title)}</h3>
          <div class="fc-intro">${esc(tx.intro)}</div>
          <div class="fc-tabs"><button class="fc-tab active" data-tab="atcf">${esc(tx.actTab)}</button><button class="fc-tab" data-tab="grid">${esc(tx.tabGrid)}</button><button class="fc-tab" data-tab="file">${esc(tx.tabFile)}</button></div>

          <div class="fc-pane" data-tab="atcf">
            <div class="fc-hint">${esc(tx.hintAtcf)}</div>
            <div class="ibtracs-search-row"><select id="fcPreset">${PRESETS.map(p => `<option value="${p.id}">${esc(p.label)}</option>`).join('')}</select><button id="fcList" class="btn-primary">${esc(tx.list)}</button></div>
            <div class="ibtracs-search-row" id="fcBaseRow" style="display:none"><input id="fcBase" value="${esc(PRESETS[0].url)}"></div>
            <div id="fcActive" class="ibtracs-storm-list"></div>
            <div class="fc-cycle-row"><label>${esc(tx.actMode)} <select id="fcActMode"><option value="main">${esc(tx.modeMain)}</option><option value="best">${esc(tx.modeBest)}</option><option value="all">${esc(tx.modeAll)}</option></select></label>
              <button id="fcActImport" class="btn-primary" disabled>${esc(tx.actImport(0))}</button></div>
            <details class="fc-adv"><summary>${esc(tx.filter)} / ${esc(tx.url)}</summary>
            <div class="ibtracs-search-row"><input id="fcFilter" placeholder="${esc(tx.filter)}"></div>
            <div id="fcFiles" class="fc-files"></div>
              <div class="ibtracs-search-row"><input id="fcUrl" placeholder="${esc(tx.url)}"><button id="fcLoad" class="btn-primary">${esc(tx.load)}</button></div>
            </details>
            <div class="fc-cycle-row" id="fcCycleRow" style="display:none"><label>${esc(tx.cycle)} <select id="fcCycle"></select></label>
              <label class="fc-inline"><input type="checkbox" id="fcEns">${esc(tx.ens)}</label>
              <button id="fcAll" class="fc-mini">${esc(tx.all)}</button><button id="fcNone" class="fc-mini">${esc(tx.none)}</button><button id="fcMain" class="fc-mini">${esc(tx.main)}</button></div>
          </div>

          <div class="fc-pane" data-tab="grid" style="display:none">
            <div class="fc-hint">${esc(tx.hintGrid)}</div>
            <div class="fc-hint">${esc(tx.pickHint)}</div>
            <button id="fcPick" class="btn-primary" style="width:100%;margin-bottom:6px">${esc(tx.pickBtn)}</button>
            <div class="ibtracs-controls">
              <div class="setting-group"><label>${esc(tx.model)}</label><select id="fcModel">${OPENMETEO_MODELS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div>
              <div class="setting-group"><label>${esc(tx.days)}</label><input id="fcDays" type="number" min="1" max="16" value="5"></div>
              <div class="setting-group"><label>${esc(tx.lat)}</label><input id="fcLat" type="number" step="0.1" value="15"></div>
              <div class="setting-group"><label>${esc(tx.lon)}</label><input id="fcLon" type="number" step="0.1" value="135"></div>
            </div>
            <button id="fcUseActive" class="fc-mini">${esc(tx.useActive)}</button>
            <details class="fc-adv"><summary>${esc(tx.advanced)}</summary>
              <div class="ibtracs-controls">
                <div class="setting-group"><label>${esc(tx.half)}</label><input id="fcHalf" type="number" min="5" max="30" value="10"></div>
                <div class="setting-group"><label>${esc(tx.stepDeg)}</label><select id="fcStep"><option value="1">${esc(tx.stepLight)}</option><option value="0.5">${esc(tx.stepHeavy)}</option></select></div>
              </div>
            </details>
            <div class="fc-hint" id="fcCost"></div>
            <div class="ibtracs-footer" style="justify-content:flex-start"><button id="fcRun" class="btn-primary">${esc(tx.run)}</button></div>
          </div>

          <div class="fc-pane" data-tab="file" style="display:none">
            <div class="fc-hint">${esc(tx.hintFile)}</div>
            <label class="btn-primary fc-filebtn">${esc(tx.open)}<input id="fcFile" type="file" accept=".csv,.json,.dat,.txt,.atcf" hidden></label>
          </div>

          <div id="fcStatus" class="ibtracs-status"></div>
          <div class="fc-cand-title" id="fcCandTitle">${esc(tx.candidates)}</div>
          <div id="fcCands" class="ibtracs-storm-list"></div>
          <div class="ibtracs-footer"><button id="fcImport" class="btn-primary" disabled>${esc(tx.importSel(0))}</button></div>
        </div>`;
        document.body.appendChild(m);
        const $ = id => document.getElementById(id);
        $('fcClose').onclick = () => { m.style.display = 'none'; };
        let down = false; m.addEventListener('mousedown', e => { down = e.target === m; }); m.onclick = e => { if (e.target === m && down) m.style.display = 'none'; down = false; };
        m.querySelectorAll('.fc-tab').forEach(b => b.onclick = () => setTab(b.dataset.tab));
        $('fcPreset').onchange = () => {
            const p = PRESETS.find(x => x.id === $('fcPreset').value);
            $('fcBaseRow').style.display = p && !p.url ? 'flex' : 'none';
            if (p && p.url) { $('fcBase').value = p.url; state.files = []; listFiles(); }
        };
        $('fcList').onclick = listFiles; $('fcActImport').onclick = importActive; $('fcFilter').oninput = renderFiles; $('fcLoad').onclick = loadUrl;
        $('fcCycle').onchange = showCycle; $('fcEns').onchange = showCycle;
        $('fcAll').onclick = () => { state.checked = new Set(state.cands.map(c => c.id)); renderCands(); };
        $('fcNone').onclick = () => { state.checked.clear(); renderCands(); };
        $('fcMain').onclick = () => { state.checked = new Set(state.cands.filter(c => MAIN_TECH.has(c.group.tech)).map(c => c.id)); renderCands(); };
        $('fcRun').onclick = () => runGridTracker(); $('fcPick').onclick = startPick; $('fcImport').onclick = importChecked; $('fcUseActive').onclick = useActiveTrack;
        ['fcLat', 'fcLon', 'fcHalf', 'fcStep', 'fcDays'].forEach(id => { $(id).oninput = updateCost; $(id).onchange = updateCost; });
        $('fcFile').onchange = e => { const f = e.target.files[0]; if (f) { setTab('file'); onLocalFile(f); } e.target.value = ''; };
        updateCost(); renderCands(); renderActive();
    }

    root.refreshForecastLanguage = function () {
        const old = document.getElementById('forecastModal'), wasOpen = old && old.style.display === 'flex', tab = state.tab;
        if (old) old.remove();
        const b = document.getElementById('btnForecast'); if (b) { b.title = T().btnTitle; b.textContent = T().btn; }
        ensureUI(); setTab(tab);
        const m = document.getElementById('forecastModal'); if (m && wasOpen) m.style.display = 'flex';
    };

    const style = document.createElement('style');
    style.textContent = '.fc-tabs{display:flex;gap:4px;margin:6px 0 8px}.fc-tab{flex:1;padding:5px 6px;font-size:11px;background:var(--input-bg);border:1px solid var(--input-border);border-radius:5px;color:var(--text-color);cursor:pointer}.fc-tab.active{border-color:var(--modal-title);color:var(--modal-title);font-weight:700}.fc-files{max-height:120px;overflow:auto;display:flex;flex-wrap:wrap;gap:3px;margin-bottom:6px}.fc-file{font-size:10px;padding:2px 6px;background:var(--input-bg);border:1px solid var(--input-border);border-radius:4px;color:var(--text-color);cursor:pointer}.fc-cycle-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:11px}.fc-inline{display:flex;align-items:center;gap:4px}.fc-inline input{width:auto;margin:0}.fc-mini{font-size:10px;padding:2px 7px;background:var(--input-bg);border:1px solid var(--input-border);border-radius:4px;color:var(--text-color);cursor:pointer}.fc-cand-title{font-size:11px;font-weight:700;margin:8px 0 4px}.fc-row{display:flex;align-items:center;gap:8px;padding:4px 6px;background:var(--input-bg);border:1px solid var(--input-border);border-radius:5px;font-size:11px;cursor:pointer}.fc-row input{width:auto;margin:0}.fc-row span{margin-left:auto;opacity:.7;font-size:10px}.fc-filebtn{display:inline-block;cursor:pointer;padding:6px 12px}';
    style.textContent += '.fc-intro{font-size:12px;opacity:.85;margin:2px 0 6px}.fc-hint{font-size:11.5px;line-height:1.45;opacity:.8;margin:4px 0 8px;padding:6px 8px;border-left:3px solid var(--modal-title);background:var(--input-bg);border-radius:4px}.fc-adv{margin:6px 0;font-size:11.5px}.fc-adv summary{cursor:pointer;opacity:.85;margin-bottom:4px}';
    style.textContent += '#fcPickBanner{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:100000;padding:8px 16px;border-radius:8px;background:rgba(20,30,50,.92);color:#fff;font-size:13px;border:1px solid #4da3ff;box-shadow:0 4px 18px rgba(0,0,0,.4);pointer-events:none}#fcPickBanner.busy{border-color:#ffd54d}';
    document.head.appendChild(style);
    ensureUI();
    installPickHandlers();
})(typeof window !== 'undefined' ? window : globalThis);
