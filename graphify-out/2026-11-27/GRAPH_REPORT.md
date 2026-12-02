# Graph Report - safar-gold  (2026-11-27)

## Corpus Check
- 216 files · ~104,469 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 29 file(s) not represented in the graph (top: (none) 22, .example 2, .ico 2)

## Summary
- 1282 nodes · 2802 edges · 95 communities (74 shown, 21 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 9 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `fafb30a1`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- getAllGoldTypes
- AdminHargaClient.tsx
- (public)/page.tsx
- order-lifecycle.ts
- operational-analytics.ts
- permissions.ts
- OrdersClient.tsx
- admin/cs-performance/route.ts
- TabbedPricelist.tsx
- smoke-v17.mts
- Calculator.tsx
- PriceApprovalPanel
- tentang/page.tsx
- OrdersClient
- server-user.ts
- App Icon
- README.md
- proxy.ts
- Safar Gold — Spesifikasi awal perombakan V1
- Safar Gold: stack research
- postcss.config.mjs
- import_historis.py
- EODClient.tsx
- About Us Hero Image
- Safar Gold Store Interior Hero
- UsersClient
- PriceChart.tsx
- Spec: Order Lifecycle Hardening
- next
- Stock Modal Design
- plan.md
- Pekerjaan Selesai
- Q: Analisa CodeGraph dan Graphify untuk project ini dan propose kesimpulannya
- Q: Apakah lifecycle order create edit cancel konsisten?
- package.json
- InvoiceDownloadButton.tsx
- JenisEmasClient.tsx
- composer.json
- User
- safar-operations/package.json
- internalServerError
- migration.sql
- admin-input.ts
- (public)/harga/page.tsx
- Q: Scraping tool apa untuk fallback XAU XAG dan XPD?
- Spec: Dashboard Performa CS
- Migrasi v17 — Proteksi Data Operasional dan Pelanggan
- Analytics Chart Visual System
- Q: Task todo.md mana yang penting dikerjakan lebih dahulu tanpa overengineering?
- Stock Correction
- Illuminate\Database\Schema\Blueprint
- vitest
- eod/route.ts
- Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa
- publish-prices/route.ts
- requireCapability
- scrape-antam/route.ts
- requireRole
- admin/page.tsx
- gold-api.ts
- Gold Type Modal Design
- bootstrap/app.php
- normalizeAppRole
- OperationalAnalytics.tsx
- stock-adjustment.ts
- konten/page.tsx
- laporan/page.tsx
- orders/route.ts
- PelangganClient.tsx
- order-cart-presentation.ts
- TestCase
- Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?
- AppServiceProvider
- Q: Apalagi untuk selanjutnya?
- app/layout.tsx
- react
- logging.php
- PelangganClient
- console.php
- ExampleTest
- artisan
- web.php
- Controller.php
- SAFAR-STATUS.md
- createAnonClient

## God Nodes (most connected - your core abstractions)
1. `internalServerError()` - 74 edges
2. `createAdminClient()` - 66 edges
3. `next` - 65 edges
4. `validationError()` - 48 edges
5. `requireCapability()` - 43 edges
6. `hasCapability()` - 38 edges
7. `react` - 36 edges
8. `requireRole()` - 33 edges
9. `vitest` - 31 edges
10. `formatRupiah()` - 28 edges

## Surprising Connections (you probably didn't know these)
- `Layout / shell` --references--> `main()`  [INFERRED]
  DESIGN.md → scripts/smoke-v17.mts
- `State patterns` --references--> `AdminSkeleton()`  [INFERRED]
  DESIGN.md → src/components/admin/AdminSkeleton.tsx
- `Hardening Autentikasi dan Otorisasi API` --references--> `requireUser()`  [INFERRED]
  tasks/todo.md → src/lib/supabase/server-user.ts
- `Hardening Autentikasi dan Otorisasi API` --references--> `requireRole()`  [INFERRED]
  tasks/todo.md → src/lib/supabase/server-user.ts
- `Favicon Logo` --semantically_similar_to--> `App Icon`  [INFERRED] [semantically similar]
  public/favicon.png → src/app/icon.png

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Brand Identity Assets** — public_favicon_png, public_logo_1_webp, src_app_icon_png [EXTRACTED 0.90]
- **UI Vector Icons** — public_file_svg, public_globe_svg, public_window_svg [INFERRED 0.70]

## Communities (95 total, 21 thin omitted)

### Community 0 - "getAllGoldTypes"
Cohesion: 0.18
Nodes (12): AdminHargaPage(), dynamic, dynamic, JenisEmasPage(), dynamic, metadata, OrdersPage(), dynamic (+4 more)

### Community 1 - "AdminHargaClient.tsx"
Cohesion: 0.22
Nodes (9): AdminHargaClient(), formatPrice(), getPrice(), getPriceLabel(), isBuyable(), formatRupiahClient(), MODE_TABS, ModeModal() (+1 more)

### Community 2 - "(public)/page.tsx"
Cohesion: 0.08
Nodes (37): ref_fs, ref_path, ref_server_only, PublicLayout(), dynamic, HomePage(), metadata, BackToTop() (+29 more)

### Community 3 - "order-lifecycle.ts"
Cohesion: 0.24
Nodes (11): boundedOptionalText(), canGenerateEod(), canManageOrders(), finitePositive(), optionalBoundedInteger(), optionalText(), OrderItemInput, OrderType (+3 more)

### Community 4 - "operational-analytics.ts"
Cohesion: 0.19
Nodes (16): addDay(), dynamic, GET(), aggregateCustomerSources(), aggregateStockAnalytics(), bucket(), CustomerSourceAnalyticsResult, CustomerSourceOrder (+8 more)

### Community 5 - "permissions.ts"
Cohesion: 0.19
Nodes (18): dynamic, InvoicePage(), Context, DELETE(), dynamic, getErrorMessage(), orderNotFound(), PUT() (+10 more)

### Community 6 - "OrdersClient.tsx"
Cohesion: 0.18
Nodes (10): BUYBACK_CATEGORIES, CartItem, CustomerLookup, LM_PRODUCTS, Order, OrderDetail, TODO: add brand selector UI for buyback if needed, RegionOption (+2 more)

### Community 7 - "admin/cs-performance/route.ts"
Cohesion: 0.10
Nodes (27): addDays(), dynamic, GET(), isValidDate(), wibToday(), addDays(), dynamic, GET() (+19 more)

### Community 8 - "TabbedPricelist.tsx"
Cohesion: 0.21
Nodes (10): CATEGORY_LABELS, formatRupiah(), PreviewItem, PricePreviewModal(), PricePreviewModalProps, CATEGORIES, BB_LM_ORDER, BB_LOGAM_ORDER (+2 more)

### Community 9 - "smoke-v17.mts"
Cohesion: 0.06
Nodes (35): Buttons, Component vocabulary, DESIGN.md — Safar Gold "Atelier", Design tokens, Fonts, Layout / shell, Radius scale, Shadows (+27 more)

### Community 10 - "Calculator.tsx"
Cohesion: 0.27
Nodes (9): Calculator(), switchTransaction(), CATEGORY_LABELS, formatRupiahClient(), quickQty, quickWeights, SELL_CATEGORY_ORDER, orderIndex() (+1 more)

### Community 11 - "PriceApprovalPanel"
Cohesion: 0.18
Nodes (7): PreviewPriceItem, PriceApprovalPanel(), cleanNumber(), handleSaveAntamPrice(), handleSaveGlobalGoldPrice(), handleScrapeAntam(), Props

### Community 12 - "tentang/page.tsx"
Cohesion: 0.40
Nodes (3): metadata, timeline, values

### Community 13 - "OrdersClient"
Cohesion: 0.14
Nodes (7): OrdersClient(), applyLookup(), fetchOrders(), handleSubmit(), openEdit(), resetForm(), titleCase()

### Community 14 - "server-user.ts"
Cohesion: 0.14
Nodes (20): AnalyticsPage(), dynamic, metadata, dynamic, EODPage(), metadata, dynamic, metadata (+12 more)

### Community 15 - "App Icon"
Cohesion: 0.67
Nodes (3): Favicon Logo, Safar Gold Logo, App Icon

### Community 16 - "README.md"
Cohesion: 0.20
Nodes (7): About Laravel, Agentic Development, Code of Conduct, Contributing, Learning Laravel, License, Security Vulnerabilities

### Community 17 - "proxy.ts"
Cohesion: 0.33
Nodes (4): @supabase/ssr, requiredCapabilityForAdminPage(), config, proxy()

### Community 18 - "Safar Gold — Spesifikasi awal perombakan V1"
Cohesion: 0.07
Nodes (27): Alur layanan yang perlu dibangun, Keputusan sebelum pengembangan, Perangkat yang dicatat, Persiapan grand opening, Peta fitur inti, Hal yang tidak boleh diasumsikan selesai, Rencana implementasi Safar Gold V1, Tahap 1 — fondasi terisolasi (+19 more)

### Community 19 - "Safar Gold: stack research"
Cohesion: 0.40
Nodes (4): Data and operations, Decisions before committing, Recommendation, Safar Gold: stack research

### Community 21 - "import_historis.py"
Cohesion: 0.29
Nodes (5): json, openpyxl, os, sys, urllib_request

### Community 22 - "EODClient.tsx"
Cohesion: 0.32
Nodes (7): Breakdown, EOD, EODClient(), handleGenerate(), load(), formatDate(), StockSnapshot

### Community 28 - "UsersClient"
Cohesion: 0.17
Nodes (8): dynamic, metadata, UsersPage(), UserRow, UsersClient(), handleSave(), openAdd(), resetForm()

### Community 29 - "PriceChart.tsx"
Cohesion: 0.21
Nodes (10): crosshairPlugin, formatCompact(), formatDateLabel(), formatRupiah(), HistoryRow, periods, PriceChart(), SERIES (+2 more)

### Community 30 - "Spec: Order Lifecycle Hardening"
Cohesion: 0.12
Nodes (16): Boundaries, Cancel, Code Style, Commands, Create, Edit, EOD, Objective (+8 more)

### Community 31 - "next"
Cohesion: 0.10
Nodes (14): nextConfig, next, dynamic, GET(), dynamic, OrderItemQuantity, dynamic, dynamic (+6 more)

### Community 32 - "Stock Modal Design"
Cohesion: 0.29
Nodes (6): Adjustment, Correction, Direction, Minimum Stock, Shared Shell, Stock Modal Design

### Community 34 - "Pekerjaan Selesai"
Cohesion: 0.06
Nodes (31): Backlog Audit Pre-Deployment, Browser, Accessibility, dan Performance, CI/CD dan Release Safety, Dashboard Analitik, Dashboard Performa CS, Definition of Done Backlog, Dependency Security, Error Handling dan Observability (+23 more)

### Community 35 - "Q: Analisa CodeGraph dan Graphify untuk project ini dan propose kesimpulannya"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Analisa CodeGraph dan Graphify untuk project ini dan propose kesimpulannya, Source Nodes

### Community 36 - "Q: Apakah lifecycle order create edit cancel konsisten?"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Apakah lifecycle order create edit cancel konsisten?, Source Nodes

### Community 37 - "package.json"
Cohesion: 0.04
Nodes (44): eslintConfig, dependencies, chart.js, html2canvas, jspdf, next, react, react-chartjs-2 (+36 more)

### Community 38 - "InvoiceDownloadButton.tsx"
Cohesion: 0.25
Nodes (6): html2canvas, jspdf, InvoiceDownloadButton(), downloadPdf(), Props, safeFilename()

### Community 39 - "JenisEmasClient.tsx"
Cohesion: 0.09
Nodes (15): CATEGORIES, emptyForm, FormData, FormModal(), getCategoryLabel(), JenisEmasClient(), nameToSlug(), BRAND_OPTIONS (+7 more)

### Community 40 - "composer.json"
Cohesion: 0.04
Nodes (47): pestphp/pest-plugin, php-http/discovery, autoload, autoload-dev, psr-4, psr-4, config, allow-plugins (+39 more)

### Community 41 - "User"
Cohesion: 0.10
Nodes (15): Illuminate\Database\Console\Seeds\WithoutModelEvents, Illuminate\Database\Eloquent\Attributes\Fillable, Illuminate\Database\Eloquent\Attributes\Hidden, Illuminate\Database\Eloquent\Factories\Factory, Illuminate\Database\Eloquent\Factories\HasFactory, Illuminate\Database\Seeder, Illuminate\Foundation\Auth\User, Illuminate\Notifications\Notifiable (+7 more)

### Community 42 - "safar-operations/package.json"
Cohesion: 0.10
Nodes (20): concurrently, @laravel/multiplex, laravel-vite-plugin, @tailwindcss/vite, vite, devDependencies, concurrently, laravel-vite-plugin (+12 more)

### Community 43 - "internalServerError"
Cohesion: 0.17
Nodes (25): GET(), GET(), GET(), POST(), dynamic, POST(), dynamic, POST() (+17 more)

### Community 44 - "migration.sql"
Cohesion: 0.13
Nodes (25): idx_price_date, idx_price_type_date, idx_stock_brand, idx_stock_movements_brand, idx_stock_movements_correction_of, idx_stock_movements_created_by, public.adjust_stock_atomic(), public.app_settings (+17 more)

### Community 45 - "admin-input.ts"
Cohesion: 0.11
Nodes (33): AdminUserCreateInput, AdminUserRole, AdminUserUpdateInput, CustomerMutationInput, DailyReportRange, GOLD_TYPE_CATEGORIES, GoldTypeCategory, GoldTypeCreateInput (+25 more)

### Community 46 - "(public)/harga/page.tsx"
Cohesion: 0.39
Nodes (6): dynamic, HargaPage(), metadata, LegalNotice(), TabbedPricelist(), getPriceHistory()

### Community 47 - "Q: Scraping tool apa untuk fallback XAU XAG dan XPD?"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Scraping tool apa untuk fallback XAU XAG dan XPD?, Source Nodes

### Community 48 - "Spec: Dashboard Performa CS"
Cohesion: 0.18
Nodes (10): Admin Team View, Boundaries, Code Style, Objective, Open Questions, Project Structure, Spec: Dashboard Performa CS, Success Criteria (+2 more)

### Community 49 - "Migrasi v17 — Proteksi Data Operasional dan Pelanggan"
Cohesion: 0.25
Nodes (7): Bukti verifikasi, Eksekusi, Migrasi v17 — Proteksi Data Operasional dan Pelanggan, Prasyarat, Rollback dan forward-fix, Smoke test otomatis, Verifikasi database

### Community 50 - "Analytics Chart Visual System"
Cohesion: 0.40
Nodes (4): Analytics Chart Visual System, Applied Views, Direction, Shared Rules

### Community 51 - "Q: Task todo.md mana yang penting dikerjakan lebih dahulu tanpa overengineering?"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Task todo.md mana yang penting dikerjakan lebih dahulu tanpa overengineering?, Source Nodes

### Community 52 - "Stock Correction"
Cohesion: 0.33
Nodes (5): Acceptance, Objective, Rules, Stock Correction, User Interface

### Community 53 - "Illuminate\Database\Schema\Blueprint"
Cohesion: 0.16
Nodes (11): Illuminate\Database\Migrations\Migration, Illuminate\Database\Schema\Blueprint, Illuminate\Support\Facades\Schema, {closure#1}(), {closure#2}(), {closure#3}(), {closure#1}(), {closure#2}() (+3 more)

### Community 54 - "vitest"
Cohesion: 0.18
Nodes (13): vitest, POST(), DELETE(), PUT(), POST(), parseGoldTypeDeleteInput(), parseGoldTypeModesInput(), createGoldType() (+5 more)

### Community 55 - "eod/route.ts"
Cohesion: 0.14
Nodes (15): dynamic, EodOrder, EodOrderItem, GoldTypeCat, POST(), StockSnapshotRow, wibDateStr(), POST() (+7 more)

### Community 56 - "Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa, Source Nodes

### Community 57 - "publish-prices/route.ts"
Cohesion: 0.26
Nodes (15): dynamic, POST(), dynamic, POST(), dynamic, POST(), parsePriceInput(), calculatePrices() (+7 more)

### Community 58 - "requireCapability"
Cohesion: 0.27
Nodes (13): dynamic, GET(), dynamic, GET(), dynamic, GET(), POST(), parseCustomerInput() (+5 more)

### Community 59 - "scrape-antam/route.ts"
Cohesion: 0.24
Nodes (9): ref_node_crypto, dynamic, GET(), POST(), run(), hasValidCronSecret(), requireCronOrAdmin(), adminAuth (+1 more)

### Community 60 - "requireRole"
Cohesion: 0.32
Nodes (10): authErrorCode(), authProviderError(), DELETE(), dynamic, GET(), POST(), PUT(), requireRole() (+2 more)

### Community 61 - "admin/page.tsx"
Cohesion: 0.26
Nodes (9): State patterns, AdminLoading(), AdminDashboard(), DashboardError(), dynamic, StatCard(), TrendIndicator(), AdminSkeleton() (+1 more)

### Community 62 - "gold-api.ts"
Cohesion: 0.15
Nodes (24): dynamic, GET(), AppSettingRow, ComputedPrice, ComputePricesParams, CustomerInput, fetchAllFallbackPrices(), fetchBiJisdorRate() (+16 more)

### Community 63 - "Gold Type Modal Design"
Cohesion: 0.40
Nodes (4): Add and Edit, Delete, Gold Type Modal Design, Shared Language

### Community 64 - "bootstrap/app.php"
Cohesion: 0.33
Nodes (7): Illuminate\Foundation\Application, Illuminate\Foundation\Configuration\Exceptions, Illuminate\Foundation\Configuration\Middleware, Illuminate\Http\Request, {closure#1}(), {closure#2}(), {closure#3}()

### Community 65 - "normalizeAppRole"
Cohesion: 0.18
Nodes (18): fetchRole(), AdminLoginPage(), handleSubmit(), loadData(), AdminLayout(), fetchUser(), getPageMeta(), pageMeta (+10 more)

### Community 66 - "OperationalAnalytics.tsx"
Cohesion: 0.05
Nodes (81): chart.js, react-chartjs-2, AnalyticsCharts(), countOptions, fullMoney, horizontalMoneyOptions, lineOptions, tooltipBase (+73 more)

### Community 67 - "stock-adjustment.ts"
Cohesion: 0.31
Nodes (12): brandName(), canManageStock(), goldTypeId(), integerInRange(), parseStockAdjustment(), parseStockCorrection(), parseStockMinimum(), requiredText() (+4 more)

### Community 68 - "konten/page.tsx"
Cohesion: 0.31
Nodes (5): AdminKontenClient(), AdminKontenPage(), dynamic, getHeroContent(), HeroContent

### Community 69 - "laporan/page.tsx"
Cohesion: 0.28
Nodes (6): DailySummary, LaporanClient(), StockRow, dynamic, LaporanPage(), metadata

### Community 70 - "orders/route.ts"
Cohesion: 0.25
Nodes (6): dynamic, GET(), adminAuth, context, mocks, validPayload

### Community 71 - "PelangganClient.tsx"
Cohesion: 0.39
Nodes (6): Customer, CustomerOrder, buildAddress(), InvoiceOrder, InvoiceSettings, OrderInvoice()

### Community 72 - "order-cart-presentation.ts"
Cohesion: 0.32
Nodes (6): currencyFormatter, formatOrderAddress(), getOrderItemDetails(), numberFormatter, OrderAddressInput, OrderItemDetailInput

### Community 73 - "TestCase"
Cohesion: 0.47
Nodes (3): Illuminate\Foundation\Testing\TestCase, ExampleTest, TestCase

### Community 74 - "Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?, Source Nodes

### Community 76 - "Q: Apalagi untuk selanjutnya?"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Apalagi untuk selanjutnya?, Source Nodes

### Community 77 - "app/layout.tsx"
Cohesion: 0.47
Nodes (4): src_app_globals, metadata, RootLayout(), NavigationEvents()

### Community 78 - "react"
Cohesion: 0.25
Nodes (5): react, SignaturePad(), getPos(), move(), start()

### Community 79 - "logging.php"
Cohesion: 0.40
Nodes (4): Monolog\Handler\NullHandler, Monolog\Handler\StreamHandler, Monolog\Handler\SyslogUdpHandler, Monolog\Processor\PsrLogMessageProcessor

### Community 80 - "PelangganClient"
Cohesion: 0.22
Nodes (4): PelangganClient(), Purchase, summarizeCustomerPurchases(), formatDate()

### Community 87 - "createAnonClient"
Cohesion: 0.25
Nodes (7): @supabase/supabase-js, loadSettings(), AdminPengaturanClient(), AdminPengaturanPage(), dynamic, getTodayPrices(), createAnonClient()

## Knowledge Gaps
- **457 isolated node(s):** `eslintConfig`, `nextConfig`, `name`, `version`, `private` (+452 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 603 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **21 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `getAllGoldTypes`, `(public)/page.tsx`, `operational-analytics.ts`, `permissions.ts`, `admin/cs-performance/route.ts`, `tentang/page.tsx`, `server-user.ts`, `proxy.ts`, `UsersClient`, `package.json`, `internalServerError`, `(public)/harga/page.tsx`, `vitest`, `eod/route.ts`, `publish-prices/route.ts`, `requireCapability`, `scrape-antam/route.ts`, `requireRole`, `admin/page.tsx`, `gold-api.ts`, `normalizeAppRole`, `OperationalAnalytics.tsx`, `laporan/page.tsx`, `orders/route.ts`, `app/layout.tsx`?**
  _High betweenness centrality (0.126) - this node is a cross-community bridge._
- **Why does `react` connect `react` to `AdminHargaClient.tsx`, `(public)/page.tsx`, `OrdersClient.tsx`, `TabbedPricelist.tsx`, `Calculator.tsx`, `PriceApprovalPanel`, `server-user.ts`, `EODClient.tsx`, `UsersClient`, `PriceChart.tsx`, `package.json`, `InvoiceDownloadButton.tsx`, `JenisEmasClient.tsx`, `admin/page.tsx`, `normalizeAppRole`, `OperationalAnalytics.tsx`, `konten/page.tsx`, `laporan/page.tsx`, `PelangganClient.tsx`, `app/layout.tsx`, `createAnonClient`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **Why does `Hardening Autentikasi dan Otorisasi API` connect `Pekerjaan Selesai` to `requireRole`, `server-user.ts`?**
  _High betweenness centrality (0.037) - this node is a cross-community bridge._
- **What connects `eslintConfig`, `nextConfig`, `name` to the rest of the system?**
  _457 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `(public)/page.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.07878787878787878 - nodes in this community are weakly interconnected._
- **Should `admin/cs-performance/route.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10252100840336134 - nodes in this community are weakly interconnected._
- **Should `smoke-v17.mts` be split into smaller, more focused modules?**
  _Cohesion score 0.06448202959830866 - nodes in this community are weakly interconnected._