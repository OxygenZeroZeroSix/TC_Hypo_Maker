
        // Tính năng "Smooth Color Blend (Track Line)" kiểu CanvasGradient áp cho
        // MỌI đoạn đã bị bỏ (perf + độ phức tạp không đáng). Vẫn còn 1 gradient
        // cục bộ, rẻ hơn nhiều: chỉ tại các đoạn nối THỰC SỰ đổi màu (xem vòng
        // lặp bên dưới) để chuyển màu mượt qua "nửa đoạn" thay vì cắt cứng —
        // không phải gradient toàn tuyến. getBlendedIntensityColor() (canvas-core.js)
        // vẫn được dùng để blend màu mượt.

        // Độ dày polyline (Settings > Track & Polyline > Look): hệ số nhân lên độ dày gốc (2px, hoặc 3.5px khi track đang chọn).
        // Nét đứt cũng nhân cùng hệ số để hình dạng nét đứt giữ nguyên tỉ lệ khi đường dày lên / mỏng đi.
        function getPolyWidthMul() {
            const m = Number(appState.polyWidth);
            return (Number.isFinite(m) && m > 0) ? m : 1;
        }
        function getPolyLineWidth(isActive) {
            return (isActive ? 3.5 : 2) * getPolyWidthMul();
        }
        function getCanvasDashArray(style) {
            const k = getPolyWidthMul();
            if (style === 'short') return [3 * k, 6 * k];
            if (style === 'ex') return [10 * k, 7 * k];
            if (style === 'forecast') return [5 * k, 4 * k];
            return [];
        }

        // Forecast is a visual class, not an intensity class:
        // whenever isDashed=true the stroke MUST be white, regardless of
        // smooth-color mode. This keeps forecast from being recolored by
        // intensity interpolation.
        function drawForecastSegment(pA, pB, isActive, mapW) {
            drawSegmentWrapped(
                pA,
                pB,
                '#FFFFFF',
                getPolyLineWidth(isActive),
                'forecast',
                mapW
            );
        }

        // pastPts/forecastPts/unwrapped for Smooth Track are no longer rebuilt
        // here at all. redrawScene() (scene-render.js) already unwraps +
        // splines + rewraps every visible track once per invalidation to build
        // its forecast cone/swath, and now hands the same split, subsampled
        // geometry to this function via `precomputed` — so a track's spline is
        // computed exactly once per change, not once for the cone and again
        // for the line. See the comment above `lineForecastPts` in
        // scene-render.js for the full story. `precomputed` is only absent
        // for call sites that don't go through redrawScene's per-track cache;
        // those fall back to the old direct-points (non-smooth) path below.
        function drawTrackLines(track, isActive, mapW) {
            const pastPoints = track.pastPoints || [];
            const futurePoints = track.futurePoints || [];

            if (pastPoints.length > 1) {
                for (let i = 0; i < pastPoints.length - 1; i++) {
                    drawSegmentWrapped(
                        pastPoints[i],
                        pastPoints[i + 1],
                        '#FFFFFF',
                        getPolyLineWidth(isActive),
                        false,
                        mapW
                    );
                }
            }

            // The connector is part of the forecast visual: white + dashed.
            if (pastPoints.length > 0 && futurePoints.length > 0) {
                drawForecastSegment(pastPoints[pastPoints.length - 1], futurePoints[0], isActive, mapW);
            }

            if (futurePoints.length > 1) {
                for (let i = 0; i < futurePoints.length - 1; i++) {
                    drawForecastSegment(futurePoints[i], futurePoints[i + 1], isActive, mapW);
                }
            }
        }

        // Nhánh nón dự báo phụ (tạo bằng shift+chuột phải lúc đặt điểm — xem
        // addForecastBranchWithPoint trong editor.js).
        //
        // Gốc nón = điểm quá khứ cuối cùng, hoặc nếu track không có track quá
        // khứ thì dùng điểm dự báo đầu tiên (khớp với getConeOriginPoint bên
        // editor.js) để track chỉ toàn điểm dự báo vẫn tách nhánh vẽ được.
        //
        // FIX: việc "mờ đi để phân biệt nhánh chưa chọn" giờ CHỈ áp dụng cho
        // phần nón/fill (xem extraConePaths + coneInactiveOpacity trong
        // scene-render.js) — line và node của mọi nhánh luôn vẽ rõ, để vẫn
        // dễ nhìn thấy và bấm chọn chính xác các điểm của nhánh chưa chọn.
        //
        // FIX: nhánh phụ trước đây LUÔN vẽ thẳng, bất kể Curved Spline bật hay
        // tắt. Giờ khi bật Curved, nhánh phụ cũng chạy qua spline giống nhánh
        // chính (buildSmoothedBranchGeometry — canvas-core.js).
        //
        // FIX #2: lúc mới thêm Curved cho nhánh phụ, đoạn vẽ line lặp qua từng
        // MẪU nhỏ trên đường cong và gọi drawForecastSegment (= 1 beginPath +
        // 1 stroke RIÊNG) cho mỗi mẫu. ctx.setLineDash() bắt đầu lại từ offset 0
        // ở MỖI lần stroke() — mẫu nào cũng ngắn hơn 1 đoạn nét đứt (5px) nên
        // luôn rơi đúng vào phần "nét", không bao giờ chạm phần "khoảng trống"
        // → nhìn như liền mạch. Nhánh chính không dính lỗi này vì nó dùng
        // drawSmoothPolyline (gom nhiều mẫu liên tiếp vào 1 Path2D rồi stroke()
        // MỘT LẦN — dash chạy liên tục xuyên suốt). Sửa bằng cách áp dụng đúng
        // kiểu gom-path-rồi-stroke-một-lần đó cho nhánh phụ (drawDashedPolyline
        // bên dưới), thay vì stroke từng mẫu một.
        function drawDashedPolyline(pts, isActive, mapW) {
            if (!pts || pts.length < 2) return;
            const width = getPolyLineWidth(isActive);
            ctx.save();
            ctx.lineJoin = 'round';
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = width;
            ctx.setLineDash(getCanvasDashArray('forecast'));

            let path = null;
            let dist = 0;
            let batchStartDist = 0;
            const flush = () => {
                if (path) {
                    // drawLine() (qua drawSegmentWrapped) xoá dash sau mỗi lần vẽ -> cài lại.
                    ctx.strokeStyle = '#FFFFFF';
                    ctx.lineWidth = width;
                    ctx.setLineDash(getCanvasDashArray('forecast'));
                    ctx.lineDashOffset = batchStartDist;
                    ctx.stroke(path);
                    path = null;
                }
            };

            for (let i = 0; i < pts.length - 1; i++) {
                const p1 = pts[i], p2 = pts[i + 1];
                const wraps = mapW && Math.abs(p2.x - p1.x) > mapW / 2;
                const segDx = wraps ? (p2.x < p1.x ? p2.x + mapW - p1.x : p2.x - mapW - p1.x) : (p2.x - p1.x);
                const segStart = dist;
                dist += Math.hypot(segDx, p2.y - p1.y);
                if (wraps) {
                    // Băng qua mép bản đồ: flush đoạn đang gom, vẽ riêng đoạn
                    // cắt-nối này qua đường cũ (vẫn đúng, chỉ dash bị reset tại
                    // đúng chỗ nối mép bản đồ — hiếm gặp, không đáng kể).
                    flush();
                    drawSegmentWrapped(p1, p2, '#FFFFFF', width, true, mapW, segStart);
                    continue;
                }
                if (!path) { path = new Path2D(); batchStartDist = segStart; path.moveTo(p1.x, p1.y); }
                path.lineTo(p2.x, p2.y);
            }
            flush();
            ctx.setLineDash([]);
            ctx.lineDashOffset = 0;
            ctx.restore();
        }

        function drawExtraForecastBranches(track, isActive, mapW) {
            const branches = track.futureBranches;
            if (!Array.isArray(branches) || branches.length === 0) return;
            const pastPoints = track.pastPoints || [];
            const futurePoints = track.futurePoints || [];
            const origin = pastPoints.length > 0
                ? pastPoints[pastPoints.length - 1]
                : (futurePoints.length > 0 ? futurePoints[0] : null);
            if (!origin) return;

            for (const branch of branches) {
                if (!Array.isArray(branch) || branch.length === 0) continue;
                const drawPts = [origin, ...branch];
                drawDashedPolyline(drawPts, isActive, mapW);
            }
        }

        // Hook LOD/culling cho đống node (hiện chưa dùng: trả về null = vẽ đủ mọi node).
        function getEditNodeCullProfile() {
            return null;
        }

        function drawTrackNodes(track, isActiveTrack) {
            const cull = getEditNodeCullProfile();
            if (!cull) {
                for (let p of track.pastPoints) drawNode(p, true, p === appState.draggedPoint, isActiveTrack, p === appState.activeNodeRef, p === appState.hoverNodeRef);
                for (let p of track.futurePoints) drawNode(p, false, p === appState.draggedPoint, isActiveTrack, p === appState.activeNodeRef, p === appState.hoverNodeRef);
                if (Array.isArray(track.futureBranches)) {
                    for (const branch of track.futureBranches) {
                        if (!Array.isArray(branch)) continue;
                        // Node của nhánh chưa chọn KHÔNG bị làm mờ nữa (xem
                        // drawExtraForecastBranches) — chỉ phần nón/fill mờ đi.
                        for (let p of branch) drawNode(p, false, p === appState.draggedPoint, isActiveTrack, p === appState.activeNodeRef, p === appState.hoverNodeRef);
                    }
                }
                return;
            }

            const zoom = appState.cameraZoom || 1;
            const cellWorld = cull.cellPx / zoom;
            const buckets = new Map();

            const addCandidate = (p, isPast) => {
                const isDragged = p === appState.draggedPoint;
                const isActiveNode = p === appState.activeNodeRef;
                const isHovered = p === appState.hoverNodeRef;

                // Screen-space grid key. At low zoom, points closer than ~cellPx
                // occupy the same visual bucket and do not all need to be painted.
                const gx = Math.floor(p.x / cellWorld);
                const gy = Math.floor(p.y / cellWorld);
                const key = gx + ':' + gy;

                let priority = 0;
                if (isActiveTrack) priority += 1;
                if (isPast) priority += 1;
                if (isHovered) priority += 20;
                if (isActiveNode) priority += 40;
                if (isDragged) priority += 100;

                const candidate = { p, isPast, isDragged, isActiveNode, isHovered, priority };
                const prev = buckets.get(key);
                if (!prev || candidate.priority > prev.priority) buckets.set(key, candidate);
            };

            for (const p of track.pastPoints) addCandidate(p, true);
            for (const p of track.futurePoints) addCandidate(p, false);
            if (Array.isArray(track.futureBranches)) {
                for (const branch of track.futureBranches) {
                    if (!Array.isArray(branch)) continue;
                    for (const p of branch) addCandidate(p, false);
                }
            }

            for (const item of buckets.values()) {
                drawNode(item.p, item.isPast, item.isDragged, isActiveTrack, item.isActiveNode, item.isHovered);
            }
        }

        function getNodeWikiStatus(point) {
            if (point && (point.status === 'TROPICAL' || point.status === 'SUBTROPICAL' || point.status === 'EXTRATROPICAL')) {
                return point.status;
            }
            const inten = String((point && point.intensity) || '').toUpperCase();
            if (inten === 'EX' || inten === 'REM' || inten === 'LOW') return 'EXTRATROPICAL';
            if (inten === 'SD' || inten === 'SS') return 'SUBTROPICAL';
            return 'TROPICAL';
        }

        function getNodeWikiIntensity(point) {
            const inten = String((point && point.intensity) || 'TD').toUpperCase();
            if ((inten === 'LOW' || inten === 'REM' || inten === 'EX') && typeof AppConfig !== 'undefined' && AppConfig.windToWikiIntensity) {
                return AppConfig.windToWikiIntensity(point && point.windKt);
            }
            return inten;
        }

        function drawNode(point, isPast, isBeingDragged, isActiveTrack, isActiveNode, isHovered) {
            const config = INTENSITY_CONFIG[getNodeWikiIntensity(point)] || INTENSITY_CONFIG['UNK'] || { color: '#C0C0C0' };
            const status = getNodeWikiStatus(point);
            const nk = (Number(appState.nodeScale) > 0 ? Number(appState.nodeScale) : 1);   // độ to node (Settings)
            let size = (isBeingDragged || isHovered ? 7 : 5) * nk;
            if (!isActiveTrack) size *= 0.8;

            if (isActiveNode && isActiveTrack && !appState.isSingleTrackMode) {
                ctx.save();
                ctx.beginPath();
                ctx.arc(point.x, point.y, size + 5 * nk, 0, Math.PI * 2);
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 2 / appState.cameraZoom;
                ctx.setLineDash([3 / appState.cameraZoom, 3 / appState.cameraZoom]);
                ctx.stroke();
                ctx.restore();
            }

            ctx.fillStyle = config.color;

            // Node tạm (đặt bằng Shift, chưa chốt giờ) → vẽ mờ.
            const dim = point.noTime === true;
            if (dim) { ctx.save(); ctx.globalAlpha *= 0.4; }
            ctx.beginPath();
            if (status === 'SUBTROPICAL') {
                const half = size * Math.SQRT1_2;
                ctx.rect(point.x - half, point.y - half, half * 2, half * 2);
            } else if (status === 'EXTRATROPICAL') {
                const r = size;
                const dx = r * 0.8660254037844386;
                ctx.moveTo(point.x, point.y - r);
                ctx.lineTo(point.x + dx, point.y + r * 0.5);
                ctx.lineTo(point.x - dx, point.y + r * 0.5);
                ctx.closePath();
            } else {
                ctx.arc(point.x, point.y, size, 0, Math.PI * 2);
            }
            ctx.fill();
            if (dim) ctx.restore();
        }

        updateLanguage(appState.currentLang);
        saveState();
        resizeCanvas();

