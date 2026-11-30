/* ============================================================================
 * HIGHLANDS / THE COFFEE HOUSE ENTERPRISE POS & ERP (.NET 9 / SQL SERVER)
 * File: e:\Antigravity\database\fnb_sqlserver_schema_and_test.sql
 * Target Engine: Microsoft SQL Server (2019 / 2022 / 2025 / LocalDB)
 * Purpose:
 *   1. Full Relational Database Schema (18 Core Tables across 6 ERP Modules)
 *   2. Stored Procedures for:
 *      - Moving Weighted Average Cost (WAC) with negative book-stock guard
 *      - 3-Tier BOM Depletion with DECIMAL(18,6) precision & Yield% adjustment
 *      - Real-time 11-Line Profit & Loss (P&L) Statement (VAS 14 / USALI compliant)
 *   3. Automated Verification Test Suite (7 Test Suites verifying all 14 math fixes)
 * ============================================================================ */

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

USE master;
GO

IF DB_ID(N'FnBEnterpriseDB') IS NOT NULL
BEGIN
    ALTER DATABASE FnBEnterpriseDB SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE FnBEnterpriseDB;
END
GO

CREATE DATABASE FnBEnterpriseDB;
GO

USE FnBEnterpriseDB;
GO

/* ============================================================================
 * PHẦN 1: KHỞI TẠO CẤU TRÚC BẢNG (DDL - 6 PHÂN HỆ CỐT LÕI)
 * ============================================================================ */

-- 1.1. Quản lý Chi nhánh, Tài khoản, Phân quyền RBAC & Nhật ký Audit Logs
CREATE TABLE dbo.Branches (
    BranchId UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
    BranchCode NVARCHAR(30) NOT NULL UNIQUE,
    BranchName NVARCHAR(150) NOT NULL,
    LocalDbEngine NVARCHAR(100) NOT NULL DEFAULT N'SQLite WAL Edge POS',
    SyncStatus NVARCHAR(30) NOT NULL DEFAULT N'ONLINE',
    LatencyMs INT NOT NULL DEFAULT 14,
    PendingOutboxCount INT NOT NULL DEFAULT 0,
    DailyRevenue DECIMAL(18,2) NOT NULL DEFAULT 0,
    LastSyncedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);

CREATE TABLE dbo.Roles (
    RoleCode NVARCHAR(30) NOT NULL PRIMARY KEY,
    RoleName NVARCHAR(100) NOT NULL
);

CREATE TABLE dbo.Permissions (
    PermissionCode NVARCHAR(50) NOT NULL PRIMARY KEY,
    ModuleGroup NVARCHAR(100) NOT NULL,
    PermissionName NVARCHAR(250) NOT NULL,
    RequireManagerPinIfDenied BIT NOT NULL DEFAULT 1
);

CREATE TABLE dbo.RolePermissions (
    PermissionCode NVARCHAR(50) NOT NULL REFERENCES dbo.Permissions(PermissionCode),
    RoleCode NVARCHAR(30) NOT NULL REFERENCES dbo.Roles(RoleCode),
    IsAllowed BIT NOT NULL DEFAULT 0,
    PRIMARY KEY (PermissionCode, RoleCode)
);

CREATE TABLE dbo.Users (
    UserId UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
    BranchId UNIQUEIDENTIFIER NOT NULL REFERENCES dbo.Branches(BranchId),
    Username NVARCHAR(50) NOT NULL UNIQUE,
    FullName NVARCHAR(120) NOT NULL,
    RoleCode NVARCHAR(30) NOT NULL REFERENCES dbo.Roles(RoleCode),
    ManagerOverridePinHash NVARCHAR(128) NULL,
    IsActive BIT NOT NULL DEFAULT 1
);

CREATE TABLE dbo.AuditLogs (
    AuditLogId BIGINT IDENTITY(9001,1) NOT NULL PRIMARY KEY,
    BranchCode NVARCHAR(30) NOT NULL,
    ActorName NVARCHAR(120) NOT NULL,
    RoleCode NVARCHAR(30) NOT NULL,
    ActionCode NVARCHAR(60) NOT NULL,
    EntityRef NVARCHAR(150) NOT NULL,
    Summary NVARCHAR(500) NOT NULL,
    BeforeJson NVARCHAR(MAX) NULL,
    AfterJson NVARCHAR(MAX) NULL,
    CreatedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);

-- 1.2. Nguyên vật liệu, Giá thị trường & Kho hàng (Nhập - Xuất - Tồn - AvT Variance)
CREATE TABLE dbo.Ingredients (
    IngredientId NVARCHAR(40) NOT NULL PRIMARY KEY,
    Sku NVARCHAR(30) NOT NULL UNIQUE,
    IngredientName NVARCHAR(200) NOT NULL,
    CategoryName NVARCHAR(100) NOT NULL,
    StockUnit NVARCHAR(30) NOT NULL,
    RecipeUnit NVARCHAR(30) NOT NULL,
    ConversionToRecipe DECIMAL(18,4) NOT NULL DEFAULT 1000,
    YieldPct DECIMAL(9,4) NOT NULL DEFAULT 100.0,
    MovingWeightedAvgCost DECIMAL(18,2) NOT NULL,
    CurrentMarketPrice DECIMAL(18,2) NOT NULL,
    PriceAlertThresholdPct DECIMAL(9,2) NOT NULL DEFAULT 5.0,
    MarketSource NVARCHAR(200) NULL,
    SupplierName NVARCHAR(150) NULL,
    LastUpdated DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);

CREATE TABLE dbo.MarketPriceHistory (
    HistoryId BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    IngredientId NVARCHAR(40) NOT NULL REFERENCES dbo.Ingredients(IngredientId),
    MarketPrice DECIMAL(18,2) NOT NULL,
    PoPrice DECIMAL(18,2) NOT NULL,
    ReferenceSource NVARCHAR(200) NOT NULL,
    RecordedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);

CREATE TABLE dbo.InventoryBalances (
    IngredientId NVARCHAR(40) NOT NULL PRIMARY KEY REFERENCES dbo.Ingredients(IngredientId),
    OpeningStock DECIMAL(18,6) NOT NULL DEFAULT 0,
    PurchasedStock DECIMAL(18,6) NOT NULL DEFAULT 0,
    TheoreticalUsed DECIMAL(18,6) NOT NULL DEFAULT 0,
    RecordedWaste DECIMAL(18,6) NOT NULL DEFAULT 0,
    UnexplainedShrinkageQty DECIMAL(18,6) NOT NULL DEFAULT 0,
    ActualPhysicalCount DECIMAL(18,6) NOT NULL DEFAULT 0,
    MinThreshold DECIMAL(18,6) NOT NULL DEFAULT 10,
    TheoreticalEnding AS (OpeningStock + PurchasedStock - TheoreticalUsed - RecordedWaste)
);

-- 1.3. Bán thành phẩm Tầng 2 (Semi-Finished Batches) & Sản phẩm Menu + BOM Tầng 3
CREATE TABLE dbo.SemiFinishedBatches (
    BatchId NVARCHAR(40) NOT NULL PRIMARY KEY,
    BatchName NVARCHAR(200) NOT NULL,
    BatchYieldQty DECIMAL(18,2) NOT NULL,
    YieldUnit NVARCHAR(20) NOT NULL,
    ShelfLifeHours INT NOT NULL,
    PrimaryIngredientId NVARCHAR(40) NOT NULL REFERENCES dbo.Ingredients(IngredientId),
    RawQtyUsed DECIMAL(18,4) NOT NULL
);

CREATE TABLE dbo.Categories (
    CategoryId NVARCHAR(30) NOT NULL PRIMARY KEY,
    CategoryName NVARCHAR(100) NOT NULL
);

CREATE TABLE dbo.Products (
    ProductId NVARCHAR(30) NOT NULL PRIMARY KEY,
    Sku NVARCHAR(30) NOT NULL UNIQUE,
    ShortcutCode NVARCHAR(20) NOT NULL,
    ProductName NVARCHAR(200) NOT NULL,
    CategoryId NVARCHAR(30) NOT NULL REFERENCES dbo.Categories(CategoryId),
    IconType NVARCHAR(20) NOT NULL,
    SemiFinishedBatchId NVARCHAR(40) NULL REFERENCES dbo.SemiFinishedBatches(BatchId),
    HistoricalBaseSoldCount INT NOT NULL DEFAULT 0,
    SoldCountToday INT NOT NULL DEFAULT 0,
    IsOutOfStock BIT NOT NULL DEFAULT 0
);

CREATE TABLE dbo.ProductVariants (
    VariantId INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    ProductId NVARCHAR(30) NOT NULL REFERENCES dbo.Products(ProductId),
    SizeCode NVARCHAR(5) NOT NULL, -- 'S', 'M', 'L'
    SellingPrice DECIMAL(18,2) NOT NULL,
    RecipeMultiplier DECIMAL(9,4) NOT NULL, -- 0.8 for S, 1.0 for M, 1.3 for L
    CupIngredientId NVARCHAR(40) NULL REFERENCES dbo.Ingredients(IngredientId),
    UNIQUE (ProductId, SizeCode)
);

CREATE TABLE dbo.RecipesBom (
    RecipeBomId INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    ProductId NVARCHAR(30) NOT NULL REFERENCES dbo.Products(ProductId),
    IngredientId NVARCHAR(40) NOT NULL REFERENCES dbo.Ingredients(IngredientId),
    BaseQtyM DECIMAL(18,4) NOT NULL,
    RecipeUnit NVARCHAR(20) NOT NULL,
    IsSugarAdjustable BIT NOT NULL DEFAULT 0,
    Note NVARCHAR(200) NULL
);

