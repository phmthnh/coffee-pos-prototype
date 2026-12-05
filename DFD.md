# Data Flow Diagram · Quầy Cà Phê

Tài liệu này mô tả luồng dữ liệu **đang được triển khai trong mã nguồn**, dùng làm bản đồ cho bảo trì và kiểm thử. Sơ đồ Mermaid được hiển thị trực tiếp trên GitHub. Các luồng dưới đây phản ánh các trang quầy, trang khách, API dùng chung và các cơ sở dữ liệu hiện có.

## Phạm vi và quy ước

- **Quầy POS, Quản lý, Pha chế** là các khu vực trên giao diện nhân viên. Thu ngân chọn món và xác nhận giao dịch. Khách xem thực đơn, đơn đang chọn và thông tin thanh toán trên màn hình riêng.
- **Chế độ dữ liệu chung** lưu trạng thái dùng chung vào SQLite qua Turso. GitHub Pages phục vụ ứng dụng tĩnh và Vercel phục vụ API.
- **Chế độ cục bộ** lưu SQLite WebAssembly trong IndexedDB của trình duyệt. Dữ liệu này không tự đồng bộ sang Turso hoặc thiết bị khác. BroadcastChannel hỗ trợ đồng bộ giữa các tab cùng trình duyệt.
- **Trung tâm thông báo thu ngân** lưu tối đa 80 thông báo trong `localStorage` của trình duyệt. Các tab cùng origin nhận sự kiện `storage`; lịch sử và trạng thái đã đọc hiện chưa đồng bộ lên Turso hoặc sang thiết bị khác.
- Ký hiệu `E` là tác nhân hoặc hệ thống bên ngoài, `P` là tiến trình, `D` là kho dữ liệu. Nhãn `F` định danh luồng để tiện truy chiếu.

## DFD mức 0 · Sơ đồ ngữ cảnh

```mermaid
flowchart LR
    CASHIER["E1 · Thu ngân"]
    CUSTOMER["E2 · Khách hàng và màn hình khách"]
    BARISTA["E3 · Nhân viên pha chế"]
    MANAGER["E4 · Nhà quản lý"]
    BANK["E5 · Ứng dụng ngân hàng của khách"]
    COURIER["E6 · Đối tác giao hàng và tài xế"]
    SUPPLIER["E7 · Nhà cung cấp"]
    POS(("P0 · Quầy Cà Phê POS"))

    CASHIER -->|"F1 · Món, tùy chỉnh, khách thành viên, thanh toán, ca làm"| POS
    POS -->|"F2 · Giỏ, tổng tiền, QR, trạng thái đơn, lịch sử và kết quả thao tác"| CASHIER
    POS -->|"F3 · Thực đơn, giới thiệu món, khuyến mãi, đơn đang chọn, QR và trạng thái nhận đồ"| CUSTOMER
    CUSTOMER -->|"F4 · Thông tin đăng ký thành viên và yêu cầu được nói với thu ngân"| CASHIER
    CUSTOMER -->|"F5 · Yêu cầu thanh toán bằng chuyển khoản"| BANK
    BANK -->|"F6 · Kết quả chuyển tiền hiển thị trong ứng dụng ngân hàng của khách"| CUSTOMER
    BARISTA -->|"F7 · Cập nhật pha chế, ưu tiên, sẵn sàng và giao đồ"| POS
    POS -->|"F8 · Phiếu pha chế, ghi chú, chip và thời gian dự kiến"| BARISTA
    MANAGER -->|"F9 · Món, giá, ưu đãi, công thức, tồn kho, nhà cung cấp, báo cáo và ca"| POS
    POS -->|"F10 · Báo cáo, lịch sử bán, tình trạng kho và kết quả vận hành"| MANAGER
    COURIER -->|"F11 · Thông tin tài xế và giao nhận do nhân viên nhập"| CASHIER
    CASHIER -->|"F12 · Thông tin bàn giao được nhân viên cung cấp cho đối tác"| COURIER
    SUPPLIER -->|"F13 · Báo giá và chứng từ nhập hàng do quản lý nhập"| MANAGER
```

