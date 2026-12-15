

   // { alpha, mask } nhóm đang gom trong _plLayer (chưa dán vào _plShared)

        const editSceneGeomCache = new WeakMap(); // key: track object -> { sig, swaths, conePath }

        // ID DUY NHẤT cho mỗi intensity KEY, dùng riêng cho fingerprint cache
        // hình học ở redrawScene() bên dưới — KHÔNG được dùng chung với
        // INTENSITY_CONFIG[...].rank, vì rank cố tình gộp TS+SS và TD+SD lại
        // (dùng cho nội suy màu mượt), còn fingerprint thì ngược lại cần phân
        // biệt được TỪNG key khác nhau để cache tự invalidate đúng lúc.
        const INTENSITY_KEY_FINGERPRINT_ID = {
            'EX': 1, 'REM': 2, 'LOW': 3, 'TD': 4, 'SD': 5, 'TS': 6, 'SS': 7,
            'CAT1': 8, 'CAT2': 9, 'CAT3': 10, 'CAT4': 11, 'CAT5': 12
        };

        function redrawScene() {
            updateStormNamesAndNumbers();
            updateSingleTrackButtonState();
            updateSelectedCoordsDisplay();
            updateZoomHud();
            drawSceneBody();
        }

        function drawSceneBody() {

            // Canvas backing store được set to dpr * kích thước CSS (xem resizeCanvas trong editor.js)
            // để nét trên màn hình HiDPI/Retina. setTransform ở đây quy đổi lại toàn bộ khung vẽ về
            // đúng 1 đơn vị = 1 pixel CSS như trước, để mọi phép toán camera/toạ độ bên dưới không đổi.
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            const viewW = canvas.clientWidth || (canvas.width / dpr);
            const viewH = canvas.clientHeight || (canvas.height / dpr);

            ctx.fillStyle = (appState.currentTheme === 'light') ? '#f1f5f9' : '#0b0f19';
            ctx.fillRect(0, 0, viewW, viewH);

            ctx.save();
            ctx.translate(appState.cameraOffset.x, appState.cameraOffset.y);
            ctx.scale(appState.cameraZoom, appState.cameraZoom);

            const isTrackVisible = (idx) => {
                if (!appState.isSingleTrackMode) return true;
                return idx === appState.activeTrackIndex;
            };

            const origW = isBgLoaded ? bgImage.width : 0;
            const origH = isBgLoaded ? bgImage.height : 0;

            const viewL = -appState.cameraOffset.x / appState.cameraZoom;
            const viewT = -appState.cameraOffset.y / appState.cameraZoom;
            const viewR = viewL + (viewW / appState.cameraZoom);
            const viewB = viewT + (viewH / appState.cameraZoom);

            // overlay: vẽ 3 bản (-1,0,+1) để track vắt qua date line vẫn liền mạch trên cầu
            const startIdx = Math.floor(viewL / origW);
            const endIdx = Math.floor(viewR / origW);

            // Building the smoothed spline (100 samples per segment) + forecast
            // cone + wind swath is expensive (trig-heavy tangent-envelope math
            // over hundreds/thousands of points once Curved Spline is on), and it
            // used to be rebuilt from scratch for EVERY track on EVERY animation
            // frame — even tracks nobody is touching, on every hover, pan, or
            // drag of some OTHER track's node. That's what made the forecast cone
            // crawl with Curved Spline enabled. Now each track's result is cached
            // and only rebuilt when that track's own points, or a setting that
            // affects its shape, actually changed since the last frame.
            const trackGeomFingerprint = (pts) => {
                let sx = 0, sy = 0, sr = 0, si = 0;
                for (let i = 0; i < pts.length; i++) {
                    const p = pts[i];
                    const w = i + 1;
                    sx += p.x * w;
                    sy += p.y * w;
                    if (p.rq) { let rs = 0; for (const k in p.rq) { const a = p.rq[k]; if (a) rs += (a[0] || 0) + (a[1] || 0) * 1.0001 + (a[2] || 0) * 1.0002 + (a[3] || 0) * 1.0003; } sr += rs * w; }
                    // Dùng ID riêng cho TỪNG intensity KEY (không phải rank!) — TS/SS
                    // và TD/SD cố tình cùng rank (để nội suy màu mượt coi chúng cùng
                    // bậc), nhưng nếu fingerprint cũng chỉ dựa vào rank thì đổi
                    // TS<->SS hay TD<->SD không đổi fingerprint => cache tưởng hình
                    // học không đổi, giữ nguyên polyline màu cũ cho tới khi có thứ
                    // khác (vd: kéo điểm) làm sx/sy đổi để tự invalidate cache.
                    si += (INTENSITY_KEY_FINGERPRINT_ID[p.intensity || 'LOW'] || 0) * w;
                }
                return pts.length + ':' + sx.toFixed(2) + ':' + sy.toFixed(2) + ':' + sr.toFixed(2) + ':' + si;
            };

            const trackRenderData = appState.tracksList.map((trk, idx) => {
                if (!isTrackVisible(idx)) return null;

                let pastPts = trk.pastPoints;
                let futPts = trk.futurePoints;
                let displayPts = [];

                // PERF: bounding-box cull before fingerprinting. trackGeomFingerprint() (weighted sums + string
                // concat over every past/future point) used to run for every track, every frame, just to build
                // the cache-comparison sig, before any onscreen check. Do a cheap min/max bbox scan first
                // (no string building, no map lookups) and skip straight to `return null` for any track whose
                // extent, across every visible world-copy, is nowhere near the viewport — recomputed fresh each
                // frame (not cached) since it's cheap and a stale cached bbox could wrongly hide a track after
                // an interior point drag that doesn't change point count or endpoints.
                const totalPtsForCull = pastPts.length + futPts.length;
                if (totalPtsForCull > 0) {
                    let bMinX = Infinity, bMaxX = -Infinity, bMinY = Infinity, bMaxY = -Infinity;
                    for (const p of pastPts) {
                        if (p.x < bMinX) bMinX = p.x;
                        if (p.x > bMaxX) bMaxX = p.x;
                        if (p.y < bMinY) bMinY = p.y;
                        if (p.y > bMaxY) bMaxY = p.y;
                    }
                    for (const p of futPts) {
                        if (p.x < bMinX) bMinX = p.x;
                        if (p.x > bMaxX) bMaxX = p.x;
                        if (p.y < bMinY) bMinY = p.y;
                        if (p.y > bMaxY) bMaxY = p.y;
                    }
                    const TRACK_CULL_MARGIN = 500; // covers cone/swath width + line stroke + node radius
                    let trackOnScreen = false;
                    if (origW > 0) {
                        for (let i = startIdx; i <= endIdx; i++) {
                            const offX = i * origW;
                            if (bMinX + offX <= viewR + TRACK_CULL_MARGIN &&
                                bMaxX + offX >= viewL - TRACK_CULL_MARGIN &&
                                bMinY <= viewB + TRACK_CULL_MARGIN &&
                                bMaxY >= viewT - TRACK_CULL_MARGIN) {
                                trackOnScreen = true; break;
                            }
                        }
                    } else {
                        trackOnScreen = bMinX <= viewR + TRACK_CULL_MARGIN && bMaxX >= viewL - TRACK_CULL_MARGIN &&
                            bMinY <= viewB + TRACK_CULL_MARGIN && bMaxY >= viewT - TRACK_CULL_MARGIN;
                    }
                    if (!trackOnScreen) return null;
                }

                const branchesSig = (Array.isArray(trk.futureBranches) ? trk.futureBranches : [])
                    .map(b => trackGeomFingerprint(Array.isArray(b) ? b : [])).join(',');

                // PERF FIX: getPolylineSampleStride()/getConeSampleStride() (canvas-core.js)
                // now depend on cameraZoom, and linePastPts/lineForecastPts/conePath below
                // are built by subsampling THROUGH those strides before being cached — so
                // the cache key must include the current stride, or panning/zooming after
                // an edit would keep serving line/cone geometry subsampled at whatever zoom
                // band happened to be active the last time this track's points changed.
                const sig = trackGeomFingerprint(pastPts) + '|' + trackGeomFingerprint(futPts) + '|' +
                    (appState.isSmoothTrackInEditMode ? 1 : 0) + '|' + appState.windDisplayMode + '|' +
                    (appState.coneWidthMultiplier || 1) + '|' + (appState.coneNodeWidthEnabled ? 1 : 0) + '|' +
                    (appState.coneNodeWidthGrowth || 0) + '|' + origW + '|' + branchesSig + '|' +
                    getPolylineSampleStride() + ':' + getConeSampleStride();

                const cachedGeom = editSceneGeomCache.get(trk);
                if (cachedGeom && cachedGeom.sig === sig) {
                    return {
                        trk, idx, isActive: (idx === appState.activeTrackIndex),
                        swaths: cachedGeom.swaths, conePath: cachedGeom.conePath, extraConePaths: cachedGeom.extraConePaths,
                        linePastPts: cachedGeom.linePastPts, lineForecastPts: cachedGeom.lineForecastPts, lineUnwrapped: cachedGeom.lineUnwrapped
                    };
                }

                let usedSmoothSpline = false;
                let realNodesForCone = null; // node THẬT (không qua spline) — xem createConePath
                let linePastPts = [], lineForecastPts = [], lineUnwrapped = null;
                if (appState.isSmoothTrackInEditMode) {
                    usedSmoothSpline = true;
                    let allPts = [...pastPts, ...futPts];
                    if (allPts.length >= 2) {
                        let unwrapped = [{ ...allPts[0] }];
                        let currOffsetX = 0;

                        for (let i = 1; i < allPts.length; i++) {
                            let prev = unwrapped[i - 1];
                            let curr = allPts[i];
                            let dx = curr.x + currOffsetX - prev.x;
                            if (origW > 0) {
                                if (dx > origW / 2) currOffsetX -= origW;
                                else if (dx < -origW / 2) currOffsetX += origW;
                            }
                            unwrapped.push({ ...curr, x: curr.x + currOffsetX });
                        }
                        realNodesForCone = unwrapped;

                        let smoothPts = getSmoothSplinePoints(unwrapped, TRACK_SPLINE_SAMPLES_PER_SEGMENT);

                        let rewrapped = smoothPts.map(pt => ({
                            ...pt,
                            x: origW > 0 ? ((pt.x % origW) + origW) % origW : pt.x
                        }));

                        if (pastPts.length > 0 && futPts.length > 0) {
                            let startIndex = (pastPts.length - 1) * TRACK_SPLINE_SAMPLES_PER_SEGMENT;
                            displayPts = rewrapped.slice(startIndex);
                        } else if (futPts.length > 0) {
                            displayPts = rewrapped;
                        }

                        // The track LINE (drawTrackLines, track-render.js) needs this exact
                        // same unwrap+spline+rewrap, just split past/forecast instead of
                        // sliced-from-last-past-node like the cone above. It used to redo
                        // the whole getSmoothSplinePoints() call itself from scratch (own
                        // WeakMap cache, same cost, same input) — twice the spline math per
                        // track per invalidation for geometry that's identical here. Split
                        // 'rewrapped' once and hand both halves off via the returned item,
                        // so the line renderer never has to rebuild it.
                        const forecastStartSegment = pastPts.length > 0 ? pastPts.length - 1 : 0;
                        lineForecastPts = [];
                        for (const pt of rewrapped) {
                            if (Number.isFinite(pt.segIndexA) && pt.segIndexA >= forecastStartSegment) lineForecastPts.push(pt);
                            else linePastPts.push(pt);
                        }
                        if (lineForecastPts.length >= 1 && linePastPts.length >= 1) lineForecastPts.unshift(linePastPts[linePastPts.length - 1]);
                        linePastPts = subsampleForPolylineGeometry(linePastPts);
                        lineForecastPts = subsampleForPolylineGeometry(lineForecastPts);
                        lineUnwrapped = unwrapped;
                    } else if (allPts.length === 1 && futPts.length > 0) {
                        displayPts = [...futPts];
                    }
                } else {
                    let activeFut = [...futPts];
                    if (pastPts.length > 0 && futPts.length > 0) {
                        activeFut.unshift(pastPts[pastPts.length - 1]);
                    }
                    displayPts = activeFut;
                }

                // The forecast cone / wind swath is built with a tangent-envelope
                // algorithm that runs its own math PER SAMPLE POINT — that's what
                // was still slow even after halving the spline density, because a
                // curved track can still carry hundreds of samples. The cone's
                // radius and the curve's direction both change gradually along a
                // segment, so the envelope doesn't need one circle per spline
                // sample to look right — a much sparser subsample of the same
                // curve is visually indistinguishable but far cheaper to build.
                // (The line itself still draws from the full-resolution curve
                // elsewhere, so the track line's smoothness is untouched.)
                const conePts = usedSmoothSpline ? subsampleForConeGeometry(displayPts) : displayPts;
                let swaths = getTrackSwathPaths(conePts, origW);
                // realNodesForCone: node thật (không qua spline) để bán kính nón không
                // "tự cộng thêm" khi có điểm dự báo mới — xem createConePath.
                let conePath = (conePts.length >= 2) ? createConePath(conePts, origW, realNodesForCone) : null;

                // Nhánh nón dự báo phụ (shift+click ở điểm đầu nón): mỗi nhánh
                // dùng chung điểm gốc (điểm quá khứ cuối cùng, hoặc điểm dự báo
                // đầu tiên nếu track không có track quá khứ — khớp
                // getConeOriginPoint bên editor.js) và có nón riêng.
                //
                // FIX: nhánh phụ giờ CŨNG chạy qua Curved Spline (buildSmoothedBranchGeometry
                // trong canvas-core.js) khi bật, thay vì luôn vẽ thẳng như trước — và cũng
                // được truyền `realNodes` (node thật) để tránh y hệt lỗi "tự cộng bán kính"
                // của nhánh chính khi có điểm mới.
                let extraConePaths = [];
                const branchOrigin = pastPts.length > 0
                    ? pastPts[pastPts.length - 1]
                    : (futPts.length > 0 ? futPts[0] : null);
                if (Array.isArray(trk.futureBranches) && trk.futureBranches.length > 0 && branchOrigin) {
                    const origin = branchOrigin;
                    for (const branch of trk.futureBranches) {
                        if (!Array.isArray(branch) || branch.length === 0) continue;
                        const rawBranchPts = [origin, ...branch];
                        if (rawBranchPts.length < 2) continue;

                        let conePtsForBranch = rawBranchPts;
                        let realNodesForBranch = rawBranchPts;
                        if (appState.isSmoothTrackInEditMode) {
                            const branchGeom = buildSmoothedBranchGeometry(rawBranchPts, origW);
                            conePtsForBranch = subsampleForConeGeometry(branchGeom.smooth);
                            realNodesForBranch = branchGeom.raw;
                        }

                        // isSelected phụ thuộc appState.activeForecastBranch, thứ có thể
                        // đổi mà KHÔNG kèm thay đổi hình học (branchesSig không đổi) —
                        // nên lưu "branch" (tham chiếu mảng) thay vì bake sẵn true/false,
                        // để mỗi lần fill luôn so sánh lại với lựa chọn hiện tại.
                        if (conePtsForBranch.length >= 2) {
                            extraConePaths.push({ path: createConePath(conePtsForBranch, origW, realNodesForBranch), branch });
                        }
                    }
                }

                editSceneGeomCache.set(trk, { sig, swaths, conePath, extraConePaths, linePastPts, lineForecastPts, lineUnwrapped });

                return { trk, idx, isActive: (idx === appState.activeTrackIndex), swaths, conePath, extraConePaths, linePastPts, lineForecastPts, lineUnwrapped };
            });

            if (isBgLoaded) {
                let sourceMap = bgImage;
                let scaleRatio = 1;

                if (window.__tcExporting) {
                    sourceMap = bgImage;
                    scaleRatio = 1;
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = 'high';
                } else if (appState.cameraZoom < 0.25) {
                    sourceMap = lowResCanvas;
                    scaleRatio = 0.25;
                    ctx.imageSmoothingEnabled = false;
                } else if (appState.cameraZoom < 0.75) {
                    sourceMap = midResCanvas;
                    scaleRatio = 0.50;
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = 'low';
                } else {
                    sourceMap = bgImage;
                    scaleRatio = 1;
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = 'medium';
                }

                for (let i = startIdx - 1; i <= endIdx + 1; i++) {
                    const mapOffsetX = i * origW;
                    const drawL = Math.max(viewL, mapOffsetX);
                    const drawR = Math.min(viewR, mapOffsetX + origW);
                    const drawT = Math.max(viewT, 0);
                    const drawB = Math.min(viewB, origH);

                    if (drawL < drawR && drawT < drawB) {
                        // Cố tình KHÔNG làm tròn toạ độ NGUỒN (sx/sy/sw/sh) nữa: trước đây
                        // Math.floor ở đây quy tròn điểm lấy mẫu trên ảnh nền về từng pixel
                        // nguyên, trong khi drawL/drawT (và do đó dx/dy đích bên dưới) là số
                        // thực di chuyển liên tục theo camera. Khi bão/camera di chuyển chậm,
                        // dx/dy trượt mượt từng chút một nhưng sx/sy chỉ "nhảy" mỗi khi vượt
                        // qua 1 pixel nguyên trên ảnh nguồn -> nền bản đồ trông rung/giật so
                        // với icon và polyline (vốn luôn vẽ bằng toạ độ thực, không bị làm
                        // tròn). Giữ sx/sy/sw/sh ở số thực, đồng bộ hoàn toàn với dx/dy/dw/dh,
                        // để phép lấy mẫu ảnh nguồn trượt liên tục giống hệt phần đích.
                        const sx = (drawL - mapOffsetX) * scaleRatio;
                        const sy = drawT * scaleRatio;
                        const sw = (drawR - drawL) * scaleRatio;
                        const sh = (drawB - drawT) * scaleRatio;

                        // Không làm tròn toạ độ ĐÍCH (dx/dy/dw/dh): camera dịch chuyển liên tục (số thực) khi zoom/pan mượt;
                        // nếu ép về số nguyên world-space ở đây thì nền bản đồ sẽ "nhảy cóc" từng bước so với track/node
                        // (vẽ bằng toạ độ thực), gây giật pixel. Giữ nguyên số thực để khớp chính xác với transform của canvas.
                        const dx = drawL;
                        const dy = drawT;
                        const dw = drawR - drawL;
                        const dh = drawB - drawT;

                        if (sw > 0 && sh > 0 && dw > 0 && dh > 0) {
                            ctx.drawImage(sourceMap, sx, sy, sw, sh, dx, dy, dw, dh);
                        }
                    }
                }

                if (typeof drawGraticule === 'function') drawGraticule(ctx, origW, origH, appState.cameraZoom, { L: viewL, T: viewT, R: viewR, B: viewB });
                drawBasinBoundaries(ctx, origW, origH, startIdx, endIdx, appState.cameraZoom);
                if (typeof drawParBoundary === 'function') drawParBoundary(ctx, origW, origH, startIdx, endIdx, appState.cameraZoom);

                    for (let i = startIdx; i <= endIdx; i++) {
                        ctx.save(); ctx.translate(i * origW, 0);
                        trackRenderData.forEach(item => { if (item && item.swaths) drawPrebuiltSwaths(item.swaths); });
                        ctx.restore();
                    }

                    for (let i = startIdx; i <= endIdx; i++) {
                        ctx.save(); ctx.translate(i * origW, 0);
                        trackRenderData.forEach(item => {
                            if (item && item.conePath) {
                                ctx.save();
                                ctx.fillStyle = `rgba(255, 255, 255, ${item.isActive ? appState.coneActiveOpacity : appState.coneInactiveOpacity})`;
                                ctx.fill(item.conePath);
                                drawConeOutline(item.conePath, item.isActive ? appState.coneActiveOpacity : appState.coneInactiveOpacity);
                                ctx.restore();
                            }
                            if (item && item.extraConePaths) {
                                for (const ec of item.extraConePaths) {
                                    const isSelected = (ec.branch === appState.activeForecastBranch);
                                    const opacity = (item.isActive && isSelected) ? appState.coneActiveOpacity : appState.coneInactiveOpacity;
                                    ctx.save();
                                    ctx.fillStyle = `rgba(255, 255, 255, ${opacity})`;
                                    ctx.fill(ec.path);
                                    drawConeOutline(ec.path, opacity);
                                    ctx.restore();
                                }
                            }
                        });
                        ctx.restore();
                    }

                    for (let i = startIdx; i <= endIdx; i++) {
                        ctx.save(); ctx.translate(i * origW, 0);
                        trackRenderData.forEach(item => {
                            // Line width luôn dùng width "active" (3.5). item.isActive vẫn dùng cho node/cone opacity.
                            if (item) { drawTrackLines(item.trk, true, origW, item); drawExtraForecastBranches(item.trk, true, origW); }
                        });
                        ctx.restore();
                    }

                    if (appState.isShowNodes) {
                        for (let i = startIdx; i <= endIdx; i++) {
                            ctx.save(); ctx.translate(i * origW, 0);
                            trackRenderData.forEach(item => {
                                if (item) drawTrackNodes(item.trk, item.isActive);
                            });
                            ctx.restore();
                        }
                    }

            } else {
                {
                    trackRenderData.forEach(item => {
                        if (item) {
                            if (item.swaths) drawPrebuiltSwaths(item.swaths);
                            if (item.conePath) {
                                ctx.save();
                                ctx.fillStyle = `rgba(255, 255, 255, ${item.isActive ? appState.coneActiveOpacity : appState.coneInactiveOpacity})`;
                                ctx.fill(item.conePath);
                                drawConeOutline(item.conePath, item.isActive ? appState.coneActiveOpacity : appState.coneInactiveOpacity);
                                ctx.restore();
                            }
                            if (item.extraConePaths) {
                                for (const ec of item.extraConePaths) {
                                    const isSelected = (ec.branch === appState.activeForecastBranch);
                                    const opacity = (item.isActive && isSelected) ? appState.coneActiveOpacity : appState.coneInactiveOpacity;
                                    ctx.save();
                                    ctx.fillStyle = `rgba(255, 255, 255, ${opacity})`;
                                    ctx.fill(ec.path);
                                    drawConeOutline(ec.path, opacity);
                                    ctx.restore();
                                }
                            }
                            // Line width luôn "active" (3.5) — xem giải thích ở nhánh có origW phía trên. Node vẫn giữ item.isActive như cũ.
                            drawTrackLines(item.trk, true, 0, item);
                            drawExtraForecastBranches(item.trk, true, 0);
                            if (appState.isShowNodes) drawTrackNodes(item.trk, item.isActive);
                        }
                    });
                }
            }
            ctx.restore();
        }

