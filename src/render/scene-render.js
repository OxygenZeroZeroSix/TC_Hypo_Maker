

        const editSceneGeomCache = new WeakMap();

        const INTENSITY_KEY_FINGERPRINT_ID = {
            'EX': 1, 'REM': 2, 'LOW': 3, 'TD': 4, 'SD': 5, 'TS': 6, 'SS': 7,
            'CAT1': 8, 'CAT2': 9, 'CAT3': 10, 'CAT4': 11, 'CAT5': 12
        };

        function customKeyFingerprint(key) {
            let h = 0;
            const str = String(key || '');
            for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 100003;
            return str ? 100 + h : 0;
        }

        function redrawScene() {
            updateStormNamesAndNumbers();
            updateSingleTrackButtonState();
            updateSelectedCoordsDisplay();
            updateZoomHud();
            drawSceneBody();
        }

        function drawSceneBody() {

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

            const startIdx = Math.floor(viewL / origW);
            const endIdx = Math.floor(viewR / origW);

            const trackGeomFingerprint = (pts) => {
                let sx = 0, sy = 0, sr = 0, si = 0;
                for (let i = 0; i < pts.length; i++) {
                    const p = pts[i];
                    const w = i + 1;
                    sx += p.x * w;
                    sy += p.y * w;
                    if (p.rq) { let rs = 0; for (const k in p.rq) { const a = p.rq[k]; if (a) rs += (a[0] || 0) + (a[1] || 0) * 1.0001 + (a[2] || 0) * 1.0002 + (a[3] || 0) * 1.0003; } sr += rs * w; }
                    si += (INTENSITY_KEY_FINGERPRINT_ID[p.intensity || 'LOW'] || customKeyFingerprint(p.intensity)) * w;
                }
                return pts.length + ':' + sx.toFixed(2) + ':' + sy.toFixed(2) + ':' + sr.toFixed(2) + ':' + si;
            };

            const trackRenderData = appState.tracksList.map((trk, idx) => {
                if (!isTrackVisible(idx)) return null;

                let pastPts = trk.pastPoints;
                let futPts = trk.futurePoints;
                let displayPts = [];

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
                    const TRACK_CULL_MARGIN = 500;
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
                let realNodesForCone = null;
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

                const conePts = usedSmoothSpline ? subsampleForConeGeometry(displayPts) : displayPts;
                let swaths = getTrackSwathPaths(conePts, origW);
                let conePath = (conePts.length >= 2) ? createConePath(conePts, origW, realNodesForCone) : null;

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

                        if (conePtsForBranch.length >= 2) {
                            extraConePaths.push({ path: createConePath(conePtsForBranch, origW, realNodesForBranch), branch });
                        }
                    }
                }

                editSceneGeomCache.set(trk, { sig, swaths, conePath, extraConePaths, linePastPts, lineForecastPts, lineUnwrapped });

                return { trk, idx, isActive: (idx === appState.activeTrackIndex), swaths, conePath, extraConePaths, linePastPts, lineForecastPts, lineUnwrapped };
            });

            if (isBgLoaded) {
                if (!bgBitmap) {
                    CoastRender.draw(ctx, origW, viewL, viewR, appState.cameraZoom, appState.currentTheme === 'light');
                } else {
                let sourceMap = bgBitmap;

                if (window.__tcExporting) {
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = 'high';
                } else if (appState.cameraZoom < 0.25 && lowResCanvas.width) {
                    sourceMap = lowResCanvas;
                    ctx.imageSmoothingEnabled = false;
                } else if (appState.cameraZoom < 0.75 && midResCanvas.width) {
                    sourceMap = midResCanvas;
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = 'low';
                } else {
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = 'medium';
                }
                const scaleRatio = sourceMap.width / origW;

                for (let i = startIdx - 1; i <= endIdx + 1; i++) {
                    const mapOffsetX = i * origW;
                    const drawL = Math.max(viewL, mapOffsetX);
                    const drawR = Math.min(viewR, mapOffsetX + origW);
                    const drawT = Math.max(viewT, 0);
                    const drawB = Math.min(viewB, origH);

                    if (drawL < drawR && drawT < drawB) {
                        const sx = (drawL - mapOffsetX) * scaleRatio;
                        const sy = drawT * scaleRatio;
                        const sw = (drawR - drawL) * scaleRatio;
                        const sh = (drawB - drawT) * scaleRatio;

                        const dx = drawL;
                        const dy = drawT;
                        const dw = drawR - drawL;
                        const dh = drawB - drawT;

                        if (sw > 0 && sh > 0 && dw > 0 && dh > 0) {
                            ctx.drawImage(sourceMap, sx, sy, sw, sh, dx, dy, dw, dh);
                        }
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
                            drawTrackLines(item.trk, true, 0, item);
                            drawExtraForecastBranches(item.trk, true, 0);
                            if (appState.isShowNodes) drawTrackNodes(item.trk, item.isActive);
                        }
                    });
                }
            }
            ctx.restore();
        }