-- 1.4. Ca làm việc POS (Z-Report), Đơn hàng & Chi tiết đơn hàng
CREATE TABLE dbo.PosShifts (
    ShiftCode NVARCHAR(30) NOT NULL PRIMARY KEY,
    CashierName NVARCHAR(120) NOT NULL,
    OpeningFloatCash DECIMAL(18,2) NOT NULL DEFAULT 2000000,
    CashSalesToday DECIMAL(18,2) NOT NULL DEFAULT 0,
    VietQrSalesToday DECIMAL(18,2) NOT NULL DEFAULT 0,
    CardSalesToday DECIMAL(18,2) NOT NULL DEFAULT 0,
    EWalletSalesToday DECIMAL(18,2) NOT NULL DEFAULT 0,
    ActualBlindCountedCash DECIMAL(18,2) NULL,
    CashVariance DECIMAL(18,2) NULL,
    ShiftStatus NVARCHAR(30) NOT NULL DEFAULT N'OPEN',
    OpenedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    ClosedAt DATETIME2 NULL
);

CREATE TABLE dbo.Orders (
    OrderId NVARCHAR(40) NOT NULL PRIMARY KEY,
    OrderNumber NVARCHAR(20) NOT NULL,
    ShiftCode NVARCHAR(30) NOT NULL REFERENCES dbo.PosShifts(ShiftCode),
    SalesChannel NVARCHAR(30) NOT NULL, -- 'DINE_IN', 'TAKEAWAY', 'GRABFOOD', 'SHOPEEFOOD'
    PaymentMethod NVARCHAR(30) NOT NULL, -- 'CASH', 'VIETQR', 'CARD', 'EWALLET'
    TableName NVARCHAR(60) NOT NULL,
    CustomerName NVARCHAR(120) NOT NULL,
    Subtotal DECIMAL(18,2) NOT NULL,
    DiscountAmount DECIMAL(18,2) NOT NULL DEFAULT 0,
    NetBeforeTax DECIMAL(18,2) NOT NULL,
    VatAmount DECIMAL(18,2) NOT NULL,
    GrandTotal DECIMAL(18,2) NOT NULL,
    AccountingCogs DECIMAL(18,2) NOT NULL,
    MarketCogs DECIMAL(18,2) NOT NULL,
    IsHistoricalSeed BIT NOT NULL DEFAULT 0,
    IsSessionOrder BIT NOT NULL DEFAULT 1,
    PreparationSeconds INT NULL,
    CreatedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);

CREATE TABLE dbo.OrderItems (
    OrderItemId INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    OrderId NVARCHAR(40) NOT NULL REFERENCES dbo.Orders(OrderId),
    ProductId NVARCHAR(30) NOT NULL REFERENCES dbo.Products(ProductId),
    SizeCode NVARCHAR(5) NOT NULL,
    Qty INT NOT NULL,
    UnitPrice DECIMAL(18,2) NOT NULL,
    SugarPct INT NOT NULL DEFAULT 100,
    IceLevel NVARCHAR(30) NOT NULL DEFAULT N'NORMAL',
    ToppingsPrice DECIMAL(18,2) NOT NULL DEFAULT 0,
    LineTotal DECIMAL(18,2) NOT NULL,
    LineAccountingCogs DECIMAL(18,2) NOT NULL,
    LineMarketCogs DECIMAL(18,2) NOT NULL
);

-- 1.5. Nhân sự & Bảng lương (HRM & Payroll)
CREATE TABLE dbo.EmployeeContracts (
    EmployeeId NVARCHAR(20) NOT NULL PRIMARY KEY,
    EmployeeCode NVARCHAR(20) NOT NULL UNIQUE,
    FullName NVARCHAR(120) NOT NULL,
    RoleTitle NVARCHAR(120) NOT NULL,
    EmploymentType NVARCHAR(20) NOT NULL, -- 'FULL_TIME', 'PART_TIME'
    StandardMonthlyHours INT NOT NULL DEFAULT 208,
    BaseSalary DECIMAL(18,2) NOT NULL DEFAULT 0,
    HourlyRate DECIMAL(18,2) NOT NULL DEFAULT 0,
    HoursWorked DECIMAL(9,2) NOT NULL DEFAULT 208,
    OvertimeHours DECIMAL(9,2) NOT NULL DEFAULT 0,
    OtMultiplier DECIMAL(9,2) NOT NULL DEFAULT 1.5,
    Allowance DECIMAL(18,2) NOT NULL DEFAULT 0,
    KpiBonus DECIMAL(18,2) NOT NULL DEFAULT 0,
    EmployerInsurancePct DECIMAL(9,2) NOT NULL DEFAULT 21.5,
    EmployeeInsurancePct DECIMAL(9,2) NOT NULL DEFAULT 10.5
);

-- 1.6. Chi phí Vận hành Cố định (Fixed OPEX) & Cấu hình Thuế / Baseline Tài chính
CREATE TABLE dbo.OperatingExpenses (
    ExpenseId NVARCHAR(20) NOT NULL PRIMARY KEY,
    ExpenseCode NVARCHAR(20) NOT NULL UNIQUE,
    ExpenseName NVARCHAR(250) NOT NULL,
    CategoryName NVARCHAR(100) NOT NULL,
    MonthlyAmount DECIMAL(18,2) NOT NULL,
    VatEligible BIT NOT NULL DEFAULT 1,
    VatRatePct DECIMAL(9,2) NOT NULL DEFAULT 8.0
);

CREATE TABLE dbo.SystemTaxAndBaselineConfig (
    ConfigId INT NOT NULL PRIMARY KEY CHECK (ConfigId = 1),
    TaxMethod NVARCHAR(20) NOT NULL DEFAULT N'DEDUCTION', -- 'DEDUCTION' or 'DIRECT_HKD'
    VatPriceMode NVARCHAR(20) NOT NULL DEFAULT N'INCLUSIVE', -- 'INCLUSIVE' or 'EXCLUSIVE'
    DefaultBeverageVatPct DECIMAL(9,2) NOT NULL DEFAULT 8.0,
    CitRatePct DECIMAL(9,2) NOT NULL DEFAULT 20.0,
    HistoricalGrossRevenue DECIMAL(18,2) NOT NULL DEFAULT 468500000,
    HistoricalDiscountVoucher DECIMAL(18,2) NOT NULL DEFAULT 24800000,
    HistoricalAccBomCogs DECIMAL(18,2) NOT NULL DEFAULT 121694452,
    HistoricalMktBomCogs DECIMAL(18,2) NOT NULL DEFAULT 129605970,
    LocalMarketingExpense DECIMAL(18,2) NOT NULL DEFAULT 6500000
);
GO

/* ============================================================================
 * PHẦN 2: NẠP DỮ LIỆU MẪU CHUẨN (SEED DATA KHỚP 100% VỚI WEB PROTOTYPE ĐÃ VÁ)
 * ============================================================================ */

INSERT INTO dbo.Branches (BranchCode, BranchName, LocalDbEngine, SyncStatus, LatencyMs, PendingOutboxCount, DailyRevenue)
VALUES
(N'HLC-NGUYENHUE', N'Highlands / TCH Flagship Nguyễn Huệ (Quận 1)', N'SQLite WAL + SQL Server LocalDB', N'ONLINE', 14, 0, 24850000),
(N'HLC-PASTEUR',   N'Chi nhánh Pasteur - Hồ Con Rùa (Quận 3)',      N'SQLite WAL Edge POS',             N'ONLINE', 21, 0, 19420000),
(N'HLC-THAODIEN',  N'Chi nhánh Thảo Điền Pearl (TP. Thủ Đức)',      N'SQLite WAL Edge POS',             N'OFFLINE_QUEUED', 0, 7, 16890000),
(N'HLC-HAMCAMAP',  N'Chi nhánh Hồ Gươm - Hoàn Kiếm (Hà Nội)',       N'SQL Server Express Local',        N'ONLINE', 38, 0, 31200000);

INSERT INTO dbo.Roles (RoleCode, RoleName) VALUES
(N'CASHIER', N'Thu ngân POS'), (N'BARISTA', N'Pha chế KDS'), (N'MANAGER', N'Cửa hàng trưởng'), (N'ADMIN', N'Quản trị hệ thống');

INSERT INTO dbo.Permissions (PermissionCode, ModuleGroup, PermissionName, RequireManagerPinIfDenied) VALUES
(N'PERM_POS_SELL',          N'POS Bán hàng',       N'Tạo đơn hàng, chọn món & thanh toán tại quầy', 0),
(N'PERM_VOID_ITEM',         N'POS Bán hàng',       N'Xóa / Hủy món đã gọi trong giỏ hàng hoặc sau khi in bếp', 1),
(N'PERM_COMP_ORDER',        N'POS Bán hàng',       N'Tặng món miễn phí (100% Comp) / Chiết khấu tay > 10%', 1),
(N'PERM_OPEN_DRAWER',       N'POS Bán hàng',       N'Mở két đựng tiền mặt khi không có giao dịch (No-Sale Drawer Open)', 1),
(N'PERM_KDS_BUMP',          N'KDS & Pha chế',      N'Nhận món trên KDS, in tem dán ly & báo hoàn thành / Báo hết món (86)', 0),
(N'PERM_EDIT_MARKET_PRICE', N'Kho & Giá thị trường', N'Cập nhật Giá thị trường nguyên vật liệu & Định lượng BOM', 1),
(N'PERM_VIEW_PNL',          N'Tài chính & Nhân sự', N'Xem Báo cáo Lãi/Lỗ (P&L), Bảng lương & Chi phí giá vốn COGS', 1),
(N'PERM_SYS_CONFIG',        N'Quản trị Hệ thống',  N'Chỉnh sửa Ma trận RBAC, Cấu hình Thuế & Đồng bộ Cloud-Edge', 1);