**Giới hạn tích hợp bên ngoài.** Ứng dụng tạo QR chuyển khoản từ tài khoản nhận tiền dùng chung. Khách thanh toán qua ứng dụng ngân hàng và thu ngân xác nhận sau khi đối chiếu. Hiện không có webhook hay API ngân hàng xác nhận giao dịch về POS. Thông tin đối tác giao hàng được nhân viên nhập trong ứng dụng, không có kết nối API của GrabFood hoặc ShopeeFood. Thao tác rung chip vật lý cũng chưa được nối trực tiếp với thiết bị phần cứng trong mã nguồn.

## DFD mức 1 · Các tiến trình và kho dữ liệu

Sơ đồ dưới đây thể hiện luồng khi các thiết bị được kết nối dữ liệu chung. Các màn hình nhân viên dùng cùng giao diện và API, dữ liệu hiển thị được giới hạn theo vai trò ở máy chủ.

```mermaid
flowchart LR
    CASHIER["E1 · Thu ngân"]
    BARISTA["E2 · Pha chế và giao đồ"]
    MANAGER["E3 · Quản lý"]
    GUEST["E4 · Màn hình khách riêng"]
    BANK["E5 · Ngân hàng của khách"]

    P1(("P1 · Giao diện nhân viên trên GitHub Pages"))
    P2(("P2 · API dùng chung trên Vercel<br/>đăng nhập, kiểm tra vai trò và phiên bản"))
    P3(("P3 · Thực thi thao tác<br/>giỏ riêng, chốt đơn, ca và trạng thái cửa hàng"))
    P4(("P4 · Phục vụ thực đơn và màn hình khách"))
    P5(("P5 · Chiếu dữ liệu cho báo cáo và lịch sử"))
    P6(("P6 · Toast và trung tâm thông báo thu ngân"))

    D1[("D1 · Turso cafe_shop<br/>trạng thái cửa hàng và revision")]
    D2[("D2 · Sổ nghiệp vụ<br/>đơn, thao tác, giao nhận, hoàn tiền, audit")]
    D3[("D3 · Thành viên VIP<br/>vip_members, vip_credits")]
    D4[("D4 · Tài khoản, phiên và mã ghép màn hình")]
    D5[("D5 · counter_displays<br/>ảnh chụp thanh toán có hạn dùng")]
    D6[("D6 · CAFE_VIETQR_ACCOUNT<br/>biến môi trường Vercel")]
    D7[("D7 · SQLite WASM báo cáo<br/>bộ nhớ trình duyệt ở chế độ chung")]
    D9[("D9 · Thông số kết nối và bootstrap key<br/>biến môi trường Vercel")]
    D10[("D10 · Lịch sử thông báo cục bộ<br/>localStorage theo trình duyệt")]

    CASHIER -->|"F1 · Tìm món, sửa giỏ, xác nhận thanh toán"| P1
    BARISTA -->|"F2 · Tiến độ, ưu tiên, hoàn tất pha chế"| P1
    MANAGER -->|"F3 · Sửa danh mục, ưu đãi, công thức, kho, báo cáo"| P1
    P1 -->|"F4 · Đọc/ghi, giỏ nháp, bản xem trước thanh toán và token phiên"| P2
    P2 -->|"F5 · Đọc trạng thái cửa hàng và giỏ của nhân viên"| D1
    D1 -->|"F6 · Trạng thái mới nhất và revision"| P3
    P2 -->|"F7 · Thao tác đã kiểm tra và hợp lệ"| P3
    P3 -->|"F8 · Ghi trạng thái, giỏ, menu, kho, ca và đơn"| D1
    P3 -->|"F9 · Ghi sổ đơn, thao tác, giao nhận, hoàn tiền và nhật ký"| D2
    P3 -->|"F10 · Cộng điểm một lần cho đơn thành viên"| D3
    D3 -->|"F11 · Hồ sơ, điểm, hạng và lịch sử thành viên"| P3
    P2 <-->|"F12 · Tra cứu và cập nhật hồ sơ VIP"| D3
    P2 <-->|"F13 · Đăng nhập, phiên nhân viên, liên kết màn hình"| D4
    D6 -->|"F14 · Cấp thông tin tài khoản nhận tiền"| P2
    P2 -->|"F15 · Snapshot trạng thái cửa hàng cho trang nhân viên"| P1
    P4 -->|"F16 · Đọc /catalog, /pickup hoặc /display"| P2
    P2 -->|"F17 · Mã màn hình, menu công khai, chip, ETA và đơn"| P4
    P2 -->|"F18 · Lưu hoặc xóa bản xem trước thanh toán"| D5
    D5 -->|"F19 · Bản xem trước còn hạn"| P4
    P1 -->|"F20 · Chuyển snapshot nhận được sang mô hình báo cáo"| P5
    P5 -->|"F21 · Bản chiếu SQLite trong trang trình duyệt"| D7
    D7 -->|"F22 · Tổng hợp doanh số, chi phí, kho và hoàn tiền"| P5
    P5 -->|"F23 · Báo cáo cho giao diện quản lý"| P1
    P2 <-->|"F24 · Đọc biến khởi tạo, kết nối Turso và cấu hình phiên"| D9
    P1 -->|"F25 · Yêu cầu lịch sử mua thành viên"| P2
    D2 -->|"F26 · Sổ đơn để dựng lịch sử mua thành viên"| P2
    P2 -->|"F27 · Lịch sử đơn của thành viên"| P1
    P4 -->|"F28 · Menu, chi tiết món, tổng tiền, QR và trạng thái nhận"| GUEST
    GUEST -->|"F29 · Dữ liệu đăng ký hoặc thông tin khách nói với thu ngân"| CASHIER
    GUEST -->|"F30 · Khách quét mã và chuyển tiền bằng ứng dụng ngân hàng"| BANK
    P1 -->|"F31 · Kết quả thao tác và nội dung toast"| P6
    CASHIER -->|"F32 · Mở trung tâm, lọc nhóm, đánh dấu đã đọc"| P6
    P6 -->|"F33 · Toast, số chưa đọc và lịch sử theo nhóm"| CASHIER
    P6 <-->|"F34 · Đọc/ghi nội dung, loại, nhóm, thời gian và readAt"| D10
```

