window.AppI18n = (() => {
    const translations = {
            vi: {
                lblIntensity: "Cấp",
                welcomeTitle: "Chào Mừng",
                welcomeMsg: "Vui lòng chọn ngôn ngữ của bạn:",

                hudTitle: "TCM_Hypo_1.6.0",
                hudShow: "Menu",
                hudHide: "Ẩn",
                lblNewTrack: "Track mới",
                lblSingleTrack: "Track đơn",
                lblUndo: "Hoàn tác",
                lblRedo: "Làm lại",
                lblSaveTrack: "Lưu",
                lblLoadTrack: "Tải",
                lblHelp: "Hướng dẫn",
                lblStormLog: "Nhật ký",
                lblSettings: "Cài đặt",
                lblReset: "Đặt lại",
                btnNewTrackTip: "Track mới (Enter)",
                btnSingleTrackTip: "Bật/Tắt chế độ Track đơn (Phím V)",
                btnUndoTip: "Hoàn tác (Ctrl+Z)",
                btnRedoTip: "Làm lại (Ctrl+Y)",
                btnExportTxtTip: "Lưu Track ra File MTSAVE",
                btnImportTxtTip: "Tải Track từ file (MTSAVE, JMA, JTWC/ATCF, HURDAT2, Wikipedia, .zip) — tự nhận diện",
                btnHelpTip: "Hướng dẫn",
                btnLogTip: "Nhật ký bão",
                btnSettingsTip: "Cài đặt",
                btnResetTip: "Reset tất cả",
                lblStatus: "Trạng thái",
                lblMode: "Chế độ",
                optModeNormal: "Normal (điểm thường)",
                optModeForecast: "Forecast (điểm dự báo)",
                optStatusTropical: "T - Nhiệt đới",
                optStatusSubtropical: "Z - Cận nhiệt",
                optStatusExtratropical: "X - Ngoại nhiệt đới",
                optUNK: "U - Unknown",
                optTD: "D - ATNĐ",
                optTS: "S - Bão nhiệt đới",
                optCat1: "1 - Cat 1",
                optCat2: "2 - Cat 2",
                optCat3: "3 - Cat 3",
                optCat4: "4 - Cat 4",
                optCat5: "5 - Cat 5",
                helpTitle: "Hướng Dẫn Thao Tác Nhanh (PC)",
                helpReadMore: "Đọc hướng dẫn đầy đủ",
                readmeTitle: "Hướng Dẫn Sử Dụng Đầy Đủ",
                readmeClose: "Đóng",
                readmeBody: `
                    <section><h4>1. Bắt đầu</h4><p>Chọn ngôn ngữ ở màn hình chào mừng rồi bấm <b>Bắt Đầu</b>. Thanh công cụ (HUD) gồm: <b>New Track</b>, <b>Single Track</b>, <b>Delete Points</b>, <b>Undo / Redo</b>, <b>Save</b>, <b>PNG</b>, <b>Load</b>, <b>Help</b>, <b>Storm Log</b>, <b>Settings</b>, <b>Reset</b> và <b>Import</b> (nhập dữ liệu bão thật). Phía dưới là các ô <b>Mode</b>, <b>Status</b>, <b>Intensity</b> và nút <b>Modify track point</b>. Nút <b>Menu</b> thu gọn cả thanh để xem bản đồ rộng hơn. Bản đồ nền mặc định là <code>src/map.jpg</code>; có thể đổi sang ảnh khác (phép chiếu equirectangular) trong Settings.</p></section>
                    <section><h4>2. Tạo và chỉnh Track</h4><ul><li><b>Enter</b> hoặc nút <b>Track mới</b>: tạo Track mới và bỏ chọn Track hiện tại.</li><li>Click trái vùng trống: thêm điểm <b>Quá Khứ / Track thường</b> vào Track đang chọn (nếu chưa có Track nào được chọn, một Track mới sẽ tự tạo).</li><li>Click phải vùng trống: thêm điểm <b>Dự Báo</b>, nối vào nhánh dự báo đang chọn.</li><li>Click vào một điểm bất kỳ trên Track để chọn Track đó và chọn luôn nhánh dự báo (nếu điểm nằm trong một nhánh phụ).</li><li>Double-click vùng trống: bỏ chọn Track đang chọn (không tạo điểm mới).</li><li>Kéo điểm bằng chuột trái để chỉnh vị trí (Track thuộc Bắc/Nam bán cầu sẽ bị giữ nguyên bán cầu khi kéo).</li><li><b>Delete</b>: xóa điểm đang chọn (<b>Backspace</b> không xóa điểm, để tránh bấm nhầm).</li><li>Nút <b>Xóa điểm</b> (trong menu, bật/tắt như Track đơn): khi bật, chạm/click vào điểm nào thì xóa đúng điểm đó (không phải điểm đang chọn). Lúc này bấm vùng trống không thêm điểm; kéo vẫn di chuyển bản đồ. Bấm <b>Undo</b> để hoàn tác.</li><li>Nút <b>Sửa điểm</b>: chọn một điểm, đổi <b>Cấp</b> / <b>Trạng thái</b> trong menu rồi bấm nút để áp dụng cho điểm đang chọn (phím tắt chỉ đổi ngay điểm đang di chuột tới, không đổi điểm đang chọn).</li><li><b>Phím V</b>: bật/tắt <b>Track đơn</b> (Single Track) — chỉ hiển thị Track đang chọn, ẩn các Track khác trên bản đồ.</li><li>Kéo chuột trái vùng trống: di chuyển (Pan) bản đồ; lăn chuột hoặc phím <code>+</code> / <code>-</code>: zoom.</li><li><b>Mode</b> (trong HUD): <b>Normal</b> = chạm/click đặt điểm thường; <b>Forecast</b> = chạm/click đặt điểm dự báo (thay cho chuột phải, tiện cho điện thoại).</li></ul></section>
                    <section><h4>3. Nhánh dự báo (Forecast Cone)</h4><p>Một Track có thể có nhiều nhánh dự báo khác nhau (ví dụ so sánh nhiều kịch bản đường đi). Click phải vào vùng trống để nối điểm vào nhánh <b>đang chọn</b> (mặc định là nhánh chính). Giữ <b>Shift + click phải</b> để tách ngay một <b>nhánh dự báo mới</b> bắt đầu từ điểm vừa đặt; nhánh mới lập tức trở thành nhánh đang chọn. Click vào một điểm trong nhánh nào sẽ chuyển nhánh đang chọn sang nhánh đó.</p></section>
                    <section><h4>4. Trạng thái &amp; Cường độ</h4><p>Ô <b>Status</b> (phím tắt <code>T</code> = Nhiệt đới ●, <code>Z</code> = Cận nhiệt ■, <code>X</code> = Ngoại nhiệt đới ▲) và ô <b>Intensity</b> (phím tắt <code>U</code> = Unknown, <code>D</code> = TD, <code>S</code> = TS, <code>1–5</code> = Cat 1–5). Phím tắt chỉ áp dụng cho điểm đang rê chuột tới (hover); không có điểm hover thì không làm gì. Muốn đổi cấp cho điểm đang chọn, chọn cấp trong ô Intensity rồi bấm <b>Modify track point</b>. Các phím này đổi được trong <b>Cài đặt › Phím tắt</b> (chỉ trên máy tính), kể cả gán phím cho các cường độ tùy chỉnh bạn thêm (xem mục bên dưới, vd. Cat 6) — cường độ tùy chỉnh mặc định chưa có phím.</p></section>
                    <section><h4>5. Cường độ tùy chỉnh &amp; Kiểu màu</h4><ul><li><b>Thêm cường độ mới</b>: Settings › tab <b>Track &amp; Polyline</b> › <b>Cường độ tùy chỉnh</b>. Nhập <b>tên</b> (tối đa 24 ký tự), chọn <b>màu</b> (ô chọn màu hoặc bấm vào ô màu nhanh của các cấp hiện có), chọn <b>vị trí đặt sau</b> cấp nào trong danh sách (kể cả đầu danh sách hoặc sau một cường độ tùy chỉnh khác), rồi bấm <b>Thêm cường độ</b>.</li><li><b>Khoảng gió (kt)</b> là tùy chọn. Để trống nghĩa là không ràng buộc. Nếu nhập, khoảng này được dùng khi Node Editor tính lại gió; app không tự chỉnh cho khớp với cấp bên cạnh, bạn tự canh.</li><li>Cường độ mới xuất hiện ở ô Intensity trên HUD, ô Cấp trong Node Editor, chú giải (legend) và cột cấp cao nhất trong Storm Log, đúng theo vị trí bạn chọn. Cường độ đứng trước TD không được tính là xoáy thuận nhiệt đới.</li><li><b>Xóa</b>: bấm × ở dòng cường độ trong danh sách; các điểm đang dùng nó chuyển về cấp liền trước. Có thể Undo.</li><li>Cường độ tùy chỉnh được lưu trong trình duyệt và lưu kèm file <code>.mtsave</code>, nên mở file ở máy khác vẫn đúng tên và màu. Dữ liệu import vẫn quy đổi ra các cấp gốc.</li><li><b>Kiểu màu</b> (Settings › Track &amp; Polyline › Track Editing &amp; Nodes): <b>New</b> là bộ màu mặc định, <b>Old</b> là bộ màu cũ (TD xanh dương, TS xanh lơ, Cat 1–5 từ vàng nhạt đến đỏ). Đổi ngay trên bản đồ và legend; không ảnh hưởng màu cường độ tùy chỉnh.</li></ul></section>
                    <section><h4>6. Vùng gió</h4><p>Giữ chuột phải và kéo từ điểm để chỉnh bán kính gió <b>34 kt</b> của <b>góc phần tư</b> (NE/SE/SW/NW) theo hướng kéo. Giữ <b>Ctrl</b> để chỉnh <b>50 kt</b>, giữ <b>Shift</b> để chỉnh <b>64 kt</b>. Cũng có thể nhập số trực tiếp trong Node Editor.</p></section>
                    <section><h4>7. Nhập dữ liệu bão thật</h4><p>Nút <b>Import</b> trên HUD mở một menu chung cho mọi nguồn; chọn nguồn ngay trong menu:</p><ul><li><b>IBTrACS</b>: tìm bão theo <b>năm</b> và <b>vùng biển (basin)</b>, hoặc gõ tên / SID, rồi nhập đầy đủ best track (vị trí, thời gian, gió, áp suất).</li><li><b>NaTyphoon</b>: best track dạng ATCF theo năm, basin và số bão, gồm cả các vùng thấp invest chưa đặt tên; cũng nhập trực tiếp từ file <code>.dat</code>.</li><li><b>JMA (RSMC Tokyo)</b>: tải bst_all, chọn năm rồi tick nhiều bão. <b>JTWC</b> và <b>NHC HURDAT2</b>: chọn file (<code>.dat</code> / <code>.zip</code> / <code>.txt</code>) hoặc dán URL. <b>Wikipedia</b>: dán track dạng HURDAT mở rộng.</li></ul><p>Mọi nguồn best track đều được tính là điểm neo thật trong Node Editor. Nhập nhiều cơn cùng lúc có bộ lọc (gió đỉnh, áp suất, cấp) và báo lý do từng cơn bị loại. Nút <b>Load</b> cũng mở thẳng file project / track (MTSAVE, JMA, JTWC/ATCF, HURDAT2, Wikipedia, .zip) và tự nhận diện định dạng.</p></section>
                    <section><h4>8. Node Editor (tạo gió / áp suất tự động)</h4><p>Trong <b>Storm Log</b>, mỗi Track có nút <b>✎ Nodes</b> để mở Node Editor. Tại đây bạn nhập thủ công tốc độ gió (kt) cho ít nhất 5 điểm neo (bao gồm các điểm đỉnh cường độ) phù hợp với Cấp độ đã gán cho từng điểm; công cụ sẽ tự nội suy gió, áp suất và bán kính gió 4 góc phần tư (chọn ngưỡng ở thanh tab phía trên bảng, nhập hải lý cho NE/SE/SW/NW) cho toàn bộ Track khi bấm <b>Tạo / Tính lại</b>, rồi <b>Lưu thay đổi</b>. Nút <b>Nội suy bán kính gió</b> điền các node ở giữa từ những bán kính bạn đã nhập tay hoặc import. Track import từ best track thật đã có sẵn dữ liệu neo, chỉ cần xác nhận. Mỗi node còn có ô tên / số TD / tên PAGASA / NCHMF riêng để đổi tên giữa chừng (đặt <code>-</code> để ẩn tên từ node đó).</p></section>
                    <section><h4>9. Storm Log &amp; Name Bank</h4><ul><li>Storm Log liệt kê mọi Track: tên hiển thị (chỉ đọc), <b>Số ATNĐ</b>, tên <b>PAGASA</b> / <b>NCHMF</b>, <b>Vùng (Basin)</b>, <b>Xuất phát</b> (DD/MM/YYYY HH:mm), số điểm và cấp cao nhất.</li><li>Mỗi Track có các nút <b>✎ Nodes</b> (Node Editor), <b>Merge</b>, <b>Split</b>, <b>Chọn</b> và <b>Xóa</b>.</li><li>Name Bank nhận tên thủ công hoặc import từ TXT (mỗi dòng một tên); bấm một tên trong danh sách để gán cho Track đang chọn, đổi thứ tự bằng nút lên / xuống và lưu thành TXT. Name Bank chỉ tồn tại trong phiên làm việc, không lưu vào file <code>.mtsave</code>.</li><li><b>Tự gán tên PAGASA</b>: dán hoặc import danh sách tên rồi bấm Assign để gán lần lượt cho các Track (có tuỳ chọn ghi đè tên đã có). <b>Tự đánh số Bão số (NCHMF)</b>: đánh số liên tiếp từ số bắt đầu bạn chọn.</li></ul></section>
                    <section><h4>10. Merge &amp; Split</h4><ul><li><b>Merge</b>: bấm Merge ở một Track trong Storm Log, rồi bấm Merge ở Track còn lại để hợp thành một. Node của Track trước trùng giờ với Track sau (hoặc nằm từ đầu phần dự báo của Track sau trở đi) bị bỏ — node của Track sau ghi đè, không cảnh báo; app báo số node đã hợp và số node bị ghi đè. Merge có thể hoàn tác bằng Undo.</li><li><b>Split</b>: chọn 1 node trên <i>đường chính</i> của Track trên bản đồ rồi bấm Split để tách Track tại đó.</li></ul></section>
                    <section><h4>11. Bảng tọa độ &amp; HUD</h4><p>Bảng tọa độ (góc cạnh bản đồ) hiển thị lat/lon cùng gió / áp suất (theo đơn vị trong Settings) của điểm đang chọn; có thể gõ số và bấm <b>Apply</b> để đặt lại đúng vị trí điểm theo tọa độ. Nút <b>Coords</b> thu / mở bảng tọa độ. Nút <b>Menu</b> trên HUD chính thu gọn toàn bộ thanh công cụ. Góc dưới-phải có badge cho biết mức zoom hiện tại.</p></section>
                    <section><h4>12. Cài đặt (Settings)</h4><p>Cài đặt chia thành 5 tab, mỗi tab gồm các nhóm bấm vào tiêu đề để thu / mở:</p><ul><li><b>General</b>: ngôn ngữ, theme; đơn vị hiển thị (gió kt / mph / kph, áp suất hPa / mb).</li><li><b>Track &amp; Polyline</b>: hiện / ẩn node, <b>Kiểu màu</b> New / Old, cỡ node; <b>Cường độ tùy chỉnh</b>; độ dày polyline.</li><li><b>Forecast Cone</b>: độ đục (nhánh đang chọn / nền), độ rộng, viền, nón nở theo node.</li><li><b>Map &amp; Camera</b>: ảnh nền, <b>độ nét bản đồ</b> (Max đến Very Low theo các file có sẵn, thêm mức <b>Potato</b> không tải ảnh, chỉ vẽ đường bờ biển), bật / tắt <b>ranh giới basin (WMO)</b>, <b>lưới kinh/vĩ độ</b>, <b>viền PAR (PAGASA)</b>; đặt lại camera, Smooth Zoom khi lăn chuột.</li><li><b>Phím tắt</b> (chỉ trên máy tính): gán lại phím cho từng thao tác. Bấm ô phím rồi nhấn phím mới; <b>+</b> thêm phím phụ, <b>×</b> gỡ, <b>↺</b> về mặc định, <b>Reset all</b> đặt lại tất cả. Trùng phím với thao tác khác thì app hỏi rồi chuyển phím sang thao tác mới. <code>Esc</code> cố định, không gán lại được.</li></ul><p>Mọi cài đặt được nhớ trong trình duyệt.</p></section>
                    <section><h4>13. Lưu / Mở / Hoàn tác</h4><ul><li><b>Ctrl+S</b> hoặc nút <b>Save</b>: lưu project ra file <code>.mtsave</code> (kèm các cường độ tùy chỉnh đang có).</li><li>Nút <b>PNG</b>: lưu khung nhìn hiện tại ra file PNG. Chọn <b>độ phân giải</b> (×1 đến ×4 khung hiện tại, Full HD, 2K, 4K, 8K hoặc tùy chỉnh). Mục <b>Thời gian trên ảnh</b> cho tick riêng <b>Giờ / Ngày / Tháng / Năm</b> (giờ UTC) và hiện ở góc bạn chọn (4 góc, 3 cỡ chữ). Giờ được suy ra từ giờ của node đầu tiên rồi cộng theo số giờ mỗi đoạn, và lấy theo <b>node hiện tại</b>: node đang chọn (chưa chọn thì lấy node đầu nón dự báo), hoặc đổi sang node đầu nón / node đầu / node cuối. Bỏ tick hết thì ảnh không có thời gian. Lựa chọn được nhớ cho lần sau; có dòng xem trước ngay trong hộp thoại.</li><li><b>Ctrl+O</b> hoặc nút <b>Load</b>: mở project hoặc file track (nhiều file một lần) hoặc dán text trực tiếp; tự nhận diện định dạng.</li><li>Dữ liệu được kiểm tra cấu trúc trước khi nạp; file lỗi sẽ báo thông báo và không nạp.</li><li><b>Ctrl+Z</b> / <b>Ctrl+Y</b> (hoặc Ctrl+Shift+Z): Hoàn tác / Làm lại thao tác chỉnh sửa Track gần nhất.</li><li><b>Reset</b>: đặt lại tất cả.</li></ul></section>
                    <section><h4>14. Lưu ý</h4><ul><li>Track không được vượt Xích đạo sang bán cầu đối diện.</li><li>Trên điện thoại / cảm ứng: nhấn giữ khoảng 0,45 giây tương đương chuột phải (thêm điểm Dự Báo, kéo bán kính gió); dùng hai ngón để zoom / kéo bản đồ. Bảng tọa độ và Menu thu gọn được để xem bản đồ rộng hơn.</li><li>Map dùng phép chiếu equirectangular theo ảnh nền hiện tại. Toạ độ track lưu theo pixel ảnh nền, nên khi mở file với ảnh nền khác kích thước app tự quy đổi lại.</li><li>Name Bank chỉ tồn tại trong phiên làm việc, không thuộc dữ liệu <code>.mtsave</code>.</li><li>Phím tắt mặc định (đổi được ở <b>Cài đặt › Phím tắt</b>, chỉ trên PC): <code>Enter</code> Track mới, <code>V</code> Track đơn, <code>Delete</code> xóa điểm, <code>T</code>/<code>Z</code>/<code>X</code> trạng thái và <code>U</code>/<code>D</code>/<code>S</code>/<code>1</code>–<code>5</code> cấp (cho điểm đang hover), <code>+</code>/<code>-</code> zoom, Ctrl+S / Ctrl+O lưu / mở, Ctrl+Z / Ctrl+Y hoàn tác / làm lại, ESC đóng cửa sổ đang mở.</li></ul></section>
                `,
                logTitle: "Nhật Ký",
                notifTitle: "Thông Báo",
                msgImportSuccess: "Đã tải dữ liệu track thành công!",
                msgImportInvalid: "File không đúng định dạng MTSAVE/JSON!",
                msgImportValidation: "Dữ liệu bên trong file không hợp lệ:",
                msgImportError: "Lỗi đọc file MTSAVE: ",
                helpBody: `
                    <section>
                        <h4>Track & điểm</h4>
                        <div class="help-row"><span class="help-key"><code>Enter</code></span><span class="help-desc">Tạo Track bão mới ngay lập tức</span></div>
                        <div class="help-row"><span class="help-key"><code>V</code></span><span class="help-desc">Bật/Tắt Single Track (cần có Track đang chọn)</span></div>
                        <div class="help-row"><span class="help-key">Click trái (trống)</span><span class="help-desc">Thêm điểm Quá Khứ / Track thường</span></div>
                        <div class="help-row"><span class="help-key">Click phải (trống)</span><span class="help-desc">Thêm điểm Dự Báo</span></div>
                        <div class="help-row"><span class="help-key">Shift + Click phải</span><span class="help-desc">Tách nhánh dự báo mới tại điểm đó</span></div>
                        <div class="help-row"><span class="help-key">Double-click (trống)</span><span class="help-desc">Bỏ chọn Track đang chọn</span></div>
                        <div class="help-row"><span class="help-key"><code>Delete</code></span><span class="help-desc">Xóa điểm đang chọn (Backspace không xóa)</span></div>
                    </section>
                    <section>
                        <h4>Chuột</h4>
                        <div class="help-row"><span class="help-key">Kéo trái (trống)</span><span class="help-desc">Di chuyển (Pan) bản đồ</span></div>
                        <div class="help-row"><span class="help-key">Lăn chuột / <code>+</code> <code>-</code></span><span class="help-desc">Zoom bản đồ</span></div>
                        <div class="help-row"><span class="help-key">Kéo trái từ điểm</span><span class="help-desc">Di chuyển vị trí điểm</span></div>
                        <div class="help-row"><span class="help-key">Giữ phải + kéo từ điểm</span><span class="help-desc">Chỉnh bán kính gió 34kt (theo góc phần tư)</span></div>
                        <div class="help-row"><span class="help-key">Ctrl / Shift + giữ phải + kéo</span><span class="help-desc">Chỉnh bán kính gió 50kt / 64kt</span></div>
                    </section>
                    <section>
                        <h4>Lưu / Tải</h4>
                        <div class="help-row"><span class="help-key"><code>Ctrl+S</code></span><span class="help-desc">Lưu Track ra file .mtsave</span></div>
                        <div class="help-row"><span class="help-key"><code>Ctrl+O</code></span><span class="help-desc">Mở file project / track (.mtsave, JMA, JTWC, HURDAT2…)</span></div>
                        <div class="help-row"><span class="help-key"><code>Ctrl+Z</code> / <code>Ctrl+Y</code></span><span class="help-desc">Hoàn tác / Làm lại</span></div>
                    </section>
                    <section>
                        <h4>Lưu ảnh PNG</h4>
                        <div class="help-row"><span class="help-key">Nút <code>PNG</code></span><span class="help-desc">Chọn độ phân giải rồi lưu khung nhìn hiện tại</span></div>
                        <div class="help-row"><span class="help-key">Thời gian trên ảnh</span><span class="help-desc">Tick Giờ / Ngày / Tháng / Năm (UTC), chọn góc và cỡ chữ; suy từ giờ node đầu tiên, lấy theo node hiện tại</span></div>
                    </section>
                    <section>
                        <h4>Trạng thái &amp; Cường độ điểm đang hover</h4>
                        <div class="help-inline-list">
                            <span><code>T</code> Nhiệt đới ●</span><span><code>Z</code> Cận nhiệt ■</span><span><code>X</code> Ngoại nhiệt đới ▲</span>
                        </div>
                        <div class="help-inline-list" style="margin-top:4px;">
                            <span><code>U</code> Unknown</span><span><code>D</code> TD</span><span><code>S</code> TS</span><span><code>1</code>–<code>5</code> Cat 1–5</span>
                        </div>
                    </section>
                    <section>
                        <h4>Cường độ tùy chỉnh &amp; màu</h4>
                        <div class="help-row"><span class="help-key">Settings › Track &amp; Polyline</span><span class="help-desc">Thêm cường độ riêng: tên, màu, vị trí trong ô Intensity</span></div>
                        <div class="help-row"><span class="help-key">Kiểu màu</span><span class="help-desc">New (mặc định) hoặc Old</span></div>
                    </section>
                    <section>
                        <h4>Công cụ trong menu</h4>
                        <div class="help-row"><span class="help-key"><code>Delete Points</code></span><span class="help-desc">Bật: bấm vào điểm nào xóa đúng điểm đó (Undo để hoàn tác)</span></div>
                        <div class="help-row"><span class="help-key"><code>Modify track point</code></span><span class="help-desc">Áp Cấp / Trạng thái đang chọn trong menu cho điểm đang chọn</span></div>
                        <div class="help-row"><span class="help-key">Mode: Normal / Forecast</span><span class="help-desc">Bấm đặt điểm thường hoặc điểm dự báo (thay chuột phải, tiện cho cảm ứng)</span></div>
                        <div class="help-row"><span class="help-key"><code>Load</code> / <code>Import</code></span><span class="help-desc">Load: mở file project / track (tự nhận dạng). Import: nhập best track thật (IBTrACS, NaTyphoon, JMA, JTWC, HURDAT2, Wikipedia)</span></div>
                        <div class="help-row"><span class="help-key"><code>Storm Log</code></span><span class="help-desc">Danh sách Track: Node Editor, Merge, Split, tên PAGASA / NCHMF, Name Bank</span></div>
                        <div class="help-row"><span class="help-key"><code>Coords</code></span><span class="help-desc">Bật/tắt bảng tọa độ; gõ lat/lon rồi Apply để đặt lại vị trí điểm</span></div>
                    </section>
                    <section>
                        <h4>Cài đặt &amp; Phím tắt</h4>
                        <div class="help-row"><span class="help-key">Settings › Phím tắt</span><span class="help-desc">Đổi phím cho mọi thao tác, kể cả cường độ tùy chỉnh (chỉ PC); <code>Esc</code> cố định</span></div>
                        <div class="help-row"><span class="help-key">Settings › Map &amp; Camera</span><span class="help-desc">Độ nét bản đồ (có mức <b>Potato</b> không tải ảnh), ranh giới basin, lưới kinh/vĩ độ, viền PAR, Smooth Zoom</span></div>
                    </section>
                    <section>
                        <h4>Cảm ứng</h4>
                        <div class="help-row"><span class="help-key">Nhấn giữ ~0,45 s</span><span class="help-desc">Tương đương chuột phải</span></div>
                        <div class="help-row"><span class="help-key">Hai ngón</span><span class="help-desc">Zoom / kéo bản đồ</span></div>
                    </section>
                `,
                settingsTitle: "Cài Đặt Hệ Thống",
                secGeneral: "Chung",
                secTrack: "Chỉnh sửa Track & Node",
                secUnits: "Đơn vị hiển thị",
                secWindCone: "Vùng gió & Nón dự báo",
                secMap: "Bản đồ & Camera",
                btnSettingsReadMore: "Đọc thêm",
                lblLang: "Ngôn ngữ",
                lblTheme: "Giao diện",
                optThemeDark: "Giao diện Tối",
                optThemeLight: "Giao diện Sáng",
                lblSmoothTrack: "Làm mượt đường Track (Chế độ sửa)",
                lblHoursPerTrackSegment: "Số giờ mỗi đoạn Track (chỉ áp dụng Track vẽ tay)",
                lblShowBasinBoundaries: "Hiện ranh giới basin (WMO)",
                lblShowGraticule: "Hiện lưới kinh/vĩ độ",
                lblShowParBoundary: "Hiện viền PAR (PAGASA)",
                                                                optBasinAuto: "Tự động (theo vị trí bão)",
                optSmoothOff: "Tắt (Đường thẳng)",
                optSmoothOn: "Bật (Cong uốn mượt)",
                lblSmoothZoom: "Smooth Zoom (cuộn chuột)",
                optSmoothZoomOff: "Tắt (zoom nhảy từng nấc)",
                optSmoothZoomOn: "Bật (có animation như Auto Zoom)",
                                                                lblShowNodes: "Hiển thị điểm Nút (Node)",
                optNodesShow: "Hiện Node",
                optNodesHide: "Ẩn Node",
                lblBgImg: "Ảnh bản đồ nền",
                lblConeActive: "Độ đục nón (Đang chọn)",
                lblConeInactive: "Độ đục nón (Nền)",
                lblConeWidth: "Độ rộng nón dự báo",
                lblToggleConeOutline: "Viền nón dự báo",
                optConeOutlineOn: "Bật",
                optConeOutlineOff: "Tắt",
                lblToggleConeNodeWidth: "Mở nón theo Node",
                optConeNodeWidthOff: "Tắt",
                optConeNodeWidthOn: "Bật",
                lblConeNodeWidth: "Độ mở nón mỗi Node (px)",
                lblWindDisplayUnit: "Đơn vị gió / nhập liệu",
                lblPressureDisplayUnit: "Đơn vị hiển thị áp suất",
                btnResetCamModal: "Căn Lại Camera",
                legendTitle: "THANG BÃO",
                legUNK: "Unknown",
                legStatusTropical: "Nhiệt đới",
                legStatusSubtropical: "Cận nhiệt",
                legStatusExtratropical: "Phi nhiệt đới (EX, L, DB…)",
                legTD: "TD",
                legTS: "TS",
                logEmpty: "Chưa có cơn bão nào được tạo.",
                logInputPlaceholder: "Nhập tên bão...",
                logPoints: "Số điểm",
                logMaxRank: "Cấp max",
                logStartTime: "Xuất phát",
                logVmax: "Vmax (kt)",
                logPmin: "Pmin (hPa)",
                logBasin: "Vùng",
                logTdNumber: "Số ATNĐ",
                logPagasaName: "Tên PAGASA",
                logNchmfName: "Tên NCHMF",
                                                nchmfAssignTitle: "Tự đánh số Bão số (NCHMF)",
                nchmfAssignHint: "Đánh số (1, 2, 3...) lần lượt theo thứ tự bão đạt cấp bão (TS+) trong vùng Biển Đông.",
                nchmfAssignStart: "Bắt đầu từ số",
                nchmfAssignBtn: "Đánh số theo thứ tự Biển Đông",
                nchmfAssignOverwrite: "Ghi đè số đã có",
                nchmfAssignNoStorms: "Không có cơn nào đạt cấp bão trong vùng Biển Đông.",
                nchmfAssignDone: "Đã đánh số {a}/{t} cơn trong Biển Đông.",
                nchmfAssignKept: " Giữ nguyên {k} cơn đã có số.",
                pagasaAssignTitle: "Tự gán tên PAGASA",
                pagasaAssignHint: "Dán danh sách (mỗi dòng 1 tên). Gán lần lượt theo thứ tự bão đi vào PAR.",
                pagasaAssignPlaceholder: "Mỗi dòng một tên...",
                pagasaAssignImport: "Import TXT",
                pagasaAssignBtn: "Gán theo thứ tự vào PAR",
                pagasaAssignOverwrite: "Ghi đè tên đã có",
                pagasaAssignNoNames: "Danh sách tên đang trống.",
                pagasaAssignNoStorms: "Không có cơn nào đi vào PAR.",
                pagasaAssignDone: "Đã gán {a}/{t} cơn đi vào PAR.",
                pagasaAssignKept: " Giữ nguyên {k} cơn đã có tên.",
                pagasaAssignShort: " {u} cơn chưa có tên (hết danh sách).",
                pagasaAssignLeft: " Còn dư {l} tên.",
                logBtnSelect: "Chọn",
                logBtnDel: "Xóa",
                nameBankTitle: "Danh sách tên bão",
                nameBankHint: "Tên nhập hoặc import từ TXT",
                nameBankInputPlaceholder: "Nhập tên...",
                nameBankImport: "Import TXT",
                nameBankSave: "Lưu TXT",
                nameBankEmpty: "Chưa có tên nào.",
                nameBankRemoveTitle: "Xóa tên",
                nameBankAssignTitle: "Gán tên này cho track đang chọn",
                nameBankMoveUpTitle: "Đưa tên lên",
                nameBankMoveDownTitle: "Đưa tên xuống",
                nameBankClearTitle: "Xóa danh sách tên",
                nameBankClearConfirm: "Xóa toàn bộ danh sách tên đã nhập?",
                equatorMsg: "Bão không thể di chuyển vượt qua Xích đạo sang bán cầu khác do hiệu ứng Coriolis!",
                txtLat: "Vĩ độ",
                txtLon: "Kinh độ",
                intensityNames: {
                    'UNK': 'Unknown', 'EX': 'Ngoại nhiệt đới', 'REM': 'Tàn dư', 'LOW': 'Vùng thấp', 'TD': 'ATNĐ',
                    'SD': 'ATNĐ cận nhiệt đới', 'TS': 'Bão nhiệt đới', 'SS': 'Bão cận nhiệt đới',
                    'CAT1': 'Cat 1', 'CAT2': 'Cat 2',
                    'CAT3': 'Cat 3', 'CAT4': 'Cat 4', 'CAT5': 'Cat 5'
                }
            },
            en: {
                lblIntensity: "Intensity",
                welcomeTitle: "Welcome",
                welcomeMsg: "Please select your preferred language:",

                hudTitle: "TCM_Hypo_1.6.0",
                hudShow: "Menu",
                hudHide: "Hide",
                lblNewTrack: "New Track",
                lblSingleTrack: "Single Track",
                lblUndo: "Undo",
                lblRedo: "Redo",
                lblSaveTrack: "Save",
                lblLoadTrack: "Load",
                lblHelp: "Help",
                lblStormLog: "Log",
                lblSettings: "Settings",
                lblReset: "Reset",
                btnNewTrackTip: "New Track (Enter)",
                btnSingleTrackTip: "Toggle Single Track Mode (Key V)",
                btnUndoTip: "Undo (Ctrl+Z)",
                btnRedoTip: "Redo (Ctrl+Y)",
                btnExportTxtTip: "Save Tracks to MTSAVE File",
                btnImportTxtTip: "Load tracks from a file (MTSAVE, JMA, JTWC/ATCF, HURDAT2, Wikipedia, .zip) — format auto-detected",
                btnHelpTip: "Quick Guide",
                btnLogTip: "Storm Log",
                btnSettingsTip: "Settings",
                btnResetTip: "Reset All",
                lblStatus: "Status",
                lblMode: "Mode",
                optModeNormal: "Normal",
                optModeForecast: "Forecast",
                optStatusTropical: "T - Tropical",
                optStatusSubtropical: "Z - Subtropical",
                optStatusExtratropical: "X - Extratropical",
                optUNK: "U - Unknown",
                optTD: "D - Tropical Depression",
                optTS: "S - Tropical Storm",
                optCat1: "1 - Cat 1",
                optCat2: "2 - Cat 2",
                optCat3: "3 - Cat 3",
                optCat4: "4 - Cat 4",
                optCat5: "5 - Cat 5",
                helpTitle: "Quick Controls Guide (PC)",
                helpReadMore: "Read full guide",
                readmeTitle: "Full User Guide",
                readmeClose: "Close",
                readmeBody: `
                    <section><h4>1. Getting started</h4><p>Pick a language on the welcome screen and press <b>Start</b>. The HUD toolbar has: <b>New Track</b>, <b>Single Track</b>, <b>Delete Points</b>, <b>Undo / Redo</b>, <b>Save</b>, <b>PNG</b>, <b>Load</b>, <b>Help</b>, <b>Storm Log</b>, <b>Settings</b>, <b>Reset</b> and <b>Import</b> (real storm data). Below it are the <b>Mode</b>, <b>Status</b> and <b>Intensity</b> selectors and the <b>Modify track point</b> button. The <b>Menu</b> button collapses the whole toolbar for a wider view of the map. The default background map is <code>src/map.jpg</code>; you can switch to another image (equirectangular projection) in Settings.</p></section>
                    <section><h4>2. Create and edit tracks</h4><ul><li><b>Enter</b> or the <b>New Track</b> button: create a new track and deselect the current one.</li><li>Left-click empty space: add a <b>Past / normal-track</b> point to the active track (if none is selected, a new track is created automatically).</li><li>Right-click empty space: add a <b>Forecast</b> point to the currently selected forecast branch.</li><li>Click any point on a track to select that track (and its branch, if the point belongs to a side branch).</li><li>Double-click empty space: deselect the active track (no new point is created).</li><li>Left-drag a point to reposition it (a track stays in its own hemisphere while dragging).</li><li><b>Delete</b>: delete the selected point (<b>Backspace</b> does not delete points, to avoid accidental removal).</li><li><b>Delete Points</b> button (in the menu, toggles like Single Track): when on, tap/click a point to delete exactly that point (not the selected one). Tapping empty space adds nothing while it is on; dragging still pans the map. Use <b>Undo</b> to take it back.</li><li><b>Modify track point</b> button: select a point, change <b>Intensity</b> / <b>Status</b> in the menu, then press the button to apply it to the selected point (keyboard shortcuts only change the point under the mouse instantly, never the selected one).</li><li><b>Key V</b>: toggle <b>Single Track</b> mode — shows only the active track and hides the others.</li><li>Left-drag empty space: pan the map; mouse wheel or <code>+</code> / <code>-</code>: zoom.</li><li><b>Mode</b> (in the HUD): <b>Normal</b> = tap/click adds a normal point; <b>Forecast</b> = tap/click adds a forecast point (replaces right-click, handy on phones).</li></ul></section>
                    <section><h4>3. Forecast branches (cone)</h4><p>A track can hold several forecast branches (e.g. to compare alternate paths). Right-click empty space to append a point to the <b>currently selected</b> branch (the main branch by default). Hold <b>Shift + right-click</b> to immediately split off a <b>new forecast branch</b> starting at that point; the new branch becomes the selected one. Clicking a point on any branch switches the selected branch to it.</p></section>
                    <section><h4>4. Status &amp; Intensity</h4><p>The <b>Status</b> selector (hotkeys <code>T</code> = Tropical ●, <code>Z</code> = Subtropical ■, <code>X</code> = Extratropical ▲) and the <b>Intensity</b> selector (hotkeys <code>U</code> = Unknown, <code>D</code> = TD, <code>S</code> = TS, <code>1–5</code> = Cat 1–5). Hotkeys only affect the point under the cursor (hover); with no hovered point they do nothing. To change the selected point, pick a value in Intensity and press <b>Modify track point</b>. Hotkeys can be rebound in <b>Settings › Keybinds</b> (desktop only), including hotkeys for the custom intensities you add (see below, e.g. Cat 6) — custom intensities have no hotkey by default.</p></section>
                    <section><h4>5. Custom Intensity &amp; Color Type</h4><ul><li><b>Add an intensity</b>: Settings › <b>Track &amp; Polyline</b> tab › <b>Custom Intensity</b>. Enter a <b>name</b> (up to 24 characters), pick a <b>color</b> (the color picker, or click one of the quick swatches taken from the existing levels), choose which level it is <b>placed after</b> (including the top of the list or after another custom intensity), then press <b>Add intensity</b>.</li><li>The <b>wind range (kt)</b> is optional. Empty means unconstrained. If set, the Node Editor uses it when recalculating winds; the app does not reconcile it with neighboring levels, so keep them consistent yourself.</li><li>The new intensity shows up in the HUD Intensity selector, the category selector in the Node Editor, the legend and the peak-category column in Storm Log, in the position you chose. An intensity placed before TD does not count as a tropical cyclone.</li><li><b>Delete</b>: press × on its row in the list; points using it fall back to the level before it. Undo works.</li><li>Custom intensities are stored in the browser and embedded in <code>.mtsave</code> files, so opening a file on another machine keeps the right names and colors. Imported data is still mapped to the built-in levels.</li><li><b>Color Type</b> (Settings › Track &amp; Polyline › Track Editing &amp; Nodes): <b>New</b> is the default palette, <b>Old</b> is the earlier palette (blue TD, cyan TS, Cat 1–5 from pale yellow to red). It updates the map and legend immediately and does not affect custom intensity colors.</li></ul></section>
                    <section><h4>6. Wind zones</h4><p>Right-drag from a point to set the <b>34 kt</b> wind radius of the <b>quadrant</b> (NE/SE/SW/NW) you drag toward. Hold <b>Ctrl</b> for <b>50 kt</b>, hold <b>Shift</b> for <b>64 kt</b>. You can also type the values directly in the Node Editor.</p></section>
                    <section><h4>7. Import real storm data</h4><p>The <b>Import</b> HUD button opens one hub with every source; pick a source inside it:</p><ul><li><b>IBTrACS</b>: find storms by <b>year</b> and <b>basin</b>, or search by name / SID, then import the full best track (position, time, wind, pressure).</li><li><b>NaTyphoon</b>: ATCF best tracks by year, basin and storm number, including unnamed invest lows; it also imports directly from a <code>.dat</code> file.</li><li><b>JMA (RSMC Tokyo)</b>: download bst_all, pick a year and tick several storms. <b>JTWC</b> and <b>NHC HURDAT2</b>: choose a file (<code>.dat</code> / <code>.zip</code> / <code>.txt</code>) or paste a URL. <b>Wikipedia</b>: paste an extended-HURDAT track.</li></ul><p>Every best-track source counts as real anchor points in the Node Editor. Bulk imports have a filter (peak wind, pressure, intensity) and report why each storm was rejected. The <b>Load</b> button also opens project / track files directly (MTSAVE, JMA, JTWC/ATCF, HURDAT2, Wikipedia, .zip) and auto-detects the format.</p></section>
                    <section><h4>8. Node Editor (auto wind / pressure generation)</h4><p>In <b>Storm Log</b>, each track has a <b>✎ Nodes</b> button that opens its Node Editor. Enter wind speed (kt) manually for at least 5 anchor points (including the peak-intensity points) consistent with the intensity assigned to each point; the tool interpolates wind, pressure and the 4-quadrant wind radii (pick the threshold in the tab bar above the table and enter nautical miles for NE/SE/SW/NW) across the whole track when you press <b>Generate / Recalculate</b>, then <b>Save changes</b>. <b>Interpolate Wind Radii</b> fills the in-between nodes from the radii you typed or imported. Tracks imported from real best tracks already carry anchor data and only need confirming. Each node also has its own name / TD number / PAGASA / NCHMF fields so a storm can be renamed mid-life (use <code>-</code> to hide the name from that node on).</p></section>
                    <section><h4>9. Storm Log &amp; Name Bank</h4><ul><li>Storm Log lists every track: display name (read-only), <b>TD #</b>, <b>PAGASA</b> / <b>NCHMF</b> names, <b>Basin</b>, <b>Start time</b> (DD/MM/YYYY HH:mm), number of points and peak intensity.</li><li>Each track has <b>✎ Nodes</b> (Node Editor), <b>Merge</b>, <b>Split</b>, <b>Select</b> and <b>Delete</b>.</li><li>The Name Bank takes names typed in or imported from TXT (one per line); click a name to assign it to the selected track, reorder with the up / down buttons and save it as TXT. The Name Bank only lives for the session and is not saved in the <code>.mtsave</code> file.</li><li><b>Auto-assign PAGASA names</b>: paste or import a name list and press Assign to hand names out to tracks in order (optionally overwriting existing ones). <b>Auto-number storms (NCHMF)</b>: numbers tracks consecutively from the start number you choose.</li></ul></section>
                    <section><h4>10. Merge &amp; Split</h4><ul><li><b>Merge</b>: click Merge on one track in the Storm Log, then Merge on the other to join them. Nodes of the earlier track that share a time with the later track (or sit at/after the start of the later track's forecast part) are dropped — the later track's nodes overwrite them, with no warning; the app reports how many nodes were joined and overwritten. Merge can be undone with Undo.</li><li><b>Split</b>: select a node on the track's <i>main line</i> on the map, then press Split to cut the track there.</li></ul></section>
                    <section><h4>11. Coordinates panel &amp; HUD</h4><p>The coordinates panel (edge of the map) shows the lat/lon plus wind / pressure (in the units from Settings) of the selected point; type new values and press <b>Apply</b> to move the point there exactly. The <b>Coords</b> button collapses / expands the panel. The <b>Menu</b> button on the main HUD collapses the whole toolbar. A badge in the bottom-right corner shows the current zoom level.</p></section>
                    <section><h4>12. Settings</h4><p>Settings are split into 5 tabs; each tab has groups you can collapse or expand by clicking their title:</p><ul><li><b>General</b>: language, theme; display units (wind kt / mph / kph, pressure hPa / mb).</li><li><b>Track &amp; Polyline</b>: show / hide nodes, <b>Color Type</b> New / Old, node size; <b>Custom Intensity</b>; polyline thickness.</li><li><b>Forecast Cone</b>: opacity (selected branch / background), width, outline, cone widening per node.</li><li><b>Map &amp; Camera</b>: background image, <b>map quality</b> (Max down to Very Low for the image files that exist, plus a <b>Potato</b> level that loads no image and draws only the coastline), toggles for <b>basin boundaries (WMO)</b>, the <b>lat/lon grid</b> and the <b>PAR outline (PAGASA)</b>; camera reset, Smooth Zoom for the mouse wheel.</li><li><b>Keybinds</b> (desktop only): rebind the keys for each action. Click a key box and press the new key; <b>+</b> adds an extra key, <b>×</b> removes one, <b>↺</b> restores the default, <b>Reset all</b> restores everything. If a key is already used by another action the app asks, then moves it to the new action. <code>Esc</code> is fixed and cannot be rebound.</li></ul><p>All settings are remembered in the browser.</p></section>
                    <section><h4>13. Save / Load / Undo</h4><ul><li><b>Ctrl+S</b> or the <b>Save</b> button: save the project to a <code>.mtsave</code> file (including your custom intensities).</li><li>The <b>PNG</b> button: save the current view as a PNG image. Pick a <b>resolution</b> (×1 to ×4 of the current view, Full HD, 2K, 4K, 8K or custom). The <b>Time on image</b> section has separate <b>Hour / Day / Month / Year</b> checkboxes (UTC) and puts the result in the corner you choose (4 corners, 3 text sizes). The time is derived from the first node's time plus the hours-per-segment step, taken at the <b>current node</b>: the selected node (the forecast cone origin if none is selected), or switch to cone origin / first node / last node. Untick everything for no time on the image. Your choices are remembered, and the dialog shows a live preview.</li><li><b>Ctrl+O</b> or the <b>Load</b> button: open a project or track files (several at once) or paste text directly; the format is detected automatically.</li><li>Data is structure-checked before loading; an invalid file shows a message and is not loaded.</li><li><b>Ctrl+Z</b> / <b>Ctrl+Y</b> (or Ctrl+Shift+Z): undo / redo the most recent track edit.</li><li><b>Reset</b>: reset everything.</li></ul></section>
                    <section><h4>14. Notes</h4><ul><li>Tracks cannot cross the Equator into the opposite hemisphere.</li><li>On phones / touch screens: a press-and-hold of about 0.45 s acts as a right click (add a Forecast point, drag wind radii); use two fingers to zoom / pan the map. The Coords panel and Menu can be collapsed for a wider view.</li><li>The map uses an equirectangular projection based on the current background image. Track coordinates are stored in background-image pixels, so opening a file with a differently sized background is rescaled automatically.</li><li>The Name Bank only lives for the current session and is not part of <code>.mtsave</code> data.</li><li>Default hotkeys (rebindable in <b>Settings › Keybinds</b>, desktop only): <code>Enter</code> new track, <code>V</code> single track, <code>Delete</code> remove point, <code>T</code>/<code>Z</code>/<code>X</code> status and <code>U</code>/<code>D</code>/<code>S</code>/<code>1</code>–<code>5</code> intensity (for the hovered point), <code>+</code>/<code>-</code> zoom, Ctrl+S / Ctrl+O save / open, Ctrl+Z / Ctrl+Y undo / redo, ESC closes the open window.</li></ul></section>
                `,
                logTitle: "Storm Log",
                notifTitle: "Notification",
                msgImportSuccess: "Track data loaded successfully!",
                msgImportInvalid: "Invalid file format! Must be MTSAVE/JSON.",
                msgImportValidation: "The data inside the file is invalid:",
                msgImportError: "Error reading MTSAVE file: ",
                helpBody: `
                    <section>
                        <h4>Track & points</h4>
                        <div class="help-row"><span class="help-key"><code>Enter</code></span><span class="help-desc">Create a new storm track immediately</span></div>
                        <div class="help-row"><span class="help-key"><code>V</code></span><span class="help-desc">Toggle Single Track mode (needs an active track)</span></div>
                        <div class="help-row"><span class="help-key">Left click (empty)</span><span class="help-desc">Add a Past / normal-track point</span></div>
                        <div class="help-row"><span class="help-key">Right click (empty)</span><span class="help-desc">Add a Forecast point</span></div>
                        <div class="help-row"><span class="help-key">Shift + right click</span><span class="help-desc">Split off a new forecast branch at that point</span></div>
                        <div class="help-row"><span class="help-key">Double-click (empty)</span><span class="help-desc">Deselect the active track</span></div>
                        <div class="help-row"><span class="help-key"><code>Delete</code></span><span class="help-desc">Delete the selected point (Backspace does not)</span></div>
                    </section>
                    <section>
                        <h4>Mouse</h4>
                        <div class="help-row"><span class="help-key">Left drag (empty)</span><span class="help-desc">Pan the map camera</span></div>
                        <div class="help-row"><span class="help-key">Mouse wheel / <code>+</code> <code>-</code></span><span class="help-desc">Zoom the map</span></div>
                        <div class="help-row"><span class="help-key">Left drag on a point</span><span class="help-desc">Reposition that point</span></div>
                        <div class="help-row"><span class="help-key">Right-hold + drag from point</span><span class="help-desc">Adjust 34kt wind radius (per quadrant)</span></div>
                        <div class="help-row"><span class="help-key">Ctrl / Shift + right-hold + drag</span><span class="help-desc">Adjust 50kt / 64kt wind radius</span></div>
                    </section>
                    <section>
                        <h4>Save / Load</h4>
                        <div class="help-row"><span class="help-key"><code>Ctrl+S</code></span><span class="help-desc">Save tracks to a .mtsave file</span></div>
                        <div class="help-row"><span class="help-key"><code>Ctrl+O</code></span><span class="help-desc">Open a project / track file (.mtsave, JMA, JTWC, HURDAT2…)</span></div>
                        <div class="help-row"><span class="help-key"><code>Ctrl+Z</code> / <code>Ctrl+Y</code></span><span class="help-desc">Undo / Redo</span></div>
                    </section>
                    <section>
                        <h4>Save PNG</h4>
                        <div class="help-row"><span class="help-key"><code>PNG</code> button</span><span class="help-desc">Pick a resolution, then save the current view</span></div>
                        <div class="help-row"><span class="help-key">Time on image</span><span class="help-desc">Tick Hour / Day / Month / Year (UTC), choose corner and text size; derived from the first node's time, taken at the current node</span></div>
                    </section>
                    <section>
                        <h4>Status &amp; Intensity for the hovered point</h4>
                        <div class="help-inline-list">
                            <span><code>T</code> Tropical ●</span><span><code>Z</code> Subtropical ■</span><span><code>X</code> Extratropical ▲</span>
                        </div>
                        <div class="help-inline-list" style="margin-top:4px;">
                            <span><code>U</code> Unknown</span><span><code>D</code> TD</span><span><code>S</code> TS</span><span><code>1</code>–<code>5</code> Cat 1–5</span>
                        </div>
                    </section>
                    <section>
                        <h4>Custom intensity &amp; colors</h4>
                        <div class="help-row"><span class="help-key">Settings › Track &amp; Polyline</span><span class="help-desc">Add your own intensity: name, color, position in the Intensity selector</span></div>
                        <div class="help-row"><span class="help-key">Color Type</span><span class="help-desc">New (default) or Old</span></div>
                    </section>
                    <section>
                        <h4>Menu tools</h4>
                        <div class="help-row"><span class="help-key"><code>Delete Points</code></span><span class="help-desc">When on, tapping a point deletes exactly that point (Undo to revert)</span></div>
                        <div class="help-row"><span class="help-key"><code>Modify track point</code></span><span class="help-desc">Apply the Intensity / Status picked in the menu to the selected point</span></div>
                        <div class="help-row"><span class="help-key">Mode: Normal / Forecast</span><span class="help-desc">Tap to place a normal or a forecast point (replaces right click, handy on touch)</span></div>
                        <div class="help-row"><span class="help-key"><code>Load</code> / <code>Import</code></span><span class="help-desc">Load: open a project / track file (auto-detected). Import: real best tracks (IBTrACS, NaTyphoon, JMA, JTWC, HURDAT2, Wikipedia)</span></div>
                        <div class="help-row"><span class="help-key"><code>Storm Log</code></span><span class="help-desc">Track list: Node Editor, Merge, Split, PAGASA / NCHMF names, Name Bank</span></div>
                        <div class="help-row"><span class="help-key"><code>Coords</code></span><span class="help-desc">Toggle the coordinates panel; type lat/lon and Apply to reposition a point</span></div>
                    </section>
                    <section>
                        <h4>Settings &amp; Keybinds</h4>
                        <div class="help-row"><span class="help-key">Settings › Keybinds</span><span class="help-desc">Rebind any action, including custom intensities (desktop only); <code>Esc</code> is fixed</span></div>
                        <div class="help-row"><span class="help-key">Settings › Map &amp; Camera</span><span class="help-desc">Map quality (a <b>Potato</b> level loads no image), basin boundaries, lat/lon grid, PAR outline, Smooth Zoom</span></div>
                    </section>
                    <section>
                        <h4>Touch</h4>
                        <div class="help-row"><span class="help-key">Press &amp; hold ~0.45 s</span><span class="help-desc">Same as right click</span></div>
                        <div class="help-row"><span class="help-key">Two fingers</span><span class="help-desc">Zoom / pan the map</span></div>
                    </section>
                `,
                settingsTitle: "System Settings",
                secGeneral: "General",
                secTrack: "Track Editing & Nodes",
                secUnits: "Display Units",
                secWindCone: "Wind Zones & Forecast Cone",
                secMap: "Map & Camera",
                btnSettingsReadMore: "Read More",
                lblLang: "Language",
                lblTheme: "Theme",
                optThemeDark: "Dark Theme",
                optThemeLight: "Light Theme",
                lblSmoothTrack: "Smooth Track Lines (Edit Mode)",
                lblHoursPerTrackSegment: "Hours per track segment (hand-drawn tracks only)",
                lblShowBasinBoundaries: "Show basin boundaries (WMO)",
                lblShowGraticule: "Show lat/lon grid",
                lblShowParBoundary: "Show PAR boundary (PAGASA)",
                                                                optBasinAuto: "Auto (from storm position)",
                optSmoothOff: "Disabled (Straight Lines)",
                optSmoothOn: "Enabled (Curved Spline)",
                lblSmoothZoom: "Smooth Zoom (mouse wheel)",
                optSmoothZoomOff: "Disabled (instant steps)",
                optSmoothZoomOn: "Enabled (animated like Auto Zoom)",
                                                                lblShowNodes: "Display Track Nodes",
                optNodesShow: "Show Nodes",
                optNodesHide: "Hide Nodes",
                lblBgImg: "Background Map Image",
                lblConeActive: "Cone Opacity (Selected)",
                lblConeInactive: "Cone Opacity (Background)",
                lblConeWidth: "Forecast Cone Width",
                lblToggleConeOutline: "Cone Outline",
                optConeOutlineOn: "On",
                optConeOutlineOff: "Off",
                lblToggleConeNodeWidth: "Cone Widening by Node",
                optConeNodeWidthOff: "Off",
                optConeNodeWidthOn: "On",
                lblConeNodeWidth: "Cone Width Growth per Node",
                lblWindDisplayUnit: "Wind / input unit",
                lblPressureDisplayUnit: "Pressure display unit",
                btnResetCamModal: "Reset Camera Position",
                legendTitle: "STORM SCALE",
                legUNK: "Unknown",
                legStatusTropical: "Tropical",
                legStatusSubtropical: "Subtropical",
                legStatusExtratropical: "Non-tropical (EX, L, DB…)",
                legTD: "TD",
                legTS: "TS",
                logEmpty: "No storms created yet.",
                logInputPlaceholder: "Enter storm name...",
                logPoints: "Points",
                logMaxRank: "Max Level",
                logStartTime: "Start time",
                logVmax: "Vmax (kt)",
                logPmin: "Pmin (hPa)",
                logBasin: "Basin",
                logTdNumber: "TD #",
                logPagasaName: "PAGASA Name",
                logNchmfName: "NCHMF Name",
                                                nchmfAssignTitle: "Auto-number storms (NCHMF)",
                nchmfAssignHint: "Assigns numbers (1, 2, 3...) in the order storms reach TS+ strength inside the East Sea (Biển Đông) area.",
                nchmfAssignStart: "Start from no.",
                nchmfAssignBtn: "Number by East Sea order",
                nchmfAssignOverwrite: "Overwrite existing numbers",
                nchmfAssignNoStorms: "No storm reached TS strength inside the East Sea area.",
                nchmfAssignDone: "Numbered {a}/{t} storms in the East Sea.",
                nchmfAssignKept: " Kept {k} storms that already had a number.",
                pagasaAssignTitle: "Auto-assign PAGASA names",
                pagasaAssignHint: "Paste a list (one name per line). Assigned in the order storms enter the PAR.",
                pagasaAssignPlaceholder: "One name per line...",
                pagasaAssignImport: "Import TXT",
                pagasaAssignBtn: "Assign by PAR entry order",
                pagasaAssignOverwrite: "Overwrite existing names",
                pagasaAssignNoNames: "The name list is empty.",
                pagasaAssignNoStorms: "No storm has entered the PAR.",
                pagasaAssignDone: "Assigned {a}/{t} storms that entered the PAR.",
                pagasaAssignKept: " Kept {k} storms that already had a name.",
                pagasaAssignShort: " {u} storms left without a name (list ran out).",
                pagasaAssignLeft: " {l} names left over.",
                logBtnSelect: "Select",
                logBtnDel: "Delete",
                nameBankTitle: "Storm Name List",
                nameBankHint: "Entered or imported TXT names",
                nameBankInputPlaceholder: "Enter a name...",
                nameBankImport: "Import TXT",
                nameBankSave: "Save TXT",
                nameBankEmpty: "No names yet.",
                nameBankRemoveTitle: "Remove name",
                nameBankAssignTitle: "Assign this name to the selected track",
                nameBankMoveUpTitle: "Move name up",
                nameBankMoveDownTitle: "Move name down",
                nameBankClearTitle: "Clear name list",
                nameBankClearConfirm: "Clear the entire imported name list?",
                txtLat: "Latitude",
                txtLon: "Longitude",
                equatorMsg: "Storms cannot cross the Equator into the opposite hemisphere due to the Coriolis effect!",
                intensityNames: {
                    'UNK': 'Unknown', 'EX': 'Extratropical', 'REM': 'Remnant Low', 'LOW': 'Low Pressure Area', 'TD': 'Tropical Depression',
                    'SD': 'Subtropical Depression', 'TS': 'Tropical Storm', 'SS': 'Subtropical Storm',
                    'CAT1': 'Cat 1', 'CAT2': 'Cat 2',
                    'CAT3': 'Cat 3', 'CAT4': 'Cat 4', 'CAT5': 'Cat 5'
                }
            }
        };

    const STATIC = [
        ['#btnCoordsToggle', 'Ẩn/hiện tọa độ', 'Show/hide coordinates', 'title'],
        ['#zoomHud', 'Camera zoom hiện tại', 'Current camera zoom', 'title'],
        ['#coordsHud .coord-status-metrics > div:nth-child(1) > span', 'GIÓ', 'WIND'],
        ['#coordsHud .coord-status-metrics > div:nth-child(2) > span', 'ÁP SUẤT', 'PRESSURE'],
        ['#coordLatInput', 'Vĩ độ', 'Latitude', 'placeholder'],
        ['#coordLonInput', 'Kinh độ', 'Longitude', 'placeholder'],
        ['#btnApplyCoords', 'Áp dụng', 'Apply'],
        ['#btnCloseNodeEditorWarning', 'Đóng', 'Close', 'title'],
        ['#nodeEditorHint', 'Cần nhập 5 giá trị gió. Các node đỉnh cũng phải được xác nhận.', '5 wind inputs required. Peak nodes must also be confirmed.'],
        ['#nodeEditorGuidanceLabel', 'Hiện gợi ý nhập liệu', 'Show input guidance'],
        ['#btnInterpolateNodeRadii', 'Nội suy bán kính gió', 'Interpolate Wind Radii'],
        ['#btnInterpolateNodeRadii', 'Điền các node ở giữa bằng cách nội suy giữa các bán kính gió 4 góc phần tư (NE/SE/SW/NW) bạn đã nhập tay hoặc import từ IBTrACS', "Fill in-between nodes by interpolating between the quadrant wind-radius values (NE/SE/SW/NW) you've set manually or imported from IBTrACS", 'title'],
        ['#btnGenerateNodeWinds', 'Tạo / Tính lại', 'Generate / Recalculate'],
        ['#btnSaveNodeEditor', 'Lưu thay đổi', 'Save changes'],
        ['#lblCiName', 'Tên', 'Name'],
        ['#lblCiColor', 'Màu', 'Color'],
        ['#lblCiAfter', 'Vị trí (đặt sau)', 'Position (placed after)'],
        ['#lblCiRange', 'Khoảng gió (kt, tùy chọn)', 'Wind range (kt, optional)'],
        ['#ciMinKt', 'tối thiểu', 'min', 'placeholder'],
        ['#ciMaxKt', 'tối đa', 'max', 'placeholder'],
        ['#btnCiAdd', 'Thêm cường độ', 'Add intensity'],
        ['#lblColorType', 'Kiểu màu', 'Color Type'],
        ['#optColorTypeNew', 'Mới (mặc định)', 'New (default)'],
        ['#optColorTypeOld', 'Cũ', 'Old'],
        ['#optColorTypeSuperOld', 'Siêu cũ', 'Super Old'],
        ['#lblTrackLineStyle', 'Kiểu nét polyline (L / REM / EX)', 'Polyline Style (L / REM / EX)'],
        ['#optTrackLineDashed', 'Nét đứt', 'Dashed'],
        ['#optTrackLineSolid', 'Nét liền (REM = #BABABA)', 'Solid (REM = #BABABA)'],
        ['#lblTrackColorLerp', 'Pha màu polyline', 'Polyline Color Blend'],
        ['#optTrackColorLerpOff', 'Tắt (màu theo cấp của node)', 'Off (color by node grade)'],
        ['#optTrackColorLerpOn', 'Chuyển màu mượt giữa các node', 'Smooth lerp between nodes'],
    ];
    function applyStatic(lang) {
        const vi = lang === 'vi';
        for (const [sel, tvi, ten, attr, html] of STATIC) {
            let els; try { els = document.querySelectorAll(sel); } catch (e) { continue; }
            const v = vi ? tvi : ten;
            els.forEach(el => {
                if (attr) el.setAttribute(attr, v);
                else if (html) el.innerHTML = v;
                else if (el.children.length) {
                    const tn = Array.from(el.childNodes).find(n => n.nodeType === 3 && n.nodeValue.trim());
                    if (tn) tn.nodeValue = v + ' '; else el.insertBefore(document.createTextNode(v + ' '), el.firstChild);
                } else el.textContent = v;
            });
        }
    }

    return Object.freeze({ translations, applyStatic });
})();
