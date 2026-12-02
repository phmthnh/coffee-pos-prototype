# Quầy Cà Phê

Prototype bán hàng, đặt món tại bàn, pha chế và quản lý dành cho vòng kiểm thử trước khi làm ứng dụng. [Mở bản GitHub Pages](https://phmthnh.github.io/coffee-pos-prototype/).

## Chạy và kiểm thử

- Chạy ở máy phát triển với `python -m http.server 8765 --bind 127.0.0.1` rồi mở [bản cục bộ](http://127.0.0.1:8765/). Trang và WebAssembly được phục vụ qua HTTP.
- **Bán hàng**. Chọn một món, đổi cỡ ly, đường, đá, topping hoặc ghi chú. Chọn hình thức cho cả đơn. Thử thanh toán và kiểm tra thông tin ở **Pha chế**. Bấm vào một dòng trong giỏ để sửa.
- **Khách hàng**. Chọn **Đặt món**, chọn bàn, mở giỏ và gửi đơn thử nghiệm. **Đơn tại quầy** hiển thị giỏ POS. Dùng **Mở màn hình quầy** để kiểm tra đồng bộ ở tab thứ hai cùng trình duyệt. Tham số `view=guest` hiển thị riêng màn hình cho khách, ví dụ [đặt món bàn 09](https://phmthnh.github.io/coffee-pos-prototype/?role=customer&view=guest&table=B%C3%A0n%2009).
- **Quản lý → Báo cáo**. Lọc sổ bán hàng theo ngày và kênh hoặc tải CSV. Doanh thu, giá vốn theo BOM và phí được ghi tại thời điểm đặt đơn. Mô hình P&L nằm trong mục dự phóng với dữ liệu mẫu. Phí kênh, phí thanh toán và thuế sử dụng tham số của prototype.
- **Quản lý → Giá & định lượng**. Nhập đơn giá VND theo đơn vị tồn kho, ngày và nguồn từ báo giá của nhà cung cấp. Báo giá mới nhất cập nhật giá tham chiếu. Nhập phiếu mua hàng để cập nhật giá WAC.
- **Quản trị → Cơ sở dữ liệu**. Chạy đối soát 100, 1.000 hoặc 5.000 đơn mẫu trên SQLite riêng. Bài kiểm thử kiểm tra số bản ghi, tổng tiền, chi tiết món và tính toàn vẹn. Có thể tải file SQLite của dữ liệu phiên làm việc.

## Cơ sở dữ liệu

SQLite WebAssembly chạy trong trình duyệt và lưu bản nhị phân qua IndexedDB. Một lần ghi đơn gồm đơn hàng, chi tiết món, biến động tồn kho và trạng thái ứng dụng. Sổ bán hàng tổng hợp từ bảng `orders` và loại đơn mẫu. Giá dùng số nguyên VND, tồn kho dùng đơn vị phần triệu. Ngày báo cáo theo múi giờ Việt Nam.

Dữ liệu gắn với địa chỉ web và hồ sơ trình duyệt. Hai tab cùng địa chỉ và hồ sơ có thể đồng bộ. Đồng bộ giữa điện thoại và máy POS cần cơ sở dữ liệu dùng chung qua một API. Bản web mô phỏng thanh toán, kiểm soát vai trò và yêu cầu hóa đơn.

[Kịch bản Microsoft SQL Server](database/fnb_sqlserver_schema_and_test.sql) thuộc thiết kế cho chặng ứng dụng có backend. Trang web dùng SQLite.

## Vận hành tại quầy

- **Bán hàng → Bàn** gom bàn theo khu vực. **Pha chế** hiển thị thẻ đơn và thời gian chờ. **Vận chuyển** gom đơn GrabFood và ShopeeFood, cho phép ghi người nhận, địa chỉ, mã đối tác, tài xế và xác nhận bàn giao sau khi pha xong.
- **Hiện VietQR** đưa số tiền và mã lên màn hình quầy. Thu ngân xác nhận sau khi đối chiếu tiền. **Thu tiền mặt** hiển thị số tiền và phương thức trên màn hình quầy. Mã QR mặc định là minh họa. Nếu nhập thông tin người nhận trong **Cài đặt chung**, ảnh VietQR được tạo bằng Quick Link.
- **Quản lý → Thực đơn & ưu đãi** cho phép thêm món, dùng lại định lượng, sửa giá và ảnh, ẩn hoặc mở bán, và đặt lịch ưu đãi theo ngày. Các chỉnh sửa này lưu trong SQLite của quầy. Ảnh minh họa mặc định được phục vụ cùng trang GitHub Pages.

## VIP dùng chung và màn hình quầy từ xa

Backend dùng SQLite qua Turso trên Vercel. Dự án Vercel cần `TURSO_DATABASE_URL` và `TURSO_AUTH_TOKEN` do tích hợp Turso cấp, cùng `CAFE_STAFF_KEY` ngẫu nhiên từ 24 ký tự lưu dưới dạng biến môi trường nhạy cảm. API tự tạo bảng hồ sơ VIP, giao dịch tích điểm và phiên hiển thị thanh toán khi khởi tạo. Cổng tra cứu và cập nhật hồ sơ cần khóa nhân viên. Khách ở màn hình quầy từ xa chỉ thấy phương thức, mã đơn và số tiền của phiên hiển thị ngắn hạn.

Ở mỗi quầy, mở **Cài đặt → Hệ thống dùng chung**, nhập địa chỉ HTTPS của backend và khóa để mở phiên. Tạo hoặc sửa VIP từ **Thêm khách thành viên**. Điểm được ghi một lần cho mỗi mã đơn, kể cả khi một yêu cầu được gửi lại.

Để kiểm thử tại máy phát triển, dùng Node.js 24, đặt `CAFE_STAFF_KEY` rồi chạy `npm run shared`. Backend lắng nghe ở `http://127.0.0.1:8788`. Có thể đặt `CAFE_SQLITE_FILE` để chọn nơi lưu tệp SQLite máy chủ. Mở giao diện từ `http://127.0.0.1:8765` rồi nhập địa chỉ backend này trong cài đặt.