### Từ điển kho dữ liệu

| Mã | Kho và nội dung | Vai trò trong hệ thống |
| --- | --- | --- |
| D1 | Turso `cafe_shop` lưu tài liệu trạng thái quầy, revision và thao tác gần nhất | Nguồn trạng thái dùng chung. Gồm giỏ theo từng thu ngân, đơn, thực đơn, ưu đãi, công thức, kho, ca và vận chuyển. |
| D2 | `cafe_operations`, `cafe_order_ledger`, `cafe_fulfillment_events`, `cafe_refunds`, `cafe_account_audit` | Chống lặp thao tác và lưu sổ đơn, các mốc giao nhận, hoàn tiền và audit. |
| D3 | `vip_members`, `vip_credits` | Lưu hồ sơ, điểm, tổng chi tiêu và giao dịch cộng điểm; khóa theo số điện thoại và mã đơn. |
| D4 | `staff_accounts`, `staff_sessions`, `counter_screens`, `login_throttle` | Danh tính nhân viên, phiên, giới hạn đăng nhập và liên kết màn hình khách. |
| D5 | `counter_displays` | Trạng thái thanh toán dự kiến trên màn hình khách. Dữ liệu hết hạn sau 5 phút. |
| D6 | Biến môi trường Vercel `CAFE_VIETQR_ACCOUNT` | Nguồn tài khoản VietQR dùng chung. API đọc thông tin này để tạo nội dung QR và kiểm tra người nhận. |
| D7 | SQLite WASM `cloudDb` trong bộ nhớ trang | Bảng chiếu từ snapshot dùng chung để đọc báo cáo. Không phải kho SQL dùng chung và được dựng lại từ trạng thái máy chủ. |
| D8 | SQLite WASM trong IndexedDB trình duyệt | Kho dữ liệu của chế độ cục bộ. Lưu trạng thái và các bảng đơn, nguyên liệu, giá tham chiếu, hoàn tiền và bút toán kho trên hồ sơ trình duyệt. |
| D9 | Biến môi trường Vercel `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `CAFE_STAFF_KEY` | Cấu hình kết nối kho dùng chung và khóa tạo tài khoản/phiên ở API. Không gửi xuống trình duyệt. |
| D10 | `localStorage` key `cafe-notification-center-v1` | Tối đa 80 toast đã phát, loại, nhóm, thời điểm và trạng thái đã đọc. Chỉ chia sẻ giữa các tab cùng origin trong một hồ sơ trình duyệt; không đồng bộ liên thiết bị. |

Ở chế độ phát triển, `server/start.mjs` chạy cùng handler với một tệp SQLite cục bộ. Cấu hình VietQR cục bộ khi không có biến môi trường là giá trị trong cài đặt cửa hàng. Tài khoản dùng chung của production được cấu hình trên Vercel.

## DFD mức 2 · Lập đơn, thanh toán và hiển thị khách

```mermaid
sequenceDiagram
    actor C as Thu ngân
    participant POS as Giao diện POS
    participant API as API Vercel
    participant Shop as Turso cafe_shop
    participant Display as Turso counter_displays
    participant Guest as Màn hình khách
    actor Bank as Ứng dụng ngân hàng

    C->>POS: Chọn món và tùy chỉnh theo yêu cầu khách
    POS->>API: Đọc /payment-account nếu chọn VietQR
    API-->>POS: Tài khoản nhận tiền dùng chung
    POS->>API: Gửi bản xem trước, mã đơn, số tiền và mã dòng món
    API->>Shop: Đọc lại giỏ và tính tổng hiện tại
    Shop-->>API: Giỏ và revision hiện tại
    API->>Display: Ghi bản xem trước hợp lệ, hết hạn trong 5 phút
    Guest->>API: Đọc /display/{mã ghép} định kỳ
    API->>Shop: Đọc giỏ và kiểm tra revision, tổng tiền
    API->>Display: Đọc thông tin thanh toán đang chờ
    API-->>Guest: Món, số lượng, tổng tiền, trạng thái và QR
    opt Khách chọn chuyển khoản
        Guest->>Bank: QR có số tiền và nội dung chuyển khoản
        Bank-->>Guest: Kết quả hiển thị trong ứng dụng ngân hàng
        C->>POS: Đối chiếu và xác nhận thanh toán
    end
    opt Khách chọn tiền mặt
        C->>POS: Nhận tiền mặt và xác nhận thanh toán
    end
    POS->>API: checkoutActiveCart, tổng dự kiến, chip và operationId
    API->>Shop: Kiểm tra revision/giỏ rồi ghi đơn và hàng đợi pha chế
    API->>API: Ghi sổ đơn, sự kiện và điểm VIP nếu có
    API-->>POS: Trạng thái lưu thành công và đơn tiếp theo
    Guest->>API: Đọc trạng thái màn hình theo mã ghép
    API-->>Guest: Đơn đã ghi nhận, số tiền và trạng thái
