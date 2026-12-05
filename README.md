# Quầy Cà Phê

Prototype bán hàng tại quầy, pha chế, nhận đồ bằng chip rung và quản lý dành cho vòng kiểm thử trước khi làm ứng dụng. [Mở bản GitHub Pages](https://phmthnh.github.io/coffee-pos-prototype/).

## Kiến trúc và luồng dữ liệu

[Mở DFD trên GitHub Pages](https://phmthnh.github.io/coffee-pos-prototype/data-flow.html) để xem sơ đồ trực quan. [Đọc hoặc tải bản Markdown](DFD.md) để tra cứu luồng chi tiết, kho dữ liệu và mã nguồn đối chiếu.

## Chạy và kiểm thử

- Chạy ở máy phát triển với `python -m http.server 8765 --bind 127.0.0.1` rồi mở [bản cục bộ](http://127.0.0.1:8765/). Trang và WebAssembly được phục vụ qua HTTP.
- **Bán hàng**. Trang mở thẳng vào quầy. Chạm thẻ món để chọn cỡ, đường, đá và topping. Mở **Chip và giờ nhận** để chọn chip cụ thể. **Quay lại sửa đơn** đóng bản xem trước thanh toán và giữ giỏ.
- **Thanh toán riêng**. Chọn món cho từng đơn theo yêu cầu của khách. Xác nhận thanh toán xong thì giỏ sẵn sàng cho đơn tiếp theo. Dùng **Lưu tạm** nếu cần giữ một đơn đang chờ.
- **Màn hình khách**. Bấm **Mở màn hình khách** để xem đơn trực tiếp trên một cửa sổ cùng trình duyệt. Khi dùng dữ liệu chung, vào **Công cụ → Sao chép link màn hình khách** để mở trên thiết bị khác. Khách có thể xem ảnh, giới thiệu và giá món. Khi quầy trống và màn hình không có thao tác trong 45 giây, video và ảnh quảng bá tự phát. [Xem thực đơn công khai](https://phmthnh.github.io/coffee-pos-prototype/customer.html).
- **Khách hàng**. Đăng ký, sửa hồ sơ, tìm bằng tên hoặc số điện thoại và xem lịch sử mua. Thu ngân có thể tạo hồ sơ và gắn vào đơn ngay tại quầy. Trong chế độ dữ liệu chung, từ 5/10/20 đơn đã thanh toán và chưa hoàn tiền, hạng Bạc/Vàng/Kim cương được giảm 2%/5%/10% cho đơn tiếp theo.
- **Quản lý → Báo cáo**. Lọc giao dịch bán và hoàn tiền theo ngày ghi nhận và kênh hoặc tải CSV. Đơn bán lưu giá vốn và phí tại thời điểm ghi nhận. Mục P&L dự phóng dùng số liệu lịch sử mẫu và các tham số của prototype.
- **Quản lý → Giá & định lượng / Kho nguyên liệu**. Sửa công thức cỡ M, kiểm kê và cân đối chênh lệch bằng bút toán có lý do. Khi xác nhận hoàn tiền cho đơn chưa pha, quản lý có thể chọn hoàn lại nguyên liệu.
- **Quản lý → Giá & định lượng**. Nhập đơn giá VND theo đơn vị tồn kho, ngày và nguồn từ báo giá của nhà cung cấp. Báo giá mới nhất cập nhật giá tham chiếu. Nhập phiếu mua hàng để cập nhật giá WAC.
- **Quản lý → Cài đặt cửa hàng**. Đổi tên quầy, số chip và thời gian chuẩn bị. Mở **Thuế và chi phí** khi cần chỉnh tham số báo cáo.

### Kiểm thử tự động

Với Node.js 24, chạy `npm ci`. Cài Chromium bằng `npx playwright-core install chromium` hoặc dùng Edge sẵn có trên Windows. Có thể đặt `QA_BROWSER_EXECUTABLE` thành đường dẫn tới trình duyệt Chromium tương thích.

| Lệnh | Phạm vi |
| --- | --- |
| `npm test` | API, trình duyệt và tải đồng thời |
| `npm run test:api` | Phân quyền, giỏ nháp, giao dịch, kho, thành viên, hoàn tiền, ca làm và sổ SQL |
| `npm run test:browser` | Bán hàng, menu khách cập nhật theo quầy, VietQR, quản lý, CSV và 5.000 đơn mẫu trên SQLite của trình duyệt |
| `npm run test:load` | 12 thu ngân, 48 đơn, số chip, tổng tiền và tính toàn vẹn SQLite |
| `npm run test:release` | Điều kiện phát hành cho mở két, in phiếu, in tem, chốt ca, lưu chi phí và thao tác bàn phím. Lệnh báo lỗi nếu còn điều kiện chưa đạt. |

Các ca tự động chạy trên máy cục bộ với SQLite trong bộ nhớ, tài khoản thử được tạo riêng và thông tin QR giả. Cần kiểm thử riêng với thiết bị in, két tiền, ngân hàng và môi trường Vercel/Turso trước khi vận hành thật.

## Cơ sở dữ liệu

Turso giữ dữ liệu hoạt động dùng chung. SQLite WebAssembly đọc dữ liệu được phép xem để hiển thị báo cáo. Chế độ dữ liệu mẫu dùng SQLite trong trình duyệt và lưu riêng theo hồ sơ trên thiết bị. Giá dùng số nguyên VND, tồn kho dùng đơn vị phần triệu và ngày báo cáo theo múi giờ Việt Nam.

[Kịch bản Microsoft SQL Server](database/fnb_sqlserver_schema_and_test.sql) thuộc thiết kế cho chặng ứng dụng có backend. Trang web dùng SQLite.

## Vận hành tại quầy

- **Bán hàng → Nhận đồ** hiển thị đơn đang pha và đã sẵn sàng, rồi trả chip về danh sách trống khi đã giao. **Pha chế** hiển thị thẻ đơn và thời gian chờ. **Vận chuyển** gom đơn GrabFood và ShopeeFood, cho phép ghi người nhận, địa chỉ, mã đối tác, tài xế và xác nhận bàn giao sau khi pha xong.
- **Hiện VietQR** đưa số tiền và mã lên màn hình khách đã ghép. Mọi thu ngân dùng tài khoản nhận tiền chung do máy chủ cấp. Thu ngân xác nhận sau khi đối chiếu tiền. **Thu tiền mặt** hiển thị số tiền và phương thức trên màn hình khách.
- **Quản lý → Thực đơn & ưu đãi** cho phép thêm món, dùng lại định lượng, sửa giá và ảnh, ẩn hoặc mở bán, và đặt lịch ưu đãi theo ngày. Trong phiên có đăng nhập, các chỉnh sửa này lưu dùng chung trên Turso. Ảnh minh họa mặc định được phục vụ cùng trang GitHub Pages.
- **In phiếu** và **In tem** mở hộp thoại in của trình duyệt. Chọn máy in và giấy phù hợp tại quầy. Nút **Mở két** ghi yêu cầu vào nhật ký. Người có quyền thực hiện mở két bằng chìa khóa.
- **Kết ca** tính cả số tiền nhập ở ô **Tiền mặt đếm ngoài bảng**. Kiểm tra số tiền thực đếm trước khi xác nhận chốt ca.

## Kết nối dữ liệu giữa các thiết bị

Bản công khai mặc định lưu đơn và hồ sơ trên trình duyệt. Dùng **Công cụ → Kết nối dữ liệu chung** nếu cần mở cùng dữ liệu trên nhiều thiết bị qua API Vercel và kho SQLite Turso.

- Tài khoản khởi tạo là `admin`. Mật khẩu khởi tạo được cấu hình bằng biến nhạy cảm `CAFE_STAFF_KEY` trên Vercel và lưu riêng trên máy triển khai.
- Kết nối cùng tài khoản quầy trên từng thiết bị. Giỏ nháp và đơn đã ghi được lưu qua Turso và tự cập nhật giữa các phiên. Trình duyệt nhớ phiên còn hiệu lực khi đóng và mở lại. Khi mất mạng lúc mở, hệ thống tự thử lại kết nối. Khi phiên hết hạn, kết nối lại cùng tài khoản để tiếp tục từ giỏ đã lưu.
- Thanh công cụ hiển thị khi đang đồng bộ hoặc mất kết nối. Máy chủ xác nhận ghi giao dịch trước khi có phiếu.
- Hồ sơ VIP, điểm và tổng chi tiêu lưu trong Turso. Thu ngân tạo hồ sơ mới từ mục khách thành viên. Máy chủ cộng điểm một lần cho mỗi đơn.
- Màn hình quầy chỉ hiển thị thông tin nhận đồ như chip, số tiền và giờ dự kiến. Khi món sẵn sàng, nhân viên dùng bộ phát chip của quầy để rung chip vật lý và xác nhận thu hồi sau khi giao.

Để kiểm thử tại máy phát triển, dùng Node.js 24, đặt `CAFE_STAFF_KEY` và `PORT=8791`, rồi chạy `npm run shared`. Giao diện ở `http://127.0.0.1:8765` kết nối API kiểm thử ở `http://127.0.0.1:8791`. Có thể đặt `CAFE_SQLITE_FILE` để chọn tệp SQLite của máy chủ.

Tài khoản VietQR của từng môi trường do biến `CAFE_VIETQR_ACCOUNT` cung cấp dưới dạng JSON gồm `bank` (BIN), `account` (số tài khoản), `owner` (chủ tài khoản) và `bankName`.