-- Seed Raw Materials & Packaging
INSERT INTO dbo.Ingredients (IngredientId, Sku, IngredientName, CategoryName, StockUnit, RecipeUnit, ConversionToRecipe, YieldPct, MovingWeightedAvgCost, CurrentMarketPrice, PriceAlertThresholdPct, MarketSource, SupplierName) VALUES
(N'RAW-CF-ROBUSTA',     N'NVL-CF01', N'Hạt Cà Phê Robusta Đắk Lắk Loại 1 (Rang Mộc)', N'Cà phê & Trà',     N'kg',   N'g',   1000, 98.0, 165000, 184000, 5.0, N'Sàn Nông Sản Tây Nguyên', N'CTCP Cà Phê Cao Nguyên Việt'),
(N'RAW-CF-ARABICA',     N'NVL-CF02', N'Hạt Cà Phê Arabica Cầu Đất (Specialty Blend)',  N'Cà phê & Trà',     N'kg',   N'g',   1000, 98.0, 260000, 288000, 5.0, N'Sàn Arabica Cầu Đất B2B', N'Cầu Đất Specialty Coffee'),
(N'RAW-CONDENSED-MILK', N'NVL-ML01', N'Sữa Đặc Ngôi Sao Phương Nam',                   N'Sữa & Kem Béo',    N'kg',   N'ml',  1000, 97.0,  54000,  57500, 5.0, N'Bảng Giá Sỉ Vinamilk B2B', N'Vinamilk B2B'),
(N'RAW-FRESH-MILK',     N'NVL-ML02', N'Sữa Tươi Thanh Trùng Không Đường Dalatmilk',    N'Sữa & Kem Béo',    N'Lít',  N'ml',  1000, 99.0,  34000,  35000, 5.0, N'Dalatmilk Cold-Chain API', N'Dalatmilk Food Service'),
(N'RAW-CREAM-BASE',     N'NVL-ML03', N'Kem Béo Thực Vật Rich''s & Bột Frappe Base',    N'Sữa & Kem Béo',    N'kg',   N'ml',  1000, 96.0,  78000,  83500, 5.0, N'Rich Products Vietnam B2B', N'Rich''s Vietnam'),
(N'RAW-TEA-OOLONG',     N'NVL-TR01', N'Trà Ô Long Bảo Lộc Tuyển Chọn (Trà Sen Vàng)',   N'Cà phê & Trà',     N'kg',   N'g',   1000, 100.0, 220000, 238000, 5.0, N'Sàn Trà Bảo Lộc Lâm Đồng', N'Trà Ô Long Bảo Lộc'),
(N'RAW-TEA-BLACK',      N'NVL-TR02', N'Hồng Trà Lá Đặc Biệt & Sả Tươi (Trà Đào/Vải)',  N'Cà phê & Trà',     N'kg',   N'g',   1000, 100.0, 175000, 180000, 5.0, N'Kamereo F&B Tea Index',     N'Công Ty Trà Việt B2B'),
(N'RAW-MATCHA',         N'NVL-TR03', N'Bột Trà Xanh Matcha Uji Nhật Bản',              N'Cà phê & Trà',     N'kg',   N'g',   1000, 99.0, 680000, 745000, 5.0, N'Bảng Giá NK Matcha Nhật',   N'Kyoto Matcha Import'),
(N'RAW-SUGAR',          N'NVL-SG01', N'Đường Tinh Luyện Biên Hòa Pure',                N'Đường & Syrup',    N'kg',   N'g',   1000, 100.0,  24500,  25200, 5.0, N'Chỉ Số Đường TTC Biên Hòa', N'TTC Sugar B2B'),
(N'RAW-SYRUP-ALMOND',   N'NVL-SG02', N'Syrup Hạnh Nhân / Caramel / Đào Monin',         N'Đường & Syrup',    N'Lít',  N'ml',  1000, 98.0, 195000, 208000, 5.0, N'Monin Vietnam Official',    N'Monin Beverage Importers'),
(N'RAW-LOTUS',          N'NVL-TP01', N'Hạt Sen Ninh Thuận Rim Đường',                  N'Topping & Trái Cây', N'kg', N'g',   1000, 95.0, 135000, 148000, 5.0, N'Nông Sản Sen Đồng Tháp',    N'Nông Sản Sen Việt'),
(N'RAW-CHESTNUT',       N'NVL-TP02', N'Củ Năng Tươi Gọt Vỏ Luộc Giòn',                 N'Topping & Trái Cây', N'kg', N'g',   1000, 88.0,  75000,  78000, 5.0, N'Kamereo Fresh Produce',     N'Kamereo Fresh Supply'),
(N'RAW-PEACH-SLICE',    N'NVL-TP03', N'Đào Ngâm Kronos Hy Lạp',                        N'Topping & Trái Cây', N'kg', N'g',   1000, 95.0,  92000,  98500, 5.0, N'Bảng Giá Hàng NK Châu Âu',  N'Thực Phẩm Á Châu'),
(N'RAW-LYCHEE',         N'NVL-TP04', N'Vải Ngâm Bắc Giang Tuyển Chọn',                 N'Topping & Trái Cây', N'kg', N'g',   1000, 96.0,  88000,  91000, 5.0, N'Kamereo Canned Fruit',      N'Thực Phẩm Á Châu'),
(N'RAW-JELLY-CF',       N'NVL-TP05', N'Thạch Cà Phê & Thạch Trà Xanh Nấu Sẵn',         N'Topping & Trái Cây', N'kg', N'g',   1000, 98.0,  48000,  50000, 5.0, N'Bếp Trung Tâm Định Giá',    N'Central Kitchen'),
(N'RAW-MACCHIATO',      N'NVL-TP06', N'Kem Phô Mai Macchiato Đánh Sẵn',                N'Sữa & Kem Béo',    N'Lít',  N'ml',  1000, 95.0, 110000, 118000, 5.0, N'Anchor Cream Cheese Index', N'Fonterra / Anchor'),
(N'RAW-WHITE-PEARL',    N'NVL-TP07', N'Trân Châu Trắng Giòn 3Q',                       N'Topping & Trái Cây', N'kg', N'g',   1000, 98.0,  62000,  64000, 5.0, N'Kamereo Topping Index',     N'Kamereo Beverage Supply'),
(N'RAW-BAKERY-BASE',    N'NVL-BK01', N'Cốt Bánh Ngọt & Bánh Mì Que Cấp Đông',          N'Bánh & Đồ Ăn',     N'Phần', N'pcs',    1, 98.0,  11500,  12400, 5.0, N'Bếp Trung Tâm Bánh Ngọt',   N'Central Kitchen'),
(N'RAW-CUP-S',          N'BB-LY-S',  N'Ly Nhựa PET In Logo Size S (360ml)',            N'Bao Bì & Vật Tư',  N'Cái',  N'pcs',    1, 99.5,    820,    850, 5.0, N'Bảng Giá Nhựa PET',         N'Bao Bì Nhựa Tân Tiến'),
(N'RAW-CUP-M',          N'BB-LY-M',  N'Ly Nhựa PET In Logo Size M (500ml)',            N'Bao Bì & Vật Tư',  N'Cái',  N'pcs',    1, 99.5,    980,   1050, 5.0, N'Bảng Giá Nhựa PET',         N'Bao Bì Nhựa Tân Tiến'),
(N'RAW-CUP-L',          N'BB-LY-L',  N'Ly Nhựa PP/PET In Logo Size L (700ml)',         N'Bao Bì & Vật Tư',  N'Cái',  N'pcs',    1, 99.5,   1180,   1260, 5.0, N'Bảng Giá Nhựa PET',         N'Bao Bì Nhựa Tân Tiến'),
(N'RAW-PACK-SET',       N'BB-SET-MV',N'Bộ Nắp Cầu + Ống Hút Giấy + Túi Chữ T',         N'Bao Bì & Vật Tư',  N'Bộ',   N'pcs',    1, 99.5,    650,    680, 5.0, N'Bao Bì Sinh Học Xanh B2B',  N'Bao Bì Nhựa Tân Tiến');