```

Ứng dụng ngân hàng không gửi trạng thái giao dịch trực tiếp vào POS. QR được dựng trên máy thu ngân và màn hình khách từ cùng bản xem trước. Trước khi lưu đơn, API tính lại số tiền để từ chối bản xem trước có giỏ hoặc tổng tiền đã đổi. Khi xác nhận, API ghi trạng thái cửa hàng và sổ giao dịch với cùng mã thao tác.

## DFD mức 2 · Trung tâm thông báo thu ngân

```mermaid
flowchart LR
    CASHIER["Thu ngân"]
    POS(("P1 · Ứng dụng nhân viên"))
    CENTER(("P6 · Toast và trung tâm thông báo"))
    STORE[("D10 · localStorage<br/>tối đa 80 mục")]
    OTHER["Tab khác cùng origin trên cùng trình duyệt"]

    CASHIER -->|"Thao tác bán hàng, quản lý hoặc vận hành"| POS
    POS -->|"showToast: tiêu đề, nội dung, mức độ"| CENTER
    CENTER -->|"Toast tạm thời, nhãn nhóm và nút mở trung tâm"| CASHIER
    CASHIER -->|"Mở lại, lọc đơn/kho/khách/hệ thống, đánh dấu đã đọc"| CENTER
    CENTER <-->|"Lưu và tải tối đa 80 mục cùng readAt"| STORE
    STORE -->|"Sự kiện storage cùng origin"| OTHER
    OTHER -->|"Tải lại trạng thái trung tâm"| STORE
