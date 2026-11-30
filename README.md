# Highlands / The Coffee House Enterprise F&B POS & ERP (Web Prototype)

Bản thử nghiệm tương tác trên Web (**Kế hoạch 1: Web Prototype / Interactive MVP**) cho hệ thống phần mềm quản lý chuỗi cửa hàng F&B (mô hình Highlands Coffee / The Coffee House), sẵn sàng triển khai trên **GitHub Pages** và làm chuẩn UX/UI + công thức nghiệp vụ cho **Kế hoạch 2: Hệ thống Production trên Visual Studio (.NET 9 + Microsoft SQL Server)**.

---

## 1. Tính Năng Nổi Bật & Hệ Sinh Thái 4 Vai Trò

1. **☕ 1. Nhân Viên Bán Hàng / Thu Ngân / Pha Chế (`POS & KDS`)**:
   - **Thao tác kép (Hybrid Touch + Mouse/Keyboard)**: Vùng chạm cảm ứng lớn `>= 48x48px`, chọn nhanh Size `S/M/L`, `% Đường`, `% Đá`, `7 loại Topping`, Ghi chú món, Nút cảm ứng `⋮` & Click chuột phải Context Menu.
   - **Hệ thống Phím tắt Toàn cục (`F1–F12`)**:
     - `F1`: Focus tìm món & gõ mã tắt SKU (`psd`, `tsv`, `tdcs`, `ftx`, `bmq`) + `Enter` để thêm món tức thì.
     - `F2`: Tra cứu khách hàng thành viên (CRM Loyalty).
     - `F3`: Chuyển kênh bán (`Tại quán` / `Mang đi` / `GrabFood 22%` / `ShopeeFood 20%`).
     - `F4`: Sơ đồ bàn & Gộp bàn.
     - `F5`: Đồng bộ Giá thị trường nguyên liệu mới nhất.
     - `F6`: Áp dụng Voucher khuyến mãi.
     - `F7`: Tách Bill (theo món hoặc chia đều theo đầu người).
     - `F8`: Lưu tạm đơn hàng & Khôi phục từ danh sách đơn lưu tạm.
     - `F9` / `F10`: Thanh toán Tiền mặt / VietQR động, tự động trừ kho BOM & đẩy xuống KDS.
     - `F11`: Mở két đựng tiền (cần PIN Quản lý).
     - `F12`: Kết ca Z-Report & Kiểm đếm tiền mặt theo mệnh giá.
   - **Màn hình KDS Quầy Bar**: Đếm giờ SLA (Xanh / Vàng / Đỏ), Gom món cùng loại (`Batch View`), In tem dán ly (`Ly X/N`), lưu thời gian pha chế thực tế khi bấm `Bump`.

2. **📱 2. Khách Hàng (`CFD & QR Order`)**:
   - **Màn hình phụ tại quầy (CFD)**: Đồng bộ giỏ hàng thời gian thực từ máy POS (hỗ trợ mở 2 cửa sổ đồng bộ qua `BroadcastChannel`), hiển thị mã **VietQR động** & gợi ý Upsell nâng Size L.
   - **QR Order tại bàn**: Đầy đủ **22 món** theo danh mục, tùy chỉnh `Size / % Đường / % Đá / Topping`, tra cứu điểm thành viên VIP, gửi đơn độc lập xuống KDS không ảnh hưởng giỏ POS thu ngân, và yêu cầu xuất Hóa đơn điện tử VAT.

3. **📊 3. Người Quản Lý Cửa Hàng (`Kho / BOM / Giá Thị Trường / Lương / P&L`)**:
   - **Định lượng BOM 3 tầng & Giá Thị trường Động (`Dynamic COGS`)**: Theo dõi và cập nhật trực tiếp giá thị trường nguyên liệu đầu vào, đối chiếu `Giá vốn Bình quân gia quyền (WAC)` vs. `Giá vốn Thị trường mới nhất`, cảnh báo trượt giá (`Price Creep Alert`).
   - **Kho Nhập-Xuất-Tồn & Đối chiếu Hao hụt (`AvT Variance`)**: Tự động trừ kho 6 chữ số thập phân theo BOM, nhập kho PO tính lại WAC, ghi nhận xuất hủy & kiểm kê thực tế.
   - **Bảng công & Tính lương tự động**: Lương cơ bản/giờ + Tăng ca OT + Phụ cấp + Thưởng KPI + BHXH DN (`21.5%`) & Khấu trừ NV (`10.5%`) -> Thực lĩnh.
   - **Báo cáo Tài chính Lãi/Lỗ (`P&L Statement - 11 chỉ tiêu`)**: Bóc tách chuẩn Thuế GTGT đầu ra (`VAS 14`), giá vốn BOM + hao hụt kho, lương nhân sự, chi phí bán hàng theo kênh, chi phí cố định (mặt bằng, điện nước, khấu hao) và Thuế (GTGT khấu trừ + TNDN 20% hoặc Thuế khoán HKD 4.5%).

4. **🛡️ 4. Quản Trị Hệ Thống (`System Admin`)**:
   - **Ma trận phân quyền RBAC** (8 nhóm quyền kiểm soát + **Mã PIN Quản lý mặc định: `1234`**).
   - **Giám sát đồng bộ đa chi nhánh (`Cloud-Edge Sync`)** & **Nhật ký hệ thống bất biến (`Audit Logs` Before/After JSON Diff)**.
   - **Cấu hình Thuế suất (`8%` / `10%` / `4.5% HKD`) & Chi phí cố định OPEX**.

---

## 2. Cấu Trúc Thư Mục & Cơ Sở Dữ Liệu SQL Server

- `index.html`, `styles.css`, `db-seed.js`, `app.js`: Mã nguồn Web Prototype thuần (chạy trực tiếp trên trình duyệt / GitHub Pages, không cần build step).
- `.nojekyll`: Cấu hình tắt Jekyll trên GitHub Pages.
- [`database/fnb_sqlserver_schema_and_test.sql`](database/fnb_sqlserver_schema_and_test.sql): Kịch bản T-SQL chuẩn **Microsoft SQL Server** gồm 18 bảng dữ liệu, View `vw_MenuDynamicCosting`, các Stored Procedures (`sp_CreatePurchaseOrderReceipt`, `sp_CheckoutPosOrder`, `sp_CalculateRealtimePnLReport`) và 6 Test Suites kiểm chứng tự động.