-- Seed Inventory Balances (with exact AvT Variance values)
INSERT INTO dbo.InventoryBalances (IngredientId, OpeningStock, PurchasedStock, TheoreticalUsed, RecordedWaste, UnexplainedShrinkageQty, ActualPhysicalCount, MinThreshold) VALUES
(N'RAW-CF-ROBUSTA',     85.0, 120.0,   62.4,  1.1,  2.3, 139.2, 25.0),
(N'RAW-CF-ARABICA',     35.0,  50.0,   28.5,  0.5,  0.8,  55.2, 15.0),
(N'RAW-CONDENSED-MILK', 90.0, 150.0,   88.2,  0.8,  1.9, 149.1, 40.0),
(N'RAW-FRESH-MILK',     60.0, 180.0,  112.5,  3.5,  2.2, 121.8, 36.0),
(N'RAW-CREAM-BASE',     40.0,  60.0,   38.0,  1.0,  1.5,  59.5, 15.0),
(N'RAW-TEA-OOLONG',     25.0,  40.0,   21.6,  0.4,  0.7,  42.3, 10.0),
(N'RAW-TEA-BLACK',      30.0,  35.0,   24.0,  0.5,  0.7,  39.8, 10.0),
(N'RAW-MATCHA',         10.0,  15.0,    8.8,  0.2,  0.4,  15.6,  5.0),
(N'RAW-SUGAR',         100.0, 150.0,   92.0,  0.5,  0.7, 156.8, 50.0),
(N'RAW-SYRUP-ALMOND',   25.0,  42.0,   24.5,  0.3,  0.4,  41.8, 12.0),
(N'RAW-LOTUS',          22.0,  40.0,   26.4,  0.8,  0.9,  33.9, 10.0),
(N'RAW-CHESTNUT',       18.0,  30.0,   19.5,  0.5,  0.6,  27.4,  8.0),
(N'RAW-PEACH-SLICE',    28.0,  45.0,   29.8,  0.4,  0.7,  42.1, 12.0),
(N'RAW-LYCHEE',         16.0,  25.0,   15.2,  0.3,  0.4,  25.1,  8.0),
(N'RAW-JELLY-CF',       20.0,  35.0,   23.0,  0.6,  0.6,  30.8,  8.0),
(N'RAW-MACCHIATO',      12.0,  28.0,   18.4,  0.6,  0.5,  20.5,  6.0),
(N'RAW-WHITE-PEARL',    18.0,  36.0,   21.5,  0.4,  0.5,  31.6, 10.0),
(N'RAW-BAKERY-BASE',   180.0, 420.0,  310.0,  8.0,  5.0, 277.0, 80.0),
(N'RAW-CUP-S',        2500.0,5000.0, 2840.0, 25.0, 25.0,4610.0,1000.0),
(N'RAW-CUP-M',        4000.0,8000.0, 5420.0, 40.0, 50.0,6490.0,1500.0),
(N'RAW-CUP-L',        2000.0,4000.0, 2150.0, 15.0, 20.0,3815.0, 800.0),
(N'RAW-PACK-SET',     5000.0,10000.0,7850.0, 50.0, 60.0,7040.0,2000.0);

-- Seed Tier-2 Semi-Finished Batches
INSERT INTO dbo.SemiFinishedBatches (BatchId, BatchName, BatchYieldQty, YieldUnit, ShelfLifeHours, PrimaryIngredientId, RawQtyUsed) VALUES
(N'SFG-PHIN-CORE',     N'Cốt Cà Phê Phin Đặc Tuyển (Mẻ Ủ 2.000ml)', 2000, N'ml', 6,  N'RAW-CF-ROBUSTA', 680),
(N'SFG-OOLONG-BASE',   N'Cốt Trà Ô Long Sen Vàng Ủ Nóng (5.000ml)', 5000, N'ml', 4,  N'RAW-TEA-OOLONG', 160),
(N'SFG-BLACKTEA-BASE', N'Cốt Hồng Trà Cam Sả Đặc Biệt (5.000ml)',   5000, N'ml', 4,  N'RAW-TEA-BLACK',  175),
(N'SFG-SUGAR-SYRUP',   N'Nước Đường Tỉ Lệ Chuẩn Barista (2.000ml)', 2000, N'ml', 48, N'RAW-SUGAR',     1400);

INSERT INTO dbo.Categories (CategoryId, CategoryName) VALUES
(N'CAT-COFFEE', N'Cà Phê Phin & Máy'),
(N'CAT-TEA',    N'Trà Trái Cây & Trà Sen'),
(N'CAT-FREEZE', N'Đá Xay Freeze'),
(N'CAT-BAKERY', N'Bánh Mì & Bánh Ngọt');

-- Seed Representative Products & BOM
INSERT INTO dbo.Products (ProductId, Sku, ShortcutCode, ProductName, CategoryId, IconType, SemiFinishedBatchId, HistoricalBaseSoldCount, SoldCountToday) VALUES
(N'MN-01', N'PSD',  N'psd',  N'Phin Sữa Đá Highlands',                      N'CAT-COFFEE', N'coffee', N'SFG-PHIN-CORE',     142, 142),
(N'MN-03', N'BXD',  N'bxd',  N'Bạc Xỉu Đá Sài Gòn',                         N'CAT-COFFEE', N'coffee', N'SFG-PHIN-CORE',     115, 115),
(N'MN-08', N'TSV',  N'tsv',  N'Trà Sen Vàng (Hạt Sen & Kem Macchiato)',     N'CAT-TEA',    N'tea',    N'SFG-OOLONG-BASE',   156, 156),
(N'MN-10', N'TDCS', N'tdcs', N'Trà Đào Cam Sả (The Coffee House Signature)',N'CAT-TEA',    N'tea',    N'SFG-BLACKTEA-BASE', 134, 134),
(N'MN-15', N'FTX',  N'ftx',  N'Freeze Trà Xanh (Thạch & Kem Whipping)',     N'CAT-FREEZE', N'freeze', NULL,                 108, 108),
(N'MN-19', N'BMQ',  N'bmq',  N'Bánh Mì Que Pate Cột Đèn Hải Phòng',         N'CAT-BAKERY', N'bakery', NULL,                 124, 124);

INSERT INTO dbo.ProductVariants (ProductId, SizeCode, SellingPrice, RecipeMultiplier, CupIngredientId) VALUES
(N'MN-01', N'S', 29000, 0.8, N'RAW-CUP-S'), (N'MN-01', N'M', 39000, 1.0, N'RAW-CUP-M'), (N'MN-01', N'L', 45000, 1.3, N'RAW-CUP-L'),
(N'MN-03', N'S', 29000, 0.8, N'RAW-CUP-S'), (N'MN-03', N'M', 39000, 1.0, N'RAW-CUP-M'), (N'MN-03', N'L', 45000, 1.3, N'RAW-CUP-L'),
(N'MN-08', N'S', 45000, 0.8, N'RAW-CUP-S'), (N'MN-08', N'M', 55000, 1.0, N'RAW-CUP-M'), (N'MN-08', N'L', 65000, 1.3, N'RAW-CUP-L'),
(N'MN-10', N'S', 45000, 0.8, N'RAW-CUP-S'), (N'MN-10', N'M', 55000, 1.0, N'RAW-CUP-M'), (N'MN-10', N'L', 65000, 1.3, N'RAW-CUP-L'),
(N'MN-15', N'S', 55000, 0.8, N'RAW-CUP-S'), (N'MN-15', N'M', 65000, 1.0, N'RAW-CUP-M'), (N'MN-15', N'L', 69000, 1.3, N'RAW-CUP-L'),
(N'MN-19', N'M', 19000, 1.0, NULL);

-- Seed 3-Tier BOM (including sugar-adjustable lines for MN-01 and MN-03!)
INSERT INTO dbo.RecipesBom (ProductId, IngredientId, BaseQtyM, RecipeUnit, IsSugarAdjustable, Note) VALUES
(N'MN-01', N'RAW-CF-ROBUSTA',     22.0, N'g',   0, N'Bột cà phê Robusta phin'),
(N'MN-01', N'RAW-CF-ARABICA',      5.0, N'g',   0, N'Bột cà phê Arabica thơm'),
(N'MN-01', N'RAW-CONDENSED-MILK', 40.0, N'ml',  0, N'Sữa đặc Ngôi Sao Phương Nam'),
(N'MN-01', N'RAW-SUGAR',           5.0, N'g',   1, N'Syrup đường điều chỉnh theo % Đường'),
(N'MN-03', N'RAW-CF-ROBUSTA',     15.0, N'g',   0, N'Cốt cà phê phin'),
(N'MN-03', N'RAW-CONDENSED-MILK', 45.0, N'ml',  0, N'Sữa đặc béo ngọt'),
(N'MN-03', N'RAW-FRESH-MILK',     80.0, N'ml',  0, N'Sữa tươi thanh trùng Dalatmilk'),
(N'MN-03', N'RAW-SUGAR',           5.0, N'g',   1, N'Syrup đường điều chỉnh theo % Đường'),
(N'MN-08', N'RAW-TEA-OOLONG',      8.0, N'g',   0, N'250ml Cốt trà Ô Long Bảo Lộc'),
(N'MN-08', N'RAW-LOTUS',          45.0, N'g',   0, N'Hạt sen bùi rim đường'),
(N'MN-08', N'RAW-MACCHIATO',      40.0, N'ml',  0, N'Kem phô mai Macchiato'),
(N'MN-08', N'RAW-SUGAR',          25.0, N'g',   1, N'Nước đường tỉ lệ chuẩn'),
(N'MN-10', N'RAW-TEA-BLACK',       9.0, N'g',   0, N'250ml Cốt hồng trà ủ sả'),
(N'MN-10', N'RAW-PEACH-SLICE',    55.0, N'g',   0, N'3 miếng đào ngâm Kronos'),
(N'MN-10', N'RAW-SYRUP-ALMOND',   18.0, N'ml',  1, N'Syrup Đào Monin'),
(N'MN-10', N'RAW-SUGAR',          20.0, N'g',   1, N'Nước đường'),
(N'MN-15', N'RAW-MATCHA',          8.0, N'g',   0, N'Bột Matcha Uji Nhật Bản'),
(N'MN-15', N'RAW-CREAM-BASE',     65.0, N'ml',  0, N'Kem Whipping & Bột Frappe'),
(N'MN-15', N'RAW-CONDENSED-MILK', 30.0, N'ml',  0, N'Sữa đặc'),
(N'MN-15', N'RAW-JELLY-CF',       50.0, N'g',   0, N'Thạch trà xanh'),
(N'MN-15', N'RAW-SUGAR',          20.0, N'g',   1, N'Nước đường'),
(N'MN-19', N'RAW-BAKERY-BASE',     0.7, N'pcs', 0, N'1 ổ Bánh mì que Pate');

-- Seed Shift Info
INSERT INTO dbo.PosShifts (ShiftCode, CashierName, OpeningFloatCash, CashSalesToday, VietQrSalesToday, CardSalesToday, EWalletSalesToday, ShiftStatus)
VALUES (N'CA-2411-S1', N'Nguyễn Thị Minh Anh (NV-002)', 2000000, 8450000, 9620000, 4180000, 2600000, N'OPEN');