```

Thông báo được phân nhóm tại giao diện theo nội dung toast; các nhóm hiện có là đơn hàng, kho và hàng hóa, khách hàng, hệ thống. Toast tự ẩn sau thời gian ngắn nhưng bản ghi vẫn còn trong lịch sử cục bộ. Huy hiệu và trạng thái đã đọc dựa trên cùng lịch sử này. Vì D10 nằm trong trình duyệt, bản ghi không được ghi vào API/Turso; việc chuyển sang thiết bị khác không mang theo lịch sử thông báo.

## DFD mức 2 · Đồng bộ nhiều thiết bị và chế độ cục bộ

### Khi kết nối dữ liệu chung

```mermaid
flowchart LR
    POS1["Thiết bị thu ngân A"] -->|"Đọc trạng thái, ghi thao tác"| API(("API dùng chung"))
    POS2["Thiết bị thu ngân B"] -->|"Đọc trạng thái, ghi thao tác"| API
    KDS["Thiết bị pha chế"] -->|"Đọc đơn, ghi tiến độ"| API
    MGR["Thiết bị quản lý"] -->|"Đọc và cập nhật vận hành"| API
    GUEST["Thiết bị màn hình khách"] -->|"Đọc mã ghép và snapshot"| API
    API -->|"Commit có điều kiện theo revision"| TURSO[("Turso · SQLite")]
    TURSO -->|"Snapshot và revision mới"| API
    API -->|"Snapshot cập nhật"| POS1
    API -->|"Snapshot cập nhật"| POS2
    API -->|"Đơn và trạng thái bếp"| KDS
    API -->|"Trạng thái và sổ thành viên"| MGR
    API -->|"Thông tin màn hình được phép xem"| GUEST
```

Các quầy thăm dò trạng thái máy chủ định kỳ khoảng 2,5 giây khi tab đang hoạt động. Màn hình khách ghép qua API đọc theo mã màn hình. Máy chủ kiểm tra revision trước khi ghi và so sánh mã phiên bản giỏ trước khi nhận lệnh nháp. Nếu hai máy sửa cùng một giỏ thu ngân, máy chủ từ chối lệnh cũ để giao diện tải trạng thái mới.

### Khi dùng dữ liệu cục bộ

```mermaid
flowchart LR
    POS["POS trong trình duyệt"] <-->|"Đọc và lưu trạng thái"| SQLITE[("D8 · SQLite WASM")]
    SQLITE <-->|"Nhị phân SQLite"| IDB[("IndexedDB · theo hồ sơ trình duyệt")]
    POS <-->|"Báo thay đổi giữa các tab"| BC1["BroadcastChannel<br/>fnb-sql-changes"]
    CASHIER["Tab bán hàng"] <-->|"Giỏ, thanh toán, menu và đơn"| BC2["BroadcastChannel<br/>cafe-screen-{mã}" ]
    BC2 <-->|"Snapshot chỉ đọc"| GUEST["Tab màn hình khách"]
