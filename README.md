# TCM Hypo

Bản web rút gọn của Tropical Cyclone Maker: chỉ chỉnh sửa track, import và load/save.
Đã bỏ: Playback, xuất video, render offline, Thumbnail, Recap, Analysis, Camera Trigger, Basin Watch, 3D globe, dữ liệu đường bờ biển (land/ocean, landfall), các cài đặt icon/swirl/landfall/polyline-playback.

## Chạy
- Local: `npm start` (hoặc mở bằng bất kỳ static server nào). Không cần build.
- GitHub Pages: Settings > Pages > Deploy from a branch > `main` / `(root)`.
- Bản đồ nền: đặt file `src/map.jpg` (không nằm trong gói zip).

## Tải dữ liệu track
Nguồn ngoài không có CORS nên đi qua Cloudflare Worker (`AppConfig.NCICS_PROXY_URL` trong `src/core/config.js`,
gọi dạng `<worker>/?url=<url-đã-encode>`), sau đó rơi xuống các CORS proxy công cộng.
Open-Meteo (dự báo mô hình) gọi trực tiếp vì có CORS.

## Cấu trúc
- `src/core/` state, config, i18n, basins, khởi tạo app, hàm tiện ích track (`track-utils.js`: số giờ/đoạn, định dạng gió/áp suất, chuỗi tên bão)
- `src/editor/` canvas, chỉnh sửa track, node editor
- `src/render/` vẽ cảnh và track lên canvas (`scene-render.js`, `track-render.js`)
- `src/data/` import: IBTrACS, NaTyphoon, best-track, forecast, Wikipedia, load dialog

Các file là script thường, thứ tự thẻ `<script>` trong `index.html` phải giữ nguyên.
Test: `npm test`

## Ghi chú kỹ thuật (mã nguồn không dùng comment)

### Proxy và tải dữ liệu
- `NCICS_PROXY_URL` dùng chung cho mọi người truy cập. Để `''` thì bỏ qua Worker, dùng proxy công cộng.
- Open-Meteo bản miễn phí giới hạn 600 lượt/phút: app tự giãn nhịp, nhớ kết quả đã tải, gặp 429 thì chờ rồi thử lại.
- Nhập hàng loạt chạy tuần tự để không dồn tải lên proxy.

### Import
- Track NaTyphoon/IBTrACS: 2 node đầu bắt buộc là L. Luật này không áp cho track tự vẽ.
- Lọc bão lỗi (`bad-storm.js`, `scan()`) phải chạy trên dữ liệu thô, trước khi xử lý node chờ, ép 2 node đầu thành L và điền gió thiếu.
- Gió 0 kt nghĩa là không có dữ liệu, không phải trị số thật.
- IBTrACS: cố ý không đồng nhất `WMO_WIND` giữa các cơ quan.
- Không tự xoá số liệu quan trắc đã import.

### Cường độ (editor)
- Cấp bão là ràng buộc cứng: tính lại chỉ được đổi gió cho khớp cấp, không đổi cấp. Giá trị nhập tay giữ nguyên.
- Nội suy chỉ chỉnh node không phải anchor. Gió tăng thì áp giảm và ngược lại.
- Áp suất cố ý không suy từ gió bằng một công thức duy nhất.
- Thứ tự cấp phải khớp `rank` tăng dần trong `AppConfig.INTENSITY_CONFIG` (không tính EX/REM).

### Khác
- Hợp 2 track: thời gian không được chồng nhau.
- Kinh độ qua đường đổi ngày phải unwrap/rewrap (179 → -179 là +2°).
- Hàm vẽ không được thay đổi state.
- Dữ liệu đất liền không lưu vào file save.
- Cảm ứng: nhấn giữ khoảng 0,45 s tương đương chuột phải.

### Độ nét bản đồ
| Mức | File trong `src/` |
|---|---|
| Max | `map.jpg` (bắt buộc) |
| High | `map-high.jpg` |
| Medium | `map-medium.jpg` |
| Low | `map-low.jpg` |
| Very Low | `map-verylow.jpg` |

- RAM tốn theo số pixel (rộng × cao × 4 byte), không theo số MB của file. Mức thấp phải giảm độ phân giải, chỉ nén mạnh hơn thì không đỡ sập.
- Mọi file phải cùng khung hình và tỉ lệ với `map.jpg`. Toạ độ track tính theo `map.jpg`.
- Vào app chọn mức trước rồi mới tải ảnh. Chỉ hiện mức có file.
- Trang sập thì lần sau mức đó bị đánh dấu và app gợi ý mức thấp hơn. Ảnh lỗi thì tự hạ một mức.
- Đổi trong Cài đặt > Bản đồ & Camera, hoặc ép bằng link `?map=max|high|medium|low|verylow` (bỏ qua màn chọn).
- Potato: không tải ảnh bản đồ, chỉ vẽ đường bờ biển (Natural Earth 110m cộng thêm đảo nhỏ lấy từ 50m như Chuuk) từ `src/data/land-awareness.js`. Vẫn chỉ cần `map.jpg` có mặt để đọc kích thước khung (chỉ tải đầu file), toạ độ track không đổi. Vẽ bằng `Path2D` dựng sẵn một lần, mỗi khung chỉ gom phần nhìn thấy và bỏ đảo nhỏ hơn 0,6 px nên không giật. Chọn ở màn hình đầu, trong Cài đặt, hoặc `?map=potato`.