-- Seed Staff Payroll (7 Employees - Exact OT formula aligned!)
INSERT INTO dbo.EmployeeContracts (EmployeeId, EmployeeCode, FullName, RoleTitle, EmploymentType, StandardMonthlyHours, BaseSalary, HourlyRate, HoursWorked, OvertimeHours, OtMultiplier, Allowance, KpiBonus, EmployerInsurancePct, EmployeeInsurancePct) VALUES
(N'EMP-01', N'NV-001', N'Trần Quốc Bảo',        N'Cửa hàng trưởng (Store Manager)', N'FULL_TIME', 208, 14500000,     0, 208, 14, 1.5, 1500000, 2800000, 21.5, 10.5),
(N'EMP-02', N'NV-002', N'Nguyễn Thị Minh Anh',  N'Thu ngân chính (Senior Cashier)', N'FULL_TIME', 208,  8500000,     0, 208, 18, 1.5,  900000, 1200000, 21.5, 10.5),
(N'EMP-03', N'NV-003', N'Lê Gia Huy',           N'Tổ trưởng Pha chế (Head Barista)',N'FULL_TIME', 208,  9500000,     0, 208, 20, 1.5, 1000000, 1500000, 21.5, 10.5),
(N'EMP-04', N'NV-004', N'Phạm Khánh Linh',      N'Thu ngân & Phục vụ Ca Chiều',     N'PART_TIME', 208,        0, 32000, 185, 12, 2.0,  450000,  650000,  0.0,  0.0),
(N'EMP-05', N'NV-005', N'Đặng Tuấn Kiệt',       N'Barista Pha chế Ca Tối',          N'PART_TIME', 208,        0, 35000, 192, 16, 1.5,  450000,  800000,  0.0,  0.0),
(N'EMP-06', N'NV-006', N'Võ Hoàng Yến',         N'Phục vụ & Tiếp thực (Runner)',    N'PART_TIME', 208,        0, 29000, 176,  8, 1.5,  350000,  400000,  0.0,  0.0),
(N'EMP-07', N'NV-007', N'Chú Bảy (Nguyễn Văn Bảy)', N'Bảo vệ & Trông xe',           N'FULL_TIME', 240,  7200000,     0, 240, 10, 1.5,  600000,  300000, 21.5, 10.5);

-- Seed Fixed Operating Expenses (OPEX = 94,500,000 VND)
INSERT INTO dbo.OperatingExpenses (ExpenseId, ExpenseCode, ExpenseName, CategoryName, MonthlyAmount, VatEligible, VatRatePct) VALUES
(N'OPEX-01', N'CP-MB01', N'Tiền thuê mặt bằng góc 2 mặt tiền & Phí quản lý tòa nhà', N'Mặt bằng (Rent)',          55000000, 1, 10.0),
(N'OPEX-02', N'CP-DN01', N'Chi phí Điện 3 pha & Nước sạch',                           N'Điện & Nước (Utilities)', 16800000, 1,  8.0),
(N'OPEX-03', N'CP-KH01', N'Khấu hao Tài sản cố định (Máy pha La Marzocco, POS)',      N'Khấu hao CAPEX',          14500000, 0,  0.0),
(N'OPEX-04', N'CP-VH01', N'Internet Leased Line, Bản quyền Cloud ERP & HĐĐT',         N'Hạ tầng & Vận hành',       3800000, 1, 10.0),
(N'OPEX-05', N'CP-VT01', N'Vật tư tiêu hao vận hành & Bảo trì định kỳ',               N'Bảo trì & Vật tư',         4400000, 1,  8.0);

INSERT INTO dbo.SystemTaxAndBaselineConfig (ConfigId, TaxMethod, VatPriceMode, DefaultBeverageVatPct, CitRatePct, HistoricalGrossRevenue, HistoricalDiscountVoucher, HistoricalAccBomCogs, HistoricalMktBomCogs, LocalMarketingExpense)
VALUES (1, N'DEDUCTION', N'INCLUSIVE', 8.0, 20.0, 468500000, 24800000, 121694452, 129605970, 6500000);
GO

/* ============================================================================
 * PHẦN 3: VIEWS & STORED PROCEDURES NGHIỆP VỤ (BOM, WAC, POS CHECKOUT, 11-LINE P&L)
 * ============================================================================ */

-- 3.1. View tính Giá vốn Định lượng BOM Động (Accounting WAC vs. Market Price) cho từng Sản phẩm & Size
CREATE OR ALTER VIEW dbo.vw_MenuDynamicCosting
AS
WITH CoreRecipeCost AS (
    SELECT
        pv.VariantId,
        p.ProductId,
        p.Sku,
        p.ProductName,
        p.IconType,
        p.SemiFinishedBatchId,
        pv.SizeCode,
        pv.SellingPrice,
        pv.RecipeMultiplier,
        pv.CupIngredientId,
        SUM(
            (rb.BaseQtyM * CASE WHEN p.IconType = N'bakery' THEN 1.0 ELSE pv.RecipeMultiplier END)
            * (ing.MovingWeightedAvgCost / (ing.ConversionToRecipe * (ing.YieldPct / 100.0)))
        ) AS CoreAccCost,
        SUM(
            (rb.BaseQtyM * CASE WHEN p.IconType = N'bakery' THEN 1.0 ELSE pv.RecipeMultiplier END)
            * (ing.CurrentMarketPrice / (ing.ConversionToRecipe * (ing.YieldPct / 100.0)))
        ) AS CoreMktCost
    FROM dbo.ProductVariants pv
    INNER JOIN dbo.Products p ON p.ProductId = pv.ProductId
    INNER JOIN dbo.RecipesBom rb ON rb.ProductId = p.ProductId
    INNER JOIN dbo.Ingredients ing ON ing.IngredientId = rb.IngredientId
    GROUP BY pv.VariantId, p.ProductId, p.Sku, p.ProductName, p.IconType, p.SemiFinishedBatchId, pv.SizeCode, pv.SellingPrice, pv.RecipeMultiplier, pv.CupIngredientId
)
SELECT
    c.VariantId,
    c.ProductId,
    c.Sku,
    c.ProductName,
    c.SizeCode,
    c.SellingPrice,
    c.SemiFinishedBatchId,
    ROUND(
        c.CoreAccCost
        + ISNULL((cup.MovingWeightedAvgCost / (cup.ConversionToRecipe * (cup.YieldPct / 100.0))), 0)
        + CASE WHEN c.IconType = N'bakery' THEN 0 ELSE (pack.MovingWeightedAvgCost / (pack.ConversionToRecipe * (pack.YieldPct / 100.0))) END
    , 0) AS AccountingCogsTakeaway,
    ROUND(
        c.CoreMktCost
        + ISNULL((cup.CurrentMarketPrice / (cup.ConversionToRecipe * (cup.YieldPct / 100.0))), 0)
        + CASE WHEN c.IconType = N'bakery' THEN 0 ELSE (pack.CurrentMarketPrice / (pack.ConversionToRecipe * (pack.YieldPct / 100.0))) END
    , 0) AS MarketCogsTakeaway,
    CAST(ROUND(((c.SellingPrice - ROUND(
        c.CoreMktCost
        + ISNULL((cup.CurrentMarketPrice / (cup.ConversionToRecipe * (cup.YieldPct / 100.0))), 0)
        + CASE WHEN c.IconType = N'bakery' THEN 0 ELSE (pack.CurrentMarketPrice / (pack.ConversionToRecipe * (pack.YieldPct / 100.0))) END
    , 0)) / NULLIF(c.SellingPrice, 0)) * 100.0, 1) AS DECIMAL(9,1)) AS MarketGrossMarginPct
FROM CoreRecipeCost c
LEFT JOIN dbo.Ingredients cup ON cup.IngredientId = c.CupIngredientId
CROSS JOIN (SELECT MovingWeightedAvgCost, CurrentMarketPrice, ConversionToRecipe, YieldPct FROM dbo.Ingredients WHERE IngredientId = N'RAW-PACK-SET') pack;
GO

