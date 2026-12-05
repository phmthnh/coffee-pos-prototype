# Quầy Cà Phê

Prototype bán hàng tại quầy, pha chế, nhận đồ bằng chip rung và quản lý dành cho vòng kiểm thử trước khi làm ứng dụng. [Mở bản GitHub Pages](https://phmthnh.github.io/coffee-pos-prototype/).

## Chạy và kiểm thử

- Chạy ở máy phát triển với `python -m http.server 8765 --bind 127.0.0.1` rồi mở [bản cục bộ](http://127.0.0.1:8765/). Trang và WebAssembly được phục vụ qua HTTP.
- **Bán hàng**. Chọn món và chip rung cho khách. Xem lại đơn trước khi xác nhận thu tiền. Nút **Quay lại sửa đơn** đóng bản xem trước và giữ nguyên giỏ.
- **Màn hình khách**. Mở bằng nút **Mở màn hình khách** hoặc **Sao chép link màn hình khách** sau khi đăng nhập ở quầy. Khách xem thực đơn và chạm món để xem ảnh, giới thiệu. Thu ngân nhập đơn và xác nhận thanh toán. Màn hình khách hiển thị giỏ, ưu đãi và phương thức thanh toán, rồi tự phát video không tiếng và ảnh món sau 45 giây quầy trống và màn hình không có thao tác. Chạm màn hình hoặc bắt đầu nhập đơn để trở về thực đơn. [Xem thực đơn](https://phmthnh.github.io/coffee-pos-prototype/customer.html).
- **Khách hàng**. Quản lý và quản trị đăng ký hồ sơ, tìm bằng tên hoặc số điện thoại, xem lịch sử đơn và hạng. Thu ngân có thể đăng ký thành viên tại quầy và gắn hồ sơ vào đơn. Từ 5/10/20 đơn có phát sinh thanh toán và chưa hoàn tiền, hạng Bạc/Vàng/Kim cương giảm 2%/5%/10% cho đơn tiếp theo. Hạng khởi điểm có thể được quản lý đặt cho hồ sơ.
- **Quản lý → Báo cáo**. Lọc giao dịch bán và hoàn tiền theo ngày ghi nhận và kênh hoặc tải CSV. Đơn bán lưu giá vốn và phí tại thời điểm ghi nhận. Mục P&L dự phóng dùng số liệu lịch sử mẫu và các tham số của prototype.
- **Quản lý → Giá & định lượng / Kho nguyên liệu**. Sửa công thức cỡ M, kiểm kê và cân đối chênh lệch bằng bút toán có lý do. Khi xác nhận hoàn tiền cho đơn chưa pha, quản lý có thể chọn hoàn lại nguyên liệu.
- **Quản lý → Giá & định lượng**. Nhập đơn giá VND theo đơn vị tồn kho, ngày và nguồn từ báo giá của nhà cung cấp. Báo giá mới nhất cập nhật giá tham chiếu. Nhập phiếu mua hàng để cập nhật giá WAC.
- **Quản trị → Cơ sở dữ liệu**. Chạy đối soát 100, 1.000 hoặc 5.000 đơn mẫu trên SQLite riêng. Bài kiểm thử kiểm tra số bản ghi, tổng tiền, chi tiết món và tính toàn vẹn. Có thể tải file SQLite của dữ liệu phiên làm việc.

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

- **Bán hàng → Chip rung** hiển thị đơn đang pha và đã sẵn sàng, rồi trả chip về danh sách trống khi đã giao. **Pha chế** hiển thị thẻ đơn và thời gian chờ. **Vận chuyển** gom đơn GrabFood và ShopeeFood, cho phép ghi người nhận, địa chỉ, mã đối tác, tài xế và xác nhận bàn giao sau khi pha xong.
- **Hiện VietQR** đưa số tiền và mã lên màn hình khách đã ghép. Thu ngân xác nhận sau khi đối chiếu tiền. **Thu tiền mặt** hiển thị số tiền và phương thức trên màn hình khách. Phiên dùng dữ liệu thật cần có tài khoản người nhận được thiết lập trong **Cài đặt chung**.
- **Quản lý → Thực đơn & ưu đãi** cho phép thêm món, dùng lại định lượng, sửa giá và ảnh, ẩn hoặc mở bán, và đặt lịch ưu đãi theo ngày. Trong phiên có đăng nhập, các chỉnh sửa này lưu dùng chung trên Turso. Ảnh minh họa mặc định được phục vụ cùng trang GitHub Pages.
- **In phiếu** và **In tem** mở hộp thoại in của trình duyệt. Chọn máy in và giấy phù hợp tại quầy. Nút **Mở két** ghi yêu cầu vào nhật ký. Người có quyền thực hiện mở két bằng chìa khóa.
- **Kết ca** tính cả số tiền nhập ở ô **Tiền mặt đếm ngoài bảng**. Kiểm tra số tiền thực đếm trước khi xác nhận chốt ca.

## Đăng nhập và dữ liệu dùng chung

Bản công khai dùng API Vercel và kho SQLite Turso đã kết nối. Mở **Đăng nhập** để làm việc với dữ liệu dùng chung. **Dùng dữ liệu mẫu** mở phiên kiểm thử riêng trên trình duyệt.

- Tài khoản khởi tạo là `admin`. Mật khẩu khởi tạo được cấu hình bằng biến nhạy cảm `CAFE_STAFF_KEY` trên Vercel và lưu riêng trên máy triển khai.
- Tại **Quản trị → Tài khoản**, quản trị viên cấp, khóa, đổi vai trò hoặc đặt mật khẩu cho tài khoản nhân viên. Đổi quyền hoặc mật khẩu thu hồi các phiên của tài khoản đó. Thao tác này được ghi trong **Nhật ký**.
- Giỏ nháp thuộc tài khoản nhân viên. Khi chuyển máy, đăng nhập cùng tài khoản để tiếp tục từ bản đã đồng bộ gần nhất. Mất mạng được báo trên thanh công cụ. Máy chủ xác nhận ghi giao dịch trước khi có phiếu.
- Hồ sơ VIP, điểm và tổng chi tiêu lưu trong Turso. Thu ngân tạo hồ sơ mới từ mục khách thành viên. Máy chủ cộng điểm một lần cho mỗi đơn.
- Màn hình quầy chỉ hiển thị thông tin nhận đồ như chip, số tiền và giờ dự kiến. Khi món sẵn sàng, nhân viên dùng bộ phát chip của quầy để rung chip vật lý và xác nhận thu hồi sau khi giao.

Để kiểm thử tại máy phát triển, dùng Node.js 24, đặt `CAFE_STAFF_KEY` và `PORT=8791`, rồi chạy `npm run shared`. Giao diện ở `http://127.0.0.1:8765` kết nối API kiểm thử ở `http://127.0.0.1:8791`. Có thể đặt `CAFE_SQLITE_FILE` để chọn tệp SQLite của máy chủ.
