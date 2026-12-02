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