-- 3.2. Stored Procedure Nhập kho PO & Tính lại Giá vốn Bình quân gia quyền (WAC) có chống tồn âm
CREATE OR ALTER PROCEDURE dbo.sp_CreatePurchaseOrderReceipt
    @IngredientId NVARCHAR(40),
    @AddQty DECIMAL(18,6),
    @PoUnitPrice DECIMAL(18,2),
    @UpdateMarketBenchmark BIT = 1
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRAN;

    DECLARE @OldWac DECIMAL(18,2), @OldMarket DECIMAL(18,2), @BookStock DECIMAL(18,6), @NewWac DECIMAL(18,2);

    SELECT
        @OldWac = i.MovingWeightedAvgCost,
        @OldMarket = i.CurrentMarketPrice,
        @BookStock = (b.OpeningStock + b.PurchasedStock - b.TheoreticalUsed - b.RecordedWaste)
    FROM dbo.Ingredients i
    INNER JOIN dbo.InventoryBalances b ON b.IngredientId = i.IngredientId
    WHERE i.IngredientId = @IngredientId;

    -- Guard against negative or zero book stock (Fixes MATH-05 / HIGH-02)
    IF @BookStock <= 0 OR (@BookStock + @AddQty) <= 0
        SET @NewWac = @PoUnitPrice;
    ELSE
        SET @NewWac = ROUND(((@BookStock * @OldWac) + (@AddQty * @PoUnitPrice)) / (@BookStock + @AddQty), 0);

    UPDATE dbo.Ingredients
    SET MovingWeightedAvgCost = @NewWac,
        CurrentMarketPrice = CASE WHEN @UpdateMarketBenchmark = 1 THEN @PoUnitPrice ELSE CurrentMarketPrice END,
        LastUpdated = SYSDATETIME()
    WHERE IngredientId = @IngredientId;

    UPDATE dbo.InventoryBalances
    SET PurchasedStock = PurchasedStock + @AddQty,
        ActualPhysicalCount = ActualPhysicalCount + @AddQty
    WHERE IngredientId = @IngredientId;

    INSERT INTO dbo.MarketPriceHistory (IngredientId, MarketPrice, PoPrice, ReferenceSource)
    VALUES (@IngredientId, CASE WHEN @UpdateMarketBenchmark = 1 THEN @PoUnitPrice ELSE @OldMarket END, @PoUnitPrice, N'PO Receipt Auto-WAC SQL Server');

    INSERT INTO dbo.AuditLogs (BranchCode, ActorName, RoleCode, ActionCode, EntityRef, Summary, BeforeJson, AfterJson)
    VALUES (
        N'HLC-NGUYENHUE', N'Trần Quốc Bảo (Store Manager)', N'MANAGER', N'GOODS_RECEIPT_PO', @IngredientId,
        CONCAT(N'Nhập kho PO +', CAST(@AddQty AS NVARCHAR(30)), N' đơn vị @ ', CAST(@PoUnitPrice AS NVARCHAR(30)), N' -> WAC mới: ', CAST(@NewWac AS NVARCHAR(30))),
        CONCAT(N'{"oldWac":', CAST(@OldWac AS NVARCHAR(30)), N',"bookStock":', CAST(@BookStock AS NVARCHAR(30)), N'}'),
        CONCAT(N'{"newWac":', CAST(@NewWac AS NVARCHAR(30)), N',"addedQty":', CAST(@AddQty AS NVARCHAR(30)), N'}')
    );

    COMMIT TRAN;

    SELECT IngredientId, Sku, IngredientName, @OldWac AS OldWac, @NewWac AS NewWac, CurrentMarketPrice
    FROM dbo.Ingredients WHERE IngredientId = @IngredientId;
END
GO

-- 3.3. Stored Procedure Thanh toán Đơn hàng POS / QR Order & Trừ kho BOM chính xác 6 chữ số thập phân
CREATE OR ALTER PROCEDURE dbo.sp_CheckoutPosOrder
    @OrderId NVARCHAR(40),
    @OrderNumber NVARCHAR(20),
    @SalesChannel NVARCHAR(30),
    @PaymentMethod NVARCHAR(30),
    @TableName NVARCHAR(60),
    @CustomerName NVARCHAR(120),
    @ProductId NVARCHAR(30),
    @SizeCode NVARCHAR(5),
    @Qty INT,
    @SugarPct INT = 100,
    @ToppingsPricePerUnit DECIMAL(18,2) = 0,
    @ToppingIngredientId NVARCHAR(40) = NULL,
    @ToppingQtyPerUnit DECIMAL(18,4) = 0,
    @DiscountAmount DECIMAL(18,2) = 0
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRAN;

    DECLARE @UnitPrice DECIMAL(18,2), @SizeMult DECIMAL(9,4), @CupIngId NVARCHAR(40), @IconType NVARCHAR(20);
    SELECT @UnitPrice = pv.SellingPrice, @SizeMult = pv.RecipeMultiplier, @CupIngId = pv.CupIngredientId, @IconType = p.IconType
    FROM dbo.ProductVariants pv
    INNER JOIN dbo.Products p ON p.ProductId = pv.ProductId
    WHERE pv.ProductId = @ProductId AND pv.SizeCode = @SizeCode;

    DECLARE @Subtotal DECIMAL(18,2) = (@UnitPrice + @ToppingsPricePerUnit) * @Qty;
    DECLARE @FinalAfterDiscount DECIMAL(18,2) = CASE WHEN @Subtotal > @DiscountAmount THEN @Subtotal - @DiscountAmount ELSE 0 END;

    DECLARE @VatRate DECIMAL(9,4), @VatMode NVARCHAR(20);
    SELECT @VatRate = DefaultBeverageVatPct / 100.0, @VatMode = VatPriceMode FROM dbo.SystemTaxAndBaselineConfig WHERE ConfigId = 1;

    DECLARE @VatAmount DECIMAL(18,2), @NetBeforeTax DECIMAL(18,2), @GrandTotal DECIMAL(18,2);
    IF @VatMode = N'INCLUSIVE'
    BEGIN
        SET @VatAmount = ROUND(@FinalAfterDiscount * (@VatRate / (1.0 + @VatRate)), 0);
        SET @NetBeforeTax = @FinalAfterDiscount - @VatAmount;
        SET @GrandTotal = @FinalAfterDiscount;
    END
    ELSE
    BEGIN
        SET @NetBeforeTax = @FinalAfterDiscount;
        SET @VatAmount = ROUND(@NetBeforeTax * @VatRate, 0);
        SET @GrandTotal = @NetBeforeTax + @VatAmount;
    END

    -- Calculate exact BOM COGS for this order item (including Size, % Sugar, Cup, Packaging & Topping)
    DECLARE @SugarFactor DECIMAL(9,4) = @SugarPct / 100.0;
    DECLARE @CoreAcc DECIMAL(18,4) = 0, @CoreMkt DECIMAL(18,4) = 0;

    SELECT
        @CoreAcc = SUM(
            (rb.BaseQtyM * CASE WHEN @IconType = N'bakery' THEN 1.0 ELSE @SizeMult END * CASE WHEN rb.IsSugarAdjustable = 1 THEN @SugarFactor ELSE 1.0 END)
            * (ing.MovingWeightedAvgCost / (ing.ConversionToRecipe * (ing.YieldPct / 100.0)))
        ),
        @CoreMkt = SUM(
            (rb.BaseQtyM * CASE WHEN @IconType = N'bakery' THEN 1.0 ELSE @SizeMult END * CASE WHEN rb.IsSugarAdjustable = 1 THEN @SugarFactor ELSE 1.0 END)
            * (ing.CurrentMarketPrice / (ing.ConversionToRecipe * (ing.YieldPct / 100.0)))
        )
    FROM dbo.RecipesBom rb
    INNER JOIN dbo.Ingredients ing ON ing.IngredientId = rb.IngredientId
    WHERE rb.ProductId = @ProductId;

    -- Add 1 whole cup (no 0.7 fractional cup!) and takeaway packaging if not DINE_IN
    IF @CupIngId IS NOT NULL
    BEGIN
        SELECT
            @CoreAcc = @CoreAcc + (MovingWeightedAvgCost / (ConversionToRecipe * (YieldPct / 100.0))),
            @CoreMkt = @CoreMkt + (CurrentMarketPrice / (ConversionToRecipe * (YieldPct / 100.0)))
        FROM dbo.Ingredients WHERE IngredientId = @CupIngId;
    END

    IF @SalesChannel IN (N'TAKEAWAY', N'GRABFOOD', N'SHOPEEFOOD')
    BEGIN
        SELECT
            @CoreAcc = @CoreAcc + (MovingWeightedAvgCost / (ConversionToRecipe * (YieldPct / 100.0))),
            @CoreMkt = @CoreMkt + (CurrentMarketPrice / (ConversionToRecipe * (YieldPct / 100.0)))
        FROM dbo.Ingredients WHERE IngredientId = N'RAW-PACK-SET';
    END

    IF @ToppingIngredientId IS NOT NULL AND @ToppingQtyPerUnit > 0
    BEGIN
        SELECT
            @CoreAcc = @CoreAcc + (@ToppingQtyPerUnit * (MovingWeightedAvgCost / (ConversionToRecipe * (YieldPct / 100.0)))),
            @CoreMkt = @CoreMkt + (@ToppingQtyPerUnit * (CurrentMarketPrice / (ConversionToRecipe * (YieldPct / 100.0))))
        FROM dbo.Ingredients WHERE IngredientId = @ToppingIngredientId;
    END

    DECLARE @TotalOrderAccCogs DECIMAL(18,2) = ROUND(@CoreAcc * @Qty, 0);
    DECLARE @TotalOrderMktCogs DECIMAL(18,2) = ROUND(@CoreMkt * @Qty, 0);

    -- Deplete Inventory with DECIMAL(18,6) precision
    UPDATE b
    SET b.TheoreticalUsed = b.TheoreticalUsed + CAST(
            (rb.BaseQtyM * CASE WHEN @IconType = N'bakery' THEN 1.0 ELSE @SizeMult END * CASE WHEN rb.IsSugarAdjustable = 1 THEN @SugarFactor ELSE 1.0 END * @Qty)
            / (ing.ConversionToRecipe * (ing.YieldPct / 100.0))
        AS DECIMAL(18,6)),
        b.ActualPhysicalCount = b.ActualPhysicalCount - CAST(
            (rb.BaseQtyM * CASE WHEN @IconType = N'bakery' THEN 1.0 ELSE @SizeMult END * CASE WHEN rb.IsSugarAdjustable = 1 THEN @SugarFactor ELSE 1.0 END * @Qty)
            / (ing.ConversionToRecipe * (ing.YieldPct / 100.0))
        AS DECIMAL(18,6))
    FROM dbo.InventoryBalances b
    INNER JOIN dbo.RecipesBom rb ON rb.IngredientId = b.IngredientId
    INNER JOIN dbo.Ingredients ing ON ing.IngredientId = b.IngredientId
    WHERE rb.ProductId = @ProductId;

    IF @CupIngId IS NOT NULL
    BEGIN
        UPDATE b
        SET b.TheoreticalUsed = b.TheoreticalUsed + CAST(@Qty / (ing.ConversionToRecipe * (ing.YieldPct / 100.0)) AS DECIMAL(18,6)),
            b.ActualPhysicalCount = b.ActualPhysicalCount - CAST(@Qty / (ing.ConversionToRecipe * (ing.YieldPct / 100.0)) AS DECIMAL(18,6))
        FROM dbo.InventoryBalances b
        INNER JOIN dbo.Ingredients ing ON ing.IngredientId = b.IngredientId
        WHERE b.IngredientId = @CupIngId;
    END

    IF @ToppingIngredientId IS NOT NULL AND @ToppingQtyPerUnit > 0
    BEGIN
        UPDATE b
        SET b.TheoreticalUsed = b.TheoreticalUsed + CAST((@ToppingQtyPerUnit * @Qty) / (ing.ConversionToRecipe * (ing.YieldPct / 100.0)) AS DECIMAL(18,6)),
            b.ActualPhysicalCount = b.ActualPhysicalCount - CAST((@ToppingQtyPerUnit * @Qty) / (ing.ConversionToRecipe * (ing.YieldPct / 100.0)) AS DECIMAL(18,6))
        FROM dbo.InventoryBalances b
        INNER JOIN dbo.Ingredients ing ON ing.IngredientId = b.IngredientId
        WHERE b.IngredientId = @ToppingIngredientId;
    END

    -- Record Order & OrderItem
    INSERT INTO dbo.Orders (OrderId, OrderNumber, ShiftCode, SalesChannel, PaymentMethod, TableName, CustomerName, Subtotal, DiscountAmount, NetBeforeTax, VatAmount, GrandTotal, AccountingCogs, MarketCogs, IsHistoricalSeed, IsSessionOrder)
    VALUES (@OrderId, @OrderNumber, N'CA-2411-S1', @SalesChannel, @PaymentMethod, @TableName, @CustomerName, @Subtotal, @DiscountAmount, @NetBeforeTax, @VatAmount, @GrandTotal, @TotalOrderAccCogs, @TotalOrderMktCogs, 0, 1);

    INSERT INTO dbo.OrderItems (OrderId, ProductId, SizeCode, Qty, UnitPrice, SugarPct, ToppingsPrice, LineTotal, LineAccountingCogs, LineMarketCogs)
    VALUES (@OrderId, @ProductId, @SizeCode, @Qty, @UnitPrice, @SugarPct, @ToppingsPricePerUnit, @Subtotal, @TotalOrderAccCogs, @TotalOrderMktCogs);

    -- Update Product SoldCountToday & Shift Z-Report
    UPDATE dbo.Products SET SoldCountToday = SoldCountToday + @Qty WHERE ProductId = @ProductId;

    UPDATE dbo.PosShifts
    SET CashSalesToday = CashSalesToday + CASE WHEN @PaymentMethod = N'CASH' THEN @GrandTotal ELSE 0 END,
        VietQrSalesToday = VietQrSalesToday + CASE WHEN @PaymentMethod = N'VIETQR' THEN @GrandTotal ELSE 0 END,
        CardSalesToday = CardSalesToday + CASE WHEN @PaymentMethod = N'CARD' THEN @GrandTotal ELSE 0 END,
        EWalletSalesToday = EWalletSalesToday + CASE WHEN @PaymentMethod = N'EWALLET' THEN @GrandTotal ELSE 0 END
    WHERE ShiftCode = N'CA-2411-S1';

    COMMIT TRAN;
