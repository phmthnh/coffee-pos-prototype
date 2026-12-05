/**
 * HIGHLANDS / THE COFFEE HOUSE ENTERPRISE POS & ERP (.NET Web Prototype)
 * File: e:\Antigravity\web-prototype\db-seed.js
 * Role: Core Relational Data Seed & Reactive Calculation Engine (window.FnBDB)
 * Features:
 *  - 24 Authentic Menu Items (Highlands Coffee & The Coffee House signatures) with S/M/L sizes, SKUs, shortcuts
 *  - Full Modifier Engine: % Sugar (0%, 30%, 50%, 70%, 100%), % Ice (Không đá, Ít đá, Đá riêng, Bình thường), Toppings
 *  - 3-Tier Multi-level BOM (Raw Materials & Packaging -> Semi-Finished Batch Prep -> Menu Item Size/Sugar/Channel BOM)
 *  - Dynamic Market Price Intelligence (MovingWeightedAvgCost vs CurrentMarketPrice, Market Price History, Price Creep Alert)
 *  - Real-time Inventory Depletion & Actual vs. Theoretical (AvT) Variance Engine
 *  - Complete 11-Line Profit & Loss (P&L) Financial Statement Engine (Gross Rev, Discounts, Net Rev, Theoretical BOM COGS,
 *    AvT Waste Variance, Total COGS, Gross Profit, Labor Cost with Shifts/OT/KPI/BHXH, Selling Expenses with Grab/Shopee/MDR,
 *    Mandatory Fixed OPEX with Rent/Utilities/CAPEX Depreciation, VAT Input-Output & CIT Tax, Net Profit)
 *  - RBAC Matrix (with Manager PIN 1234 approval check), Multi-Branch Cloud-Edge Sync Monitor, Immutable Audit Logs (Before/After JSON)
 *  - Multi-Window Real-time Event Bus via BroadcastChannel('fnb_realtime_bus') & localStorage
 */

