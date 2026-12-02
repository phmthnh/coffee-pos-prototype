# Quầy Cà Phê

Prototype bán hàng, đặt món tại bàn, pha chế và quản lý dành cho vòng kiểm thử trước khi làm ứng dụng. [Mở bản GitHub Pages](https://phmthnh.github.io/coffee-pos-prototype/).

## Chạy và kiểm thử

- Chạy ở máy phát triển với `python -m http.server 8765 --bind 127.0.0.1` rồi mở [bản cục bộ](http://127.0.0.1:8765/). Trang và WebAssembly được phục vụ qua HTTP.
- **Bán hàng**. Chọn món và chip rung cho khách. Xem lại đơn trước khi xác nhận thu tiền. Nút **Quay lại sửa đơn** đóng bản xem trước và giữ nguyên giỏ.
- **Khách hàng**. Màn hình quầy hiển thị chip, giờ dự kiến và trạng thái mời nhận đồ. Chế độ dữ liệu mẫu có luồng đặt món để thử. **Đơn tại quầy** hiển thị giỏ POS. Dùng **Mở màn hình quầy** để kiểm tra đồng bộ ở tab thứ hai cùng trình duyệt. Tham số `view=guest` hiển thị riêng màn hình cho khách, ví dụ [đặt món bàn 09](https://phmthnh.github.io/coffee-pos-prototype/?role=customer&view=guest&table=B%C3%A0n%2009).
- **Quản lý → Báo cáo**. Lọc sổ bán hàng theo ngày và kênh hoặc tải CSV. Doanh thu, giá vốn theo BOM và phí được ghi tại thời điểm đặt đơn. Mô hình P&L nằm trong mục dự phóng với dữ liệu mẫu. Phí kênh, phí thanh toán và thuế sử dụng tham số của prototype.
- **Quản lý → Giá & định lượng**. Nhập đơn giá VND theo đơn vị tồn kho, ngày và nguồn từ báo giá của nhà cung cấp. Báo giá mới nhất cập nhật giá tham chiếu. Nhập phiếu mua hàng để cập nhật giá WAC.
- **Quản trị → Cơ sở dữ liệu**. Chạy đối soát 100, 1.000 hoặc 5.000 đơn mẫu trên SQLite riêng. Bài kiểm thử kiểm tra số bản ghi, tổng tiền, chi tiết món và tính toàn vẹn. Có thể tải file SQLite của dữ liệu phiên làm việc.

## Cơ sở dữ liệu

SQLite WebAssembly chạy trong trình duyệt và lưu bản nhị phân qua IndexedDB. Một lần ghi đơn gồm đơn hàng, chi tiết món, biến động tồn kho và trạng thái ứng dụng. Sổ bán hàng tổng hợp từ bảng `orders` và loại đơn mẫu. Giá dùng số nguyên VND, tồn kho dùng đơn vị phần triệu. Ngày báo cáo theo múi giờ Việt Nam.

Dữ liệu gắn với địa chỉ web và hồ sơ trình duyệt. Hai tab cùng địa chỉ và hồ sơ có thể đồng bộ. Đồng bộ giữa điện thoại và máy POS cần cơ sở dữ liệu dùng chung qua một API. Bản web mô phỏng thanh toán, kiểm soát vai trò và yêu cầu hóa đơn.

[Kịch bản Microsoft SQL Server](database/fnb_sqlserver_schema_and_test.sql) thuộc thiết kế cho chặng ứng dụng có backend. Trang web dùng SQLite.

## Vận hành tại quầy

- **Bán hàng → Chip rung** hiển thị đơn đang pha và đã sẵn sàng, rồi trả chip về danh sách trống khi đã giao. **Pha chế** hiển thị thẻ đơn và thời gian chờ. **Vận chuyển** gom đơn GrabFood và ShopeeFood, cho phép ghi người nhận, địa chỉ, mã đối tác, tài xế và xác nhận bàn giao sau khi pha xong.
- **Hiện VietQR** đưa số tiền và mã lên màn hình quầy. Thu ngân xác nhận sau khi đối chiếu tiền. **Thu tiền mặt** hiển thị số tiền và phương thức trên màn hình quầy. Mã QR mặc định là minh họa. Nếu nhập thông tin người nhận trong **Cài đặt chung**, ảnh VietQR được tạo bằng Quick Link.
- **Quản lý → Thực đơn & ưu đãi** cho phép thêm món, dùng lại định lượng, sửa giá và ảnh, ẩn hoặc mở bán, và đặt lịch ưu đãi theo ngày. Các chỉnh sửa này lưu trong SQLite của quầy. Ảnh minh họa mặc định được phục vụ cùng trang GitHub Pages.

## Đăng nhập và dữ liệu dùng chung

Bản công khai dùng API Vercel và kho SQLite Turso đã kết nối. Mở **Đăng nhập** để làm việc với dữ liệu dùng chung. **Dùng dữ liệu mẫu** mở phiên kiểm thử riêng trên trình duyệt.

- Tài khoản khởi tạo là `admin`. Mật khẩu khởi tạo được cấu hình bằng biến nhạy cảm `CAFE_STAFF_KEY` trên Vercel và lưu riêng trên máy triển khai.
- Quản trị viên cấp và khóa tài khoản tại **Quản trị → Tài khoản**. API kiểm tra phiên và vai trò trước khi đọc hoặc thay đổi dữ liệu. Vai trò gồm Thu ngân, Pha chế, Quản lý và Quản trị viên.
- Giỏ nháp thuộc tài khoản nhân viên. Khi chuyển máy, đăng nhập cùng tài khoản để tiếp tục từ bản đã đồng bộ gần nhất. Mất mạng được báo trên thanh công cụ. Máy chủ xác nhận ghi giao dịch trước khi có phiếu.
- Hồ sơ VIP, điểm và tổng chi tiêu lưu trong Turso. Thu ngân tạo hồ sơ mới từ mục khách thành viên. Máy chủ cộng điểm một lần cho mỗi đơn.
- Màn hình quầy chỉ hiển thị thông tin nhận đồ như chip, số tiền và giờ dự kiến. Khi món sẵn sàng, nhân viên dùng bộ phát chip của quầy để rung chip vật lý và xác nhận thu hồi sau khi giao.

Để kiểm thử tại máy phát triển, dùng Node.js 24, đặt `CAFE_STAFF_KEY` và `PORT=8791`, rồi chạy `npm run shared`. Giao diện ở `http://127.0.0.1:8765` kết nối API kiểm thử ở `http://127.0.0.1:8791`. Có thể đặt `CAFE_SQLITE_FILE` để chọn tệp SQLite của máy chủ.