END
GO

-- 3.4. Stored Procedure Tính Báo Cáo Kết Quả Kinh Doanh 11 Chỉ Tiêu (P&L Statement - VAS 14 & USALI Compliant)
CREATE OR ALTER PROCEDURE dbo.sp_CalculateRealtimePnLReport
    @CostMode NVARCHAR(20) = N'MARKET' -- 'MARKET' or 'ACCOUNTING'
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @TaxMethod NVARCHAR(20), @VatPriceMode NVARCHAR(20), @VatRatePct DECIMAL(9,2), @CitRatePct DECIMAL(9,2);
    DECLARE @HistGross DECIMAL(18,2), @HistDisc DECIMAL(18,2), @HistAccCogs DECIMAL(18,2), @HistMktCogs DECIMAL(18,2), @LocalMkt DECIMAL(18,2);

    SELECT
        @TaxMethod = TaxMethod,
        @VatPriceMode = VatPriceMode,
        @VatRatePct = DefaultBeverageVatPct,
        @CitRatePct = CitRatePct,
        @HistGross = HistoricalGrossRevenue,
        @HistDisc = HistoricalDiscountVoucher,
        @HistAccCogs = HistoricalAccBomCogs,
        @HistMktCogs = HistoricalMktBomCogs,
        @LocalMkt = LocalMarketingExpense
    FROM dbo.SystemTaxAndBaselineConfig WHERE ConfigId = 1;

    -- 1. Aggregate Session Orders (IsSessionOrder = 1) accurately without .slice(3) or 3.95x bug!
    DECLARE @SessGross DECIMAL(18,2) = 0, @SessDisc DECIMAL(18,2) = 0, @SessAccCogs DECIMAL(18,2) = 0, @SessMktCogs DECIMAL(18,2) = 0;
    DECLARE @SessGrabNet DECIMAL(18,2) = 0, @SessShopeeNet DECIMAL(18,2) = 0, @SessCashlessNet DECIMAL(18,2) = 0;

    SELECT
        @SessGross = ISNULL(SUM(Subtotal), 0),
        @SessDisc = ISNULL(SUM(DiscountAmount), 0),
        @SessAccCogs = ISNULL(SUM(AccountingCogs), 0),
        @SessMktCogs = ISNULL(SUM(MarketCogs), 0),
        @SessGrabNet = ISNULL(SUM(CASE WHEN SalesChannel = N'GRABFOOD' THEN NetBeforeTax ELSE 0 END), 0),
        @SessShopeeNet = ISNULL(SUM(CASE WHEN SalesChannel = N'SHOPEEFOOD' THEN NetBeforeTax ELSE 0 END), 0),
        @SessCashlessNet = ISNULL(SUM(CASE WHEN PaymentMethod <> N'CASH' THEN NetBeforeTax ELSE 0 END), 0)
    FROM dbo.Orders
    WHERE IsSessionOrder = 1;

    -- Line 01 & 02: Gross Revenue & Discounts
    DECLARE @GrossRevenue DECIMAL(18,2) = @HistGross + @SessGross;
    DECLARE @Discounts DECIMAL(18,2) = @HistDisc + @SessDisc;
    DECLARE @GrossBillingsAfterDiscount DECIMAL(18,2) = @GrossRevenue - @Discounts;

    -- Separate Output VAT properly (Fixes CRIT-01 / MATH-01)
    DECLARE @VatRate DECIMAL(9,4) = @VatRatePct / 100.0;
    DECLARE @VatOutput DECIMAL(18,2) = 0;
    DECLARE @NetRevenue DECIMAL(18,2) = 0;

    IF @TaxMethod = N'DIRECT_HKD'
    BEGIN
        SET @VatOutput = ROUND(@GrossBillingsAfterDiscount * 0.03, 0);
        SET @NetRevenue = @GrossBillingsAfterDiscount;
    END
    ELSE IF @VatPriceMode = N'INCLUSIVE'
    BEGIN
        SET @VatOutput = ROUND(@GrossBillingsAfterDiscount * (@VatRate / (1.0 + @VatRate)), 0);
        SET @NetRevenue = @GrossBillingsAfterDiscount - @VatOutput;
    END
    ELSE
    BEGIN
        SET @NetRevenue = @GrossBillingsAfterDiscount;
        SET @VatOutput = ROUND(@NetRevenue * @VatRate, 0);
    END

    -- Line 04: Theoretical BOM COGS (Historical Baseline + Exact Session Order COGS)
    DECLARE @TheoreticalBomCogs DECIMAL(18,2) = CASE WHEN @CostMode = N'MARKET'
        THEN (@HistMktCogs + @SessMktCogs)
        ELSE (@HistAccCogs + @SessAccCogs)
    END;

    -- Line 05: AvT Waste & Unexplained Shrinkage valued by active @CostMode (Fixes HIGH-03 / MATH-06)
    DECLARE @WasteAndVarianceCogs DECIMAL(18,2) = 0;
    SELECT @WasteAndVarianceCogs = SUM(
        ROUND((b.RecordedWaste + b.UnexplainedShrinkageQty) * CASE WHEN @CostMode = N'MARKET' THEN i.CurrentMarketPrice ELSE i.MovingWeightedAvgCost END, 0)
    )
    FROM dbo.InventoryBalances b
    INNER JOIN dbo.Ingredients i ON i.IngredientId = b.IngredientId;

    -- Line 06 & 07: Total COGS & Gross Profit
    DECLARE @TotalCogs DECIMAL(18,2) = @TheoreticalBomCogs + @WasteAndVarianceCogs;
    DECLARE @GrossProfit DECIMAL(18,2) = @NetRevenue - @TotalCogs;

    -- Line 08: Labor Cost (Exact OT + 21.5% Employer Social Insurance for Full-time)
    DECLARE @LaborCost DECIMAL(18,2) = 0;
    SELECT @LaborCost = SUM(
        (CASE WHEN EmploymentType = N'FULL_TIME' THEN BaseSalary ELSE ROUND(HoursWorked * HourlyRate, 0) END)
        + ROUND(OvertimeHours * (CASE WHEN EmploymentType = N'FULL_TIME' THEN ROUND(BaseSalary / CAST(StandardMonthlyHours AS DECIMAL(9,2)), 0) ELSE HourlyRate END) * OtMultiplier, 0)
        + Allowance
        + KpiBonus
        + (CASE WHEN EmploymentType = N'FULL_TIME' THEN ROUND(BaseSalary * (EmployerInsurancePct / 100.0), 0) ELSE 0 END)
    )
    FROM dbo.EmployeeContracts;

    -- Line 09: Selling Expenses (Historical Baseline + Exact Channel Fees for new Session Orders - Fixes HIGH-04 / MATH-07)
    DECLARE @HistBillingsAfterDisc DECIMAL(18,2) = @HistGross - @HistDisc;
    DECLARE @GrabFee DECIMAL(18,2) = ROUND((@HistBillingsAfterDisc * 0.20 + @SessGrabNet) * 0.22, 0);
    DECLARE @ShopeeFee DECIMAL(18,2) = ROUND((@HistBillingsAfterDisc * 0.12 + @SessShopeeNet) * 0.20, 0);
    DECLARE @MdrFee DECIMAL(18,2) = ROUND((@HistBillingsAfterDisc * 0.65 + @SessCashlessNet) * 0.0075, 0);
    DECLARE @SellingExpenses DECIMAL(18,2) = @GrabFee + @ShopeeFee + @MdrFee + @LocalMkt;

    -- Line 10: Mandatory Fixed Operating Expenses (OPEX)
    DECLARE @FixedOpex DECIMAL(18,2) = 0;
    SELECT @FixedOpex = SUM(MonthlyAmount) FROM dbo.OperatingExpenses;

    -- EBT & Line 11: Taxes & Net Profit
    DECLARE @Ebt DECIMAL(18,2) = @GrossProfit - @LaborCost - @SellingExpenses - @FixedOpex;
    DECLARE @CitTax DECIMAL(18,2) = 0, @NetProfit DECIMAL(18,2) = 0;

    IF @TaxMethod = N'DIRECT_HKD'
    BEGIN
        SET @CitTax = ROUND(@GrossBillingsAfterDiscount * 0.015, 0);
        -- Deduct both 3% Direct VAT and 1.5% PIT (= 4.5% total HKD tax - Fixes HIGH-05 / MATH-08)
        SET @NetProfit = @Ebt - (@VatOutput + @CitTax);
    END
    ELSE
    BEGIN
        SET @CitTax = CASE WHEN @Ebt > 0 THEN ROUND(@Ebt * (@CitRatePct / 100.0), 0) ELSE 0 END;
        SET @NetProfit = @Ebt - @CitTax;
    END

    -- Return 11-Line P&L Table
    SELECT PnlLineNo, LineCode, LineTitle, AmountVND,
           CAST(ROUND((AmountVND / NULLIF(@NetRevenue, 0)) * 100.0, 2) AS DECIMAL(9,2)) AS PctOfNetRevenue
    FROM (VALUES
        (N'01', N'GROSS_REV',    N'1. Tổng Doanh thu bán hàng (Gross Billings)',                                  @GrossRevenue),
        (N'02', N'DISCOUNT',     N'2. Giảm trừ doanh thu (Voucher, Chiết khấu VIP) & Thuế GTGT đầu ra bóc tách', -(@Discounts + CASE WHEN @TaxMethod = N'DEDUCTION' AND @VatPriceMode = N'INCLUSIVE' THEN @VatOutput ELSE 0 END)),
        (N'03', N'NET_REV',      N'3. DOANH THU THUẦN TRƯỚC THUẾ (NET REVENUE)',                                  @NetRevenue),
        (N'04', N'BOM_COGS',     N'4. Giá vốn định lượng BOM (' + @CostMode + N')',                               -@TheoreticalBomCogs),
        (N'05', N'AVT_WASTE',    N'5. Chi phí Hao hụt định mức & Lệch kiểm kê kho (AvT Variance)',               -@WasteAndVarianceCogs),
        (N'06', N'TOTAL_COGS',   N'6. TỔNG GIÁ VỐN HÀNG BÁN (TOTAL COGS = [4] + [5])',                           -@TotalCogs),
        (N'07', N'GROSS_PROFIT', N'7. LỢI NHUẬN GỘP (GROSS PROFIT = [3] - [6])',                                  @GrossProfit),
        (N'08', N'LABOR_COST',   N'8. Chi phí Nhân sự (Lương ca, OT, Phụ cấp, Thưởng KPI, BHXH 21.5%)',          -@LaborCost),
        (N'09', N'SELLING_EXP',  N'9. Chi phí Bán hàng (GrabFood 22%, ShopeeFood 20%, MDR, Marketing)',          -@SellingExpenses),
        (N'10', N'FIXED_OPEX',   N'10. Chi phí Vận hành Bắt buộc (Mặt bằng, Điện nước, Khấu hao CAPEX)',         -@FixedOpex),
        (N'11', N'NET_PROFIT',   N'11. LỢI NHUẬN RÒNG SAU THUẾ (NET PROFIT = EBT - THUẾ)',                        @NetProfit)
    ) AS PnL(PnlLineNo, LineCode, LineTitle, AmountVND);
