# Báo cáo kiểm thử tab Quản lý trước khi mở dùng thử

**Ngày:** 06-12-2026
**Phạm vi:** Tab **Quản lý cửa hàng** trên bản web prototype
**Mã nguồn nền:** `main` tại `c433537` (`Add cashier notification center`)

## 1. Kết luận

Tab Quản lý **đủ ổn định để mở cho bạn bè dùng thử theo dạng preview**, với dữ liệu thử và tài khoản có vai trò phù hợp. Trong vòng kiểm tra này, các luồng tổng quan, danh mục và ưu đãi, kho, báo cáo, cài đặt, phân quyền API và các thao tác ghi dữ liệu đều đạt kiểm thử tự động.

Đánh giá này không phải chứng nhận sẵn sàng vận hành cửa hàng thật. Một số tích hợp phần cứng và bên ngoài vẫn chưa được kiểm chứng hoặc chưa có trong sản phẩm: xác nhận chuyển khoản tự động từ ngân hàng, thiết bị rung chip vật lý và API của đối tác giao hàng.

## 2. Phạm vi đã kiểm tra

Tab Quản lý gồm năm khu vực chính và một công cụ kho nâng cao:

| Khu vực | Nội dung đã kiểm tra |
| --- | --- |
| Tổng quan | Tổng thu, số đơn, số món bán, giá vốn, doanh thu theo kênh, đối soát và đơn mới. |
| Thực đơn & ưu đãi | Tải danh mục, tạo ưu đãi, kiểm tra ưu đãi được xuất hiện trên màn hình khách. |
| Kho | Lọc nguyên liệu, nhập kho, chống ghi lặp khi bấm đúp, kiểm kê và giữ số đang nhập khi nhận đồng bộ. |
| Giá & định lượng | Lọc báo giá và định lượng; kiểm tra bố cục nút trong màn hình hẹp. |
| Báo cáo | Lọc sổ bán hàng, xuất CSV, đối chiếu hoàn tiền và chạy bài kiểm tra SQLite với 5.000 đơn mẫu. |
| Cài đặt cửa hàng | Lưu thông tin cửa hàng, thuế, tiền thuê và điện nước; kiểm tra dữ liệu còn nguyên sau tải lại. |

Kiểm tra API bao gồm ghi nhận tồn kho và hao hụt, sửa công thức, cấu hình cửa hàng, danh mục, ưu đãi, thành viên, chốt ca và kiểm soát vai trò. Các test thao tác dữ liệu trên fixture/cơ sở dữ liệu tách biệt; không ghi giao dịch thử vào kho dữ liệu cửa hàng production.

## 3. Kết quả kiểm thử

| Bộ kiểm thử | Kết quả | Thời gian | Phạm vi đáng chú ý |
| --- | ---: | ---: | --- |
| `npm test` | **34/34 đạt** | 135,1 giây | 15 kiểm thử API, 18 kiểm thử trình duyệt và 1 kiểm thử tải; bao gồm menu bán hàng, màn hình khách, quản lý, kho, báo cáo và bố cục thanh điều hướng quản lý ở chế độ mở/thu gọn. |
| `npm run test:release` | **7/7 đạt** | 32,6 giây | Mở két, chốt ca tự điền, cài đặt chi phí cố định, in và thao tác bán hàng. |

Tổng cộng **41 kiểm thử đạt** qua hai lệnh. Bài tải dùng 12 phiên thu ngân và 48 đơn; trong lần chạy mới nhất, SQLite nội bộ ghi nhận p50 328 ms và p95 402 ms.

### Sự cố trong lần chạy đầu

Lần chạy release đầu tiên cho kết quả 4/7 vì ba test tìm chuỗi thông báo trên toàn trang. Trung tâm thông báo mới lưu lại cùng nội dung toast, khiến Playwright thấy hai phần tử và báo lỗi strict mode. Nội dung trên giao diện vẫn được hiển thị đúng. Các selector đã được giới hạn về `#toastContainer`; chạy lại đạt 7/7.

## 4. Kiểm tra bản đang phục vụ

- Ở lần kiểm tra baseline trước khi phát hành thay đổi trong commit này, GitHub Pages trả HTTP 200 và nạp `app.js?v=23`, `styles.css?v=17`; trang có tab Quản lý.
- Endpoint health của API Vercel trả HTTP 200 với trạng thái `ready: true`.
- Kiểm tra trực tiếp chỉ đọc trang và health endpoint; không gửi thao tác ghi lên dữ liệu cửa hàng production.
- Browser test tự động xác nhận các nút kho không tràn khỏi viewport rộng 420 px và menu quản lý có thể thu gọn/mở rộng, ghi nhớ lựa chọn sau tải lại. Tôi chưa xác nhận trên nhiều mẫu máy POS cảm ứng vật lý.

## 5. Cập nhật DFD

`DFD.md` đã được mở rộng để mô tả trung tâm thông báo thu ngân, gồm:

- Tiến trình P6 nhận kết quả từ `showToast()`, hiển thị toast và cung cấp nút mở lại trung tâm.
- Kho D10 là `localStorage` key `cafe-notification-center-v1`, lưu tối đa 80 mục cùng nhóm, mức độ, thời gian và trạng thái đọc.
- Sự kiện `storage` cập nhật các tab cùng origin trong cùng hồ sơ trình duyệt.
- Sơ đồ ghi rõ lịch sử thông báo và dấu chưa đọc chưa đồng bộ qua API/Turso giữa các thiết bị.

DFD vẫn phân biệt chế độ dùng chung qua Vercel/Turso với chế độ cục bộ qua IndexedDB/BroadcastChannel, và giữ rõ các giới hạn tích hợp ngân hàng, chip vật lý và đối tác giao hàng.

## 6. Graphify

Đã cập nhật bản đồ Graphify theo kiểu incremental sau khi cập nhật DFD và báo cáo này. Các đầu ra được lưu trong `graphify-out/`, gồm `graph.json`, `GRAPH_REPORT.md` và `graph.html`. Thư mục `graphify-out/` đang là dữ liệu cục bộ chưa được commit vào Git.

## 7. Giới hạn còn lại và khuyến nghị

1. Lịch sử thông báo lưu ở trình duyệt, tối đa 80 mục. Dấu chưa đọc và lịch sử không tự chuyển sang thiết bị khác; đồng bộ thông báo đa thiết bị cần lưu trạng thái này ở máy chủ.
2. Kết quả test tải 5.000 đơn là bài kiểm tra dữ liệu mẫu trong SQLite WASM, không thay thế stress test nhiều nhân viên đồng thời trên hạ tầng production.
3. Chuyển khoản cần thu ngân đối chiếu/xác nhận; chưa có webhook ngân hàng. Mốc pha chế và giao đồ là trạng thái phần mềm; chưa điều khiển chip rung thật.
4. Nên mở preview với dữ liệu và tài khoản thử. Chỉ cấp vai trò Quản lý cho người cần sửa menu, ưu đãi, cấu hình và tồn kho dùng chung.

**Quyết định:** Có thể mời bạn bè dùng thử preview. Chưa nên dùng bản này làm hệ thống vận hành hoặc ghi nhận thanh toán thật cho cửa hàng.