(function (global) {
  'use strict';

  const STORAGE_KEY = 'FNB_ENTERPRISE_PROTOTYPE_DB_V3_FIXED';
  const SCHEMA_VERSION = 'fnb_pro_max_v3_fixed';

  // ============================================================================
  // 1. INITIAL SEED DATA GENERATOR
  // ============================================================================
  function createInitialSeed() {
    const nowISO = new Date().toISOString();

    // 1.1. Modifiers (Sugar, Ice, Toppings, Channels, Payment Methods)
    const modifiers = {
      sizes: [
        { code: 'S', label: 'Size S (360ml)', volumeMl: 360, cupRawId: 'RAW-CUP-S', recipeMultiplier: 0.8 },
        { code: 'M', label: 'Size M (500ml)', volumeMl: 500, cupRawId: 'RAW-CUP-M', recipeMultiplier: 1.0 },
        { code: 'L', label: 'Size L (700ml)', volumeMl: 700, cupRawId: 'RAW-CUP-L', recipeMultiplier: 1.3 }
      ],
      sugarLevels: [
        { code: '100', label: '100% Đường (Chuẩn)', factor: 1.0 },
        { code: '70', label: '70% Đường (Ít ngọt)', factor: 0.7 },
        { code: '50', label: '50% Đường (Vừa)', factor: 0.5 },
        { code: '30', label: '30% Đường (Nhạt)', factor: 0.3 },
        { code: '0', label: '0% Không Đường', factor: 0.0 }
      ],
      iceLevels: [
        { code: 'NORMAL', label: 'Đá bình thường (100%)' },
        { code: 'LESS', label: 'Ít đá (50%)' },
        { code: 'SEPARATE', label: 'Đá để riêng' },
        { code: 'NONE', label: 'Không đá' }
      ],
      toppings: [
        { id: 'TOP-SEN', name: 'Hạt Sen Mềm Bùi', price: 10000, rawId: 'RAW-LOTUS', qtyPerPortion: 40, unit: 'g' },
        { id: 'TOP-CUNANG', name: 'Củ Năng Giòn', price: 10000, rawId: 'RAW-CHESTNUT', qtyPerPortion: 45, unit: 'g' },
        { id: 'TOP-THACHCAFE', name: 'Thạch Cà Phê', price: 8000, rawId: 'RAW-JELLY-CF', qtyPerPortion: 50, unit: 'g' },
        { id: 'TOP-MACCHIATO', name: 'Kem Phô Mai Macchiato', price: 12000, rawId: 'RAW-MACCHIATO', qtyPerPortion: 45, unit: 'ml' },
        { id: 'TOP-TRANCHAU', name: 'Trân Châu Trắng', price: 10000, rawId: 'RAW-WHITE-PEARL', qtyPerPortion: 50, unit: 'g' },
        { id: 'TOP-THACHDAO', name: 'Đào Miếng Ngâm', price: 10000, rawId: 'RAW-PEACH-SLICE', qtyPerPortion: 45, unit: 'g' },
        { id: 'TOP-THACHVAI', name: 'Trái Vải Ngâm', price: 10000, rawId: 'RAW-LYCHEE', qtyPerPortion: 45, unit: 'g' }
      ],
      channels: [
        { code: 'DINE_IN', label: 'Tại quán (Dine-in)', commissionPct: 0, useTakeawayPackaging: false, badgeColor: '#10B981' },
        { code: 'TAKEAWAY', label: 'Mang đi (Takeaway)', commissionPct: 0, useTakeawayPackaging: true, badgeColor: '#3B82F6' },
        { code: 'GRABFOOD', label: 'GrabFood (App 22%)', commissionPct: 22, useTakeawayPackaging: true, badgeColor: '#00B14F' },
        { code: 'SHOPEEFOOD', label: 'ShopeeFood (App 20%)', commissionPct: 20, useTakeawayPackaging: true, badgeColor: '#EE4D2D' }
      ],
      paymentMethods: [
        { code: 'CASH', label: 'Tiền mặt (F9)', mdrPct: 0 },
        { code: 'VIETQR', label: 'Chuyển khoản VietQR (F10)', mdrPct: 0.3 },
        { code: 'CARD', label: 'Thẻ Ngân hàng / POS (1.5%)', mdrPct: 1.5 },
        { code: 'EWALLET', label: 'Ví MoMo / VNPay (1.1%)', mdrPct: 1.1 }
      ]
    };

    // 1.2. Tier-1 Raw Materials & Packaging + Market Price Intelligence
    const rawMaterials = [
      {
        id: 'RAW-CF-ROBUSTA',
        sku: 'NVL-CF01',
        name: 'Hạt Cà Phê Robusta Đắk Lắk Loại 1 (Rang Mộc)',
        category: 'Cà phê & Trà',
        purchaseUnit: 'Bao 20kg',
        stockUnit: 'kg',
        recipeUnit: 'g',
        conversionToRecipe: 1000, // 1 kg = 1000 g
        yieldPct: 98, // 2% hao hụt xay máy
        openingStock: 85.0,
        purchasedStock: 120.0,
        theoreticalUsed: 62.4,
        recordedWaste: 1.1,
        actualPhysicalCount: 139.2, // Lệch -2.3kg
        minThreshold: 25.0,
        movingWeightedAvgCost: 165000, // VNĐ / kg
        currentMarketPrice: 184000,    // VNĐ / kg (Tăng +11.5% -> Price Creep Alert!)
        previousMarketPrice: 165000,
        liveFeedTargetPrice: 192000,   // Giá khi bấm "Đồng bộ Live Feed hôm nay"
        priceAlertThresholdPct: 5.0,
        marketSource: 'Sàn Nông Sản Tây Nguyên & B2B Rang Xay',
        supplierName: 'CTCP Cà Phê Cao Nguyên Việt',
        lastUpdated: '2026-11-24 08:30',
        priceHistory: [
          { date: '2026-09-01', marketPrice: 152000, poPrice: 150000, source: 'HĐ GTGT #00412' },
          { date: '2026-10-01', marketPrice: 165000, poPrice: 165000, source: 'HĐ GTGT #00589' },
          { date: '2026-11-15', marketPrice: 176000, poPrice: 165000, source: 'Báo giá B2B Kamereo' },
          { date: '2026-11-24', marketPrice: 184000, poPrice: 165000, source: 'Sàn Tây Nguyên (Đắk Lắk)' }
        ]
      },
      {
        id: 'RAW-CF-ARABICA',
        sku: 'NVL-CF02',
        name: 'Hạt Cà Phê Arabica Cầu Đất (Specialty Blend)',
        category: 'Cà phê & Trà',
        purchaseUnit: 'Thùng 10kg',
        stockUnit: 'kg',
        recipeUnit: 'g',
        conversionToRecipe: 1000,
        yieldPct: 98,
        openingStock: 35.0,
        purchasedStock: 50.0,
        theoreticalUsed: 28.5,
        recordedWaste: 0.5,
        actualPhysicalCount: 55.2,
        minThreshold: 15.0,
        movingWeightedAvgCost: 260000,
        currentMarketPrice: 288000, // +10.77% -> Price Creep Alert!
        previousMarketPrice: 260000,
        liveFeedTargetPrice: 298000,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Sàn Arabica New York / Cầu Đất Farm B2B',
        supplierName: 'Cầu Đất Specialty Coffee Co.',
        lastUpdated: '2026-11-24 08:30',
        priceHistory: [
          { date: '2026-09-01', marketPrice: 245000, poPrice: 245000, source: 'HĐ GTGT #00319' },
          { date: '2026-10-01', marketPrice: 260000, poPrice: 260000, source: 'HĐ GTGT #00592' },
          { date: '2026-11-24', marketPrice: 288000, poPrice: 260000, source: 'Báo giá Nông sản Cầu Đất' }
        ]
      },
      {
        id: 'RAW-CONDENSED-MILK',
        sku: 'NVL-ML01',
        name: 'Sữa Đặc Ngôi Sao Phương Nam (Thùng 48 Hộp 380g)',
        category: 'Sữa & Kem Béo',
        purchaseUnit: 'Thùng 18.24kg',
        stockUnit: 'kg',
        recipeUnit: 'ml',
        conversionToRecipe: 1000, // Quy đổi chuẩn định lượng 1kg ~ 1000g/ml
        yieldPct: 97, // Dính thành hộp 3%
        openingStock: 90.0,
        purchasedStock: 150.0,
        theoreticalUsed: 88.2,
        recordedWaste: 0.8,
        actualPhysicalCount: 149.1,
        minThreshold: 40.0,
        movingWeightedAvgCost: 54000,
        currentMarketPrice: 57500, // +6.48% -> Alert
        previousMarketPrice: 54000,
        liveFeedTargetPrice: 59000,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Bảng Giá Sỉ Vinamilk B2B / Kamereo',
        supplierName: 'Vinamilk B2B Distribution',
        lastUpdated: '2026-11-24 09:00',
        priceHistory: [
          { date: '2026-09-01', marketPrice: 52500, poPrice: 52500, source: 'Vinamilk B2B' },
          { date: '2026-10-15', marketPrice: 54000, poPrice: 54000, source: 'HĐ GTGT #00811' },
          { date: '2026-11-24', marketPrice: 57500, poPrice: 54000, source: 'Kamereo B2B Price Feed' }
        ]
      },
      {
        id: 'RAW-FRESH-MILK',
        sku: 'NVL-ML02',
        name: 'Sữa Tươi Thanh Trùng Không Đường Dalatmilk (Hộp 1L)',
        category: 'Sữa & Kem Béo',
        purchaseUnit: 'Thùng 12 Lít',
        stockUnit: 'Lít',
        recipeUnit: 'ml',
        conversionToRecipe: 1000,
        yieldPct: 99,
        openingStock: 60.0,
        purchasedStock: 180.0,
        theoreticalUsed: 112.5,
        recordedWaste: 3.5, // Hết hạn sau mở nắp
        actualPhysicalCount: 121.8,
        minThreshold: 36.0,
        movingWeightedAvgCost: 34000,
        currentMarketPrice: 35000, // +2.94% (Bình thường)
        previousMarketPrice: 34000,
        liveFeedTargetPrice: 36200,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Dalatmilk B2B Cold-Chain API',
        supplierName: 'TH / Dalatmilk Food Service',
        lastUpdated: '2026-11-24 08:45',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 34000, poPrice: 34000, source: 'HĐ GTGT #00612' },
          { date: '2026-11-24', marketPrice: 35000, poPrice: 34000, source: 'Dalatmilk B2B Quote' }
        ]
      },
      {
        id: 'RAW-CREAM-BASE',
        sku: 'NVL-ML03',
        name: 'Kem Béo Thực Vật Rich\'s & Bột Frappe Base',
        category: 'Sữa & Kem Béo',
        purchaseUnit: 'Thùng 12kg',
        stockUnit: 'kg',
        recipeUnit: 'ml',
        conversionToRecipe: 1000,
        yieldPct: 96,
        openingStock: 40.0,
        purchasedStock: 60.0,
        theoreticalUsed: 38.0,
        recordedWaste: 1.0,
        actualPhysicalCount: 59.5,
        minThreshold: 15.0,
        movingWeightedAvgCost: 78000,
        currentMarketPrice: 83500, // +7.05% -> Alert
        previousMarketPrice: 78000,
        liveFeedTargetPrice: 85500,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Rich Products Vietnam B2B Feed',
        supplierName: 'Rich\'s Vietnam Distributor',
        lastUpdated: '2026-11-24 09:00',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 78000, poPrice: 78000, source: 'HĐ GTGT #00701' },
          { date: '2026-11-24', marketPrice: 83500, poPrice: 78000, source: 'Báo giá Nguyên liệu Pha chế' }
        ]
      },
      {
        id: 'RAW-TEA-OOLONG',
        sku: 'NVL-TR01',
        name: 'Trà Ô Long Bảo Lộc Tuyển Chọn (Ủ Trà Sen Vàng)',
        category: 'Cà phê & Trà',
        purchaseUnit: 'Thùng 10kg',
        stockUnit: 'kg',
        recipeUnit: 'g',
        conversionToRecipe: 1000,
        yieldPct: 100,
        openingStock: 25.0,
        purchasedStock: 40.0,
        theoreticalUsed: 21.6,
        recordedWaste: 0.4,
        actualPhysicalCount: 42.3,
        minThreshold: 10.0,
        movingWeightedAvgCost: 220000,
        currentMarketPrice: 238000, // +8.18% -> Alert
        previousMarketPrice: 220000,
        liveFeedTargetPrice: 245000,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Sàn Trà Bảo Lộc Lâm Đồng B2B',
        supplierName: 'Trà Ô Long Phúc Long / Bảo Lộc',
        lastUpdated: '2026-11-24 08:30',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 220000, poPrice: 220000, source: 'HĐ GTGT #00640' },
          { date: '2026-11-24', marketPrice: 238000, poPrice: 220000, source: 'Báo giá Trà Nông Sản Lâm Đồng' }
        ]
      },
      {
        id: 'RAW-TEA-BLACK',
        sku: 'NVL-TR02',
        name: 'Hồng Trà Lá Đặc Biệt & Sả Tươi (Ủ Trà Đào/Trà Vải)',
        category: 'Cà phê & Trà',
        purchaseUnit: 'Thùng 10kg',
        stockUnit: 'kg',
        recipeUnit: 'g',
        conversionToRecipe: 1000,
        yieldPct: 100,
        openingStock: 30.0,
        purchasedStock: 35.0,
        theoreticalUsed: 24.0,
        recordedWaste: 0.5,
        actualPhysicalCount: 39.8,
        minThreshold: 10.0,
        movingWeightedAvgCost: 175000,
        currentMarketPrice: 180000, // +2.86%
        previousMarketPrice: 175000,
        liveFeedTargetPrice: 184000,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Kamereo F&B Tea Index',
        supplierName: 'Công Ty Trà Việt B2B',
        lastUpdated: '2026-11-24 08:30',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 175000, poPrice: 175000, source: 'HĐ GTGT #00642' },
          { date: '2026-11-24', marketPrice: 180000, poPrice: 175000, source: 'Kamereo F&B Tea Index' }
        ]
      },
      {
        id: 'RAW-MATCHA',
        sku: 'NVL-TR03',
        name: 'Bột Trà Xanh Matcha Uji Nhật Bản (Chuyên Freeze)',
        category: 'Cà phê & Trà',
        purchaseUnit: 'Thùng 5kg',
        stockUnit: 'kg',
        recipeUnit: 'g',
        conversionToRecipe: 1000,
        yieldPct: 99,
        openingStock: 10.0,
        purchasedStock: 15.0,
        theoreticalUsed: 8.8,
        recordedWaste: 0.2,
        actualPhysicalCount: 15.6,
        minThreshold: 5.0,
        movingWeightedAvgCost: 680000,
        currentMarketPrice: 745000, // +9.56% -> Alert
        previousMarketPrice: 680000,
        liveFeedTargetPrice: 765000,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Bảng Giá Nhập Khẩu Matcha Nhật Bản',
        supplierName: 'Kyoto Matcha Import VN',
        lastUpdated: '2026-11-24 09:15',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 680000, poPrice: 680000, source: 'Tờ khai NK #9921' },
          { date: '2026-11-24', marketPrice: 745000, poPrice: 680000, source: 'Báo giá NCC Matcha Uji' }
        ]
      },
      {
        id: 'RAW-SUGAR',
        sku: 'NVL-SG01',
        name: 'Đường Tinh Luyện Biên Hòa Pure (Bao 25kg)',
        category: 'Đường & Syrup',
        purchaseUnit: 'Bao 25kg',
        stockUnit: 'kg',
        recipeUnit: 'g',
        conversionToRecipe: 1000,
        yieldPct: 100,
        openingStock: 100.0,
        purchasedStock: 150.0,
        theoreticalUsed: 92.0,
        recordedWaste: 0.5,
        actualPhysicalCount: 156.8,
        minThreshold: 50.0,
        movingWeightedAvgCost: 24500,
        currentMarketPrice: 25200, // +2.86%
        previousMarketPrice: 24500,
        liveFeedTargetPrice: 26000,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Chỉ Số Đường Nội Địa TTC Biên Hòa',
        supplierName: 'TTC Sugar B2B',
        lastUpdated: '2026-11-24 08:00',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 24500, poPrice: 24500, source: 'HĐ GTGT #00511' },
          { date: '2026-11-24', marketPrice: 25200, poPrice: 24500, source: 'TTC Sugar B2B' }
        ]
      },
      {
        id: 'RAW-SYRUP-ALMOND',
        sku: 'NVL-SG02',
        name: 'Syrup Hạnh Nhân / Caramel / Đào Monin (Chai 700ml)',
        category: 'Đường & Syrup',
        purchaseUnit: 'Thùng 6 Chai',
        stockUnit: 'Lít',
        recipeUnit: 'ml',
        conversionToRecipe: 1000,
        yieldPct: 98,
        openingStock: 25.0,
        purchasedStock: 42.0,
        theoreticalUsed: 24.5,
        recordedWaste: 0.3,
        actualPhysicalCount: 41.8,
        minThreshold: 12.0,
        movingWeightedAvgCost: 195000,
        currentMarketPrice: 208000, // +6.67% -> Alert
        previousMarketPrice: 195000,
        liveFeedTargetPrice: 215000,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Monin Vietnam Official B2B Price List',
        supplierName: 'Monin Beverage Importers',
        lastUpdated: '2026-11-24 09:00',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 195000, poPrice: 195000, source: 'HĐ GTGT #00782' },
          { date: '2026-11-24', marketPrice: 208000, poPrice: 195000, source: 'Monin B2B Price Update' }
        ]
      },
      {
        id: 'RAW-LOTUS',
        sku: 'NVL-TP01',
        name: 'Hạt Sen Ninh Thuận Rim Đường (Topping Trà Sen Vàng)',
        category: 'Topping & Trái Cây',
        purchaseUnit: 'Thùng 10kg',
        stockUnit: 'kg',
        recipeUnit: 'g',
        conversionToRecipe: 1000,
        yieldPct: 95,
        openingStock: 22.0,
        purchasedStock: 40.0,
        theoreticalUsed: 26.4,
        recordedWaste: 0.8,
        actualPhysicalCount: 33.9,
        minThreshold: 10.0,
        movingWeightedAvgCost: 135000,
        currentMarketPrice: 148000, // +9.63% -> Alert
        previousMarketPrice: 135000,
        liveFeedTargetPrice: 153000,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Nông Sản Sen Đồng Tháp / Ninh Thuận',
        supplierName: 'Nông Sản Sen Việt B2B',
        lastUpdated: '2026-11-24 08:30',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 135000, poPrice: 135000, source: 'HĐ GTGT #00690' },
          { date: '2026-11-24', marketPrice: 148000, poPrice: 135000, source: 'Nông Sản Sen Việt B2B' }
        ]
      },
      {
        id: 'RAW-CHESTNUT',
        sku: 'NVL-TP02',
        name: 'Củ Năng Tươi Gọt Vỏ Luộc Giòn',
        category: 'Topping & Trái Cây',
        purchaseUnit: 'Thùng 10kg',
        stockUnit: 'kg',
        recipeUnit: 'g',
        conversionToRecipe: 1000,
        yieldPct: 88, // Hao hụt gọt/luộc
        openingStock: 18.0,
        purchasedStock: 30.0,
        theoreticalUsed: 19.5,
        recordedWaste: 0.5,
        actualPhysicalCount: 27.4,
        minThreshold: 8.0,
        movingWeightedAvgCost: 75000,
        currentMarketPrice: 78000,
        previousMarketPrice: 75000,
        liveFeedTargetPrice: 80000,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Kamereo Fresh Produce Feed',
        supplierName: 'Kamereo Fresh Supply',
        lastUpdated: '2026-11-24 08:30',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 75000, poPrice: 75000, source: 'Kamereo PO #441' },
          { date: '2026-11-24', marketPrice: 78000, poPrice: 75000, source: 'Kamereo Fresh Produce Feed' }
        ]
      },
      {
        id: 'RAW-PEACH-SLICE',
        sku: 'NVL-TP03',
        name: 'Đào Ngâm Kronos Hy Lạp (Thùng 24 Lon 820g)',
        category: 'Topping & Trái Cây',
        purchaseUnit: 'Thùng 11.5kg cái',
        stockUnit: 'kg',
        recipeUnit: 'g',
        conversionToRecipe: 1000,
        yieldPct: 95,
        openingStock: 28.0,
        purchasedStock: 45.0,
        theoreticalUsed: 29.8,
        recordedWaste: 0.4,
        actualPhysicalCount: 42.1,
        minThreshold: 12.0,
        movingWeightedAvgCost: 92000,
        currentMarketPrice: 98500, // +7.07% -> Alert
        previousMarketPrice: 92000,
        liveFeedTargetPrice: 102000,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Bảng Giá Hàng Nhập Khẩu F&B Châu Âu',
        supplierName: 'Thực Phẩm Á Châu F&B',
        lastUpdated: '2026-11-24 09:00',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 92000, poPrice: 92000, source: 'HĐ GTGT #00712' },
          { date: '2026-11-24', marketPrice: 98500, poPrice: 92000, source: 'Báo giá Thực Phẩm Á Châu' }
        ]
      },
      {
        id: 'RAW-LYCHEE',
        sku: 'NVL-TP04',
        name: 'Vải Ngâm Bắc Giang Tuyển Chọn (Lon 565g)',
        category: 'Topping & Trái Cây',
        purchaseUnit: 'Thùng 12 Lon',
        stockUnit: 'kg',
        recipeUnit: 'g',
        conversionToRecipe: 1000,
        yieldPct: 96,
        openingStock: 16.0,
        purchasedStock: 25.0,
        theoreticalUsed: 15.2,
        recordedWaste: 0.3,
        actualPhysicalCount: 25.1,
        minThreshold: 8.0,
        movingWeightedAvgCost: 88000,
        currentMarketPrice: 91000,
        previousMarketPrice: 88000,
        liveFeedTargetPrice: 93500,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Kamereo Canned Fruit Index',
        supplierName: 'Thực Phẩm Á Châu F&B',
        lastUpdated: '2026-11-24 09:00',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 88000, poPrice: 88000, source: 'HĐ GTGT #00715' },
          { date: '2026-11-24', marketPrice: 91000, poPrice: 88000, source: 'Kamereo Canned Fruit Index' }
        ]
      },
      {
        id: 'RAW-JELLY-CF',
        sku: 'NVL-TP05',
        name: 'Thạch Cà Phê & Thạch Trà Xanh Nấu Sẵn',
        category: 'Topping & Trái Cây',
        purchaseUnit: 'Khay 5kg',
        stockUnit: 'kg',
        recipeUnit: 'g',
        conversionToRecipe: 1000,
        yieldPct: 98,
        openingStock: 20.0,
        purchasedStock: 35.0,
        theoreticalUsed: 23.0,
        recordedWaste: 0.6,
        actualPhysicalCount: 30.8,
        minThreshold: 8.0,
        movingWeightedAvgCost: 48000,
        currentMarketPrice: 50000,
        previousMarketPrice: 48000,
        liveFeedTargetPrice: 51500,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Bếp Trung Tâm (Central Kitchen) Định Giá',
        supplierName: 'Bếp Trung Tâm Chuỗi (Central Kitchen)',
        lastUpdated: '2026-11-24 07:30',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 48000, poPrice: 48000, source: 'Phiếu điều chuyển CK #102' },
          { date: '2026-11-24', marketPrice: 50000, poPrice: 48000, source: 'Central Kitchen Cost Update' }
        ]
      },
      {
        id: 'RAW-MACCHIATO',
        sku: 'NVL-TP06',
        name: 'Kem Phô Mai Macchiato Đánh Sẵn',
        category: 'Sữa & Kem Béo',
        purchaseUnit: 'Ca 2 Lít',
        stockUnit: 'Lít',
        recipeUnit: 'ml',
        conversionToRecipe: 1000,
        yieldPct: 95,
        openingStock: 12.0,
        purchasedStock: 28.0,
        theoreticalUsed: 18.4,
        recordedWaste: 0.6,
        actualPhysicalCount: 20.5,
        minThreshold: 6.0,
        movingWeightedAvgCost: 110000,
        currentMarketPrice: 118000, // +7.27% -> Alert
        previousMarketPrice: 110000,
        liveFeedTargetPrice: 121000,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Anchor Cream Cheese B2B Index',
        supplierName: 'Fonterra / Anchor Food Professionals',
        lastUpdated: '2026-11-24 08:30',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 110000, poPrice: 110000, source: 'HĐ GTGT #00740' },
          { date: '2026-11-24', marketPrice: 118000, poPrice: 110000, source: 'Fonterra B2B Feed' }
        ]
      },
      {
        id: 'RAW-WHITE-PEARL',
        sku: 'NVL-TP07',
        name: 'Trân Châu Trắng Giòn 3Q (Túi 2kg)',
        category: 'Topping & Trái Cây',
        purchaseUnit: 'Thùng 6 Túi (12kg)',
        stockUnit: 'kg',
        recipeUnit: 'g',
        conversionToRecipe: 1000,
        yieldPct: 98,
        openingStock: 18.0,
        purchasedStock: 36.0,
        theoreticalUsed: 21.5,
        recordedWaste: 0.4,
        actualPhysicalCount: 31.6,
        minThreshold: 10.0,
        movingWeightedAvgCost: 62000,
        currentMarketPrice: 64000,
        previousMarketPrice: 62000,
        liveFeedTargetPrice: 65500,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Kamereo Topping Price Index',
        supplierName: 'Kamereo Beverage Supply',
        lastUpdated: '2026-11-24 08:30',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 62000, poPrice: 62000, source: 'HĐ GTGT #00755' },
          { date: '2026-11-24', marketPrice: 64000, poPrice: 62000, source: 'Kamereo Topping Price Index' }
        ]
      },
      {
        id: 'RAW-BAKERY-BASE',
        sku: 'NVL-BK01',
        name: 'Cốt Bánh Ngọt & Bánh Mì Que Cấp Đông (Bếp Trung Tâm)',
        category: 'Bánh & Đồ Ăn',
        purchaseUnit: 'Khay 20 Phần',
        stockUnit: 'Phần',
        recipeUnit: 'pcs',
        conversionToRecipe: 1,
        yieldPct: 98,
        openingStock: 180.0,
        purchasedStock: 420.0,
        theoreticalUsed: 310.0,
        recordedWaste: 8.0, // Bánh hủy cuối ngày
        actualPhysicalCount: 277.0,
        minThreshold: 80.0,
        movingWeightedAvgCost: 11500,
        currentMarketPrice: 12400, // +7.83% -> Alert (Bơ & Bột mì tăng giá)
        previousMarketPrice: 11500,
        liveFeedTargetPrice: 12800,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Bếp Trung Tâm Bánh Ngọt (Bơ Anchor & Bột Mì)',
        supplierName: 'Bếp Trung Tâm Chuỗi (Central Kitchen)',
        lastUpdated: '2026-11-24 07:00',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 11500, poPrice: 11500, source: 'Central Kitchen Batch #88' },
          { date: '2026-11-24', marketPrice: 12400, poPrice: 11500, source: 'Central Kitchen Flour/Butter Index' }
        ]
      },
      {
        id: 'RAW-CUP-S',
        sku: 'BB-LY-S',
        name: 'Ly Nhựa PET In Logo Size S (360ml)',
        category: 'Bao Bì & Vật Tư',
        purchaseUnit: 'Thùng 1.000 Ly',
        stockUnit: 'Cái',
        recipeUnit: 'pcs',
        conversionToRecipe: 1,
        yieldPct: 99.5,
        openingStock: 2500,
        purchasedStock: 5000,
        theoreticalUsed: 2840,
        recordedWaste: 25,
        actualPhysicalCount: 4610,
        minThreshold: 1000,
        movingWeightedAvgCost: 820,
        currentMarketPrice: 850,
        previousMarketPrice: 820,
        liveFeedTargetPrice: 870,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Bảng Giá Nhựa PET Công Nghiệp',
        supplierName: 'Bao Bì Nhựa Tân Tiến',
        lastUpdated: '2026-11-24 08:00',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 820, poPrice: 820, source: 'HĐ GTGT #00401' },
          { date: '2026-11-24', marketPrice: 850, poPrice: 820, source: 'Báo giá Nhựa Tân Tiến' }
        ]
      },
      {
        id: 'RAW-CUP-M',
        sku: 'BB-LY-M',
        name: 'Ly Nhựa PET In Logo Size M (500ml)',
        category: 'Bao Bì & Vật Tư',
        purchaseUnit: 'Thùng 1.000 Ly',
        stockUnit: 'Cái',
        recipeUnit: 'pcs',
        conversionToRecipe: 1,
        yieldPct: 99.5,
        openingStock: 4000,
        purchasedStock: 8000,
        theoreticalUsed: 5420,
        recordedWaste: 40,
        actualPhysicalCount: 6490,
        minThreshold: 1500,
        movingWeightedAvgCost: 980,
        currentMarketPrice: 1050, // +7.14% -> Alert
        previousMarketPrice: 980,
        liveFeedTargetPrice: 1080,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Bảng Giá Nhựa PET Công Nghiệp',
        supplierName: 'Bao Bì Nhựa Tân Tiến',
        lastUpdated: '2026-11-24 08:00',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 980, poPrice: 980, source: 'HĐ GTGT #00402' },
          { date: '2026-11-24', marketPrice: 1050, poPrice: 980, source: 'Báo giá Nhựa Tân Tiến' }
        ]
      },
      {
        id: 'RAW-CUP-L',
        sku: 'BB-LY-L',
        name: 'Ly Nhựa PP/PET In Logo Size L (700ml)',
        category: 'Bao Bì & Vật Tư',
        purchaseUnit: 'Thùng 1.000 Ly',
        stockUnit: 'Cái',
        recipeUnit: 'pcs',
        conversionToRecipe: 1,
        yieldPct: 99.5,
        openingStock: 2000,
        purchasedStock: 4000,
        theoreticalUsed: 2150,
        recordedWaste: 15,
        actualPhysicalCount: 3815,
        minThreshold: 800,
        movingWeightedAvgCost: 1180,
        currentMarketPrice: 1260, // +6.78% -> Alert
        previousMarketPrice: 1180,
        liveFeedTargetPrice: 1290,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Bảng Giá Nhựa PET Công Nghiệp',
        supplierName: 'Bao Bì Nhựa Tân Tiến',
        lastUpdated: '2026-11-24 08:00',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 1180, poPrice: 1180, source: 'HĐ GTGT #00403' },
          { date: '2026-11-24', marketPrice: 1260, poPrice: 1180, source: 'Báo giá Nhựa Tân Tiến' }
        ]
      },
      {
        id: 'RAW-PACK-SET',
        sku: 'BB-SET-MV',
        name: 'Bộ Nắp Cầu + Ống Hút Giấy + Túi Chữ T + Khăn Giấy (Mang Về)',
        category: 'Bao Bì & Vật Tư',
        purchaseUnit: 'Thùng 2.000 Bộ',
        stockUnit: 'Bộ',
        recipeUnit: 'pcs',
        conversionToRecipe: 1,
        yieldPct: 99.5,
        openingStock: 5000,
        purchasedStock: 10000,
        theoreticalUsed: 7850,
        recordedWaste: 50,
        actualPhysicalCount: 7040,
        minThreshold: 2000,
        movingWeightedAvgCost: 650,
        currentMarketPrice: 680,
        previousMarketPrice: 650,
        liveFeedTargetPrice: 700,
        priceAlertThresholdPct: 5.0,
        marketSource: 'Bao Bì Sinh Học Xanh B2B',
        supplierName: 'Bao Bì Nhựa Tân Tiến',
        lastUpdated: '2026-11-24 08:00',
        priceHistory: [
          { date: '2026-10-01', marketPrice: 650, poPrice: 650, source: 'HĐ GTGT #00405' },
          { date: '2026-11-24', marketPrice: 680, poPrice: 650, source: 'Bao Bì Sinh Học Xanh B2B' }
        ]
      }
    ];

    // 1.3. Tier-2 Semi-Finished Goods / Prep Batches (Bán thành phẩm ủ/nấu tại quầy mỗi ca)
    const semiFinishedBatches = [
      {
        id: 'SFG-PHIN-CORE',
        name: 'Cốt Cà Phê Phin Đặc Tuyển (Mẻ Ủ Phin Lớn 2.000ml)',
        batchYieldQty: 2000,
        unit: 'ml',
        shelfLifeHours: 6,
        components: [
          { rawId: 'RAW-CF-ROBUSTA', qty: 680, unit: 'g' },
          { rawId: 'RAW-CF-ARABICA', qty: 170, unit: 'g' }
        ]
      },
      {
        id: 'SFG-OOLONG-BASE',
        name: 'Cốt Trà Ô Long Sen Vàng Ủ Nóng (Mẻ 5.000ml)',
        batchYieldQty: 5000,
        unit: 'ml',
        shelfLifeHours: 4,
        components: [
          { rawId: 'RAW-TEA-OOLONG', qty: 160, unit: 'g' }
        ]
      },
      {
        id: 'SFG-BLACKTEA-BASE',
        name: 'Cốt Hồng Trà Cam Sả Đặc Biệt (Mẻ 5.000ml)',
        batchYieldQty: 5000,
        unit: 'ml',
        shelfLifeHours: 4,
        components: [
          { rawId: 'RAW-TEA-BLACK', qty: 175, unit: 'g' }
        ]
      },
      {
        id: 'SFG-SUGAR-SYRUP',
        name: 'Nước Đường Tỉ Lệ Chuẩn Barista (Mẻ Nấu 2.000ml)',
        batchYieldQty: 2000,
        unit: 'ml',
        shelfLifeHours: 48,
        components: [
          { rawId: 'RAW-SUGAR', qty: 1400, unit: 'g' }
        ]
      }
    ];

    // 1.4. Tier-3 Finished Menu Items (22 Authentic Highlands Coffee / The Coffee House Signatures)
    // Base BOM is defined for Size M (100% Sugar). Size S scales ingredients by 0.8, Size L scales by 1.3, plus Size-specific Cup.
    const menuItems = [
      // --- NHÓM 1: CÀ PHÊ PHIN & ESPRESSO (COFFEE) ---
      {
        id: 'MN-01',
        sku: 'PSD',
        shortcut: 'psd',
        name: 'Phin Sữa Đá Highlands',
        category: 'Cà Phê Phin & Máy',
        badge: 'Best Seller',
        colorAccent: '#7C2D12',
        iconType: 'coffee',
        isOutOfStock: false,
        prices: { S: 29000, M: 39000, L: 45000 },
        soldCountToday: 142,
        historicalBaseSoldCount: 142,
        semiFinishedBatchId: 'SFG-PHIN-CORE',
        baseSugarRawId: 'RAW-SUGAR',
        baseSugarQty: 5,
        bomBaseM: [
          { rawId: 'RAW-CF-ROBUSTA', qty: 22, unit: 'g', semiFinishedBatchId: 'SFG-PHIN-CORE', note: 'Bột cà phê Robusta phin (Lô ủ SFG-PHIN-CORE)' },
          { rawId: 'RAW-CF-ARABICA', qty: 5, unit: 'g', semiFinishedBatchId: 'SFG-PHIN-CORE', note: 'Bột cà phê Arabica thơm (Lô ủ SFG-PHIN-CORE)' },
          { rawId: 'RAW-CONDENSED-MILK', qty: 40, unit: 'ml', note: 'Sữa đặc Ngôi Sao Phương Nam' },
          { rawId: 'RAW-SUGAR', qty: 5, unit: 'g', isSugarAdjustable: true, semiFinishedBatchId: 'SFG-SUGAR-SYRUP', note: 'Nước đường cân bằng vị (Tùy chỉnh % Đường)' }
        ]
      },
      {
        id: 'MN-02',
        sku: 'PDD',
        shortcut: 'pdd',
        name: 'Phin Đen Đá Đậm Đà',
        category: 'Cà Phê Phin & Máy',
        badge: 'Signature',
        colorAccent: '#3E2723',
        iconType: 'coffee',
        isOutOfStock: false,
        prices: { S: 29000, M: 35000, L: 39000 },
        soldCountToday: 68,
        historicalBaseSoldCount: 68,
        semiFinishedBatchId: 'SFG-PHIN-CORE',
        baseSugarRawId: 'RAW-SUGAR',
        baseSugarQty: 18,
        bomBaseM: [
          { rawId: 'RAW-CF-ROBUSTA', qty: 24, unit: 'g', semiFinishedBatchId: 'SFG-PHIN-CORE', note: 'Cà phê Robusta nguyên chất (SFG-PHIN-CORE)' },
          { rawId: 'RAW-CF-ARABICA', qty: 6, unit: 'g', semiFinishedBatchId: 'SFG-PHIN-CORE', note: 'Cà phê Arabica Cầu Đất (SFG-PHIN-CORE)' },
          { rawId: 'RAW-SUGAR', qty: 18, unit: 'g', isSugarAdjustable: true, semiFinishedBatchId: 'SFG-SUGAR-SYRUP', note: 'Nước đường tinh luyện (SFG-SUGAR-SYRUP)' }
        ]
      },
      {
        id: 'MN-03',
        sku: 'BXD',
        shortcut: 'bxd',
        name: 'Bạc Xỉu Đá Sài Gòn',
        category: 'Cà Phê Phin & Máy',
        badge: 'Hot',
        colorAccent: '#A16207',
        iconType: 'coffee',
        isOutOfStock: false,
        prices: { S: 29000, M: 39000, L: 45000 },
        soldCountToday: 115,
        historicalBaseSoldCount: 115,
        semiFinishedBatchId: 'SFG-PHIN-CORE',
        baseSugarRawId: 'RAW-SUGAR',
        baseSugarQty: 5,
        bomBaseM: [
          { rawId: 'RAW-CF-ROBUSTA', qty: 15, unit: 'g', semiFinishedBatchId: 'SFG-PHIN-CORE', note: 'Cốt cà phê phin (SFG-PHIN-CORE)' },
          { rawId: 'RAW-CONDENSED-MILK', qty: 45, unit: 'ml', note: 'Sữa đặc béo ngọt' },
          { rawId: 'RAW-FRESH-MILK', qty: 80, unit: 'ml', note: 'Sữa tươi thanh trùng Dalatmilk' },
          { rawId: 'RAW-SUGAR', qty: 5, unit: 'g', isSugarAdjustable: true, semiFinishedBatchId: 'SFG-SUGAR-SYRUP', note: 'Nước đường (Tùy chỉnh % Đường)' }
        ]
      },
      {
        id: 'MN-04',
        sku: 'PDHN',
        shortcut: 'pdhn',
        name: 'Phindi Hạnh Nhân',
        category: 'Cà Phê Phin & Máy',
        badge: 'Yêu thích',
        colorAccent: '#B45309',
        iconType: 'coffee',
        isOutOfStock: false,
        prices: { S: 45000, M: 49000, L: 55000 },
        soldCountToday: 84,
        baseSugarRawId: 'RAW-SUGAR',
        baseSugarQty: 10,
        bomBaseM: [
          { rawId: 'RAW-CF-ROBUSTA', qty: 18, unit: 'g', note: 'Cốt cà phê Phin êm' },
          { rawId: 'RAW-FRESH-MILK', qty: 75, unit: 'ml', note: 'Sữa tươi thanh trùng' },
          { rawId: 'RAW-CREAM-BASE', qty: 25, unit: 'ml', note: 'Kem sữa béo' },
          { rawId: 'RAW-SYRUP-ALMOND', qty: 20, unit: 'ml', isSugarAdjustable: true, note: 'Syrup Hạnh Nhân Monin' }
        ]
      },
      {
        id: 'MN-05',
        sku: 'PDKS',
        shortcut: 'pdks',
        name: 'Phindi Kem Sữa',
        category: 'Cà Phê Phin & Máy',
        badge: '',
        colorAccent: '#92400E',
        iconType: 'coffee',
        isOutOfStock: false,
        prices: { S: 45000, M: 49000, L: 55000 },
        soldCountToday: 73,
        baseSugarRawId: 'RAW-SUGAR',
        baseSugarQty: 10,
        bomBaseM: [
          { rawId: 'RAW-CF-ROBUSTA', qty: 18, unit: 'g', note: 'Cốt cà phê Phin' },
          { rawId: 'RAW-CONDENSED-MILK', qty: 30, unit: 'ml', note: 'Sữa đặc' },
          { rawId: 'RAW-CREAM-BASE', qty: 35, unit: 'ml', note: 'Kem sữa béo mịn' },
          { rawId: 'RAW-SUGAR', qty: 10, unit: 'g', isSugarAdjustable: true, note: 'Nước đường chuẩn' }
        ]
      },
      {
        id: 'MN-06',
        sku: 'PDCC',
        shortcut: 'pdcc',
        name: 'Phindi Choco Thạch Cà Phê',
        category: 'Cà Phê Phin & Máy',
        badge: 'Mới',
        colorAccent: '#5D4037',
        iconType: 'coffee',
        isOutOfStock: false,
        prices: { S: 45000, M: 49000, L: 55000 },
        soldCountToday: 49,
        baseSugarRawId: 'RAW-SUGAR',
        baseSugarQty: 12,
        bomBaseM: [
          { rawId: 'RAW-CF-ROBUSTA', qty: 18, unit: 'g', note: 'Cốt cà phê Phin' },
          { rawId: 'RAW-CREAM-BASE', qty: 30, unit: 'ml', note: 'Kem béo Sô-cô-la' },
          { rawId: 'RAW-JELLY-CF', qty: 40, unit: 'g', note: 'Thạch cà phê sẵn trong món' },
          { rawId: 'RAW-SUGAR', qty: 12, unit: 'g', isSugarAdjustable: true, note: 'Nước đường' }
        ]
      },
      {
        id: 'MN-07',
        sku: 'LATTE',
        shortcut: 'latte',
        name: 'Caramel Macchiato / Latte Đá',
        category: 'Cà Phê Phin & Máy',
        badge: 'Arabica 100%',
        colorAccent: '#D97706',
        iconType: 'coffee',
        isOutOfStock: false,
        prices: { S: 55000, M: 65000, L: 69000 },
        soldCountToday: 38,
        baseSugarRawId: 'RAW-SYRUP-ALMOND',
        baseSugarQty: 20,
        bomBaseM: [
          { rawId: 'RAW-CF-ARABICA', qty: 20, unit: 'g', note: 'Double Shot Arabica Cầu Đất' },
          { rawId: 'RAW-FRESH-MILK', qty: 160, unit: 'ml', note: 'Sữa tươi thanh trùng đánh bọt' },
          { rawId: 'RAW-SYRUP-ALMOND', qty: 20, unit: 'ml', isSugarAdjustable: true, note: 'Sốt Caramel Monin' }
        ]
      },

      // --- NHÓM 2: TRÀ TRÁI CÂY & TRÀ SEN (TEA SERIES) ---
      {
        id: 'MN-08',
        sku: 'TSV',
        shortcut: 'tsv',
        name: 'Trà Sen Vàng (Hạt Sen & Kem Macchiato)',
        category: 'Trà Trái Cây & Trà Sen',
        badge: 'Top 1 Trà',
        colorAccent: '#CA8A04',
        iconType: 'tea',
        isOutOfStock: false,
        prices: { S: 45000, M: 55000, L: 65000 },
        soldCountToday: 156,
        baseSugarRawId: 'RAW-SUGAR',
        baseSugarQty: 25,
        bomBaseM: [
          { rawId: 'RAW-TEA-OOLONG', qty: 8, unit: 'g', note: '250ml Cốt trà Ô Long Bảo Lộc' },
          { rawId: 'RAW-LOTUS', qty: 45, unit: 'g', note: 'Hạt sen bùi rim đường' },
          { rawId: 'RAW-MACCHIATO', qty: 40, unit: 'ml', note: 'Lớp kem phô mai mặn béo' },
          { rawId: 'RAW-SUGAR', qty: 25, unit: 'g', isSugarAdjustable: true, note: 'Nước đường tỉ lệ chuẩn' }
        ]
      },
      {
        id: 'MN-09',
        sku: 'TSCN',
        shortcut: 'tscn',
        name: 'Trà Sen Vàng (Củ Năng Giòn)',
        category: 'Trà Trái Cây & Trà Sen',
        badge: 'Best Seller',
        colorAccent: '#EAB308',
        iconType: 'tea',
        isOutOfStock: false,
        prices: { S: 45000, M: 55000, L: 65000 },
        soldCountToday: 112,
        baseSugarRawId: 'RAW-SUGAR',
        baseSugarQty: 25,
        bomBaseM: [
          { rawId: 'RAW-TEA-OOLONG', qty: 8, unit: 'g', note: '250ml Cốt trà Ô Long Bảo Lộc' },
          { rawId: 'RAW-CHESTNUT', qty: 50, unit: 'g', note: 'Củ năng tươi giòn sần sật' },
          { rawId: 'RAW-MACCHIATO', qty: 40, unit: 'ml', note: 'Lớp kem phô mai mặn' },
          { rawId: 'RAW-SUGAR', qty: 25, unit: 'g', isSugarAdjustable: true, note: 'Nước đường tỉ lệ chuẩn' }
        ]
      },
      {
        id: 'MN-10',
        sku: 'TDCS',
        shortcut: 'tdcs',
        name: 'Trà Đào Cam Sả (The Coffee House Signature)',
        category: 'Trà Trái Cây & Trà Sen',
        badge: 'Best Seller',
        colorAccent: '#EA580C',
        iconType: 'tea',
        isOutOfStock: false,
        prices: { S: 45000, M: 55000, L: 65000 },
        soldCountToday: 134,
        baseSugarRawId: 'RAW-SUGAR',
        baseSugarQty: 22,
        bomBaseM: [
          { rawId: 'RAW-TEA-BLACK', qty: 9, unit: 'g', note: '250ml Cốt hồng trà ủ sả tươi' },
          { rawId: 'RAW-PEACH-SLICE', qty: 55, unit: 'g', note: '3 miếng đào ngâm Kronos giòn' },
          { rawId: 'RAW-SYRUP-ALMOND', qty: 18, unit: 'ml', isSugarAdjustable: true, note: 'Syrup Đào Monin & Cam tươi' },
          { rawId: 'RAW-SUGAR', qty: 20, unit: 'g', isSugarAdjustable: true, note: 'Nước đường' }
        ]
      },
      {
        id: 'MN-11',
        sku: 'TTD',
        shortcut: 'ttd',
        name: 'Trà Thanh Đào (Miếng Đào & Thạch Đào)',
        category: 'Trà Trái Cây & Trà Sen',
        badge: '',
        colorAccent: '#F97316',
        iconType: 'tea',
        isOutOfStock: false,
        prices: { S: 45000, M: 55000, L: 65000 },
        soldCountToday: 79,
        baseSugarRawId: 'RAW-SUGAR',
        baseSugarQty: 22,
        bomBaseM: [
          { rawId: 'RAW-TEA-BLACK', qty: 8, unit: 'g', note: 'Cốt trà thanh mát' },
          { rawId: 'RAW-PEACH-SLICE', qty: 50, unit: 'g', note: 'Đào miếng ngâm' },
          { rawId: 'RAW-SUGAR', qty: 22, unit: 'g', isSugarAdjustable: true, note: 'Nước đường' }
        ]
      },
      {
        id: 'MN-12',
        sku: 'TTV',
        shortcut: 'ttv',
        name: 'Trà Thạch Vải Hoa Hồng',
        category: 'Trà Trái Cây & Trà Sen',
        badge: 'Yêu thích',
        colorAccent: '#E11D48',
        iconType: 'tea',
        isOutOfStock: false,
        prices: { S: 45000, M: 55000, L: 65000 },
        soldCountToday: 88,
        baseSugarRawId: 'RAW-SUGAR',
        baseSugarQty: 22,
        bomBaseM: [
          { rawId: 'RAW-TEA-BLACK', qty: 8, unit: 'g', note: 'Cốt hồng trà ủ lạnh' },
          { rawId: 'RAW-LYCHEE', qty: 55, unit: 'g', note: 'Trái vải ngâm Bắc Giang + Thạch vải' },
          { rawId: 'RAW-SUGAR', qty: 22, unit: 'g', isSugarAdjustable: true, note: 'Nước đường' }
        ]
      },
      {
        id: 'MN-13',
        sku: 'TXDM',
        shortcut: 'txdm',
        name: 'Trà Xanh Đậu Đỏ / Matcha Latte Đá',
        category: 'Trà Trái Cây & Trà Sen',
        badge: 'Matcha Uji',
        colorAccent: '#15803D',
        iconType: 'tea',
        isOutOfStock: false,
        prices: { S: 45000, M: 55000, L: 65000 },
        soldCountToday: 62,
        baseSugarRawId: 'RAW-SUGAR',
        baseSugarQty: 20,
        bomBaseM: [
          { rawId: 'RAW-MATCHA', qty: 6, unit: 'g', note: 'Bột Matcha Uji Nhật Bản' },
          { rawId: 'RAW-FRESH-MILK', qty: 140, unit: 'ml', note: 'Sữa tươi thanh trùng' },
          { rawId: 'RAW-SUGAR', qty: 20, unit: 'g', isSugarAdjustable: true, note: 'Nước đường' }
        ]
      },
      {
        id: 'MN-14',
        sku: 'TSOL',
        shortcut: 'tsol',
        name: 'Trà Sữa Ô Long Nướng Trân Châu Trắng',
        category: 'Trà Trái Cây & Trà Sen',
        badge: 'Hot Trend',
        colorAccent: '#B45309',
        iconType: 'tea',
        isOutOfStock: false,
        prices: { S: 45000, M: 55000, L: 65000 },
        soldCountToday: 96,
        baseSugarRawId: 'RAW-SUGAR',
        baseSugarQty: 25,
        bomBaseM: [
          { rawId: 'RAW-TEA-OOLONG', qty: 10, unit: 'g', note: 'Cốt Ô Long nướng đậm vị' },
          { rawId: 'RAW-CREAM-BASE', qty: 35, unit: 'ml', note: 'Kem béo thực vật' },
          { rawId: 'RAW-CONDENSED-MILK', qty: 20, unit: 'ml', note: 'Sữa đặc' },
          { rawId: 'RAW-WHITE-PEARL', qty: 50, unit: 'g', note: 'Trân châu trắng 3Q giòn' },
          { rawId: 'RAW-SUGAR', qty: 20, unit: 'g', isSugarAdjustable: true, note: 'Nước đường' }
        ]
      },

      // --- NHÓM 3: ĐÁ XAY FREEZE & KEM TUYẾT (FREEZE / ICE BLENDED) ---
      {
        id: 'MN-15',
        sku: 'FTX',
        shortcut: 'ftx',
        name: 'Freeze Trà Xanh (Thạch Trà Xanh & Kem Whipping)',
        category: 'Đá Xay Freeze',
        badge: 'Top 1 Freeze',
        colorAccent: '#16A34A',
        iconType: 'freeze',
        isOutOfStock: false,
        prices: { S: 55000, M: 65000, L: 69000 },
        soldCountToday: 108,
        baseSugarRawId: 'RAW-SUGAR',
        baseSugarQty: 25,
        bomBaseM: [
          { rawId: 'RAW-MATCHA', qty: 8, unit: 'g', note: 'Bột Matcha Uji xay đá tuyết' },
          { rawId: 'RAW-CREAM-BASE', qty: 65, unit: 'ml', note: 'Kem Whipping Rich\'s & Bột Frappe' },
          { rawId: 'RAW-CONDENSED-MILK', qty: 30, unit: 'ml', note: 'Sữa đặc tạo độ sánh' },
          { rawId: 'RAW-JELLY-CF', qty: 50, unit: 'g', note: 'Thạch trà xanh dẻo giòn' },
          { rawId: 'RAW-SUGAR', qty: 20, unit: 'g', isSugarAdjustable: true, note: 'Nước đường' }
        ]
      },
      {
        id: 'MN-16',
        sku: 'FCFP',
        shortcut: 'fcfp',
        name: 'Caramel Phin Freeze (Đá Xay Cà Phê Thạch)',
        category: 'Đá Xay Freeze',
        badge: 'Best Seller',
        colorAccent: '#9A3412',
        iconType: 'freeze',
        isOutOfStock: false,
        prices: { S: 55000, M: 65000, L: 69000 },
        soldCountToday: 91,
        baseSugarRawId: 'RAW-SUGAR',
        baseSugarQty: 20,
        bomBaseM: [
          { rawId: 'RAW-CF-ROBUSTA', qty: 22, unit: 'g', note: 'Cốt cà phê Phin đậm đặc' },
          { rawId: 'RAW-CREAM-BASE', qty: 65, unit: 'ml', note: 'Kem Whipping & Bột Frappe' },
          { rawId: 'RAW-SYRUP-ALMOND', qty: 20, unit: 'ml', isSugarAdjustable: true, note: 'Sốt Caramel Monin' },
          { rawId: 'RAW-JELLY-CF', qty: 50, unit: 'g', note: 'Thạch cà phê giòn' }
        ]
      },
      {
        id: 'MN-17',
        sku: 'FCCK',
        shortcut: 'fcck',
        name: 'Cookies & Cream Freeze (Bánh Oreo Đá Xay)',
        category: 'Đá Xay Freeze',
        badge: '',
        colorAccent: '#475569',
        iconType: 'freeze',
        isOutOfStock: false,
        prices: { S: 55000, M: 65000, L: 69000 },
        soldCountToday: 57,
        baseSugarRawId: 'RAW-SUGAR',
        baseSugarQty: 20,
        bomBaseM: [
          { rawId: 'RAW-CREAM-BASE', qty: 75, unit: 'ml', note: 'Kem béo & bánh Cookies xay' },
          { rawId: 'RAW-FRESH-MILK', qty: 90, unit: 'ml', note: 'Sữa tươi thanh trùng' },
          { rawId: 'RAW-CONDENSED-MILK', qty: 25, unit: 'ml', note: 'Sữa đặc' },
          { rawId: 'RAW-SUGAR', qty: 18, unit: 'g', isSugarAdjustable: true, note: 'Nước đường' }
        ]
      },
      {
        id: 'MN-18',
        sku: 'FSCL',
        shortcut: 'fscl',
        name: 'Freeze Sô-Cô-La Đậm Đặc',
        category: 'Đá Xay Freeze',
        badge: '',
        colorAccent: '#713F12',
        iconType: 'freeze',
        isOutOfStock: false,
        prices: { S: 55000, M: 65000, L: 69000 },
        soldCountToday: 44,
        baseSugarRawId: 'RAW-SUGAR',
        baseSugarQty: 20,
        bomBaseM: [
          { rawId: 'RAW-CREAM-BASE', qty: 70, unit: 'ml', note: 'Sốt Cacao & Kem Whipping' },
          { rawId: 'RAW-FRESH-MILK', qty: 80, unit: 'ml', note: 'Sữa tươi thanh trùng' },
          { rawId: 'RAW-JELLY-CF', qty: 45, unit: 'g', note: 'Thạch sô-cô-la' },
          { rawId: 'RAW-SUGAR', qty: 20, unit: 'g', isSugarAdjustable: true, note: 'Nước đường' }
        ]
      },

      // --- NHÓM 4: BÁNH MÌ QUE & BÁNH NGỌT (BAKERY & PASTRY) ---
      {
        id: 'MN-19',
        sku: 'BMQ',
        shortcut: 'bmq',
        name: 'Bánh Mì Que Pate Cột Đèn Hải Phòng',
        category: 'Bánh Mì & Bánh Ngọt',
        badge: 'Combo Sáng',
        colorAccent: '#D97706',
        iconType: 'bakery',
        isOutOfStock: false,
        prices: { S: 19000, M: 19000, L: 19000 },
        soldCountToday: 124,
        baseSugarRawId: null,
        baseSugarQty: 0,
        bomBaseM: [
          { rawId: 'RAW-BAKERY-BASE', qty: 0.7, unit: 'pcs', note: '1 ổ Bánh mì que Pate bơ cay' }
        ]
      },
      {
        id: 'MN-20',
        sku: 'BMGA',
        shortcut: 'bmga',
        name: 'Bánh Mì Việt Nam Thịt Nướng / Gà Xé Phô Mai',
        category: 'Bánh Mì & Bánh Ngọt',
        badge: 'Bữa Sáng',
        colorAccent: '#B45309',
        iconType: 'bakery',
        isOutOfStock: false,
        prices: { S: 29000, M: 29000, L: 29000 },
        soldCountToday: 76,
        baseSugarRawId: null,
        baseSugarQty: 0,
        bomBaseM: [
          { rawId: 'RAW-BAKERY-BASE', qty: 1.0, unit: 'pcs', note: '1 ổ Bánh mì đặc ruột + sốt thịt' }
        ]
      },
      {
        id: 'MN-21',
        sku: 'CRS',
        shortcut: 'crs',
        name: 'Bánh Croissant Bơ Tỏi Phô Mai Tan Chảy',
        category: 'Bánh Mì & Bánh Ngọt',
        badge: 'Best Bakery',
        colorAccent: '#CA8A04',
        iconType: 'bakery',
        isOutOfStock: false,
        prices: { S: 35000, M: 35000, L: 35000 },
        soldCountToday: 64,
        baseSugarRawId: null,
        baseSugarQty: 0,
        bomBaseM: [
          { rawId: 'RAW-BAKERY-BASE', qty: 1.2, unit: 'pcs', note: 'Cốt bánh Croissant ngàn lớp + Sốt phô mai' }
        ]
      },
      {
        id: 'MN-22',
        sku: 'BPM',
        shortcut: 'bpm',
        name: 'Bánh Phô Mai Chanh Dây / Mousse Cacao',
        category: 'Bánh Mì & Bánh Ngọt',
        badge: 'Signature Cake',
        colorAccent: '#EAB308',
        iconType: 'bakery',
        isOutOfStock: false,
        prices: { S: 35000, M: 35000, L: 35000 },
        soldCountToday: 83,
        baseSugarRawId: null,
        baseSugarQty: 0,
        bomBaseM: [
          { rawId: 'RAW-BAKERY-BASE', qty: 1.2, unit: 'pcs', note: '1 miếng Bánh Mousse/Cheesecake lạnh' }
        ]
      }
    ];

    // 1.5. Floor Plan Tables (12 Tables across 3 Zones: Tầng 1 Trong Nhà, Sân Vườn Ngoài Trời, Tầng 2 Coworking)
    const tables = [
      {
        id: 'TB-01', name: 'Bàn 01', zone: 'Tầng 1 - Quầy Bar', seats: 2, status: 'OCCUPIED', guestCount: 2, activeOrderId: 'ORD-2411-089', occupiedSince: '16:18', currentTotal: 119000,
        activeItems: [
          { uid: 'TB1-1', itemId: 'MN-01', sku: 'PSD', name: 'Phin Sữa Đá Highlands', size: 'M', unitPrice: 39000, qty: 1, sugar: '100', ice: 'NORMAL', toppings: [{ id: 'TOP-THACHCAFE', name: 'Thạch Cà Phê', price: 8000 }], note: 'Khuấy đều sữa' },
          { uid: 'TB1-2', itemId: 'MN-08', sku: 'TSV', name: 'Trà Sen Vàng (Hạt Sen & Kem Macchiato)', size: 'M', unitPrice: 55000, qty: 1, sugar: '70', ice: 'LESS', toppings: [{ id: 'TOP-CUNANG', name: 'Củ Năng Giòn', price: 10000 }], note: 'Ít ngọt' },
          { uid: 'TB1-3', itemId: 'MN-19', sku: 'BMQ', name: 'Bánh Mì Que Pate Cột Đèn Hải Phòng', size: 'M', unitPrice: 19000, qty: 1, sugar: '100', ice: 'NORMAL', toppings: [], note: 'Nướng giòn' }
        ]
      },
      { id: 'TB-02', name: 'Bàn 02', zone: 'Tầng 1 - Quầy Bar', seats: 4, status: 'AVAILABLE', guestCount: 0, activeOrderId: null, occupiedSince: null, currentTotal: 0, activeItems: [] },
      {
        id: 'TB-03', name: 'Bàn 03', zone: 'Tầng 1 - Quầy Bar', seats: 4, status: 'OCCUPIED', guestCount: 3, activeOrderId: 'ORD-2411-090', occupiedSince: '16:22', currentTotal: 173000,
        activeItems: [
          { uid: 'TB3-1', itemId: 'MN-10', sku: 'TDCS', name: 'Trà Đào Cam Sả (The Coffee House Signature)', size: 'L', unitPrice: 65000, qty: 2, sugar: '50', ice: 'NORMAL', toppings: [], note: '' },
          { uid: 'TB3-2', itemId: 'MN-15', sku: 'FTX', name: 'Freeze Trà Xanh (Thạch Trà Xanh & Kem Whipping)', size: 'S', unitPrice: 55000, qty: 1, sugar: '70', ice: 'NORMAL', toppings: [], note: '' }
        ]
      },
      { id: 'TB-04', name: 'Bàn 04', zone: 'Tầng 1 - Quầy Bar', seats: 2, status: 'AVAILABLE', guestCount: 0, activeOrderId: null, occupiedSince: null, currentTotal: 0, activeItems: [] },
      {
        id: 'TB-05', name: 'Bàn 05 (Sân Vườn)', zone: 'Sân Vườn Ngoài Trời', seats: 4, status: 'OCCUPIED', guestCount: 4, activeOrderId: 'ORD-2411-091', occupiedSince: '16:05', currentTotal: 234000,
        activeItems: [
          { uid: 'TB5-1', itemId: 'MN-03', sku: 'BXD', name: 'Bạc Xỉu Đá Sài Gòn', size: 'M', unitPrice: 39000, qty: 2, sugar: '70', ice: 'NORMAL', toppings: [], note: '' },
          { uid: 'TB5-2', itemId: 'MN-04', sku: 'PDHN', name: 'Phindi Hạnh Nhân', size: 'L', unitPrice: 55000, qty: 2, sugar: '50', ice: 'LESS', toppings: [{ id: 'TOP-THACHCAFE', name: 'Thạch Cà Phê', price: 8000 }], note: '' },
          { uid: 'TB5-3', itemId: 'MN-21', sku: 'CRS', name: 'Bánh Croissant Bơ Tỏi Phô Mai Tan Chảy', size: 'M', unitPrice: 35000, qty: 1, sugar: '100', ice: 'NORMAL', toppings: [], note: 'Hâm lò 45 giây' }
        ]
      },
      { id: 'TB-06', name: 'Bàn 06 (Sân Vườn)', zone: 'Sân Vườn Ngoài Trời', seats: 6, status: 'AVAILABLE', guestCount: 0, activeOrderId: null, occupiedSince: null, currentTotal: 0, activeItems: [] },
      { id: 'TB-07', name: 'Bàn 07 (Sân Vườn)', zone: 'Sân Vườn Ngoài Trời', seats: 4, status: 'CLEANING', guestCount: 0, activeOrderId: null, occupiedSince: null, currentTotal: 0, activeItems: [] },
      { id: 'TB-08', name: 'Bàn 08 (Sân Vườn)', zone: 'Sân Vườn Ngoài Trời', seats: 2, status: 'AVAILABLE', guestCount: 0, activeOrderId: null, occupiedSince: null, currentTotal: 0, activeItems: [] },
      {
        id: 'TB-09', name: 'Bàn 09 (Tầng 2)', zone: 'Tầng 2 - Lounge & Study', seats: 6, status: 'OCCUPIED', guestCount: 5, activeOrderId: 'ORD-2411-092', occupiedSince: '15:45', currentTotal: 285000,
        activeItems: [
          { uid: 'TB9-1', itemId: 'MN-16', sku: 'FCFP', name: 'Caramel Phin Freeze (Đá Xay Cà Phê Thạch)', size: 'L', unitPrice: 69000, qty: 2, sugar: '100', ice: 'NORMAL', toppings: [{ id: 'TOP-MACCHIATO', name: 'Kem Phô Mai Macchiato', price: 12000 }], note: 'Khách VIP Diamond' },
          { uid: 'TB9-2', itemId: 'MN-12', sku: 'TTV', name: 'Trà Thạch Vải Hoa Hồng', size: 'M', unitPrice: 55000, qty: 2, sugar: '30', ice: 'LESS', toppings: [{ id: 'TOP-THACHVAI', name: 'Trái Vải Ngâm', price: 10000 }], note: '30% đường' }
        ]
      },
      { id: 'TB-10', name: 'Bàn 10 (Tầng 2)', zone: 'Tầng 2 - Lounge & Study', seats: 4, status: 'AVAILABLE', guestCount: 0, activeOrderId: null, occupiedSince: null, currentTotal: 0, activeItems: [] },
      { id: 'TB-11', name: 'Bàn 11 (Tầng 2)', zone: 'Tầng 2 - Lounge & Study', seats: 2, status: 'AVAILABLE', guestCount: 0, activeOrderId: null, occupiedSince: null, currentTotal: 0, activeItems: [] },
      { id: 'TB-12', name: 'Bàn 12 (VIP Họp Nhóm)', zone: 'Tầng 2 - Lounge & Study', seats: 8, status: 'RESERVED', guestCount: 6, activeOrderId: null, occupiedSince: '17:30', currentTotal: 0, activeItems: [] }
    ];

    // 1.6. Active KDS Tickets (Kitchen / Barista Display System)
    const kdsTickets = [
      {
        id: 'KDS-101',
        orderId: 'ORD-2411-089',
        orderNumber: '#089',
        tableName: 'Bàn 01 (Tại quán)',
        channel: 'DINE_IN',
        createdAt: Date.now() - 185 * 1000, // 3m 05s ago (Warning SLA)
        status: 'PREPARING',
        cashierName: 'Minh Anh',
        items: [
          { itemId: 'MN-01', name: 'Phin Sữa Đá Highlands', size: 'M', qty: 1, sugar: '100', ice: 'NORMAL', toppings: ['Thạch Cà Phê'], note: 'Khuấy đều sữa' },
          { itemId: 'MN-08', name: 'Trà Sen Vàng (Hạt Sen & Kem Macchiato)', size: 'L', qty: 1, sugar: '70', ice: 'LESS', toppings: ['Củ Năng Giòn'], note: 'Ít ngọt, nhiều kem' },
          { itemId: 'MN-19', name: 'Bánh Mì Que Pate Cột Đèn Hải Phòng', size: 'M', qty: 1, sugar: '100', ice: 'NORMAL', toppings: [], note: 'Nướng giòn nóng' }
        ]
      },
      {
        id: 'KDS-102',
        orderId: 'ORD-2411-090',
        orderNumber: '#090',
        tableName: 'GrabFood #GF-882',
        channel: 'GRABFOOD',
        createdAt: Date.now() - 340 * 1000, // 5m 40s ago (Urgent Red SLA > 5m)
        status: 'PREPARING',
        cashierName: 'Auto API Sync',
        items: [
          { itemId: 'MN-10', name: 'Trà Đào Cam Sả (The Coffee House Signature)', size: 'L', qty: 2, sugar: '50', ice: 'SEPARATE', toppings: ['Trân Châu Trắng'], note: 'Đá để riêng 2 bịch' },
          { itemId: 'MN-15', name: 'Freeze Trà Xanh (Thạch Trà Xanh & Kem Whipping)', size: 'M', qty: 1, sugar: '70', ice: 'NORMAL', toppings: [], note: 'Đóng nắp cầu kỹ cho tài xế' }
        ]
      },
      {
        id: 'KDS-103',
        orderId: 'ORD-2411-091',
        orderNumber: '#091',
        tableName: 'Bàn 05 (Sân Vườn)',
        channel: 'DINE_IN',
        createdAt: Date.now() - 65 * 1000, // 1m 05s ago (Green SLA)
        status: 'PREPARING',
        cashierName: 'Minh Anh',
        items: [
          { itemId: 'MN-03', name: 'Bạc Xỉu Đá Sài Gòn', size: 'M', qty: 2, sugar: '70', ice: 'NORMAL', toppings: [], note: '' },
          { itemId: 'MN-04', name: 'Phindi Hạnh Nhân', size: 'L', qty: 1, sugar: '50', ice: 'LESS', toppings: ['Thạch Cà Phê'], note: '' },
          { itemId: 'MN-21', name: 'Bánh Croissant Bơ Tỏi Phô Mai Tan Chảy', size: 'M', qty: 1, sugar: '100', ice: 'NORMAL', toppings: [], note: 'Hâm lò 45 giây' }
        ]
      },
      {
        id: 'KDS-104',
        orderId: 'ORD-2411-092',
        orderNumber: '#092',
        tableName: 'QR Order - Bàn 09 (Tầng 2)',
        channel: 'DINE_IN',
        createdAt: Date.now() - 25 * 1000, // 25s ago (Green SLA)
        status: 'NEW',
        cashierName: 'Khách QR Order',
        items: [
          { itemId: 'MN-16', name: 'Caramel Phin Freeze (Đá Xay Cà Phê Thạch)', size: 'L', qty: 2, sugar: '100', ice: 'NORMAL', toppings: ['Kem Phô Mai Macchiato'], note: 'Khách VIP Diamond' },
          { itemId: 'MN-12', name: 'Trà Thạch Vải Hoa Hồng', size: 'M', qty: 1, sugar: '30', ice: 'LESS', toppings: ['Trái Vải Ngâm'], note: '30% đường cho khách ăn kiêng' }
        ]
      }
    ];

    // 1.7. Loyalty Members & Vouchers
    const loyaltyMembers = [
      { id: 'CUS-01', phone: '0901234567', name: 'Nguyễn Minh Quân', tier: 'DIAMOND', points: 2450, discountPct: 10, totalSpent: 28500000, companyName: 'Công Ty TNHH Công Nghệ Antigravity Việt Nam', taxCode: '0316889922', companyAddress: 'Tòa nhà Viettel, 285 Cách Mạng Tháng Tám, Quận 10, TP.HCM', email: 'quan.nguyen@antigravity.vn' },
      { id: 'CUS-02', phone: '0912345678', name: 'Trần Thu Hà', tier: 'GOLD', points: 1180, discountPct: 5, totalSpent: 12400000, companyName: 'CTCP Đầu Tư Thương Mại F&B Sài Gòn', taxCode: '0315221144', companyAddress: '122 Lê Lợi, Phường Bến Thành, Quận 1, TP.HCM', email: 'ha.tran@fnbsaigon.vn' },
      { id: 'CUS-03', phone: '0987654321', name: 'Lê Hoàng Nam', tier: 'SILVER', points: 420, discountPct: 0, totalSpent: 4200000, companyName: '', taxCode: '', companyAddress: '', email: 'nam.le@gmail.com' },
      { id: 'CUS-04', phone: '0933888999', name: 'Phạm Ngọc Lan', tier: 'DIAMOND', points: 3890, discountPct: 10, totalSpent: 41200000, companyName: 'Tập Đoàn Bán Lẻ & Chuỗi Cung Ứng Đông Nam Á', taxCode: '0108993311', companyAddress: '72 Lê Thánh Tôn, Quận 1, TP.HCM', email: 'lan.pham@searetail.com' }
    ];

    const vouchers = [
      { code: 'HIGHLANDS20', title: 'Giảm 20.000đ cho đơn từ 80.000đ', type: 'FIXED', value: 20000, minOrder: 80000 },
      { code: 'TCH15', title: 'Giảm 15% toàn bộ Menu Trà & Freeze', type: 'PERCENT', value: 15, minOrder: 50000 },
      { code: 'COMBOSANG', title: 'Ưu đãi 10.000đ Combo Cà Phê + Bánh Mì', type: 'FIXED', value: 10000, minOrder: 45000 },
      { code: 'VIPDIAMOND', title: 'Đổi 500 điểm - Tặng 50.000đ', type: 'FIXED', value: 50000, minOrder: 100000 }
    ];

    // 1.8. Staff, Shifts, Attendance & Payroll Engine (Monthly Data for Store P&L)
    const staffPayroll = [
      {
        id: 'EMP-01',
        code: 'NV-001',
        name: 'Trần Quốc Bảo',
        role: 'Cửa hàng trưởng (Store Manager)',
        type: 'FULL_TIME',
        shiftName: 'Ca Hành chính & Giám sát (08:00 - 17:00)',
        baseSalary: 14500000,
        standardMonthlyHours: 208,
        hourlyRate: 0,
        hoursWorked: 208,
        overtimeHours: 14,
        otMultiplier: 1.5,
        otPay: 1463931, // Math.round(14 * Math.round(14500000 / 208) * 1.5)
        allowance: 1500000, // Phụ cấp trách nhiệm & ăn ca
        kpiBonus: 2800000,  // Thưởng đạt KPI Doanh thu & Kiểm soát Hao hụt < 1.5%
        employerInsurancePct: 21.5, // BHXH 17.5% + BHYT 3% + BHTN 1%
        employeeInsurancePct: 10.5, // Người lao động đóng 10.5%
        status: 'Đang trực tại quầy'
      },
      {
        id: 'EMP-02',
        code: 'NV-002',
        name: 'Nguyễn Thị Minh Anh',
        role: 'Thu ngân chính (Senior Cashier)',
        type: 'FULL_TIME',
        shiftName: 'Ca Sáng (06:30 - 14:30)',
        baseSalary: 8500000,
        standardMonthlyHours: 208,
        hourlyRate: 0,
        hoursWorked: 208,
        overtimeHours: 18,
        otMultiplier: 1.5,
        otPay: 1103355, // Math.round(18 * Math.round(8500000 / 208) * 1.5)
        allowance: 900000,
        kpiBonus: 1200000, // Thưởng Upsell Size L & Topping
        employerInsurancePct: 21.5,
        employeeInsurancePct: 10.5,
        status: 'Đang mở ca POS #S-2411'
      },
      {
        id: 'EMP-03',
        code: 'NV-003',
        name: 'Lê Gia Huy',
        role: 'Tổ trưởng Pha chế (Head Barista)',
        type: 'FULL_TIME',
        shiftName: 'Ca Sáng - Trưa (07:00 - 15:00)',
        baseSalary: 9500000,
        standardMonthlyHours: 208,
        hourlyRate: 0,
        hoursWorked: 208,
        overtimeHours: 20,
        otMultiplier: 1.5,
        otPay: 1370190, // Math.round(20 * Math.round(9500000 / 208) * 1.5)
        allowance: 1000000,
        kpiBonus: 1500000, // Thưởng SLA tốc độ pha chế < 150s
        employerInsurancePct: 21.5,
        employeeInsurancePct: 10.5,
        status: 'Đang đứng quầy KDS Bar'
      },
      {
        id: 'EMP-04',
        code: 'NV-004',
        name: 'Phạm Khánh Linh',
        role: 'Thu ngân & Phục vụ Ca Chiều',
        type: 'PART_TIME',
        shiftName: 'Ca Chiều - Tối (14:30 - 22:30)',
        baseSalary: 0,
        standardMonthlyHours: 208,
        hourlyRate: 32000,
        hoursWorked: 185,
        overtimeHours: 12, // Ca lễ nhân 200%
        otMultiplier: 2.0,
        otPay: 768000,
        allowance: 450000,
        kpiBonus: 650000,
        employerInsurancePct: 0,
        employeeInsurancePct: 0,
        status: 'Đã chấm công FaceID (14:25)'
      },
      {
        id: 'EMP-05',
        code: 'NV-005',
        name: 'Đặng Tuấn Kiệt',
        role: 'Barista Pha chế Ca Tối',
        type: 'PART_TIME',
        shiftName: 'Ca Chiều - Tối (14:30 - 22:30)',
        baseSalary: 0,
        standardMonthlyHours: 208,
        hourlyRate: 35000,
        hoursWorked: 192,
        overtimeHours: 16,
        otMultiplier: 1.5,
        otPay: 840000,
        allowance: 450000,
        kpiBonus: 800000,
        employerInsurancePct: 0,
        employeeInsurancePct: 0,
        status: 'Đang đứng máy Espresso & Freeze'
      },
      {
        id: 'EMP-06',
        code: 'NV-006',
        name: 'Võ Hoàng Yến',
        role: 'Phục vụ & Tiếp thực (Runner)',
        type: 'PART_TIME',
        shiftName: 'Ca Gãy Cao Điểm (11:00 - 15:00 & 18:00 - 22:00)',
        baseSalary: 0,
        standardMonthlyHours: 208,
        hourlyRate: 29000,
        hoursWorked: 176,
        overtimeHours: 8,
        otMultiplier: 1.5,
        otPay: 348000,
        allowance: 350000,
        kpiBonus: 400000,
        employerInsurancePct: 0,
        employeeInsurancePct: 0,
        status: 'Đang trực Tầng 2'
      },
      {
        id: 'EMP-07',
        code: 'NV-007',
        name: 'Chú Bảy (Nguyễn Văn Bảy)',
        role: 'Bảo vệ & Trông xe khách hàng',
        type: 'FULL_TIME',
        shiftName: 'Ca Ngày (07:00 - 19:00)',
        baseSalary: 7200000,
        standardMonthlyHours: 240,
        hourlyRate: 0,
        hoursWorked: 240,
        overtimeHours: 10,
        otMultiplier: 1.5,
        otPay: 450000, // Math.round(10 * Math.round(7200000 / 240) * 1.5)
        allowance: 600000,
        kpiBonus: 300000,
        employerInsurancePct: 21.5,
        employeeInsurancePct: 10.5,
        status: 'Đang trực cổng'
      }
    ];

    // 1.9. Mandatory Fixed Operating Expenses (OPEX) & Financial Baseline for Monthly P&L
    const fixedOpexItems = [
      { id: 'OPEX-01', code: 'CP-MB01', name: 'Tiền thuê mặt bằng góc 2 mặt tiền & Phí quản lý tòa nhà', category: 'Mặt bằng (Rent)', monthlyAmount: 55000000, vatEligible: true, vatRate: 10, note: 'Phân bổ tự động 1.833.333đ/ngày' },
      { id: 'OPEX-02', code: 'CP-DN01', name: 'Chi phí Điện 3 pha (Máy pha Espresso, Tủ đá, Điều hòa trung tâm) & Nước sạch', category: 'Điện & Nước (Utilities)', monthlyAmount: 16800000, vatEligible: true, vatRate: 8, note: 'Theo đồng hồ điện tử thông minh' },
      { id: 'OPEX-03', code: 'CP-KH01', name: 'Khấu hao Tài sản cố định (Máy pha La Marzocco, Máy xay Mahlkönig, Quầy Bar Inox, POS)', category: 'Khấu hao CAPEX', monthlyAmount: 14500000, vatEligible: false, vatRate: 0, note: 'Khấu hao đường thẳng 48 tháng' },
      { id: 'OPEX-04', code: 'CP-VH01', name: 'Internet Cáp quang Leased Line, Bản quyền Phần mềm Cloud ERP, Hóa đơn điện tử & Rác thải', category: 'Hạ tầng & Vận hành', monthlyAmount: 3800000, vatEligible: true, vatRate: 10, note: 'Bắt buộc hàng tháng' },
      { id: 'OPEX-05', code: 'CP-VT01', name: 'Vật tư tiêu hao vận hành (Giấy in nhiệt bill/tem nhãn, Hóa chất vệ sinh máy pha, Bảo trì định kỳ)', category: 'Bảo trì & Vật tư', monthlyAmount: 4400000, vatEligible: true, vatRate: 8, note: 'Định mức cửa hàng chuẩn' }
    ];

    // Historical Monthly Baseline (Accumulated up to today in current month before live prototype clicks)
    const financialBaseline = {
      monthLabel: 'Tháng 11/2026 (Chi nhánh Flagship Nguyễn Huệ - Quận 1)',
      historicalOrderCount: 6840,
      historicalItemsSoldFactor: 3.95, // Multiplier over today's soldCountToday to simulate full month volume
      historicalGrossRevenue: 468500000,
      historicalDiscountVoucher: 24800000,
      historicalDineInTapShare: 0.44,
      historicalTakeawayShare: 0.24,
      historicalGrabFoodShare: 0.20,
      historicalShopeeFoodShare: 0.12,
      historicalCardQrMdrShare: 0.65,
      averageMdrRatePct: 0.75,
      localMarketingExpense: 6500000
    };

    // 1.10. RBAC Matrix, Branches Sync & Tax Config (System Admin)
    const rbacPermissions = [
      { id: 'PERM_POS_SELL', module: 'POS Bán hàng', name: 'Tạo đơn hàng, chọn món & thanh toán tại quầy', roles: { CASHIER: true, BARISTA: false, MANAGER: true, ADMIN: true }, requirePinIfDenied: false },
      { id: 'PERM_VOID_ITEM', module: 'POS Bán hàng', name: 'Xóa / Hủy món đã gọi trong giỏ hàng hoặc sau khi in bếp', roles: { CASHIER: false, BARISTA: false, MANAGER: true, ADMIN: true }, requirePinIfDenied: true },
      { id: 'PERM_COMP_ORDER', module: 'POS Bán hàng', name: 'Tặng món miễn phí (100% Comp) / Chiết khấu tay > 10%', roles: { CASHIER: false, BARISTA: false, MANAGER: true, ADMIN: true }, requirePinIfDenied: true },
      { id: 'PERM_OPEN_DRAWER', module: 'POS Bán hàng', name: 'Mở két đựng tiền mặt khi không có giao dịch (No-Sale Drawer Open)', roles: { CASHIER: false, BARISTA: false, MANAGER: true, ADMIN: true }, requirePinIfDenied: true },
      { id: 'PERM_KDS_BUMP', module: 'KDS & Pha chế', name: 'Nhận món trên KDS, in tem dán ly & báo hoàn thành / Báo hết món (86)', roles: { CASHIER: true, BARISTA: true, MANAGER: true, ADMIN: true }, requirePinIfDenied: false },
      { id: 'PERM_EDIT_MARKET_PRICE', module: 'Kho & Giá thị trường', name: 'Cập nhật Giá thị trường nguyên vật liệu & Định lượng BOM', roles: { CASHIER: false, BARISTA: false, MANAGER: true, ADMIN: true }, requirePinIfDenied: true },
      { id: 'PERM_VIEW_PNL', module: 'Tài chính & Nhân sự', name: 'Xem Báo cáo Lãi/Lỗ (P&L), Bảng lương & Chi phí giá vốn COGS', roles: { CASHIER: false, BARISTA: false, MANAGER: true, ADMIN: true }, requirePinIfDenied: true },
      { id: 'PERM_SYS_CONFIG', module: 'Quản trị Hệ thống', name: 'Chỉnh sửa Ma trận RBAC, Cấu hình Thuế & Đồng bộ Cloud-Edge', roles: { CASHIER: false, BARISTA: false, MANAGER: false, ADMIN: true }, requirePinIfDenied: true }
    ];

    const branches = [
      { id: 'BR-Q1-01', code: 'HLC-NGUYENHUE', name: 'Highlands / TCH Flagship Nguyễn Huệ (Quận 1)', localDbType: 'SQLite WAL + SQL Server LocalDB', status: 'ONLINE', latencyMs: 14, pendingOutbox: 0, lastSync: 'Vừa xong (Realtime SignalR)', dailyRevenue: 24850000, activeTerminals: 4 },
      { id: 'BR-Q3-02', code: 'HLC-PASTEUR', name: 'Chi nhánh Pasteur - Hồ Con Rùa (Quận 3)', localDbType: 'SQLite WAL Edge POS', status: 'ONLINE', latencyMs: 21, pendingOutbox: 0, lastSync: '15 giây trước', dailyRevenue: 19420000, activeTerminals: 3 },
      { id: 'BR-TĐ-03', code: 'HLC-THAODIEN', name: 'Chi nhánh Thảo Điền Pearl (TP. Thủ Đức)', localDbType: 'SQLite WAL Edge POS', status: 'OFFLINE_QUEUED', latencyMs: 0, pendingOutbox: 7, lastSync: 'Mất mạng WAN 4 phút trước (Đang bán Offline)', dailyRevenue: 16890000, activeTerminals: 3 },
      { id: 'BR-HN-04', code: 'HLC-HAMCAMAP', name: 'Chi nhánh Hồ Gươm - Hoàn Kiếm (Hà Nội)', localDbType: 'SQL Server Express Local', status: 'ONLINE', latencyMs: 38, pendingOutbox: 0, lastSync: '5 giây trước', dailyRevenue: 31200000, activeTerminals: 5 }
    ];

    const taxConfig = {
      taxMethod: 'DEDUCTION', // 'DEDUCTION' (Khấu trừ Doanh nghiệp) or 'DIRECT_HKD' (Trực tiếp Hộ kinh doanh 4.5%)
      vatPriceMode: 'INCLUSIVE', // Giá trên Menu đã bao gồm VAT
      defaultBeverageVatPct: 8,  // Nghị định giảm thuế GTGT F&B 8%
      defaultServiceVatPct: 10,
      citRatePct: 20,            // Thuế TNDN 20%
      directHkdVatPct: 3.0,
      directHkdPitPct: 1.5,
      managerOverridePin: '1234',
      eInvoiceProvider: 'MISA meInvoice / Viettel S-Invoice (Khởi tạo từ máy tính tiền)'
    };

    const auditLogs = [
      {
        id: 'AUD-9004',
        timestamp: '2026-11-24 16:12:08',
        actor: 'Trần Quốc Bảo (Store Manager)',
        role: 'MANAGER',
        branch: 'HLC-NGUYENHUE',
        action: 'UPDATE_MARKET_PRICE',
        entity: 'RAW-CF-ROBUSTA (Hạt Cà Phê Robusta Đắk Lắk)',
        summary: 'Đồng bộ giá thị trường từ Sàn Nông Sản Tây Nguyên: 165.000đ/kg -> 184.000đ/kg (+11.5%)',
        beforeJson: JSON.stringify({ id: 'RAW-CF-ROBUSTA', currentMarketPrice: 165000, movingWeightedAvgCost: 165000, priceCreepAlert: false }, null, 2),
        afterJson: JSON.stringify({ id: 'RAW-CF-ROBUSTA', currentMarketPrice: 184000, movingWeightedAvgCost: 165000, priceCreepAlert: true, variancePct: '+11.52%' }, null, 2)
      },
      {
        id: 'AUD-9003',
        timestamp: '2026-11-24 15:48:22',
        actor: 'Nguyễn Thị Minh Anh (Cashier) [Duyệt PIN: 1234]',
        role: 'CASHIER',
        branch: 'HLC-NGUYENHUE',
        action: 'VOID_ORDER_ITEM',
        entity: 'ORD-2411-084 / Freeze Trà Xanh Size L',
        summary: 'Hủy 1 món Freeze Trà Xanh Size L do khách đổi sang Trà Sen Vàng trước khi pha chế',
        beforeJson: JSON.stringify({ orderId: 'ORD-2411-084', item: 'Freeze Trà Xanh (L)', qty: 1, price: 69000, status: 'DRAFT' }, null, 2),
        afterJson: JSON.stringify({ orderId: 'ORD-2411-084', item: 'Freeze Trà Xanh (L)', qty: 0, status: 'VOIDED_BY_MANAGER_PIN', approvedBy: 'EMP-01' }, null, 2)
      },
      {
        id: 'AUD-9002',
        timestamp: '2026-11-24 14:00:05',
        actor: 'System Admin (HQ Cloud)',
        role: 'ADMIN',
        branch: 'ALL_BRANCHES',
        action: 'SYNC_TAX_POLICY',
        entity: 'TAX_CONFIG_2026',
        summary: 'Áp dụng chính sách thuế GTGT F&B 8% (Khấu trừ đầu vào) và kết nối API Hóa đơn điện tử máy tính tiền',
        beforeJson: JSON.stringify({ defaultBeverageVatPct: 10, eInvoiceAutoIssue: false }, null, 2),
        afterJson: JSON.stringify({ defaultBeverageVatPct: 8, eInvoiceAutoIssue: true, provider: 'MISA meInvoice' }, null, 2)
      },
      {
        id: 'AUD-9001',
        timestamp: '2026-11-24 08:05:19',
        actor: 'Lê Gia Huy (Head Barista)',
        role: 'BARISTA',
        branch: 'HLC-NGUYENHUE',
        action: 'RECORD_WASTE_BATCH',
        entity: 'RAW-FRESH-MILK & SFG-OOLONG-BASE',
        summary: 'Phiếu hủy định mức đầu ca: 1.5 Lít sữa tươi mở nắp quá 24h & 400ml cốt trà Ô Long ca tối hôm trước',
        beforeJson: JSON.stringify({ rawId: 'RAW-FRESH-MILK', recordedWaste: 2.0 }, null, 2),
        afterJson: JSON.stringify({ rawId: 'RAW-FRESH-MILK', recordedWaste: 3.5, reason: 'EXPIRED_SHELF_LIFE_SOP' }, null, 2)
      }
    ];

    // 1.11. Recent Orders & Current Shift Z-Report State
    const completedOrders = [
      {
        id: 'ORD-2411-088',
        orderNumber: '#088',
        timestamp: '2026-11-24 16:10',
        channel: 'DINE_IN',
        tableName: 'Bàn 02',
        customerName: 'Nguyễn Minh Quân (Diamond)',
        customerPhone: '0901234567',
        paymentMethod: 'VIETQR',
        subtotal: 159000,
        discount: 15900,
        netBeforeTax: 132500,
        taxAmount: 10600,
        total: 143100,
        accountingCogs: 36450,
        marketCogs: 39120,
        vatOutput: 10600,
        itemsCount: 3,
        isHistoricalSeed: true,
        isSessionOrder: false
      },
      {
        id: 'ORD-2411-087',
        orderNumber: '#087',
        timestamp: '2026-11-24 16:04',
        channel: 'GRABFOOD',
        tableName: 'GrabFood #GF-879',
        customerName: 'Khách GrabFood',
        customerPhone: '',
        paymentMethod: 'EWALLET',
        subtotal: 174000,
        discount: 0,
        netBeforeTax: 161111,
        taxAmount: 12889,
        total: 174000,
        accountingCogs: 44800,
        marketCogs: 48200,
        vatOutput: 12889,
        itemsCount: 3,
        isHistoricalSeed: true,
        isSessionOrder: false
      },
      {
        id: 'ORD-2411-086',
        orderNumber: '#086',
        timestamp: '2026-11-24 15:55',
        channel: 'TAKEAWAY',
        tableName: 'Mang về #TW-41',
        customerName: 'Khách lẻ',
        customerPhone: '',
        paymentMethod: 'CASH',
        subtotal: 94000,
        discount: 0,
        netBeforeTax: 87037,
        taxAmount: 6963,
        total: 94000,
        accountingCogs: 23100,
        marketCogs: 24950,
        vatOutput: 6963,
        itemsCount: 2,
        isHistoricalSeed: true,
        isSessionOrder: false
      }
    ];

    const activeCart = {
      orderId: 'ORD-2411-093',
      orderNumber: '#093',
      channel: 'DINE_IN',
      tableId: 'TB-01',
      tableName: 'Bàn 01',
      customerId: 'CUS-01',
      customerName: 'Nguyễn Minh Quân',
      customerPhone: '0901234567',
      customerTier: 'DIAMOND',
      voucherCode: '',
      manualDiscount: 0,
      paymentMethod: 'CASH',
      items: [
        {
          uid: 'CI-101',
          itemId: 'MN-01',
          sku: 'PSD',
          name: 'Phin Sữa Đá Highlands',
          size: 'M',
          unitPrice: 39000,
          qty: 2,
          sugar: '70',
          ice: 'NORMAL',
          toppings: [
            { id: 'TOP-THACHCAFE', name: 'Thạch Cà Phê', price: 8000 }
          ],
          note: 'Đậm cà phê'
        },
        {
          uid: 'CI-102',
          itemId: 'MN-08',
          sku: 'TSV',
          name: 'Trà Sen Vàng (Hạt Sen & Kem Macchiato)',
          size: 'L',
          unitPrice: 65000,
          qty: 1,
          sugar: '50',
          ice: 'LESS',
          toppings: [
            { id: 'TOP-CUNANG', name: 'Củ Năng Giòn', price: 10000 }
          ],
          note: 'Ít đá, kem riêng'
        },
        {
          uid: 'CI-103',
          itemId: 'MN-19',
          sku: 'BMQ',
          name: 'Bánh Mì Que Pate Cột Đèn Hải Phòng',
          size: 'M',
          unitPrice: 19000,
          qty: 2,
          sugar: '100',
          ice: 'NORMAL',
          toppings: [],
          note: 'Nướng giòn nóng'
        }
      ]
    };

    const shiftInfo = {
      shiftCode: 'CA-2411-S1',
      cashierName: 'Nguyễn Thị Minh Anh (NV-002)',
      openedAt: '2026-11-24 06:30',
      openingFloatCash: 2000000,
      cashSalesToday: 8450000,
      vietQrSalesToday: 9620000,
      cardSalesToday: 4180000,
      eWalletSalesToday: 2600000,
      cashInDrawerExpected: 10450000,
      refundsOrVoidsCount: 1,
      refundsOrVoidsAmount: 69000
    };

    // Normalize initial seed invariants for historical tracking & AvT accuracy
    rawMaterials.forEach(function (r) {
      const theoEnd = Number((r.openingStock + r.purchasedStock - r.theoreticalUsed - r.recordedWaste).toFixed(6));
      r.unexplainedShrinkageQty = Number(Math.max(0, theoEnd - r.actualPhysicalCount).toFixed(6));
    });
    menuItems.forEach(function (m) {
      if (m.historicalBaseSoldCount === undefined) {
        m.historicalBaseSoldCount = m.soldCountToday || 0;
      }
    });

    return {
      version: SCHEMA_VERSION,
      schemaVersion: SCHEMA_VERSION,
      createdAt: nowISO,
      modifiers,
      rawMaterials,
      semiFinishedBatches,
      menuItems,
      tables,
      kdsTickets,
      loyaltyMembers,
      vouchers,
      staffPayroll,
      fixedOpexItems,
      financialBaseline,
      rbacPermissions,
      branches,
      taxConfig,
      auditLogs,
      completedOrders,
      activeCart,
      shiftInfo,
      heldOrders: [],
      vatInvoicesIssued: [
        {
          invoiceNo: '1C26TAA-0001842',
          orderId: 'ORD-2411-088',
          issuedAt: '2026-11-24 16:11',
          buyerCompany: 'Công Ty TNHH Công Nghệ Antigravity Việt Nam',
          taxCode: '0316889922',
          amountBeforeVat: 132500,
          vatRate: 8,
          vatAmount: 10600,
          totalPayment: 143100,
          status: 'ĐÃ CẤP MÃ CQT'
        }
      ],
      feedbackList: []
    };
  }

  // ============================================================================
  // 2. CORE ENGINE & REACTIVE STORE (window.FnBDB)
  // ============================================================================
  let state = null;
  let cloudMode = false;
  const subscribers = new Set();
  let lastOrderError = '';

  function loadLegacyState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved?.schemaVersion === SCHEMA_VERSION) return saved;
    } catch (error) {
      console.warn('Không đọc được dữ liệu phiên bản trước.', error);
    }
    return createFreshState();
  }

  function createFreshState() {
    const seed = createInitialSeed();
    Object.assign(seed.activeCart, {
      items: [], customerId: null, customerName: 'Khách lẻ', customerPhone: '',
      customerTier: '', tableId: null, tableName: 'Tại quầy'
    });
    Object.assign(seed.shiftInfo, {
      openedAt: localDateTime(), cashSalesToday: 0, vietQrSalesToday: 0,
      cardSalesToday: 0, eWalletSalesToday: 0, cashInDrawerExpected: seed.shiftInfo.openingFloatCash,
      refundsOrVoidsCount: 0, refundsOrVoidsAmount: 0
    });
    return seed;
  }

  async function initialize(onError) {
    state = await global.FnBSQL.init(loadLegacyState, function (updatedState) {
      if (cloudMode) return;
      state = updatedState;
      notifySubscribers('SQL_SYNC', {});
    }, onError);
    return state;
  }

  function saveToStorage(eventTag, payload) {
    if (!cloudMode) global.FnBSQL.save(state, eventTag === 'DEMO_DATA_RESET');
    notifySubscribers(eventTag || 'MUTATION', payload || {});
  }

  function localDateTime(now = new Date()) {
    return now.toLocaleString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
  }

  function stockMicros(value) {
    return Math.round(value * 1000000);
  }

  function bookStockMicros(raw) {
    return stockMicros(raw.openingStock + raw.purchasedStock - raw.theoreticalUsed - raw.recordedWaste + (raw.stocktakeAdjustment || 0));
  }

  function addStockMovement(raw, kind, quantityMicros, unitCost, referenceId, note) {
    state.inventoryMovements ||= [];
    state.inventoryMovements.push({
      id: global.crypto.randomUUID(), rawId: raw.id, kind, quantityMicros, unitCost,
      referenceId, note, createdAt: localDateTime()
    });
  }

  function notifySubscribers(eventTag, payload) {
    subscribers.forEach(function (fn) {
      try {
        fn(state, eventTag, payload);
      } catch (e) {
        console.error('Subscriber error:', e);
      }
    });
  }

  // ============================================================================
  // 3. BOM, RECIPE COSTING, INVENTORY VARIANCE & DYNAMIC COGS CALCULATORS
  // ============================================================================

  function getRawMaterialById(rawId) {
    return state.rawMaterials.find(function (r) { return r.id === rawId; }) || null;
  }

  /**
   * Calculates cost per 1 recipe unit (e.g., 1g or 1ml or 1pcs) of a raw material,
   * accounting for conversionToRecipe and yieldPct (tỷ lệ thu hồi sau sơ chế).
   */
  function getRawUnitCost(raw, useMarketPrice) {
    if (!raw) return 0;
    const basePricePerStockUnit = useMarketPrice ? raw.currentMarketPrice : raw.movingWeightedAvgCost;
    const conv = raw.conversionToRecipe || 1;
    const yieldFactor = (raw.yieldPct || 100) / 100;
    return basePricePerStockUnit / (conv * yieldFactor);
  }

  /**
   * Computes exact BOM breakdown and dual COGS (Accounting vs. Market Replacement)
   * for any Menu Item given Size ('S'|'M'|'L'), Sugar ('100'|'70'|'50'|'30'|'0'),
   * Toppings array, and Channel ('DINE_IN'|'TAKEAWAY'|'GRABFOOD'|'SHOPEEFOOD').
   */
  function calculateItemRecipeCost(menuItemOrId, options) {
    const item = typeof menuItemOrId === 'string'
      ? state.menuItems.find(function (m) { return m.id === menuItemOrId; })
      : menuItemOrId;
    if (!item) return { accountingCost: 0, marketCost: 0, lines: [] };

    const opts = options || {};
    const sizeCode = opts.size || 'M';
    const sugarCode = opts.sugar !== undefined ? String(opts.sugar) : '100';
    const channelCode = opts.channel || 'DINE_IN';
    const toppings = opts.toppings || [];

    const sizeObj = state.modifiers.sizes.find(function (s) { return s.code === sizeCode; }) || state.modifiers.sizes[1];
    const sugarObj = state.modifiers.sugarLevels.find(function (s) { return s.code === sugarCode; }) || state.modifiers.sugarLevels[0];
    const channelObj = state.modifiers.channels.find(function (c) { return c.code === channelCode; }) || state.modifiers.channels[0];

    const isBakery = item.iconType === 'bakery';
    const sizeMult = isBakery ? 1.0 : sizeObj.recipeMultiplier;
    const lines = [];
    let accountingCost = 0;
    let marketCost = 0;

    // 1. Core BOM Ingredients
    (item.bomBaseM || []).forEach(function (bomLine) {
      const raw = getRawMaterialById(bomLine.rawId);
      if (!raw) return;
      let effectiveQty = bomLine.qty * sizeMult;
      if (bomLine.isSugarAdjustable) {
        effectiveQty = effectiveQty * sugarObj.factor;
      }
      effectiveQty = Math.round(effectiveQty * 100) / 100;
      const accUnit = getRawUnitCost(raw, false);
      const mktUnit = getRawUnitCost(raw, true);
      const lineAcc = effectiveQty * accUnit;
      const lineMkt = effectiveQty * mktUnit;
      accountingCost += lineAcc;
      marketCost += lineMkt;
      lines.push({
        rawId: raw.id,
        rawName: raw.name,
        qty: effectiveQty,
        unit: bomLine.unit || raw.recipeUnit,
        yieldPct: raw.yieldPct,
        semiFinishedBatchId: bomLine.semiFinishedBatchId || item.semiFinishedBatchId || null,
        accountingCost: Math.round(lineAcc),
        marketCost: Math.round(lineMkt),
        note: bomLine.note || ''
      });
    });

    // 2. Packaging (Cup by Size + Takeaway Set if applicable) - Integer piece count (1 for takeaway/plastic-cup service, 0 for glass Dine-in or 1 if takeaway cup)
    if (!isBakery) {
      const cupRaw = getRawMaterialById(sizeObj.cupRawId);
      if (cupRaw) {
        const cupQty = channelObj.useTakeawayPackaging ? 1 : 0;
        if (cupQty > 0) {
          const cupAcc = cupQty * getRawUnitCost(cupRaw, false);
          const cupMkt = cupQty * getRawUnitCost(cupRaw, true);
          accountingCost += cupAcc;
          marketCost += cupMkt;
          lines.push({
            rawId: cupRaw.id,
            rawName: cupRaw.name,
            qty: cupQty,
            unit: 'pcs',
            yieldPct: cupRaw.yieldPct,
            accountingCost: Math.round(cupAcc),
            marketCost: Math.round(cupMkt),
            note: 'Ly nhựa nguyên chiếc theo Size ' + sizeCode
          });
        }
      }
    }

    if (channelObj.useTakeawayPackaging) {
      const packRaw = getRawMaterialById('RAW-PACK-SET');
      if (packRaw) {
        const packAcc = getRawUnitCost(packRaw, false);
        const packMkt = getRawUnitCost(packRaw, true);
        accountingCost += packAcc;
        marketCost += packMkt;
        lines.push({
          rawId: packRaw.id,
          rawName: packRaw.name,
          qty: 1,
          unit: 'pcs',
          yieldPct: packRaw.yieldPct,
          accountingCost: Math.round(packAcc),
          marketCost: Math.round(packMkt),
          note: 'Bộ nắp, ống hút, túi mang về'
        });
      }
    }

    // 3. Toppings BOM
    toppings.forEach(function (topItem) {
      const topDef = typeof topItem === 'string'
        ? state.modifiers.toppings.find(function (t) { return t.id === topItem || t.name === topItem; })
        : state.modifiers.toppings.find(function (t) { return t.id === topItem.id || t.name === topItem.name; });
      if (topDef) {
        const topRaw = getRawMaterialById(topDef.rawId);
        if (topRaw) {
          const tAcc = topDef.qtyPerPortion * getRawUnitCost(topRaw, false);
          const tMkt = topDef.qtyPerPortion * getRawUnitCost(topRaw, true);
          accountingCost += tAcc;
          marketCost += tMkt;
          lines.push({
            rawId: topRaw.id,
            rawName: 'Topping: ' + topDef.name,
            qty: topDef.qtyPerPortion,
            unit: topDef.unit,
            yieldPct: topRaw.yieldPct,
            accountingCost: Math.round(tAcc),
            marketCost: Math.round(tMkt),
            note: 'Topping thêm'
          });
        }
      }
    });

    const sellPrice = (item.prices && item.prices[sizeCode]) ? item.prices[sizeCode] : (item.prices ? item.prices.M : 39000);
    const toppingPriceSum = toppings.reduce(function (sum, t) {
      const def = typeof t === 'string'
        ? state.modifiers.toppings.find(function (x) { return x.id === t || x.name === t; })
        : state.modifiers.toppings.find(function (x) { return x.id === t.id || x.name === t.name; });
      return sum + (def ? def.price : (t.price || 0));
    }, 0);
    const totalSellPrice = sellPrice + toppingPriceSum;

    const accRounded = Math.round(accountingCost);
    const mktRounded = Math.round(marketCost);

    return {
      itemId: item.id,
      itemName: item.name,
      size: sizeCode,
      sugar: sugarCode,
      channel: channelCode,
      sellPrice: totalSellPrice,
      accountingCost: accRounded,
      marketCost: mktRounded,
      costDiff: mktRounded - accRounded,
      accountingCogsPct: totalSellPrice > 0 ? Number(((accRounded / totalSellPrice) * 100).toFixed(1)) : 0,
      marketCogsPct: totalSellPrice > 0 ? Number(((mktRounded / totalSellPrice) * 100).toFixed(1)) : 0,
      accountingGrossMarginPct: totalSellPrice > 0 ? Number((((totalSellPrice - accRounded) / totalSellPrice) * 100).toFixed(1)) : 0,
      marketGrossMarginPct: totalSellPrice > 0 ? Number((((totalSellPrice - mktRounded) / totalSellPrice) * 100).toFixed(1)) : 0,
      lines: lines
    };
  }

  /**
   * Returns enriched Menu table with both Accounting COGS & Market Replacement COGS across S/M/L
   */
  function getMenuWithDynamicCosting(sizeCode, channelCode) {
    const sz = sizeCode || 'M';
    const ch = channelCode || 'TAKEAWAY';
    return state.menuItems.map(function (item) {
      const costM = calculateItemRecipeCost(item, { size: sz, sugar: '100', channel: ch, toppings: [] });
      return Object.assign({}, item, {
        activeSize: sz,
        activeSellPrice: costM.sellPrice,
        accountingCost: costM.accountingCost,
        marketCost: costM.marketCost,
        costDiff: costM.costDiff,
        accountingCogsPct: costM.accountingCogsPct,
        marketCogsPct: costM.marketCogsPct,
        accountingGrossMarginPct: costM.accountingGrossMarginPct,
        marketGrossMarginPct: costM.marketGrossMarginPct,
        bomLines: costM.lines
      });
    });
  }

  /**
   * Computes Inventory AvT (Actual vs. Theoretical) & Market Price Creep status for all Raw Materials
   */
  function getInventoryAndMarketAnalysis() {
    let totalInventoryAccountingValue = 0;
    let totalInventoryMarketValue = 0;
    let totalUnexplainedVarianceCostAcc = 0;
    let totalRecordedWasteCostAcc = 0;
    let totalUnexplainedVarianceCostMkt = 0;
    let totalRecordedWasteCostMkt = 0;
    let priceCreepCount = 0;
    let lowStockCount = 0;

    const items = state.rawMaterials.map(function (r) {
      const theoreticalEnding = bookStockMicros(r) / 1000000;
      const unexplainedVarianceQty = Number((r.actualPhysicalCount - theoreticalEnding).toFixed(6)); // Negative means shrinkage/loss
      const shrinkageQty = unexplainedVarianceQty < 0 ? Math.abs(unexplainedVarianceQty) : 0;
      const variancePct = r.theoreticalUsed > 0 ? Number(((shrinkageQty / r.theoreticalUsed) * 100).toFixed(2)) : 0;

      const priceDiff = r.currentMarketPrice - r.movingWeightedAvgCost;
      const priceCreepPct = r.movingWeightedAvgCost > 0
        ? Number(((priceDiff / r.movingWeightedAvgCost) * 100).toFixed(2))
        : 0;
      const isPriceCreepAlert = priceCreepPct >= (r.priceAlertThresholdPct || 5.0);
      if (isPriceCreepAlert) priceCreepCount++;

      const isLowStock = r.actualPhysicalCount <= r.minThreshold;
      if (isLowStock) lowStockCount++;

      const stockValueAcc = Math.round(r.actualPhysicalCount * r.movingWeightedAvgCost);
      const stockValueMkt = Math.round(r.actualPhysicalCount * r.currentMarketPrice);
      const bookedStocktakeLoss = r.stocktakeLoss || 0;
      const shrinkageCostAcc = Math.round((shrinkageQty + bookedStocktakeLoss) * r.movingWeightedAvgCost);
      const recordedWasteCostAcc = Math.round(r.recordedWaste * r.movingWeightedAvgCost);
      const shrinkageCostMkt = Math.round((shrinkageQty + bookedStocktakeLoss) * r.currentMarketPrice);
      const recordedWasteCostMkt = Math.round(r.recordedWaste * r.currentMarketPrice);

      totalInventoryAccountingValue += stockValueAcc;
      totalInventoryMarketValue += stockValueMkt;
      totalUnexplainedVarianceCostAcc += shrinkageCostAcc;
      totalRecordedWasteCostAcc += recordedWasteCostAcc;
      totalUnexplainedVarianceCostMkt += shrinkageCostMkt;
      totalRecordedWasteCostMkt += recordedWasteCostMkt;

      return Object.assign({}, r, {
        theoreticalEnding: theoreticalEnding,
        unexplainedVarianceQty: unexplainedVarianceQty,
        shrinkageQty: shrinkageQty,
        variancePct: variancePct,
        isHighVarianceAlert: variancePct > 2.0,
        priceDiff: priceDiff,
        priceCreepPct: priceCreepPct,
        isPriceCreepAlert: isPriceCreepAlert,
        isLowStock: isLowStock,
        stockValueAcc: stockValueAcc,
        stockValueMkt: stockValueMkt,
        shrinkageCostAcc: shrinkageCostAcc,
        recordedWasteCostAcc: recordedWasteCostAcc,
        shrinkageCostMkt: shrinkageCostMkt,
        recordedWasteCostMkt: recordedWasteCostMkt
      });
    });

    return {
      items: items,
      summary: {
        totalMaterials: items.length,
        priceCreepCount: priceCreepCount,
        lowStockCount: lowStockCount,
        totalInventoryAccountingValue: totalInventoryAccountingValue,
        totalInventoryMarketValue: totalInventoryMarketValue,
        totalRecordedWasteCost: totalRecordedWasteCostAcc,
        totalUnexplainedVarianceCost: totalUnexplainedVarianceCostAcc,
        totalWasteAndVarianceCost: totalRecordedWasteCostAcc + totalUnexplainedVarianceCostAcc,
        totalWasteAndVarianceCostMarket: totalRecordedWasteCostMkt + totalUnexplainedVarianceCostMkt
      }
    };
  }

  /**
   * Computes Complete Staff Payroll Table & Total Monthly Labor Cost
   */
  function getPayrollSummary() {
    let totalBaseAndHourly = 0;
    let totalOtPay = 0;
    let totalAllowance = 0;
    let totalKpiBonus = 0;
    let totalEmployerInsurance = 0;
    let totalEmployeeInsurance = 0;
    let grandTotalNetTakeHome = 0;
    let grandTotalLaborCost = 0;

    const rows = state.staffPayroll.map(function (emp) {
      const baseOrHourly = emp.type === 'FULL_TIME'
        ? emp.baseSalary
        : Math.round(emp.hoursWorked * emp.hourlyRate);
      const grossSalary = baseOrHourly + emp.otPay + emp.allowance + emp.kpiBonus;
      const employerInsurance = emp.type === 'FULL_TIME'
        ? Math.round(emp.baseSalary * (emp.employerInsurancePct / 100))
        : 0;
      const employeeInsurancePct = emp.employeeInsurancePct !== undefined ? emp.employeeInsurancePct : (emp.type === 'FULL_TIME' ? 10.5 : 0);
      const employeeInsuranceDeduction = emp.type === 'FULL_TIME'
        ? Math.round(emp.baseSalary * (employeeInsurancePct / 100))
        : 0;
      const netTakeHomePay = grossSalary - employeeInsuranceDeduction;
      const totalCompanyCost = grossSalary + employerInsurance;

      totalBaseAndHourly += baseOrHourly;
      totalOtPay += emp.otPay;
      totalAllowance += emp.allowance;
      totalKpiBonus += emp.kpiBonus;
      totalEmployerInsurance += employerInsurance;
      totalEmployeeInsurance += employeeInsuranceDeduction;
      grandTotalNetTakeHome += netTakeHomePay;
      grandTotalLaborCost += totalCompanyCost;

      return Object.assign({}, emp, {
        baseOrHourlyEarned: baseOrHourly,
        grossSalary: grossSalary,
        employerInsurance: employerInsurance,
        employeeInsuranceDeduction: employeeInsuranceDeduction,
        netTakeHomePay: netTakeHomePay,
        totalCompanyCost: totalCompanyCost
      });
    });

    return {
      staff: rows,
      totals: {
        totalBaseAndHourly: totalBaseAndHourly,
        totalOtPay: totalOtPay,
        totalAllowance: totalAllowance,
        totalKpiBonus: totalKpiBonus,
        totalEmployerInsurance: totalEmployerInsurance,
        totalEmployeeInsurance: totalEmployeeInsurance,
        grandTotalNetTakeHome: grandTotalNetTakeHome,
        grandTotalLaborCost: grandTotalLaborCost
      }
    };
  }

  /**
   * Computes Complete 11-Line Profit & Loss (P&L) Statement dynamically
   * Fixed all mathematical/accounting issues:
   *  - CRIT-01: Properly separates Output VAT from Net Revenue when vatPriceMode === 'INCLUSIVE'
   *  - CRIT-02/03: Uses explicit isSessionOrder flag (never .slice(3)) and historicalBaseSoldCount (never x3.95 on new POS orders)
   *  - HIGH-03/04: Market-adjusted Waste COGS when costMode==='MARKET'; Channel-exact Grab/Shopee/MDR fees for sessionOrders
   *  - HIGH-05: Direct HKD 4.5% (3% VAT + 1.5% PIT) deducts FULL 4.5% from Net Profit!
   */
  function calculatePnLReport(options) {
    const opts = options || {};
    const costMode = opts.costMode || 'MARKET'; // 'MARKET' (Dynamic Market Replacement Cost) or 'ACCOUNTING' (Moving Weighted Average)

    const fb = state.financialBaseline;
    const invAnalysis = getInventoryAndMarketAnalysis();
    const payroll = getPayrollSummary();
    const taxCfg = state.taxConfig;

    // 1. Baseline Monthly Theoretical BOM COGS using fixed historicalBaseSoldCount (prevents x3.95 inflation on new POS sales)
    let baselineTheoreticalAccCogs = 0;
    let baselineTheoreticalMktCogs = 0;
    let liveTodayGrossRevenue = 0;

    state.menuItems.forEach(function (item) {
      const costInfo = calculateItemRecipeCost(item, { size: 'M', sugar: '100', channel: 'TAKEAWAY', toppings: [] });
      const baseDailyUnits = item.historicalBaseSoldCount ?? 0;
      const monthlyBaselineUnits = Math.round(baseDailyUnits * fb.historicalItemsSoldFactor);
      baselineTheoreticalAccCogs += monthlyBaselineUnits * costInfo.accountingCost;
      baselineTheoreticalMktCogs += monthlyBaselineUnits * costInfo.marketCost;
      liveTodayGrossRevenue += (item.soldCountToday || 0) * costInfo.sellPrice;
    });

    // 2. Session orders created live during prototype usage (explicitly tagged isSessionOrder === true)
    const sessionOrders = (state.completedOrders || []).filter(function (o) { return o.isSessionOrder === true; });

    let sessionGrossBillings = 0;
    let sessionDiscount = 0;
    let sessionAccCogs = 0;
    let sessionMktCogs = 0;
    let sessionNetRevenue = 0;
    let sessionVat = 0;
    let sessionGrabFee = 0;
    let sessionShopeeFee = 0;
    let sessionPaymentFee = 0;

    sessionOrders.forEach(function (o) {
      const oSubtotal = Number(o.subtotal || 0);
      const oDiscount = Number(o.discount || 0);
      sessionAccCogs += Number(o.accountingCogs || 0) - (o.refund?.accountingCogsReversed || 0);
      sessionMktCogs += Number(o.marketCogs || 0) - (o.refund?.marketCogsReversed || 0);
      if (o.channel === 'GRABFOOD') sessionGrabFee += o.channelCommission || 0;
      if (o.channel === 'SHOPEEFOOD') sessionShopeeFee += o.channelCommission || 0;
      sessionPaymentFee += o.paymentMdrFee || 0;
      if (o.refund?.status === 'REFUNDED') return;

      sessionGrossBillings += oSubtotal;
      sessionDiscount += oDiscount;
      sessionNetRevenue += o.netBeforeTax;
      sessionVat += o.vatOutput ?? o.taxAmount ?? 0;
    });

    const totalTheoreticalAccCogs = baselineTheoreticalAccCogs + sessionAccCogs;
    const totalTheoreticalMktCogs = baselineTheoreticalMktCogs + sessionMktCogs;

    // Line 1 & 2: Gross Billings & Discounts
    const grossRevenue = fb.historicalGrossRevenue + sessionGrossBillings;
    const discountsAndVouchers = fb.historicalDiscountVoucher + sessionDiscount;
    const grossBillingsAfterDiscount = Math.max(0, grossRevenue - discountsAndVouchers);

    // Line 3: VAT Output & Accounting Net Revenue (VAS 14 compliant)
    const vatRate = (taxCfg.defaultBeverageVatPct ?? 8) / 100;
    const baselineAfterDiscount = Math.max(0, fb.historicalGrossRevenue - fb.historicalDiscountVoucher);
    let baselineNet = baselineAfterDiscount;
    let baselineVat;
    if (taxCfg.taxMethod === 'DIRECT_HKD') {
      baselineVat = Math.round(baselineAfterDiscount * 0.03);
    } else if (taxCfg.vatPriceMode === 'INCLUSIVE') {
      baselineVat = Math.round(baselineAfterDiscount * vatRate / (1 + vatRate));
      baselineNet -= baselineVat;
    } else {
      baselineVat = Math.round(baselineAfterDiscount * vatRate);
    }
    const netRevenue = baselineNet + sessionNetRevenue;
    const vatOutput = baselineVat + sessionVat;

    // Line 4: Theoretical BOM COGS
    const theoreticalBomCogs = costMode === 'MARKET' ? totalTheoreticalMktCogs : totalTheoreticalAccCogs;

    // Line 5: Inventory Waste & Shrinkage Variance (respects costMode MARKET vs ACCOUNTING)
    const wasteAndVarianceCogs = costMode === 'MARKET'
      ? invAnalysis.summary.totalWasteAndVarianceCostMarket
      : invAnalysis.summary.totalWasteAndVarianceCost;

    // Line 6: Total COGS
    const totalCogs = theoreticalBomCogs + wasteAndVarianceCogs;
    const totalCogsAccounting = totalTheoreticalAccCogs + invAnalysis.summary.totalWasteAndVarianceCost;
    const totalCogsMarket = totalTheoreticalMktCogs + invAnalysis.summary.totalWasteAndVarianceCostMarket;

    // Line 7: Gross Profit
    const grossProfit = netRevenue - totalCogs;

    // Line 8: Labor Cost
    const laborCost = payroll.totals.grandTotalLaborCost;
    const primeCost = totalCogs + laborCost;

    // Line 9: Selling & Delivery Channel Expenses
    const grabCommission = Math.round(baselineNet * fb.historicalGrabFoodShare * 0.22) + sessionGrabFee;
    const shopeeCommission = Math.round(baselineNet * fb.historicalShopeeFoodShare * 0.20) + sessionShopeeFee;
    const paymentMdrFee = Math.round(baselineNet * fb.historicalCardQrMdrShare * fb.averageMdrRatePct / 100) + sessionPaymentFee;
    const localMarketing = fb.localMarketingExpense;
    const totalSellingExpenses = grabCommission + shopeeCommission + paymentMdrFee + localMarketing;

    // Line 10: Mandatory Fixed Operating Expenses
    const totalFixedOpex = state.fixedOpexItems.reduce(function (sum, item) { return sum + item.monthlyAmount; }, 0);

    // EBT (Lợi nhuận trước thuế)
    const ebt = grossProfit - laborCost - totalSellingExpenses - totalFixedOpex;

    // Line 11: Taxes & Net Profit
    const opexVatInput = state.fixedOpexItems.reduce(function (sum, item) {
      if (!item.vatEligible) return sum;
      return sum + Math.round(item.monthlyAmount * ((item.vatRate || 8) / 100));
    }, 0);
    const cogsVatInput = Math.round(totalCogs * 0.065);
    const totalVatInputCredit = opexVatInput + cogsVatInput;

    let netVatPayable = 0;
    let citTax = 0;
    let totalTaxDeductedFromProfit = 0;

    if (taxCfg.taxMethod === 'DIRECT_HKD') {
      // Thuế khoán HKD: 3% GTGT trực tiếp + 1.5% TNCN = 4.5% Doanh thu -> TRỪ ĐỦ 4.5% khỏi lợi nhuận
      netVatPayable = Math.round(netRevenue * 0.03);
      citTax = Math.round(netRevenue * 0.015);
      totalTaxDeductedFromProfit = netVatPayable + citTax;
    } else {
      netVatPayable = Math.max(0, vatOutput - totalVatInputCredit);
      citTax = ebt > 0 ? Math.round(ebt * ((taxCfg.citRatePct || 20) / 100)) : 0;
      totalTaxDeductedFromProfit = citTax;
    }

    const netProfit = ebt - totalTaxDeductedFromProfit;

    const pct = function (val) {
      return netRevenue > 0 ? Number(((val / netRevenue) * 100).toFixed(1)) : 0;
    };

    const taxLineTitle = taxCfg.taxMethod === 'DIRECT_HKD'
      ? '11. Thuế khoán HKD (4.5% = 3% GTGT + 1.5% TNCN) & LỢI NHUẬN RÒNG'
      : '11. Thuế TNDN (' + taxCfg.citRatePct + '%) & LỢI NHUẬN RÒNG (NET PROFIT AFTER TAX)';

    const taxLineNote = taxCfg.taxMethod === 'DIRECT_HKD'
      ? ('EBT: ' + formatVND(ebt) + ' | GTGT 3%: ' + formatVND(netVatPayable) + ' | TNCN 1.5%: ' + formatVND(citTax) + ' (Tổng trừ 4.5%: ' + formatVND(totalTaxDeductedFromProfit) + ')')
      : ('EBT: ' + formatVND(ebt) + ' | Thuế TNDN: ' + formatVND(citTax) + ' | VAT đầu ra (' + formatVND(vatOutput) + ') - VAT đầu vào (' + formatVND(totalVatInputCredit) + ') = Phải nộp: ' + formatVND(netVatPayable));

    return {
      costMode: costMode,
      monthLabel: fb.monthLabel,
      liveTodayGrossRevenue: liveTodayGrossRevenue,
      metrics: {
        grossRevenue: grossRevenue,
        discountsAndVouchers: discountsAndVouchers,
        grossBillingsAfterDiscount: grossBillingsAfterDiscount,
        vatOutputDeductedFromRevenue: taxCfg.taxMethod === 'DIRECT_HKD' ? 0 : (taxCfg.vatPriceMode === 'INCLUSIVE' ? vatOutput : 0),
        netRevenue: netRevenue,
        theoreticalBomCogs: theoreticalBomCogs,
        theoreticalBomCogsAcc: totalTheoreticalAccCogs,
        theoreticalBomCogsMkt: totalTheoreticalMktCogs,
        marketVsAccCogsImpact: totalTheoreticalMktCogs - totalTheoreticalAccCogs,
        wasteAndVarianceCogs: wasteAndVarianceCogs,
        totalCogs: totalCogs,
        totalCogsAccounting: totalCogsAccounting,
        totalCogsMarket: totalCogsMarket,
        grossProfit: grossProfit,
        laborCost: laborCost,
        primeCost: primeCost,
        sellingExpenses: {
          total: totalSellingExpenses,
          grabCommission: grabCommission,
          shopeeCommission: shopeeCommission,
          paymentMdrFee: paymentMdrFee,
          localMarketing: localMarketing
        },
        fixedOpex: {
          total: totalFixedOpex,
          dailyProrated: Math.round(totalFixedOpex / 30),
          items: state.fixedOpexItems
        },
        ebt: ebt,
        taxes: {
          method: taxCfg.taxMethod,
          vatRatePct: taxCfg.defaultBeverageVatPct,
          vatOutput: vatOutput,
          vatInputCredit: totalVatInputCredit,
          netVatPayable: netVatPayable,
          citRatePct: taxCfg.citRatePct,
          citTax: citTax,
          totalTaxDeductedFromProfit: totalTaxDeductedFromProfit,
          totalCashTaxOutflow: netVatPayable + citTax
        },
        netProfit: netProfit
      },
      percentages: {
        grossRevenuePct: pct(grossRevenue),
        discountsPct: pct(discountsAndVouchers),
        netRevenuePct: 100.0,
        theoreticalBomCogsPct: pct(theoreticalBomCogs),
        wasteAndVariancePct: pct(wasteAndVarianceCogs),
        totalCogsPct: pct(totalCogs),
        grossProfitPct: pct(grossProfit),
        laborCostPct: pct(laborCost),
        primeCostPct: pct(primeCost),
        sellingExpensesPct: pct(totalSellingExpenses),
        fixedOpexPct: pct(totalFixedOpex),
        ebtPct: pct(ebt),
        citTaxPct: pct(totalTaxDeductedFromProfit),
        netProfitPct: pct(netProfit)
      },
      lines: [
        { no: '01', code: 'GROSS_REV', title: '1. Tổng Doanh số Bán hàng trước Giảm trừ (Gross Billings)', amount: grossRevenue, pctOfNet: pct(grossRevenue), benchmark: '105% - 115%', status: 'GOOD', note: 'Tổng tiền hàng theo giá Menu (' + sessionOrders.length + ' đơn mới trong ca)' },
        { no: '02', code: 'DISCOUNT', title: '2. Các khoản giảm trừ (Khuyến mãi, Voucher, Chiết khấu VIP)', amount: -discountsAndVouchers, pctOfNet: pct(discountsAndVouchers), benchmark: '3% - 7%', status: 'NEUTRAL', note: 'Voucher chiến dịch & Ưu đãi hạng thành viên Diamond/Gold' },
        { no: '03', code: 'NET_REV', title: '3. DOANH THU THUẦN TRƯỚC THUẾ (NET REVENUE = [1] - [2]' + (taxCfg.vatPriceMode === 'INCLUSIVE' && taxCfg.taxMethod !== 'DIRECT_HKD' ? ' - VAT ' + taxCfg.defaultBeverageVatPct + '%' : '') + ')', amount: netRevenue, pctOfNet: 100.0, benchmark: '100.0%', status: 'HIGHLIGHT', note: (taxCfg.vatPriceMode === 'INCLUSIVE' && taxCfg.taxMethod !== 'DIRECT_HKD') ? ('Đã bóc tách VAT đầu ra ' + formatVND(vatOutput) + ' khỏi tổng thu ' + formatVND(grossBillingsAfterDiscount)) : 'Mốc chuẩn 100% doanh thu trước thuế (VAS 14)' },
        { no: '04', code: 'BOM_COGS', title: '4. Giá vốn nguyên vật liệu & bao bì theo Định lượng BOM (' + (costMode === 'MARKET' ? 'Giá Thị Trường Mới Nhất' : 'Bình Quân Gia Quyền') + ')', amount: -theoreticalBomCogs, pctOfNet: pct(theoreticalBomCogs), benchmark: '25% - 32%', status: pct(theoreticalBomCogs) > 33 ? 'WARN' : 'GOOD', note: 'Tự động tính từ BOM 3 tầng + giá vốn thực tế của từng đơn mới trong ca' },
        { no: '05', code: 'AVT_WASTE', title: '5. Chi phí Hao hụt định mức & Lệch kiểm kê kho (AvT Variance)', amount: -wasteAndVarianceCogs, pctOfNet: pct(wasteAndVarianceCogs), benchmark: '<= 1.5%', status: pct(wasteAndVarianceCogs) > 1.8 ? 'ALERT' : 'GOOD', note: 'Hủy cốt trà/sữa cuối ca + Chênh lệch kiểm kê (' + (costMode === 'MARKET' ? 'theo Giá thị trường' : 'theo WAC') + ')' },
        { no: '06', code: 'TOTAL_COGS', title: '6. TỔNG GIÁ VỐN HÀNG BÁN (TOTAL COGS = [4] + [5])', amount: -totalCogs, pctOfNet: pct(totalCogs), benchmark: '26% - 33%', status: pct(totalCogs) > 34 ? 'WARN' : 'GOOD', note: 'Chênh lệch Giá thị trường vs. Giá kế toán: +' + formatVND(totalTheoreticalMktCogs - totalTheoreticalAccCogs) },
        { no: '07', code: 'GROSS_PROFIT', title: '7. LỢI NHUẬN GỘP (GROSS PROFIT = [3] - [6])', amount: grossProfit, pctOfNet: pct(grossProfit), benchmark: '67% - 74%', status: 'HIGHLIGHT', note: 'Biên lợi nhuận gộp thực tế sau khi trừ VAT đầu ra & COGS' },
        { no: '08', code: 'LABOR_COST', title: '8. Chi phí Nhân sự (Lương ca, Tăng ca OT, Phụ cấp, Thưởng KPI, BHXH 21.5%)', amount: -laborCost, pctOfNet: pct(laborCost), benchmark: '15% - 22%', status: pct(laborCost) > 22 ? 'WARN' : 'GOOD', note: 'Prime Cost (COGS + Nhân sự) = ' + pct(primeCost) + '% (Chuẩn an toàn <= 55%)' },
        { no: '09', code: 'SELLING_EXP', title: '9. Chi phí Bán hàng (Chiết khấu GrabFood 22%, ShopeeFood 20%, Phí MDR, Marketing)', amount: -totalSellingExpenses, pctOfNet: pct(totalSellingExpenses), benchmark: '6% - 11%', status: 'NEUTRAL', note: 'GrabFood: ' + formatVND(grabCommission) + ' | ShopeeFood: ' + formatVND(shopeeCommission) + ' | MDR: ' + formatVND(paymentMdrFee) },
        { no: '10', code: 'FIXED_OPEX', title: '10. Chi phí Vận hành Bắt buộc (Mặt bằng, Điện nước, Khấu hao máy pha, Bảo trì)', amount: -totalFixedOpex, pctOfNet: pct(totalFixedOpex), benchmark: '16% - 24%', status: 'NEUTRAL', note: 'Phân bổ cố định mỗi ngày: ' + formatVND(Math.round(totalFixedOpex / 30)) + '/ngày' },
        { no: '11', code: 'TAX_NET', title: taxLineTitle, amount: netProfit, pctOfNet: pct(netProfit), benchmark: '10% - 20%', status: netProfit > 0 ? 'SUCCESS' : 'ALERT', note: taxLineNote }
      ]
    };
  }

  // ============================================================================
  // 4. TRANSACTIONAL ACTIONS & MUTATIONS (NO DEAD BUTTONS)
  // ============================================================================

  function formatVND(num) {
    const n = Math.round(Number(num) || 0);
    return n.toLocaleString('vi-VN') + 'đ';
  }

  function addAuditLog(actor, role, action, entity, summary, beforeObj, afterObj) {
    const logEntry = {
      id: 'AUD-' + (9000 + state.auditLogs.length + 1),
      timestamp: localDateTime(),
      actor: actor || 'Trần Quốc Bảo (Store Manager)',
      role: role || 'MANAGER',
      branch: 'HLC-NGUYENHUE',
      action: action,
      entity: entity,
      summary: summary,
      beforeJson: JSON.stringify(beforeObj || {}, null, 2),
      afterJson: JSON.stringify(afterObj || {}, null, 2)
    };
    state.auditLogs.unshift(logEntry);
    return logEntry;
  }

  function recordCashDrawerRequest(approvedByPin = false) {
    const entry = addAuditLog(approvedByPin ? 'Thu ngân POS (quản lý duyệt PIN)' : 'Thu ngân POS',
      'CASHIER', 'NO_SALE_OPEN_DRAWER', 'CASH_DRAWER',
      'Ghi yêu cầu mở két thủ công ngoài giao dịch', {}, { drawerStatus: 'REQUESTED', approvedByPin });
    saveToStorage('CASH_DRAWER_REQUESTED');
    return entry;
  }

  /**
   * Computes summary for ANY cart payload (activeCart, Split Bill sub-order, or Customer QR Order)
   * without mutating state.activeCart!
   */
  function computeCartSummary(cartObj) {
    const cart = cartObj || state.activeCart;
    let subtotal = 0;
    let totalAccountingCogs = 0;
    let totalMarketCogs = 0;
    let totalQty = 0;

    const enrichedItems = (cart.items || []).map(function (ci) {
      const menuItem = state.menuItems.find(function (m) { return m.id === ci.itemId; });
      const basePrice = (menuItem && menuItem.prices && menuItem.prices[ci.size]) ? menuItem.prices[ci.size] : ci.unitPrice;
      const toppingSum = (ci.toppings || []).reduce(function (s, t) { return s + (t.price || 0); }, 0);
      const singleFinalPrice = ci.isComplimentary ? 0 : (basePrice + toppingSum);
      const lineTotal = singleFinalPrice * ci.qty;

      const costCalc = calculateItemRecipeCost(menuItem || ci.itemId, {
        size: ci.size,
        sugar: ci.sugar,
        channel: cart.channel || 'DINE_IN',
        toppings: ci.toppings || []
      });

      subtotal += lineTotal;
      totalAccountingCogs += costCalc.accountingCost * ci.qty;
      totalMarketCogs += costCalc.marketCost * ci.qty;
      totalQty += ci.qty;

      return Object.assign({}, ci, {
        unitPrice: basePrice,
        toppingPriceSum: toppingSum,
        singleFinalPrice: singleFinalPrice,
        lineTotal: lineTotal,
        lineAccountingCogs: costCalc.accountingCost * ci.qty,
        lineMarketCogs: costCalc.marketCost * ci.qty
      });
    });

    const member = cart.sharedMember || state.loyaltyMembers.find(entry => entry.id === cart.customerId);
    const memberDiscount = member ? Math.round(subtotal * member.discountPct / 100) : 0;
    const offer = activeOffers(cart, subtotal).find(entry => entry.code === cart.voucherCode);
    const eligibleSubtotal = offer?.code === 'TCH15' ? enrichedItems.filter(line => {
      const product = state.menuItems.find(item => item.id === line.itemId);
      return ['tea', 'freeze'].includes(product?.iconType);
    }).reduce((sum, line) => sum + line.lineTotal, 0) : subtotal;
    const baseForOffer = Math.max(0, eligibleSubtotal - Math.round(memberDiscount * (subtotal ? eligibleSubtotal / subtotal : 0)));
    const voucherDiscount = !offer ? 0 : offer.type === 'PERCENT'
      ? Math.round(baseForOffer * offer.value / 100) : offer.value;

    const totalDiscount = Math.min(subtotal, Math.max(0, memberDiscount + voucherDiscount + (Number(cart.manualDiscount) || 0)));
    const finalTotal = Math.max(0, subtotal - totalDiscount);
    const vatRate = (state.taxConfig.defaultBeverageVatPct ?? 8) / 100;
    const isHkd = state.taxConfig.taxMethod === 'DIRECT_HKD';
    const vatAmount = isHkd
      ? Math.round(finalTotal * 0.03)
      : (state.taxConfig.vatPriceMode === 'INCLUSIVE'
        ? Math.round(finalTotal * (vatRate / (1 + vatRate)))
        : Math.round(finalTotal * vatRate));
    const taxIncluded = isHkd || state.taxConfig.vatPriceMode === 'INCLUSIVE';
    const grandTotalPayable = taxIncluded ? finalTotal : finalTotal + vatAmount;
    const netBeforeTax = isHkd ? finalTotal : (grandTotalPayable - vatAmount);
    const memberApplied = Math.min(totalDiscount, memberDiscount);
    const promotionApplied = Math.min(totalDiscount - memberApplied, voucherDiscount);

    return {
      cart: Object.assign({}, cart, { items: enrichedItems }),
      totalQty: totalQty,
      subtotal: subtotal,
      memberDiscount: memberDiscount,
      voucherDiscount: voucherDiscount,
      totalDiscount: totalDiscount,
      vatRatePct: isHkd ? 3 : (state.taxConfig.defaultBeverageVatPct ?? 8),
      vatAmount: vatAmount,
      netBeforeTax: netBeforeTax,
      grandTotalPayable: grandTotalPayable,
      customerPricing: { subtotal, promotionDiscount: promotionApplied, promoCode: promotionApplied ? offer.code : '',
        memberDiscount: memberApplied, otherDiscount: totalDiscount - memberApplied - promotionApplied,
        taxAmount: vatAmount, taxIncluded, total: grandTotalPayable },
      totalAccountingCogs: totalAccountingCogs,
      totalMarketCogs: totalMarketCogs,
      estimatedGrossMarginPct: netBeforeTax > 0
        ? Number((((netBeforeTax - totalMarketCogs) / netBeforeTax) * 100).toFixed(1))
        : 0
    };
  }

  function customerOrderPricing(order) {
    if (order.customerPricing) return order.customerPricing;
    const { total } = order;
    const subtotal = order.subtotal ?? total;
    const otherDiscount = order.discount || 0;
    return { subtotal, otherDiscount, taxAmount: order.vatOutput ?? order.taxAmount ?? 0,
      taxIncluded: total === subtotal - otherDiscount, total };
  }

  function getActiveCartSummary() {
    return computeCartSummary(state.activeCart);
  }

  /**
   * Mutate Active Cart (Add item, change size/modifiers, update qty, remove item)
   */
  function addToCart(itemId, options, channel) {
    const item = state.menuItems.find(function (m) { return m.id === itemId; });
    if (!item || item.archived || item.isOutOfStock) return null;

    const opts = options || {};
    const size = opts.size || 'M';
    const sugar = opts.sugar !== undefined ? String(opts.sugar) : '100';
    const ice = opts.ice || 'NORMAL';
    const toppings = (opts.toppings || []).map(function (t) {
      if (typeof t === 'string') {
        const found = state.modifiers.toppings.find(function (x) { return x.id === t || x.name === t; });
        return found ? { id: found.id, name: found.name, price: found.price } : null;
      }
      return t;
    }).filter(Boolean);
    const note = opts.note || '';
    const qty = Number(opts.qty) || 1;

    // Check if identical item + modifiers already in cart
    const sig = [itemId, size, sugar, ice, toppings.map(function (t) { return t.id; }).sort().join(','), note].join('|');
    const existing = state.activeCart.items.find(function (ci) {
      const ciSig = [ci.itemId, ci.size, ci.sugar, ci.ice, (ci.toppings || []).map(function (t) { return t.id; }).sort().join(','), ci.note || ''].join('|');
      return ciSig === sig && !ci.isComplimentary;
    });

    if (channel) state.activeCart.channel = channel;
    if (existing) {
      existing.qty += qty;
    } else {
      state.activeCart.items.push({
        uid: opts.lineId || 'CI-' + global.crypto.randomUUID(),
        itemId: item.id,
        sku: item.sku,
        name: item.name,
        size: size,
        unitPrice: item.prices[size] || item.prices.M,
        qty: qty,
        sugar: sugar,
        ice: ice,
        toppings: toppings,
        note: note,
        isComplimentary: false
      });
    }

    saveToStorage('CART_UPDATED', { action: 'ADD_ITEM', itemId: itemId });
    return getActiveCartSummary();
  }

  function updateCartItem(uid, patch, channel) {
    const idx = state.activeCart.items.findIndex(function (ci) { return ci.uid === uid; });
    if (idx === -1) return getActiveCartSummary();

    const target = state.activeCart.items[idx];
    if (patch.qty !== undefined) {
      target.qty = Number(patch.qty);
      if (target.qty <= 0) {
        state.activeCart.items.splice(idx, 1);
        saveToStorage('CART_UPDATED', { action: 'REMOVE_ITEM', uid: uid });
        return getActiveCartSummary();
      }
    }
    if (patch.size) {
      target.size = patch.size;
      const menuItem = state.menuItems.find(function (m) { return m.id === target.itemId; });
      if (menuItem && menuItem.prices[patch.size]) {
        target.unitPrice = menuItem.prices[patch.size];
      }
    }
    if (patch.sugar !== undefined) target.sugar = String(patch.sugar);
    if (patch.ice !== undefined) target.ice = patch.ice;
    if (patch.toppings !== undefined) target.toppings = patch.toppings;
    if (patch.note !== undefined) target.note = patch.note;
    if (channel) state.activeCart.channel = channel;
    if (patch.isComplimentary !== undefined) target.isComplimentary = Boolean(patch.isComplimentary);

    saveToStorage('CART_UPDATED', { action: 'UPDATE_ITEM', uid: uid });
    return getActiveCartSummary();
  }

  function removeCartItem(uid, actorInfo) {
    const idx = state.activeCart.items.findIndex(function (ci) { return ci.uid === uid; });
    if (idx === -1) return getActiveCartSummary();
    const removed = state.activeCart.items.splice(idx, 1)[0];
    if (actorInfo && actorInfo.approvedByPin) {
      addAuditLog(
        actorInfo.actor || 'Thu ngân (Duyệt PIN Quản lý)',
        'CASHIER',
        'VOID_CART_ITEM',
        state.activeCart.orderId + ' / ' + removed.name,
        'Xóa món khỏi giỏ hàng có xác thực Mã PIN Quản lý: ' + removed.name + ' (' + removed.size + ')',
        removed,
        { status: 'REMOVED', approvedByPin: true }
      );
    }
    saveToStorage('CART_UPDATED', { action: 'REMOVE_ITEM', uid: uid });
    return getActiveCartSummary();
  }

  function setCartMeta(metaPatch) {
    Object.assign(state.activeCart, metaPatch);
    saveToStorage('CART_UPDATED', { action: 'META_CHANGED', metaPatch: metaPatch });
    return getActiveCartSummary();
  }

  function clearCart(persist = true) {
    const nextNum = 93 + state.completedOrders.length;
    state.activeCart = {
      orderId: 'DRAFT-' + global.crypto.randomUUID(),
      orderNumber: '#' + String(nextNum).padStart(3, '0'),
      channel: state.activeCart.channel || 'DINE_IN',
      tableId: null, buzzerNumber: null,
      tableName: 'Tại quầy',
      customerId: null,
      customerName: 'Khách lẻ',
      customerPhone: '',
      customerTier: '',
      voucherCode: '',
      manualDiscount: 0,
      paymentMethod: 'CASH',
      items: []
    };
    if (persist) saveToStorage('CART_CLEARED', {});
    return getActiveCartSummary();
  }

  /**
   * Builds individual physical cup stickers (1..totalCups) for an order
   */
  function buildCupStickersForOrder(order) {
    const items = (order && order.items) || [];
    const totalCups = items.reduce(function (sum, ci) { return sum + (Number(ci.qty) || 1); }, 0);
    const stickers = [];
    let cupIndex = 0;
    items.forEach(function (ci) {
      const qty = Number(ci.qty) || 1;
      const tops = (ci.toppings || []).map(function (t) { return t.name || t; }).join(', ');
      for (let q = 0; q < qty; q++) {
        cupIndex += 1;
        stickers.push({
          cupNumber: cupIndex,
          totalCups: totalCups,
          orderNumber: order.orderNumber || '#093',
          tableName: order.tableName || 'Tại quầy',
          itemName: ci.name,
          size: ci.size || 'M',
          sugar: ci.sugar || '100',
          ice: ci.ice || 'NORMAL',
          toppingsText: tops,
          note: ci.note || ''
        });
      }
    });
    return stickers;
  }

  /**
   * Internal core checkout pipeline shared by checkoutActiveCart() & checkoutCustomOrder()
   * Ensures exact 6-decimal BOM inventory depletion, KDS push, Z-Report cash tracking,
   * Loyalty points, and Audit Logging without ever touching state.activeCart unless requested.
   */
  function pickupEstimate(quantity) {
    const waiting = state.kdsTickets.reduce((all, ticket) => all + ticket.items.reduce((n, item) => n + item.qty, 0), 0);
    return Date.now() + Math.max(Number(state.storeSettings?.minPrepMinutes || 4), Math.ceil((waiting + quantity) / 3) * 2) * 60000;
  }

  function pickupChipOptions() {
    const busy = new Set(state.completedOrders.filter(order => ['PREPARING', 'READY'].includes(order.pickupStatus)).map(order => order.buzzerNumber));
    return Array.from({length: Number(state.storeSettings?.chipCount || 30)}, (_, index) => index + 1).filter(chip => !busy.has(chip));
  }

  function setOrderPriority(id, priority) {
    const order = state.completedOrders.find(entry => entry.id === id);
    if (!order || !['PREPARING', 'READY'].includes(order.pickupStatus) || typeof priority !== 'boolean') return null;
    order.priority = priority;
    const ticket = state.kdsTickets.find(entry => entry.orderId === id);
    if (ticket) ticket.priority = priority;
    saveToStorage('ORDER_PRIORITY_UPDATED');
    return order;
  }

  function notifyPickup(id) {
    const order = state.completedOrders.find(entry => entry.id === id);
    if (!order || order.pickupStatus !== 'READY') return null;
    order.pickupNotifiedAt = Date.now();
    saveToStorage('PICKUP_NOTIFIED');
    return order;
  }

  function collectPickup(id) {
    const order = state.completedOrders.find(entry => entry.id === id);
    if (!order || order.pickupStatus !== 'READY') return null;
    order.pickupStatus = 'COLLECTED';
    order.collectedAt = Date.now();
    if (state.delivery?.[id]) Object.assign(state.delivery[id], { status: 'HANDED_OFF', updatedAt: localDateTime() });
    addAuditLog('Nhân viên', 'CASHIER', 'ORDER_FULFILLED', id, 'Đã giao đồ và thu chip.', {}, { chip: order.buzzerNumber });
    saveToStorage('PICKUP_COLLECTED');
    return order;
  }

  function refundOrder(id, text, confirmed, returnStock = false) {
    const order = state.completedOrders.find(entry => entry.id === id && entry.isSessionOrder && !entry.isHistoricalSeed);
    const detail = String(text || '').trim();
    if (!order || detail.length < 3 || detail.length > 160 ||
        (confirmed ? order.refund?.status !== 'PENDING' || state.shiftInfo.status === 'CLOSED' : order.refund)) return null;
    if (confirmed) {
      const shift = state.shiftInfo;
      if (shift.day && shift.day !== localDateTime().slice(0, 10)) return null;
      if (returnStock) {
        const sales = (state.inventoryMovements || []).filter(move => move.kind === 'SALE' && move.referenceId === id);
        if (!order.refund.mayReturnStock || !sales.length || sales.some(move => !getRawMaterialById(move.rawId))) return null;
        for (const move of sales) {
          const raw = getRawMaterialById(move.rawId);
          const returned = -move.quantityMicros;
          const book = Math.max(0, bookStockMicros(raw));
          raw.movingWeightedAvgCost = weightedStockCost(book, raw.movingWeightedAvgCost, returned, move.unitCost);
          raw.theoreticalUsed = (stockMicros(raw.theoreticalUsed) - returned) / 1000000;
          raw.actualPhysicalCount = (stockMicros(raw.actualPhysicalCount) + returned) / 1000000;
          addStockMovement(raw, 'SALE_RETURN', returned, move.unitCost, id, detail);
        }
        Object.assign(order.refund, { stockReturned: true, accountingCogsReversed: order.accountingCogs || 0,
          marketCogsReversed: order.marketCogs || 0 });
      }
      Object.assign(order.refund, { status: 'REFUNDED', reference: detail, confirmedAt: localDateTime(), shiftCode: shift.shiftCode });
      shift.refundsOrVoidsCount = (shift.refundsOrVoidsCount || 0) + 1;
      shift.refundsOrVoidsAmount = (shift.refundsOrVoidsAmount || 0) + order.total;
      if (order.paymentMethod === 'CASH') shift.cashInDrawerExpected -= order.total;
      const member = state.loyaltyMembers.find(entry => entry.id === order.memberId);
      if (member) {
        member.points -= Math.floor(order.total / 10000);
        member.totalSpent -= order.total;
      }
    } else {
      const mayReturnStock = order.pickupStatus === 'PREPARING' &&
        (state.inventoryMovements || []).some(move => move.kind === 'SALE' && move.referenceId === id);
      order.refund = { status: 'PENDING', reason: detail, requestedAt: localDateTime(), mayReturnStock };
      order.pickupStatus = 'CANCELLED';
      state.kdsTickets = state.kdsTickets.filter(ticket => ticket.orderId !== id);
      if (state.delivery?.[id]) Object.assign(state.delivery[id], { status: 'CANCELLED', updatedAt: localDateTime() });
    }
    addAuditLog('Nhân viên', 'CASHIER', confirmed ? 'REFUND_CONFIRMED' : 'REFUND_REQUESTED', id, detail, {}, order.refund);
    saveToStorage('ORDER_REFUND_UPDATED');
    return order;
  }

  function upsertDemoMember(input, id) {
    const phone = String(input.phone || '').trim().replace(/^(?:\+84|84)/, '0');
    const name = String(input.name || '').trim();
    const rules = { MEMBER: 0, SILVER: 0, GOLD: 5, DIAMOND: 10 };
    if (!/^0[0-9]{9,10}$/.test(phone) || name.length < 2 || name.length > 100 || !Object.hasOwn(rules,input.tier)) throw new Error('Kiểm tra tên, số điện thoại và hạng.');
    if (state.loyaltyMembers.some(member => member.phone === phone && member.id !== id)) throw new Error('Số điện thoại đã có hồ sơ.');
    const member = state.loyaltyMembers.find(entry => entry.id === id) || { id: 'CUS-' + global.crypto.randomUUID(), points: 0, totalSpent: 0 };
    Object.assign(member, { phone, name, tier: input.tier, discountPct: rules[input.tier] });
    if (!id) state.loyaltyMembers.push(member);
    saveToStorage('DEMO_VIP_UPDATED');
    return member;
  }

  function holdCart() {
    if (!state.activeCart.items.length) return null;
    const order = { ...state.activeCart, parkedAt: localDateTime() };
    state.heldOrders.unshift(order);
    clearCart(false);
    saveToStorage('DRAFT_HELD');
    return order;
  }

  function restoreHeldCart(id) {
    const index = state.heldOrders.findIndex(entry => entry.orderId === id);
    if (index < 0) return null;
    const [restored] = state.heldOrders.splice(index, 1);
    if (state.activeCart.items.length) state.heldOrders.unshift({ ...state.activeCart, parkedAt: localDateTime() });
    state.activeCart = restored;
    saveToStorage('DRAFT_RESTORED');
    return restored;
  }

  function deleteHeldCart(id) {
    state.heldOrders = state.heldOrders.filter(entry => entry.orderId !== id);
    saveToStorage('DRAFT_REMOVED');
  }

  function executeCheckoutForSummary(summary, paymentOptions) {
    lastOrderError = '';
    if (!summary?.cart?.items?.length) return null;
    const opts = paymentOptions || {};
    const payMethod = opts.paymentMethod || summary.cart.paymentMethod || 'CASH';
    const sourceLabel = opts.source || 'POS Thu ngân';
    const orderNum = '#' + String(93 + state.completedOrders.length).padStart(3, '0');
    const orderId = 'ORD-' + (opts.operationId || global.crypto.randomUUID());
    const channel = state.modifiers.channels.find(entry => entry.code === summary.cart.channel);
    const payment = state.modifiers.paymentMethods.find(entry => entry.code === payMethod);
    if (!channel || !payment) {
      lastOrderError = 'Kênh bán hoặc phương thức thanh toán không hợp lệ.';
      return null;
    }

    if (state.shiftInfo.status === 'CLOSED' || (state.shiftInfo.day && state.shiftInfo.day !== localDateTime().slice(0, 10))) {
      lastOrderError = 'Kiểm tra và mở ca bán hôm nay trước khi thanh toán.';
      return null;
    }
    const freeChips = pickupChipOptions();
    const chip = Number(opts.buzzerNumber || summary.cart.buzzerNumber) || freeChips[0];
    if (!freeChips.includes(chip)) {
      lastOrderError = 'Chip rung đã được dùng hoặc đã hết. Chọn một chip đang trống.';
      return null;
    }
    const eta = pickupEstimate(summary.totalQty);
    const consumption = new Map();
    for (const item of summary.cart.items) {
      const product = state.menuItems.find(entry => entry.id === item.itemId);
      if (!product || product.archived || product.isOutOfStock || !Number.isInteger(item.qty) || item.qty <= 0) {
        lastOrderError = 'Kiểm tra lại số lượng và tình trạng bán của ' + item.name + '.';
        return null;
      }
      const recipe = calculateItemRecipeCost(product, {
        size: item.size, sugar: item.sugar, channel: channel.code, toppings: item.toppings || []
      });
      for (const line of recipe.lines) {
        const raw = getRawMaterialById(line.rawId);
        if (!raw) continue;
        const micros = stockMicros(line.qty * item.qty / (raw.conversionToRecipe * raw.yieldPct / 100));
        consumption.set(raw, (consumption.get(raw) || 0) + micros);
      }
    }
    for (const [raw, micros] of consumption) {
      const bookStock = bookStockMicros(raw);
      if (micros > Math.min(bookStock, stockMicros(raw.actualPhysicalCount))) {
        lastOrderError = 'Không đủ tồn kho cho ' + raw.name + '. Kiểm tra lại số lượng hoặc phiếu nhập kho.';
        return null;
      }
    }
    for (const [raw, micros] of consumption) {
      raw.theoreticalUsed = (stockMicros(raw.theoreticalUsed) + micros) / 1000000;
      raw.actualPhysicalCount = (stockMicros(raw.actualPhysicalCount) - micros) / 1000000;
      if (micros) addStockMovement(raw, 'SALE', -micros, raw.movingWeightedAvgCost, orderId);
    }
    summary.cart.items.forEach(function (item) {
      const product = state.menuItems.find(entry => entry.id === item.itemId);
      product.soldCountToday = (product.soldCountToday || 0) + item.qty;
    });
    const serviceLocation = channel.code === 'DINE_IN'
      ? 'Tại quầy'
      : channel.code === 'TAKEAWAY' ? 'Mang đi' : channel.label.split(' (')[0];

    // 2. Push new ticket to KDS
    const newKds = {
      id: 'KDS-' + orderId,
      orderId: orderId,
      orderNumber: orderNum,
      tableName: serviceLocation,
      channel: summary.cart.channel || 'DINE_IN',
      createdAt: Date.now(),
      status: 'NEW',
      cashierName: sourceLabel,
      buzzerNumber: chip, estimatedReadyAt: eta,
      items: summary.cart.items.map(function (ci) {
        return {
          itemId: ci.itemId,
          name: ci.name,
          size: ci.size,
          qty: ci.qty,
          sugar: ci.sugar,
          ice: ci.ice,
          toppings: (ci.toppings || []).map(function (t) { return t.name || t; }),
          note: ci.note || ''
        };
      })
    };
    state.kdsTickets.unshift(newKds);

    // 3. Record Completed Order (tagged isSessionOrder: true for exact P&L integration)
    const now = new Date();
    const pad = function (v) { return String(v).padStart(2, '0'); };
    const timeStr = localDateTime(now);

    const completedOrder = {
      id: orderId,
      orderNumber: orderNum,
      timestamp: timeStr,
      channel: summary.cart.channel || 'DINE_IN',
      tableName: serviceLocation,
      customerName: summary.cart.customerName || 'Khách lẻ',
      customerPhone: summary.cart.customerPhone || '',
      paymentMethod: payMethod, paymentReference: opts.paymentReference || '',
      ...(summary.cart.sharedMember ? { sharedMemberId: summary.cart.sharedMember.id, loyaltyEndpoint: summary.cart.sharedMember.endpoint, loyaltySynced: false } : {}),
      buzzerNumber: chip, estimatedReadyAt: eta, pickupStatus: 'PREPARING',
      shiftCode: state.shiftInfo.shiftCode, memberId: summary.cart.sharedMember ? null : summary.cart.customerId,
      subtotal: summary.subtotal,
      customerPricing: summary.customerPricing,
      discount: summary.totalDiscount,
      netBeforeTax: summary.netBeforeTax,
      taxAmount: summary.vatAmount,
      total: summary.grandTotalPayable,
      accountingCogs: summary.totalAccountingCogs,
      marketCogs: summary.totalMarketCogs,
      channelCommission: Math.round(summary.netBeforeTax * channel.commissionPct / 100),
      paymentMdrFee: Math.round(summary.netBeforeTax * payment.mdrPct / 100),
      vatOutput: summary.vatAmount,
      itemsCount: summary.totalQty,
      items: summary.cart.items,
      isHistoricalSeed: false,
      isSessionOrder: !opts.sample
    };
    completedOrder.cupStickers = buildCupStickersForOrder(completedOrder);
    state.completedOrders.unshift(completedOrder);
    if (['GRABFOOD', 'SHOPEEFOOD'].includes(channel.code)) {
      state.delivery ||= {};
      state.delivery[orderId] = {
        status: 'PREPARING', partnerCode: summary.cart.partnerCode || '', recipient: summary.cart.deliveryRecipient || '',
        phone: summary.cart.deliveryPhone || '', address: summary.cart.deliveryAddress || '',
        courier: summary.cart.deliveryCourier || '', note: summary.cart.deliveryNote || '',
        updatedAt: timeStr
      };
    }

    // 4. Update Shift Z-Report & Loyalty points
    if (payMethod === 'CASH') {
      state.shiftInfo.cashSalesToday += summary.grandTotalPayable;
      state.shiftInfo.cashInDrawerExpected += summary.grandTotalPayable;
    } else if (payMethod === 'VIETQR') {
      state.shiftInfo.vietQrSalesToday += summary.grandTotalPayable;
    } else if (payMethod === 'CARD') {
      state.shiftInfo.cardSalesToday += summary.grandTotalPayable;
    } else {
      state.shiftInfo.eWalletSalesToday = (state.shiftInfo.eWalletSalesToday || 0) + summary.grandTotalPayable;
    }

    if (summary.cart.customerId && !summary.cart.sharedMember) {
      const mem = state.loyaltyMembers.find(function (m) { return m.id === summary.cart.customerId; });
      if (mem) {
        const addedPts = Math.floor(summary.grandTotalPayable / 10000);
        mem.points += addedPts;
        mem.totalSpent += summary.grandTotalPayable;
      }
    }

    // Update Flagship Branch Daily Revenue
    if (state.branches && state.branches[0]) {
      state.branches[0].dailyRevenue += summary.grandTotalPayable;
    }

    addAuditLog(
      sourceLabel,
      'CASHIER',
      opts.auditAction || 'CHECKOUT_ORDER',
      completedOrder.id + ' (' + payMethod + ')',
      'Thanh toán thành công đơn ' + completedOrder.orderNumber + ' - Tổng thu: ' + formatVND(completedOrder.total) + ' (Kênh: ' + completedOrder.channel + ', trừ kho BOM & đẩy KDS)',
      { orderId: completedOrder.id, status: 'OPEN_CART' },
      { orderId: completedOrder.id, total: completedOrder.total, paymentMethod: payMethod, accountingCogs: completedOrder.accountingCogs, marketCogs: completedOrder.marketCogs, kdsId: newKds.id }
    );

    return { completedOrder: completedOrder, newKds: newKds };
  }

  function checkoutActiveCart(paymentOptions) {
    const summary = getActiveCartSummary();
    const res = executeCheckoutForSummary(summary, paymentOptions);
    if (!res) return null;
    clearCart(false);
    saveToStorage('ORDER_COMPLETED', { order: res.completedOrder, kdsTicket: res.newKds });
    return res.completedOrder;
  }

  /**
   * Independent checkout for Split Bill (F7) & Customer QR Table Self-Order:
   * Never wipes or mutates state.activeCart!
   */
  function checkoutCustomOrder(customPayload, paymentOptions) {
    if (!customPayload || !customPayload.items || !customPayload.items.length) return null;
    const nextNum = 93 + state.completedOrders.length;
    const payload = Object.assign({
      orderId: 'ORD-2411-' + String(nextNum).padStart(3, '0'),
      orderNumber: '#' + String(nextNum).padStart(3, '0'),
      channel: 'DINE_IN',
      tableName: 'Tại quầy',
      customerId: null,
      customerName: 'Khách lẻ',
      customerPhone: '',
      voucherCode: '',
      manualDiscount: 0
    }, customPayload);

    const summary = computeCartSummary(payload);
    const res = executeCheckoutForSummary(summary, paymentOptions);
    if (!res) return null;
    saveToStorage('ORDER_COMPLETED', { order: res.completedOrder, kdsTicket: res.newKds });
    return res.completedOrder;
  }

  /**
   * Updates Market Price of a single raw material or triggers Live Commodity Feed Sync
   */
  function updateRawMaterialMarketPrice(rawId, price, source, quotedOn) {
    const raw = getRawMaterialById(rawId);
    if (!raw || !Number.isSafeInteger(price) || price <= 0 || !source?.trim()) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(quotedOn) || quotedOn > localDateTime().slice(0, 10)) return null;
    const date = new Date(quotedOn);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== quotedOn) return null;

    const before = { price: raw.currentMarketPrice, quotedOn: raw.quoteDate, source: raw.marketSource };
    raw.priceHistory ||= [];
    raw.priceHistory.push({ date: quotedOn, marketPrice: price, source: source.trim(), userEntered: true });
    if (!raw.quoteDate || quotedOn >= raw.quoteDate) {
      raw.previousMarketPrice = raw.currentMarketPrice;
      raw.currentMarketPrice = price;
      raw.marketSource = source.trim();
      raw.quoteDate = quotedOn;
      raw.lastUpdated = localDateTime();
    }
    addAuditLog('Quản lý cửa hàng', 'MANAGER', 'UPDATE_MARKET_PRICE', raw.id,
      'Ghi báo giá ' + raw.name + ' ' + formatVND(price) + '/' + raw.stockUnit,
      before, { price, quotedOn, source });
    saveToStorage('MARKET_PRICE_UPDATED', { rawId });
    return raw;
  }

  /**
   * Creates a Purchase Order (Phiếu Nhập Kho PO) & Recalculates Moving Weighted Average Cost!
   * Fixed HIGH-02: Uses bookStock (opening + purchased - theoreticalUsed - recordedWaste),
   * and safely guards against negative/zero stock (if bookStock <= 0, WAC = poUnitPrice).
   */
  function weightedStockCost(bookMicros, oldCost, quantityMicros, unitPrice) {
    const weighted = BigInt(bookMicros) * BigInt(oldCost) + BigInt(quantityMicros) * BigInt(unitPrice);
    const totalMicros = BigInt(bookMicros) + BigInt(quantityMicros);
    return Number((weighted + totalMicros / 2n) / totalMicros);
  }

  function createPurchaseOrderReceipt(poData) {
    const raw = getRawMaterialById(poData.rawId);
    if (!raw) return null;

    const quantityMicros = stockMicros(Number(poData.qty));
    const poUnitPrice = Number(poData.unitPrice);
    if (!Number.isSafeInteger(quantityMicros) || quantityMicros <= 0 ||
        !Number.isSafeInteger(poUnitPrice) || poUnitPrice <= 0) return null;
    const receiptKey = poData.receiptId ? 'PO-' + poData.receiptId : null;
    const previous = receiptKey && state.inventoryMovements?.find(move => move.kind === 'RECEIPT' && move.referenceId === receiptKey);
    if (previous) return previous.rawId === raw.id && previous.quantityMicros === quantityMicros && previous.unitCost === poUnitPrice ? raw : null;
    const addQty = quantityMicros / 1000000;
    const bookMicros = Math.max(0, bookStockMicros(raw));
    const bookStock = bookMicros / 1000000;
    const oldAvgCost = raw.movingWeightedAvgCost;
    const newAvgCost = weightedStockCost(bookMicros, oldAvgCost, quantityMicros, poUnitPrice);
    const beforeSnap = {
      rawId: raw.id,
      bookStock,
      purchasedStock: raw.purchasedStock,
      actualPhysicalCount: raw.actualPhysicalCount,
      movingWeightedAvgCost: oldAvgCost
    };

    raw.purchasedStock = (stockMicros(raw.purchasedStock) + quantityMicros) / 1000000;
    raw.actualPhysicalCount = (stockMicros(raw.actualPhysicalCount) + quantityMicros) / 1000000;
    raw.actualPurchasePrice = poUnitPrice;
    raw.movingWeightedAvgCost = newAvgCost;
    addStockMovement(raw, 'RECEIPT', quantityMicros, poUnitPrice, receiptKey || poData.reference, poData.reference);

    const afterSnap = {
      rawId: raw.id,
      purchasedStock: raw.purchasedStock,
      actualPhysicalCount: raw.actualPhysicalCount,
      movingWeightedAvgCost: raw.movingWeightedAvgCost,
      poUnitPrice: poUnitPrice
    };

    addAuditLog(
      'Trần Quốc Bảo (Store Manager)',
      'MANAGER',
      'GOODS_RECEIPT_PO',
      raw.id + ' (' + raw.name + ')',
      'Nhập kho +' + addQty + ' ' + raw.stockUnit + ' giá ' + formatVND(poUnitPrice) + ' -> Giá vốn Bình quân gia quyền mới: ' + formatVND(newAvgCost),
      beforeSnap,
      afterSnap
    );

    saveToStorage('PO_RECEIPT_CREATED', { rawId: raw.id, newAvgCost: newAvgCost });
    return raw;
  }

  /**
   * Records Waste / Physical Stocktake Adjustment (Kiểm kê kho thực tế & Ghi nhận hao hụt)
   */
  function recordInventoryWasteOrStocktake(payload) {
    const raw = getRawMaterialById(payload.rawId);
    if (!raw) return null;

    const beforeSnap = {
      rawId: raw.id,
      recordedWaste: raw.recordedWaste,
      actualPhysicalCount: raw.actualPhysicalCount
    };

    if (payload.wasteQty !== undefined) {
      const wasted = stockMicros(Number(payload.wasteQty));
      const counted = stockMicros(raw.actualPhysicalCount);
      const bookStock = bookStockMicros(raw);
      if (!Number.isSafeInteger(wasted) || wasted <= 0 || wasted > Math.min(counted, bookStock)) return null;
      raw.recordedWaste = (stockMicros(raw.recordedWaste) + wasted) / 1000000;
      raw.actualPhysicalCount = (counted - wasted) / 1000000;
      addStockMovement(raw, 'WASTE', -wasted, raw.movingWeightedAvgCost, '', payload.reason);
    } else if (payload.actualPhysicalCount !== undefined) {
      const counted = stockMicros(Number(payload.actualPhysicalCount));
      if (!Number.isSafeInteger(counted) || counted < 0) return null;
      const previousCount = stockMicros(raw.actualPhysicalCount);
      if (payload.expectedCount !== undefined && previousCount !== stockMicros(payload.expectedCount)) return null;
      const difference = counted - previousCount;
      raw.actualPhysicalCount = counted / 1000000;
      addStockMovement(raw, 'STOCKTAKE', difference, raw.movingWeightedAvgCost, '', payload.reason);
    }

    const theoretical = bookStockMicros(raw);
    raw.unexplainedShrinkageQty = Math.max(0, theoretical - stockMicros(raw.actualPhysicalCount)) / 1000000;

    const afterSnap = {
      rawId: raw.id,
      recordedWaste: raw.recordedWaste,
      actualPhysicalCount: raw.actualPhysicalCount,
      unexplainedShrinkageQty: raw.unexplainedShrinkageQty,
      reason: payload.reason || 'Kiểm kê định kỳ cuối ca'
    };

    addAuditLog(
      'Lê Gia Huy (Head Barista)',
      'BARISTA',
      'STOCKTAKE_OR_WASTE',
      raw.id + ' (' + raw.name + ')',
      'Cập nhật kiểm kê / hủy định mức ' + raw.name + ': Tồn thực tế = ' + raw.actualPhysicalCount + ' ' + raw.stockUnit,
      beforeSnap,
      afterSnap
    );

    saveToStorage('INVENTORY_ADJUSTED', { rawId: raw.id });
    return raw;
  }

  function reconcileStocktake(id, expected, reason) {
    const raw = getRawMaterialById(id);
    const detail = String(reason || '').trim();
    if (!raw || detail.length < 3 || detail.length > 160) return null;
    const counted = stockMicros(raw.actualPhysicalCount);
    const book = bookStockMicros(raw);
    if (counted !== expected?.counted || book !== expected?.book || counted === book) return null;
    const adjustment = counted - book;
    raw.stocktakeAdjustment = (stockMicros(raw.stocktakeAdjustment || 0) + adjustment) / 1000000;
    raw.stocktakeLoss = (stockMicros(raw.stocktakeLoss || 0) + Math.max(0, -adjustment)) / 1000000;
    raw.unexplainedShrinkageQty = 0;
    addStockMovement(raw, 'STOCKTAKE_ADJUSTMENT', adjustment, raw.movingWeightedAvgCost, id, detail);
    addAuditLog('Quản lý cửa hàng', 'MANAGER', 'RECONCILE_STOCKTAKE', id, detail,
      { book: book / 1000000 }, { book: counted / 1000000, adjustment: adjustment / 1000000 });
    saveToStorage('INVENTORY_ADJUSTED', { rawId: id });
    return raw;
  }

  /**
   * Bumps (Completes) a KDS Ticket at the Barista station and records preparationSeconds SLA
   */
  function bumpKdsTicket(kdsId) {
    const idx = state.kdsTickets.findIndex(function (k) { return k.id === kdsId; });
    if (idx === -1) return null;
    const ticket = state.kdsTickets.splice(idx, 1)[0];
    const pickupOrder = state.completedOrders.find(order => order.id === ticket.orderId && order.pickupStatus === 'PREPARING');
    if (pickupOrder) {
      pickupOrder.pickupStatus = 'READY';
      pickupOrder.readyAt = Date.now();
    }
    if (state.delivery?.[ticket.orderId]?.status === 'PREPARING') {
      Object.assign(state.delivery[ticket.orderId], { status: 'READY', updatedAt: localDateTime() });
    }
    const prepSec = Math.max(5, Math.floor((Date.now() - (ticket.createdAt || Date.now())) / 1000));
    ticket.status = 'COMPLETED';
    ticket.preparationSeconds = prepSec;
    state.kdsCompletedHistory = state.kdsCompletedHistory || [];
    state.kdsCompletedHistory.unshift({
      kdsId: ticket.id,
      orderNumber: ticket.orderNumber,
      tableName: ticket.tableName,
      preparationSeconds: prepSec,
      completedAt: new Date().toISOString()
    });
    addAuditLog(
      'Lê Gia Huy (Head Barista)',
      'BARISTA',
      'KDS_BUMP_COMPLETE',
      ticket.id + ' (' + ticket.orderNumber + ')',
      'Hoàn thành pha chế đơn ' + ticket.orderNumber + ' (' + ticket.tableName + ') trong ' + prepSec + ' giây',
      { status: 'PREPARING' },
      { status: 'COMPLETED', preparationSeconds: prepSec, completedAt: new Date().toISOString() }
    );
    saveToStorage('KDS_UPDATED', { bumpedId: kdsId, preparationSeconds: prepSec });
    return ticket;
  }

  /**
   * Toggles 86 Out-of-Stock status on a Menu Item
   */
  function toggleMenuItemOutOfStock(itemId) {
    const item = state.menuItems.find(function (m) { return m.id === itemId; });
    if (!item) return null;
    const before = item.isOutOfStock;
    item.isOutOfStock = !item.isOutOfStock;
    addAuditLog(
      'Lê Gia Huy (Barista / POS)',
      'BARISTA',
      'TOGGLE_ITEM_86',
      item.id + ' (' + item.name + ')',
      (item.isOutOfStock ? 'Báo hết hàng tạm thời (86): ' : 'Mở bán trở lại: ') + item.name,
      { isOutOfStock: before },
      { isOutOfStock: item.isOutOfStock }
    );
    saveToStorage('MENU_86_TOGGLED', { itemId: itemId, isOutOfStock: item.isOutOfStock });
    return item;
  }

  /**
   * Updates RBAC Permission Toggle (System Admin)
   */
  function toggleRbacPermission(permId, roleKey) {
    const perm = state.rbacPermissions.find(function (p) { return p.id === permId; });
    if (!perm || !perm.roles || perm.roles[roleKey] === undefined) return null;
    const beforeVal = perm.roles[roleKey];
    perm.roles[roleKey] = !beforeVal;

    addAuditLog(
      'System Admin',
      'ADMIN',
      'UPDATE_RBAC_MATRIX',
      perm.id + ' [' + roleKey + ']',
      'Thay đổi quyền [' + perm.name + '] cho vai trò ' + roleKey + ': ' + (beforeVal ? 'BẬT -> TẮT' : 'TẮT -> BẬT'),
      { permission: perm.id, role: roleKey, allowed: beforeVal },
      { permission: perm.id, role: roleKey, allowed: perm.roles[roleKey] }
    );

    saveToStorage('RBAC_UPDATED', { permId: permId, roleKey: roleKey });
    return perm;
  }

  /**
   * Checks if a role has permission; if not, tells caller Manager PIN (1234) is required
   */
  function checkPermission(permId, roleKey) {
    const r = roleKey || 'CASHIER';
    const perm = state.rbacPermissions.find(function (p) { return p.id === permId; });
    if (!perm) return { allowed: true, requirePin: false };
    const allowed = Boolean(perm.roles[r]);
    return {
      allowed: allowed,
      requirePin: !allowed && perm.requirePinIfDenied,
      managerPin: state.taxConfig.managerOverridePin || '1234',
      permissionName: perm.name
    };
  }

  /**
   * Updates Tax Configuration (8% vs 10% VAT, Deduction vs Direct HKD)
   */
  function updateTaxConfig(patch, expenses) {
    const beforeSnap = Object.assign({}, state.taxConfig);
    const afterExpenses = {};
    if (expenses !== undefined) {
      const rent = state.fixedOpexItems?.find(item => item.id === 'OPEX-01');
      const utilities = state.fixedOpexItems?.find(item => item.id === 'OPEX-02');
      if (!rent || !utilities || !Number.isSafeInteger(expenses?.rent) || expenses.rent < 0 ||
          !Number.isSafeInteger(expenses.utilities) || expenses.utilities < 0) return null;
      beforeSnap.fixedExpenses = { rent: rent.monthlyAmount, utilities: utilities.monthlyAmount };
      rent.monthlyAmount = expenses.rent;
      utilities.monthlyAmount = expenses.utilities;
      afterExpenses.fixedExpenses = { rent: rent.monthlyAmount, utilities: utilities.monthlyAmount };
    }
    Object.assign(state.taxConfig, patch);
    delete beforeSnap.managerOverridePin;
    const { managerOverridePin, ...auditedTaxConfig } = state.taxConfig;
    addAuditLog(
      'System Admin',
      'ADMIN',
      'UPDATE_TAX_CONFIG',
      'SYSTEM_TAX_ENGINE',
      'Cập nhật cấu hình Thuế: Phương pháp ' + state.taxConfig.taxMethod + ', VAT Đồ uống ' + state.taxConfig.defaultBeverageVatPct + '%, TNDN ' + state.taxConfig.citRatePct + '%',
      beforeSnap,
      { ...auditedTaxConfig, ...afterExpenses }
    );
    saveToStorage('TAX_CONFIG_UPDATED', state.taxConfig);
    return state.taxConfig;
  }

  /**
   * Updates Staff Payroll entry (e.g., overtime hours or KPI bonus) and recalculates P&L
   */
  function updateStaffPayroll(empId, patch) {
    const emp = state.staffPayroll.find(function (e) { return e.id === empId; });
    if (!emp) return null;
    const beforeSnap = Object.assign({}, emp);
    Object.assign(emp, patch);
    if (patch.overtimeHours !== undefined) {
      const stdHrs = emp.standardMonthlyHours || 208;
      const hrRate = emp.type === 'FULL_TIME' ? Math.round(emp.baseSalary / stdHrs) : emp.hourlyRate;
      emp.otPay = Math.round(Number(emp.overtimeHours) * hrRate * (emp.otMultiplier || 1.5));
    }
    addAuditLog(
      'Trần Quốc Bảo (Store Manager)',
      'MANAGER',
      'UPDATE_STAFF_PAYROLL',
      emp.code + ' (' + emp.name + ')',
      'Cập nhật bảng công & thưởng KPI nhân viên ' + emp.name,
      beforeSnap,
      emp
    );
    saveToStorage('PAYROLL_UPDATED', { empId: empId });
    return emp;
  }

  function incrementStaffBonus(empId, amount) {
    const emp = state.staffPayroll.find(entry => entry.id === empId);
    if (!emp || !Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger((emp.kpiBonus || 0) + amount)) return null;
    return updateStaffPayroll(empId, { kpiBonus: (emp.kpiBonus || 0) + amount });
  }

  /**
   * Closes current shift (Z-Report), saves archive record & resets shift counters for new shift
   */
  function openShift(openingFloatCash, cashierName = 'Thu ngân') {
    if (state.shiftInfo.status !== 'CLOSED' || !Number.isSafeInteger(openingFloatCash) || openingFloatCash < 0 || openingFloatCash > 100000000) return null;
    const openedAt = localDateTime();
    const day = openedAt.slice(0, 10);
    if (state.shiftInfo.day !== day) {
      for (const item of state.menuItems) item.soldCountToday = 0;
      for (const branch of state.branches || []) branch.dailyRevenue = 0;
    }
    state.shiftInfo = { shiftCode: 'CA-' + day + '-' + ((state.closedShiftsArchive || []).length + 1),
      cashierName, status: 'OPEN', day, openedAt, openingFloatCash, cashInDrawerExpected: openingFloatCash,
      cashSalesToday: 0, vietQrSalesToday: 0, cardSalesToday: 0, eWalletSalesToday: 0, refundsOrVoidsCount: 0, refundsOrVoidsAmount: 0 };
    saveToStorage('SHIFT_OPENED');
    return state.shiftInfo;
  }

  function closeShiftZReport(actualCountedTotal) {
    const shift = state.shiftInfo;
    if (shift.status === 'CLOSED' || state.kdsTickets.length || state.completedOrders.some(order => ['PREPARING', 'READY'].includes(order.pickupStatus)) ||
        !Number.isSafeInteger(actualCountedTotal) || actualCountedTotal < 0 || actualCountedTotal > 1000000000) return null;
    const expected = shift.cashInDrawerExpected || 0;
    const counted = Math.max(0, Math.round(Number(actualCountedTotal) || 0));
    const variance = counted - expected;

    state.closedShiftsArchive = state.closedShiftsArchive || [];
    const closedRecord = Object.assign({}, shift, {
      closedAt: localDateTime(), status: 'CLOSED',
      actualCountedCash: counted,
      variance: variance
    });
    state.closedShiftsArchive.unshift(closedRecord);

    addAuditLog(
      shift.cashierName,
      'CASHIER',
      'CLOSE_SHIFT_Z_REPORT',
      shift.shiftCode,
      'Chốt ca Z-Report & Bàn giao quỹ tiền mặt: Lý thuyết ' + formatVND(expected) + ', Thực đếm ' + formatVND(counted) + ', Chênh lệch ' + (variance >= 0 ? '+' : '') + formatVND(variance),
      { shiftCode: shift.shiftCode, expectedCash: expected },
      { shiftCode: shift.shiftCode, actualCountedCash: counted, variance: variance, status: 'CLOSED' }
    );

    state.shiftInfo = { ...closedRecord, day: shift.day || shift.openedAt?.slice(0, 10) };

    saveToStorage('SHIFT_CLOSED_Z_REPORT', closedRecord);
    return closedRecord;
  }

  function requestVatInvoice(payload) {
    const order = state.completedOrders.find(entry => entry.id === payload.orderId && entry.isSessionOrder);
    if (!order) return null;
    const existing = state.vatInvoicesIssued.find(entry => entry.orderId === order.id && entry.status === 'DEMO_REQUEST');
    if (existing) return existing;
    const record = {
      requestId: 'REQ-' + global.crypto.randomUUID(), orderId: order.id, requestedAt: localDateTime(),
      buyerCompany: payload.buyerCompany, taxCode: payload.taxCode, email: payload.email,
      amountBeforeVat: order.netBeforeTax, vatAmount: order.vatOutput, totalPayment: order.total,
      status: 'DEMO_REQUEST'
    };
    state.vatInvoicesIssued.unshift(record);
    addAuditLog('Khách tại bàn', 'CUSTOMER', 'REQUEST_INVOICE', order.id,
      'Đã ghi yêu cầu hóa đơn thử nghiệm cho ' + order.orderNumber, {}, { requestId: record.requestId });
    saveToStorage('VAT_INVOICE_REQUESTED', { requestId: record.requestId });
    return record;
  }

  function resetDemoData() {
    state = createFreshState();
    saveToStorage('DEMO_DATA_RESET', {}, true);
    return state;
  }

  const offerTiers = ['MEMBER', 'SILVER', 'GOLD', 'DIAMOND'];

  function activeOffers(cart, subtotal) {
    const today = localDateTime().slice(0, 10);
    const categories = new Set((cart.items || []).map(line => state.menuItems.find(item => item.id === line.itemId)?.iconType));
    const member = cart.sharedMember || state.loyaltyMembers.find(entry => entry.id === cart.customerId);
    return availableOffers(today).filter(offer => {
      if (subtotal < offer.minOrder) return false;
      if (offer.minimumTier && offerTiers.indexOf(member?.tier) < offerTiers.indexOf(offer.minimumTier)) return false;
      if (offer.code === 'TCH15') return categories.has('tea') || categories.has('freeze');
      if (offer.code === 'COMBOSANG') return categories.has('coffee') && categories.has('bakery');
      if (offer.code === 'VIPDIAMOND') return false; // Legacy redemption requires a points debit.
      return true;
    });
  }

  function availableOffers(today) {
    return state.vouchers.filter(offer => !offer.disabled && offer.code !== 'VIPDIAMOND' &&
      (!offer.startsOn || today >= offer.startsOn) && (!offer.endsOn || today <= offer.endsOn));
  }

  function publishedOffers(today = localDateTime().slice(0, 10)) {
    return availableOffers(today).filter(offer => !offer.minimumTier);
  }

  function saveOffer(input, originalCode) {
    const validDate = value => !value || /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
      && new Date(value).toISOString().slice(0, 10) === value;
    if (!/^[A-Z0-9_-]{2,24}$/.test(input.code) || !input.title.trim()
        || !['FIXED', 'PERCENT'].includes(input.type) || !Number.isSafeInteger(input.value) || input.value < 1
        || (input.type === 'PERCENT' && input.value > 100) || !Number.isSafeInteger(input.minOrder) || input.minOrder < 0
        || (input.minimumTier && !offerTiers.includes(input.minimumTier))
        || !validDate(input.startsOn) || !validDate(input.endsOn)
        || (input.startsOn && input.endsOn && input.startsOn > input.endsOn)) {
      throw new Error('Kiểm tra mã, mức giảm, số tiền tối thiểu và thời gian áp dụng.');
    }
    if (input.code !== originalCode && state.vouchers.some(offer => offer.code === input.code)) {
      throw new Error('Mã ưu đãi đã được dùng.');
    }
    const index = state.vouchers.findIndex(offer => offer.code === originalCode);
    const before = index < 0 ? null : state.vouchers[index];
    if (index < 0) state.vouchers.push(input);
    else state.vouchers[index] = input;
    if (originalCode && state.activeCart.voucherCode === originalCode) state.activeCart.voucherCode = input.disabled ? '' : input.code;
    addAuditLog('Quản lý cửa hàng', 'MANAGER', 'SAVE_OFFER', input.code, 'Lưu ưu đãi ' + input.code, before, input);
    saveToStorage('OFFER_UPDATED');
  }

  const productGroups = { coffee: 'Cà phê', tea: 'Trà', freeze: 'Đá xay', bakery: 'Bánh' };

  function saveCatalogItem(input, id) {
    const target = state.menuItems.find(item => item.id === id);
    const sku = input.sku.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{2,24}$/.test(sku) || !input.name.trim() || !Object.hasOwn(productGroups, input.iconType)
        || ['S', 'M', 'L'].some(size => !Number.isSafeInteger(input.prices[size]) || input.prices[size] < 1)) {
      throw new Error('Kiểm tra tên, SKU, danh mục và giá nguyên VND.');
    }
    if (state.menuItems.some(item => item.id !== id && item.sku.toUpperCase() === sku)) throw new Error('SKU đã được dùng.');
    let photoUrl = '';
    if (input.photoUrl) {
      const url = new URL(input.photoUrl);
      if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Ảnh món cần địa chỉ HTTPS.');
      photoUrl = url.href;
    }
    const template = state.menuItems.find(item => item.id === input.templateId);
    const recipe = template || target;
    if (!recipe?.bomBaseM?.length || (recipe.iconType === 'bakery') !== (input.iconType === 'bakery')) {
      throw new Error('Chọn định lượng của một món cùng loại đồ uống hoặc bánh.');
    }
    const patch = {
      name: input.name.trim(), sku, iconType: input.iconType, category: recipe.iconType === input.iconType
        ? recipe.category : productGroups[input.iconType],
      prices: input.iconType === 'bakery' ? { S: input.prices.M, M: input.prices.M, L: input.prices.M } : input.prices,
      photoUrl, description: input.description === undefined ? (target?.description || '') : String(input.description).trim().slice(0,500),
      bomBaseM: structuredClone(recipe.bomBaseM), semiFinishedBatchId: recipe.semiFinishedBatchId || null
    };
    const before = target && { ...target };
    const saved = target ? Object.assign(target, patch)
      : { ...patch, id: 'MNU-' + global.crypto.randomUUID(), shortcut: sku.toLowerCase(), soldCountToday: 0, historicalBaseSoldCount: 0 };
    if (!target) state.menuItems.push(saved);
    addAuditLog('Quản lý cửa hàng', 'MANAGER', 'SAVE_CATALOG_ITEM', saved.id, 'Lưu món ' + saved.name, before, saved);
    saveToStorage('CATALOG_UPDATED');
  }

  function setProductArchived(id, archived) {
    const item = state.menuItems.find(entry => entry.id === id);
    if (!item || typeof archived !== 'boolean') return null;
    const before = Boolean(item.archived);
    if (before === archived) return item;
    item.archived = archived;
    addAuditLog('Quản lý cửa hàng', 'MANAGER', 'SET_PRODUCT_ARCHIVED', id, (archived ? 'Ẩn món ' : 'Mở bán ') + item.name,
      { archived: before }, { archived });
    saveToStorage('CATALOG_UPDATED');
  }

  function updateCatalogRecipe(id, expected, entries) {
    const item = state.menuItems.find(product => product.id === id);
    if (!item || JSON.stringify(item.bomBaseM) !== JSON.stringify(expected) ||
        !Array.isArray(entries) || !entries.length || entries.length > 30) return null;
    const used = new Set();
    const recipe = [];
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object') return null;
      const { rawId, qty, isSugarAdjustable } = entry;
      const raw = getRawMaterialById(rawId);
      if (!raw || used.has(rawId) || !Number.isFinite(qty) || qty < 0.01 || qty > 100000 ||
          Math.abs(qty * 100 - Math.round(qty * 100)) > 1e-8 || typeof isSugarAdjustable !== 'boolean') return null;
      used.add(rawId);
      const existing = item.bomBaseM.find(line => line.rawId === rawId);
      recipe.push({ ...existing, rawId, qty, isSugarAdjustable, unit:raw.recipeUnit });
    }
    const before = item.bomBaseM;
    item.bomBaseM = recipe;
    addAuditLog('Quản lý cửa hàng', 'MANAGER', 'UPDATE_CATALOG_RECIPE', id, 'Sửa định lượng món ' + item.name, { recipe:before }, { recipe });
    saveToStorage('CATALOG_UPDATED');
    return item;
  }

  function updateIngredientProfile(id, input) {
    const raw = getRawMaterialById(id);
    const groups = new Set(state.rawMaterials.map(material => material.category));
    if (!raw || !groups.has(input.category) || !Number.isFinite(input.minThreshold) || input.minThreshold < 0 || input.minThreshold > 100000) {
      throw new Error('Chọn nhóm và nhập ngưỡng tồn hợp lệ.');
    }
    const before = { category: raw.category, minThreshold: raw.minThreshold, supplierName: raw.supplierName };
    const patch = { category: input.category, minThreshold: input.minThreshold, supplierName: String(input.supplierName || '').trim().slice(0,120) };
    Object.assign(raw, patch);
    addAuditLog('Quản lý cửa hàng','MANAGER','INGREDIENT_PROFILE',id,'Đã cập nhật phân loại hoặc ngưỡng tồn.',before,patch);
    saveToStorage('INGREDIENT_UPDATED');
    return raw;
  }

  const settingDefaults = { storeName: 'Quầy Cà Phê', branchName: 'CN01 · Nguyễn Huệ', bankBin: '', bankAccount: '',
    bankOwner: '', bankName: '', tagline: '', chipCount: 30, minPrepMinutes: 4 };

  function saveStoreSettings(settings, expected) {
    const current = { ...settingDefaults, ...state.storeSettings };
    if (expected) {
      for (const field of Object.keys(settings)) {
        if (!Object.hasOwn(settingDefaults, field) || !Object.hasOwn(expected, field) || String(current[field]) !== String(expected[field])) return null;
      }
      settings = { ...current, ...settings };
    }
    const normalized = {};
    for (const [field, limit] of Object.entries({ storeName: 80, branchName: 80, bankBin: 6, bankAccount: 19, bankOwner: 80, bankName: 60, tagline: 100 })) {
      normalized[field] = String(settings?.[field] || '').trim().slice(0, limit);
    }
    normalized.chipCount = Number(settings?.chipCount || 30);
    normalized.minPrepMinutes = Number(settings?.minPrepMinutes || 4);
    const { bankBin, bankAccount, bankOwner } = normalized;
    if (!normalized.storeName || !normalized.branchName ||
        ((bankBin || bankAccount || bankOwner) && (!/^\d{6}$/.test(bankBin) || !/^\d{4,19}$/.test(bankAccount) || !bankOwner)) ||
        !Number.isInteger(normalized.chipCount) || normalized.chipCount < 1 || normalized.chipCount > 99 ||
        !Number.isInteger(normalized.minPrepMinutes) || normalized.minPrepMinutes < 1 || normalized.minPrepMinutes > 60 ||
        state.completedOrders.some(order => ['PREPARING', 'READY'].includes(order.pickupStatus) && order.buzzerNumber > normalized.chipCount)) return null;
    const fields = Object.keys(normalized).filter(field => current[field] !== normalized[field]);
    const auditFields = value => Object.fromEntries(fields.map(field => [
      field, ['bankBin', 'bankAccount', 'bankOwner'].includes(field) ? (value[field] ? 'Đã cấu hình' : 'Chưa cấu hình') : value[field]
    ]));
    state.storeSettings = normalized;
    if (fields.length) addAuditLog('Quản trị viên', 'ADMIN', 'SAVE_STORE_SETTINGS', 'STORE_SETTINGS',
      'Lưu cài đặt cửa hàng (' + fields.join(', ') + ')', auditFields(current), auditFields(normalized));
    saveToStorage('SETTINGS_UPDATED');
    return normalized;
  }

  function saveDelivery(id, patch) {
    const order = state.completedOrders.find(entry => entry.id === id && ['GRABFOOD', 'SHOPEEFOOD'].includes(entry.channel));
    if (!order) throw new Error('Không tìm thấy đơn giao hàng.');
    state.delivery ||= {};
    const current = state.delivery[id] || {
      status: state.kdsTickets.some(ticket => ticket.orderId === id) ? 'PREPARING' : 'HISTORY'
    };
    if (patch.status) throw new Error('Báo chip và xác nhận bàn giao theo trạng thái đơn.');
    state.delivery[id] = { ...current, ...patch, updatedAt: localDateTime() };
    saveToStorage('DELIVERY_UPDATED');
  }

  function acknowledgeLoyalty(id) {
    const order = state.completedOrders.find(entry => entry.id === id);
    if (!order || order.loyaltySynced) return;
    order.loyaltySynced = true;
    saveToStorage('LOYALTY_SYNCED');
  }

  // Expose Public API on window.FnBDB
  global.FnBDB = {
    initialize: initialize,
    replaceFromCloud: function (next) {
      cloudMode = true;
      state = next;
      notifySubscribers('CLOUD_SYNC', {});
    },
    getState: function () { return state; },
    getLastOrderError: function () { return lastOrderError; },
    subscribe: function (callback) {
      if (typeof callback === 'function') {
        subscribers.add(callback);
        return function () { subscribers.delete(callback); };
      }
      return function () {};
    },
    formatVND: formatVND,
    resetDemoData: resetDemoData,
    pickupEstimate, pickupChipOptions, collectPickup, setOrderPriority, notifyPickup, refundOrder, openShift, publishedOffers, upsertDemoMember, holdCart, restoreHeldCart, deleteHeldCart,
    activeOffers, saveOffer, updateIngredientProfile, saveCatalogItem, setProductArchived, updateCatalogRecipe, saveStoreSettings, saveDelivery, acknowledgeLoyalty,

    // Calculators
    calculateItemRecipeCost: calculateItemRecipeCost,
    getMenuWithDynamicCosting: getMenuWithDynamicCosting,
    getInventoryAndMarketAnalysis: getInventoryAndMarketAnalysis,
    getPayrollSummary: getPayrollSummary,
    calculatePnLReport: calculatePnLReport,
    computeCartSummary: computeCartSummary,
    customerOrderPricing,
    getActiveCartSummary: getActiveCartSummary,
    buildCupStickersForOrder: buildCupStickersForOrder,

    // Mutations & Actions
    addToCart: addToCart,
    updateCartItem: updateCartItem,
    removeCartItem: removeCartItem,
    setCartMeta: setCartMeta,
    clearCart: clearCart,
    checkoutActiveCart: checkoutActiveCart,
    checkoutCustomOrder: checkoutCustomOrder,
    closeShiftZReport: closeShiftZReport,
    updateRawMaterialMarketPrice: updateRawMaterialMarketPrice,
    createPurchaseOrderReceipt: createPurchaseOrderReceipt,
    recordInventoryWasteOrStocktake: recordInventoryWasteOrStocktake,
    reconcileStocktake,
    bumpKdsTicket: bumpKdsTicket,
    toggleMenuItemOutOfStock: toggleMenuItemOutOfStock,
    toggleRbacPermission: toggleRbacPermission,
    checkPermission: checkPermission,
    updateTaxConfig: updateTaxConfig,
    updateStaffPayroll: updateStaffPayroll,
    incrementStaffBonus,
    requestVatInvoice: requestVatInvoice,
    addAuditLog: addAuditLog,
    recordCashDrawerRequest: recordCashDrawerRequest
  };

})(typeof window !== 'undefined' ? window : globalThis);