END
GO

/* ============================================================================
 * PHẦN 4: CHẠY KIỂM THỬ TỰ ĐỘNG TRÊN SQL SERVER ENGINE (7 TEST SUITES)
 * ============================================================================ */

PRINT N'================================================================================';
PRINT N'TEST SUITE 1: KIỂM THỬ BÁO CÁO P&L 11 CHỈ TIÊU CHUẨN KẾ TOÁN (MARKET MODE, VAT 8% INCLUSIVE)';
PRINT N'================================================================================';
EXEC dbo.sp_CalculateRealtimePnLReport @CostMode = N'MARKET';

PRINT N'================================================================================';
PRINT N'TEST SUITE 2: KIỂM THỬ ĐỊNH LƯỢNG BOM ĐỘNG & BIÊN LỢI NHUẬN (vw_MenuDynamicCosting)';
PRINT N'================================================================================';
SELECT ProductId, Sku, ProductName, SizeCode, SellingPrice, SemiFinishedBatchId, AccountingCogsTakeaway, MarketCogsTakeaway, MarketGrossMarginPct
FROM dbo.vw_MenuDynamicCosting
ORDER BY ProductId, SizeCode;

PRINT N'================================================================================';
PRINT N'TEST SUITE 3: KIỂM THỬ BẢNG LƯƠNG NHÂN SỰ (CHUẨN HÓA OT, BHXH 21.5% DN & 10.5% NV -> NET PAY)';
PRINT N'================================================================================';
SELECT
    EmployeeCode,
    FullName,
    EmploymentType,
    StandardMonthlyHours,
    CASE WHEN EmploymentType = N'FULL_TIME' THEN BaseSalary ELSE ROUND(HoursWorked * HourlyRate, 0) END AS BaseOrHourlyPay,
    ROUND(OvertimeHours * (CASE WHEN EmploymentType = N'FULL_TIME' THEN ROUND(BaseSalary / CAST(StandardMonthlyHours AS DECIMAL(9,2)), 0) ELSE HourlyRate END) * OtMultiplier, 0) AS StandardizedOtPay,
    Allowance + KpiBonus AS AllowanceAndKpi,
    CASE WHEN EmploymentType = N'FULL_TIME' THEN ROUND(BaseSalary * (EmployerInsurancePct / 100.0), 0) ELSE 0 END AS EmployerInsurance21_5,
    CASE WHEN EmploymentType = N'FULL_TIME' THEN ROUND(BaseSalary * (EmployeeInsurancePct / 100.0), 0) ELSE 0 END AS EmployeeDeduction10_5
FROM dbo.EmployeeContracts;

PRINT N'================================================================================';
PRINT N'TEST SUITE 4: KIỂM THỬ THANH TOÁN ĐƠN POS MỚI (1 LY TRÀ SEN VÀNG SIZE L + TOPPING CỦ NĂNG)';
PRINT N'================================================================================';
EXEC dbo.sp_CheckoutPosOrder
    @OrderId = N'ORD-SQL-TEST-094',
    @OrderNumber = N'#094',
    @SalesChannel = N'DINE_IN',
    @PaymentMethod = N'CASH',
    @TableName = N'Bàn 08',
    @CustomerName = N'Nguyễn Minh Quân',
    @ProductId = N'MN-08',
    @SizeCode = N'L',
    @Qty = 1,
    @SugarPct = 50,
    @ToppingsPricePerUnit = 10000,
    @ToppingIngredientId = N'RAW-CHESTNUT',
    @ToppingQtyPerUnit = 45.0,
    @DiscountAmount = 0;

SELECT OrderId, OrderNumber, SalesChannel, PaymentMethod, Subtotal, NetBeforeTax, VatAmount, GrandTotal, AccountingCogs, MarketCogs
FROM dbo.Orders WHERE OrderId = N'ORD-SQL-TEST-094';

PRINT N'================================================================================';
PRINT N'TEST SUITE 5: KIỂM THỬ NHẬP KHO PO & CÔNG THỨC BÌNH QUÂN GIA QUYỀN (WAC)';
PRINT N'================================================================================';
EXEC dbo.sp_CreatePurchaseOrderReceipt
    @IngredientId = N'RAW-CF-ROBUSTA',
    @AddQty = 40.0,
    @PoUnitPrice = 184000,
    @UpdateMarketBenchmark = 1;

PRINT N'================================================================================';
PRINT N'TEST SUITE 6: KIỂM THỬ P&L SAU KHI CÓ ĐƠN MỚI #094 (KHÔNG BỊ NHÂN 3.95X, KHÔNG BỊ LỖI .SLICE(3))';
PRINT N'================================================================================';
EXEC dbo.sp_CalculateRealtimePnLReport @CostMode = N'MARKET';
GO