```

Ở chế độ này IndexedDB lưu cơ sở dữ liệu trình duyệt, còn BroadcastChannel chuyển thông báo giữa các tab cùng origin. Chế độ cục bộ không tạo đồng bộ liên thiết bị hoặc bản sao trên máy chủ. Để dùng chung nhiều thiết bị, các quầy phải kết nối cùng API Vercel và Turso.

## Các luồng vận hành cần truy chiếu

| Luồng | Nguồn → đích | Dữ liệu chính | Mã nguồn |
| --- | --- | --- | --- |
| Đồng bộ quầy | POS ↔ API ↔ `cafe_shop` | Đọc snapshot, revision, thao tác có mã idempotency, giỏ riêng theo tài khoản | `cloud-store.js`, `server/shared.mjs`, `server/store.mjs` |
| Menu khách | API `/catalog` → màn hình khách | Tên món, mô tả, giá, ảnh, ưu đãi đang công bố | `customer-screen.js`, `server/store.mjs` |
| Thanh toán trên màn hình | POS → `/display/{id}` → màn hình ghép | Món, số tiền, QR hoặc tiền mặt, trạng thái đơn | `operations.js`, `counter-view.js`, `server/shared.mjs` |
| Đơn đã chốt | `checkoutActiveCart` → trạng thái quầy và sổ đơn | Món, lựa chọn món, tổng, phương thức, chip và nhân viên | `app.js`, `db-seed.js`, `server/store.mjs` |
| Pha chế và nhận đồ | Nhân viên → thao tác KDS → trạng thái đơn | Phiếu pha, ghi chú, ưu tiên, sẵn sàng, chip và đã giao | `operations.js`, `db-seed.js`, `server/store.mjs` |
| Thành viên | Thu ngân/quản lý ↔ API ↔ bảng VIP | Hồ sơ, số điện thoại, hạng, điểm, chi tiêu, lịch sử đơn | `server/shared.mjs`, `server/loyalty.mjs` |
| Quản lý và báo cáo | Giao diện quản lý ← snapshot → SQLite báo cáo | Món, giá, ưu đãi, kho, chi phí, đơn, hoàn tiền và ca | `operations.js`, `sql-engine.js`, `db-seed.js` |
| Hoàn tiền và hủy | Nhân viên/quản lý → API → sổ giao dịch | Lý do, trạng thái yêu cầu, hoàn tiền, ghi nhận lại kho và đảo điểm | `operations.js`, `db-seed.js`, `server/store.mjs` |
| Thông báo thu ngân | `showToast()` → toast/trung tâm thông báo ↔ localStorage | Mức độ, nhóm, tiêu đề, nội dung và trạng thái đọc; tối đa 80 mục | `app.js`, `index.html`, `styles.css` |

## Lưu ý khi dùng sơ đồ

- Sơ đồ là **DFD mức logic và triển khai**, không phải sơ đồ quan hệ ERD. D1 lưu phần lớn trạng thái nghiệp vụ dưới dạng một tài liệu JSON; các sổ giao dịch và thành viên VIP được chuẩn hóa thành bảng SQL riêng.
- `database/fnb_sqlserver_schema_and_test.sql` là kịch bản thiết kế SQL Server riêng. Nó không phải đường ghi dữ liệu của phiên bản web hiện tại, vốn dùng SQLite/Turso và SQLite WebAssembly.
- Trang menu công khai có thể đọc danh mục và ưu đãi. Các thay đổi nghiệp vụ dùng chung cần phiên nhân viên hợp lệ qua API.
- Trung tâm thông báo là lịch sử giao diện theo trình duyệt, không phải hàng đợi thông báo máy chủ. Dấu chưa đọc trên thiết bị khác không được đảm bảo vì D10 chưa đồng bộ với Turso.
- Mọi mốc “sẵn sàng”, “đã báo khách”, “ưu tiên” hoặc “đã giao” trong DFD là trạng thái phần mềm. Thiết bị rung chip vật lý và xác nhận tiền từ ngân hàng chưa có adapter/phản hồi trực tiếp trong mã nguồn.

## Nguồn đối chiếu

- `server/shared.mjs` và `server/store.mjs` định nghĩa API, kho Turso, giao dịch và các màn hình được phép đọc.
- `server/loyalty.mjs` định nghĩa điểm và hạng thành viên.
- `cloud-store.js` định nghĩa đăng nhập, revision, lưu thao tác và đồng bộ theo phiên.
- `sql-engine.js` định nghĩa SQLite WebAssembly, lưu IndexedDB và cơ sở dữ liệu chiếu cho báo cáo.
- `customer-screen.js` và `counter-view.js` định nghĩa dữ liệu màn hình khách.
- `operations.js`, `app.js` và `db-seed.js` định nghĩa thanh toán, thao tác bán hàng, pha chế, giao nhận, tồn kho và quản lý.
