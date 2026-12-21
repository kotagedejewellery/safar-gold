# Graph Report - safar-gold  (2026-12-18)

## Corpus Check
- 486 files · ~618,138 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 14 file(s) not represented in the graph (top: (none) 6, .css 4, .woff2 2)

## Summary
- 2792 nodes · 6202 edges · 197 communities (147 shown, 50 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 220 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ee59bb7e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Pekerjaan Selesai
- openpyxl
- ref_fs
- os
- test-inspection-devices-ui.mjs
- ref_node_url
- ref_path
- ref_server_only
- sys
- ringkasan-harian/+page.svelte
- urllib_request
- Product
- queue_tickets
- sv
- CustomerIdentity.svelte
- usulan-ikon-kios-tv.md
- app.d.ts
- Safar Gold — Spesifikasi awal perombakan V1
- Safar Gold: stack research
- json
- market-prices.ts
- test-cs-customer-ui.mjs
- routes/+page.svelte
- test-sale-agreement-ui.mjs
- []
- Stock Modal Design
- plan.md
- Q: Analisa CodeGraph dan Graphify untuk project ini dan propose kesimpulannya
- Q: Apakah lifecycle order create edit cancel konsisten?
- service_sessions
- "user"
- service_items
- 002_auth.sql
- service_desk_assignments
- package.json
- inspection_consent_publications
- supabase-migration.sql
- transaction_versions
- test-desk-tablet-ui.mjs
- Q: Scraping tool apa untuk fallback XAU XAG dan XPD?
- Spec: Dashboard Performa CS
- Migrasi v17 — Proteksi Data Operasional dan Pelanggan
- Analytics Chart Visual System
- Q: Task todo.md mana yang penting dikerjakan lebih dahulu tanpa overengineering?
- Stock Correction
- test-full-journey-ui.mjs
- test-daily-summary-ui.mjs
- ref_node_crypto
- Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa
- #lib/QueueIcon.svelte
- Modul pelayanan CS dan tablet pelanggan: kebutuhan V1
- documents.ts
- customer-profile.ts
- processing-handovers.ts
- Gold Type Modal Design
- tutup-kas/+page.svelte
- svelte
- lib/price-display.ts
- Kebijakan data pelanggan (CRM)
- reference-price-formula.ts
- brief-analisis-proyek.md
- harga/+page.svelte
- auth.ts
- argvinput
- deploy-production.sh
- Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?
- 046_desk_tablets.sql
- Q: Apalagi untuk selanjutnya?
- test-queue-list-ui.mjs
- src_app_globals
- waitForLoginHydration
- tv/+page.svelte
- Spec: Order Lifecycle Hardening
- Fondasi transaksi dan dokumen Safar Gold V1
- application
- test-inspection-transparency-ui.mjs
- portrait-video.test.ts
- Pengalihan sesi pelayanan
- authPool
- test-landing-ui.mjs
- graphql.ts
- usulan-tiga-referensi-antrean.md
- test-transaction-detail-ui.mjs
- Pemasangan server kamera alat
- test-finance-payment-ui.mjs
- users.test.ts
- 044_customer_data_requests.sql
- test-camera-pilot-ui.mjs
- CSDesk.svelte
- inspection-devices.test.ts
- test-admin-running-ui.mjs
- customer-confirmations.ts
- test-tv-ui.mjs
- Deployment Safar Gold
- antrean/+page.svelte
- test-users-ui.mjs
- reference-prices.ts
- test-session-transfer-ui.mjs
- price-groups.ts
- StockCatalog.svelte
- test-review-recap-ui.mjs
- allKeys
- test-queue-recall-ui.mjs
- serah-terima/[id]/+page.svelte
- test-service-review-ui.mjs
- routes/pelanggan/+page.svelte
- customer-confirmations.test.ts
- deployment.md
- document-links.ts
- payment_requests
- akad.ts
- price-pages.ts
- test-customer-confirmation-ui.mjs
- test-stock-ui.mjs
- test-customer-tablet-layout-ui.mjs
- market_price_snapshots
- test-market-prices-ui.mjs
- item-photos/+server.ts
- customer-inspection.ts
- customer-session-refresh.ts
- Uji coba kamera alat uji
- tick
- signature.ts
- ui-login-hydration.mjs
- SessionTransfer.svelte
- InspectionNotes.svelte
- Backup dan pemulihan PostgreSQL Safar Gold
- tv-layouts.ts
- Daftar periksa grand opening Safar Gold
- processing.ts
- tv-links.ts
- test-account-ui.mjs
- #lib/admin-workspace.css
- purchase.ts
- #lib/assets/safar-logo.webp
- item-price.ts
- review-format.ts
- sale-agreements.ts
- ref_node_child_process
- test-video-page-ui.mjs
- payments.test.ts
- DeskAssignment.svelte
- kios/+page.svelte
- 071_processing_handovers.sql
- PureGold.svelte
- test-consent-texts-ui.mjs
- test-desks-page-ui.mjs
- test-kiosk-logout.mjs
- device_reservations
- processing-client.ts
- test-cs-cancel-ui.mjs
- better-auth
- lib/tablet/PurchaseCalculator.svelte
- test-admin-ui.mjs
- test-cs-stage-ui.mjs
- test-kiosk-password-visibility.mjs
- portrait_videos
- ref_node_fs
- price-stamp.ts
- reference_price_formulas
- portrait-video.ts
- price_display_settings
- CustomerPayout.svelte
- Rencana implementasi Safar Gold V1
- Layar video TV portrait
- 085_safar_bank_account.sql

## God Nodes (most connected - your core abstractions)
1. `yoga` - 149 edges
2. `vitest` - 70 edges
3. `authPool` - 65 edges
4. `pg` - 63 edges
5. `"user"` - 58 edges
6. `auth` - 57 edges
7. `@sveltejs/kit` - 54 edges
8. `waitForLoginHydration()` - 50 edges
9. `placedToday()` - 32 edges
10. `tick()` - 28 edges

## Surprising Connections (you probably didn't know these)
- `3. Checklist pemeriksaan per barang` --references--> `inspectionBasis()`  [INFERRED]
  specs/modul-cs-pelanggan.md → src/lib/server/inspection-basis.ts
- `DESIGN.md — Safar Gold "Atelier"` --references--> `dialog()`  [INFERRED]
  DESIGN.md → scripts/test-video-page-ui.mjs
- `Safar Gold — sistem baru` --references--> `displayChanges()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/price-display.ts
- `Safar Gold — akses yang tersedia saat ini` --references--> `buybackKey()`  [INFERRED]
  docs/access-matrix.md → src/lib/reference-price-formula.ts
- `Safar Gold — sistem baru` --references--> `upgradeParameters()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/reference-price-formula.ts

## Import Cycles
- 3-file cycle: `src/lib/server/sale-agreements.ts -> src/lib/server/transaction-versions.ts -> src/lib/server/service-stage.ts -> src/lib/server/sale-agreements.ts`
- 3-file cycle: `src/lib/server/customer-confirmations.ts -> src/lib/server/service-stage.ts -> src/lib/server/sale-agreements.ts -> src/lib/server/customer-confirmations.ts`
- 4-file cycle: `src/lib/server/item-pricing.ts -> src/lib/server/service-stage.ts -> src/lib/server/sale-agreements.ts -> src/lib/server/transaction-versions.ts -> src/lib/server/item-pricing.ts`
- 4-file cycle: `src/lib/server/purchase.ts -> src/lib/server/service-stage.ts -> src/lib/server/sale-agreements.ts -> src/lib/server/transaction-versions.ts -> src/lib/server/purchase.ts`
- 5-file cycle: `src/lib/server/item-pricing.ts -> src/lib/server/service-stage.ts -> src/lib/server/sale-agreements.ts -> src/lib/server/transaction-versions.ts -> src/lib/server/purchase.ts -> src/lib/server/item-pricing.ts`
- 5-file cycle: `src/lib/server/purchase.ts -> src/lib/server/service-items.ts -> src/lib/server/service-stage.ts -> src/lib/server/sale-agreements.ts -> src/lib/server/transaction-versions.ts -> src/lib/server/purchase.ts`

## Communities (197 total, 50 thin omitted)

### Community 0 - "Pekerjaan Selesai"
Cohesion: 0.06
Nodes (31): Backlog Audit Pre-Deployment, Browser, Accessibility, dan Performance, CI/CD dan Release Safety, Dashboard Analitik, Dashboard Performa CS, Definition of Done Backlog, Dependency Security, Error Handling dan Observability (+23 more)

### Community 4 - "test-inspection-devices-ui.mjs"
Cohesion: 0.06
Nodes (26): accounts, admin, as(), asked, assignmentId, browser(), cameraPort, cs (+18 more)

### Community 9 - "ringkasan-harian/+page.svelte"
Cohesion: 0.05
Nodes (35): gpRupiah(), parseGp(), cancelReasons, other, dailySummary(), gpTotals(), itemGramsSql(), paidOnSql() (+27 more)

### Community 11 - "Product"
Cohesion: 0.22
Nodes (8): Brand Commitments, Capabilities and Constraints, Evidence on Hand, Operating Context, Platform, Product, Product Purpose, Users

### Community 13 - "queue_tickets"
Cohesion: 0.12
Nodes (10): queue_counters, queue_tickets, queue_call_events, queue_recall_events, queue_recall_events_ticket_time, queue_absence_events, queue_cancellation_events, queue_audio_events (+2 more)

### Community 14 - "sv"
Cohesion: 0.33
Nodes (5): Adding features, Building, Creating a project, Developing, sv

### Community 15 - "CustomerIdentity.svelte"
Cohesion: 0.08
Nodes (28): intentLabels, ticketNumber(), nikProblem(), address, attempted, busy, changed(), confirmationText() (+20 more)

### Community 16 - "usulan-ikon-kios-tv.md"
Cohesion: 0.50
Nodes (3): Kondisi, Usulan, Validasi

### Community 18 - "Safar Gold — Spesifikasi awal perombakan V1"
Cohesion: 0.14
Nodes (14): Aktor dan perangkat, Alur yang diminta, Arsitektur yang disepakati sebagai arah awal, Buyback perhiasan, Jual beli logam mulia, Keputusan terbuka sebelum implementasi yang bergantung padanya, Perilaku dan kriteria penerimaan awal, Referensi video dan arahan pengguna (+6 more)

### Community 19 - "Safar Gold: stack research"
Cohesion: 0.40
Nodes (4): Data and operations, Decisions before committing, Recommendation, Safar Gold: stack research

### Community 22 - "market-prices.ts"
Cohesion: 0.08
Nodes (43): init(), antamChange(), AntamData, antamView(), Env, ErrorType, Fetch, fetchAntam() (+35 more)

### Community 23 - "test-cs-customer-ui.mjs"
Cohesion: 0.36
Nodes (7): browser(), graphql(), newSession(), openSession(), origin, run(), value()

### Community 26 - "routes/+page.svelte"
Cohesion: 0.04
Nodes (23): Buttons, Component vocabulary, DESIGN.md — Safar Gold "Atelier", Design tokens, Fonts, Layout / shell, Radius scale, Shadows (+15 more)

### Community 27 - "test-sale-agreement-ui.mjs"
Cohesion: 0.15
Nodes (21): accounts, admin, as(), browser(), confirmIdentity(), cs, csAgreement(), graphql() (+13 more)

### Community 30 - "[]"
Cohesion: 0.13
Nodes (12): index(), label(), [], byCs, counts, csFilter, csNames, now (+4 more)

### Community 32 - "Stock Modal Design"
Cohesion: 0.29
Nodes (6): Adjustment, Correction, Direction, Minimum Stock, Shared Shell, Stock Modal Design

### Community 35 - "Q: Analisa CodeGraph dan Graphify untuk project ini dan propose kesimpulannya"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Analisa CodeGraph dan Graphify untuk project ini dan propose kesimpulannya, Source Nodes

### Community 36 - "Q: Apakah lifecycle order create edit cancel konsisten?"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Apakah lifecycle order create edit cancel konsisten?, Source Nodes

### Community 37 - "service_sessions"
Cohesion: 0.11
Nodes (15): service_sessions, service_stage_events, session_transfer_events, session_transfer_events_ticket_order, inspection_consent_request_cancellations, temporary_signed_note_cancellations, temporary_signed_notes, temporary_signed_notes_session (+7 more)

### Community 38 - ""user""
Cohesion: 0.14
Nodes (15): "user", session_transfer_cancellations, portrait_video_upload_cancellations, stock_items, stock_movement_cancellations, stock_movements, stock_movements_item_history, stock_correction_cancellations (+7 more)

### Community 39 - "service_items"
Cohesion: 0.13
Nodes (12): service_items, service_items_ticket_order, inspection_notes, inspection_notes_item_order, item_photos, item_photos_item_order, photo_request_cancellations, item_photos_note (+4 more)

### Community 40 - "002_auth.sql"
Cohesion: 0.43
Nodes (6): "account", account_userId_idx, "session", session_userId_idx, "verification", verification_identifier_idx

### Community 41 - "service_desk_assignments"
Cohesion: 0.18
Nodes (10): service_desk_active_label, service_desk_active_ticket, service_desk_assignments, customer_pairings, inspection_consent_requests, inspection_consent_requests_session, inspection_consent_decisions, customer_confirmation_answers (+2 more)

### Community 42 - "package.json"
Cohesion: 0.04
Nodes (44): dependencies, better-auth, dataloader, graphql, graphql-yoga, pdf-lib, pg, devDependencies (+36 more)

### Community 43 - "inspection_consent_publications"
Cohesion: 0.29
Nodes (7): inspection_consent_drafts, inspection_consent_drafts_recent, inspection_consent_publications, inspection_consent_publications_kind, sale_agreement_decisions, sale_agreement_requests, sale_agreement_requests_session

### Community 44 - "supabase-migration.sql"
Cohesion: 0.13
Nodes (25): idx_price_date, idx_price_type_date, idx_stock_brand, idx_stock_movements_brand, idx_stock_movements_correction_of, idx_stock_movements_created_by, public.adjust_stock_atomic(), public.app_settings (+17 more)

### Community 45 - "transaction_versions"
Cohesion: 0.24
Nodes (7): order_drafts, reference_price_publications, reference_prices_latest, transaction_version_items, transaction_versions, purchase_picks, purchase_picks_session

### Community 46 - "test-desk-tablet-ui.mjs"
Cohesion: 0.19
Nodes (13): browser(), graphql(), login(), origin, parse(), ref(), runAdmin, runCs (+5 more)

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

### Community 53 - "test-full-journey-ui.mjs"
Cohesion: 0.09
Nodes (23): accounts, admin, as(), browser(), confirmDialog(), cs, finance, graphql() (+15 more)

### Community 54 - "test-daily-summary-ui.mjs"
Cohesion: 0.23
Nodes (10): ref_devalue, base, body, check(), has(), read(), run(), summary (+2 more)

### Community 55 - "ref_node_crypto"
Cohesion: 0.09
Nodes (48): ref_node_crypto, pg, vitest, validChoice(), local, addInspectionNote(), releaseOnRecord(), listPendingInspections() (+40 more)

### Community 56 - "Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa, Source Nodes

### Community 58 - "#lib/QueueIcon.svelte"
Cohesion: 0.17
Nodes (6): accounts, file, password(), pool, cookie(), stateText

### Community 59 - "Modul pelayanan CS dan tablet pelanggan: kebutuhan V1"
Cohesion: 0.10
Nodes (21): 10. Pertanyaan terbuka (dengan usulan bawaan), 11. Langkah selanjutnya, 1. Keputusan yang sudah ditetapkan pemilik, 2. Alur pelayanan jual perhiasan, 3. Checklist pemeriksaan per barang, 4. Rumus preview dan harga final, 5. Kamera alat dan pembagian alat antar meja, 6. Pertanyaan pilihan yang tampil di tablet (+13 more)

### Community 60 - "documents.ts"
Cohesion: 0.12
Nodes (27): landingContact, paymentMethodText(), agreementPdf(), basis(), decimal(), grams(), handoverPdf(), Inspection (+19 more)

### Community 61 - "customer-profile.ts"
Cohesion: 0.12
Nodes (31): Customer, customerDetail(), CustomerSearch, eraseCustomerIdentity(), groupVisits(), listCustomers(), maskAccount(), phoneKey() (+23 more)

### Community 62 - "processing-handovers.ts"
Cohesion: 0.09
Nodes (40): Belum ditetapkan atau belum diimplementasikan, Safar Gold — akses yang tersedia saat ini, cancelProcessingHandover(), clean(), createProcessingHandover(), fixStockIntake(), getProcessingHandover(), handedOverSql() (+32 more)

### Community 63 - "Gold Type Modal Design"
Cohesion: 0.40
Nodes (4): Add and Edit, Delete, Gold Type Modal Design, Shared Language

### Community 64 - "tutup-kas/+page.svelte"
Cohesion: 0.10
Nodes (23): actionError, busy, closeDay(), date, downloadCsv(), finance, graphql(), load() (+15 more)

### Community 65 - "svelte"
Cohesion: 0.09
Nodes (6): svelte, completedKey, key, provideSessionCompleted(), provideSessionReadonly(), waitingBarWidth()

### Community 66 - "lib/price-display.ts"
Cohesion: 0.14
Nodes (23): Channel, ChannelChanges, ChannelDisplay, cleanDisplay(), defaultTiming, displayChanges(), displayFromFormula(), displayProblem() (+15 more)

### Community 67 - "Kebijakan data pelanggan (CRM)"
Cohesion: 0.33
Nodes (5): Akses, Data yang dicatat, Hak pelanggan atas datanya (UU 27/2022 tentang Pelindungan Data Pribadi), Izin dihubungi lewat WhatsApp, Kebijakan data pelanggan (CRM)

### Community 68 - "reference-price-formula.ts"
Cohesion: 0.15
Nodes (20): amountDifference(), BuybackPrice, BuybackRow, computePriceTable(), defaultOtherRows, FormulaInputs, FormulaParameters, hundredths() (+12 more)

### Community 69 - "brief-analisis-proyek.md"
Cohesion: 0.12
Nodes (13): Alur yang dituju, Cakupan analisis, Keputusan yang diperlukan, Kondisi berdasarkan dokumentasi, Prioritas yang diusulkan, Teknologi dan batasan, Tujuan dan pengguna, Alur layanan yang perlu dibangun (+5 more)

### Community 70 - "harga/+page.svelte"
Cohesion: 0.10
Nodes (20): applyShift(), fillBuyback(), finishRow(), followShift(), fromChange(), fromValue(), graphql(), loadCurrent() (+12 more)

### Community 71 - "auth.ts"
Cohesion: 0.12
Nodes (14): requireAdmin(), local, event, getSession, load(), load(), load(), load() (+6 more)

### Community 73 - "deploy-production.sh"
Cohesion: 0.60
Nodes (3): deploy-production.sh script, verify_public(), wait_health()

### Community 74 - "Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?, Source Nodes

### Community 75 - "046_desk_tablets.sql"
Cohesion: 0.70
Nodes (4): cs_desk_selections, customer_tablets, service_desks, service_desks_label

### Community 76 - "Q: Apalagi untuk selanjutnya?"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Apalagi untuk selanjutnya?, Source Nodes

### Community 77 - "test-queue-list-ui.mjs"
Cohesion: 0.22
Nodes (12): answer, base, check(), press(), read(), ref(), row(), rowText() (+4 more)

### Community 79 - "waitForLoginHydration"
Cohesion: 0.19
Nodes (15): adminGraphql(), browser(), cancelLeftovers(), issued, issueLm(), lmButton(), login(), origin (+7 more)

### Community 80 - "tv/+page.svelte"
Cohesion: 0.17
Nodes (19): Lane, laneNames, step(), CalledByLane, detectNewCalls(), SeenCalls, serviceDay(), markNewCalls() (+11 more)

### Community 81 - "Spec: Order Lifecycle Hardening"
Cohesion: 0.12
Nodes (16): Boundaries, Cancel, Code Style, Commands, Create, Edit, EOD, Objective (+8 more)

### Community 82 - "Fondasi transaksi dan dokumen Safar Gold V1"
Cohesion: 0.25
Nodes (8): Aturan teknis untuk implementasi berikutnya, Bahan dan keputusan yang masih diperlukan, Dasar yang sudah diputuskan, Fondasi transaksi dan dokumen Safar Gold V1, Kriteria pengujian saat aturan tersedia, Pemisahan data dan tanggung jawab, Rancangan rinci untuk implementasi saat bahan tersedia, Verifikasi draf di browser lokal

### Community 84 - "test-inspection-transparency-ui.mjs"
Cohesion: 0.09
Nodes (19): ref_node_zlib, accounts, as(), assignmentId, browser(), cs, folder, image (+11 more)

### Community 85 - "portrait-video.test.ts"
Cohesion: 0.13
Nodes (18): ref_node_stream, directory(), isOnAir(), legacyVideo(), matches(), MediaKind, mediaPath(), publicPlaylist() (+10 more)

### Community 86 - "Pengalihan sesi pelayanan"
Cohesion: 0.33
Nodes (5): Batas implementasi, Dampak yang harus ditangani, Hasil pengujian lokal, Kriteria pengujian, Pengalihan sesi pelayanan

### Community 87 - "authPool"
Cohesion: 0.06
Nodes (11): ref_app, @sveltejs/kit, ref_types, auth, authPool, isLocal, local, actor() (+3 more)

### Community 88 - "test-landing-ui.mjs"
Cohesion: 0.22
Nodes (8): goldYesterdayId, marketIds, open(), origin, pool, publicationId, run(), value()

### Community 89 - "graphql.ts"
Cohesion: 0.06
Nodes (69): Safar Gold — sistem baru, adminAccess(), buyingCodes, financeAccess(), kioskAccess(), paidError(), processing(), processingCodes (+61 more)

### Community 90 - "usulan-tiga-referensi-antrean.md"
Cohesion: 0.33
Nodes (5): Arah visual, Kios: pilihan layanan, Kios: tiket, TV antrean, Validasi dan urutan

### Community 91 - "test-transaction-detail-ui.mjs"
Cohesion: 0.33
Nodes (6): base, browser(), call(), reloadDraft(), run(), text()

### Community 93 - "Pemasangan server kamera alat"
Cohesion: 0.22
Nodes (9): Cara kerja, Kendala yang mungkin muncul, Memeriksa hasil pemasangan, Mendaftarkan alat di aplikasi, Pemasangan di mini PC (Ubuntu 24.04, disarankan), Pemasangan server kamera alat, Pengamanan kamera, Uji di komputer pengembang (+1 more)

### Community 94 - "test-finance-payment-ui.mjs"
Cohesion: 0.13
Nodes (19): accounts, admin, agreement, as(), base, browser(), call(), click() (+11 more)

### Community 95 - "users.test.ts"
Cohesion: 0.09
Nodes (24): issuedTickets, issueTicket(), local, getNote(), listNotes(), noteLimit, resolveNote(), saveNote() (+16 more)

### Community 97 - "test-camera-pilot-ui.mjs"
Cohesion: 0.12
Nodes (14): accounts, as(), browser(), cs, finance, login(), origin, read() (+6 more)

### Community 98 - "CSDesk.svelte"
Cohesion: 0.10
Nodes (25): customerNow, NowContext, stageLines, PaymentMethod, paymentMethodForCustomer(), paymentMethods, displayStage, displayStages (+17 more)

### Community 99 - "inspection-devices.test.ts"
Cohesion: 0.10
Nodes (43): claimDeviceOffer(), Db, deviceQueueState(), DeviceRequest, entryInForceSql(), inTransaction(), leaveDeviceQueue(), offerLiveSql() (+35 more)

### Community 100 - "test-admin-running-ui.mjs"
Cohesion: 0.29
Nodes (9): browser(), graphql(), newService(), origin, ref(), run(), sessions, signIn() (+1 more)

### Community 101 - "customer-confirmations.ts"
Cohesion: 0.15
Nodes (17): maskNik(), answerCustomerConfirmation(), ConfirmationState, ConfirmationStatus, confirmationViewSql(), customerConfirmationStatus(), digest(), fixFields (+9 more)

### Community 102 - "test-tv-ui.mjs"
Cohesion: 0.31
Nodes (9): base, checkAudioLayout(), evaluate(), prices, run(), sleep(), tickets, timing (+1 more)

### Community 103 - "Deployment Safar Gold"
Cohesion: 0.29
Nodes (7): Deployment Safar Gold, GitHub, Kebutuhan VPS, Membuat admin pertama, Migrasi dan deploy, Rollback, Setelah deploy pertama

### Community 104 - "antrean/+page.svelte"
Cohesion: 0.09
Nodes (33): discoverySources, goldOrigins, goldOwnerships, joinChoice(), legacyDiscoverySources, maxDetailLength, removalReasons, splitChoice() (+25 more)

### Community 105 - "test-users-ui.mjs"
Cohesion: 0.36
Nodes (7): click(), clickText(), errorsIn(), origin, run(), unsaved(), value()

### Community 107 - "reference-prices.ts"
Cohesion: 0.26
Nodes (14): marketRows(), shownMarket(), chosenEntries(), publicEntries(), publicMarketPrices(), currentPriceDisplay(), cleanParameters(), Entry (+6 more)

### Community 108 - "test-session-transfer-ui.mjs"
Cohesion: 0.18
Nodes (14): answer(), base, check(), data, dayLabel, found, press(), read() (+6 more)

### Community 109 - "price-groups.ts"
Cohesion: 0.17
Nodes (17): #each(), movement(), byKey(), Change, changeOf(), changeSummary(), difference(), Entry (+9 more)

### Community 111 - "StockCatalog.svelte"
Cohesion: 0.10
Nodes (23): changes, close(), defaultReason(), dirty, formError, lines, notice, open() (+15 more)

### Community 113 - "test-review-recap-ui.mjs"
Cohesion: 0.23
Nodes (9): ago(), base, body, check(), entry(), page, press(), read() (+1 more)

### Community 114 - "allKeys"
Cohesion: 0.38
Nodes (10): allKeys(), buybackKey(), defaultTv(), lmName(), otherKey(), priceName(), publicGroups, sellKey() (+2 more)

### Community 115 - "test-queue-recall-ui.mjs"
Cohesion: 0.23
Nodes (10): absentTicket, base, check(), confirm(), countMutations(), read(), ref(), route() (+2 more)

### Community 116 - "serah-terima/[id]/+page.svelte"
Cohesion: 0.22
Nodes (13): weight(), day(), graphql(), RequestError, cancel(), choices, chosenStock, load() (+5 more)

### Community 117 - "test-service-review-ui.mjs"
Cohesion: 0.13
Nodes (13): accounts, admin, as(), assignmentId, browser(), login(), origin, pool (+5 more)

### Community 118 - "routes/pelanggan/+page.svelte"
Cohesion: 0.10
Nodes (12): cancelReasons, discoveryOptions, ./$types, [], akad, clean, declared, lines (+4 more)

### Community 119 - "customer-confirmations.test.ts"
Cohesion: 0.19
Nodes (12): local, tabletState(), digest(), reviewMinutes, serviceReviewPrompt(), serviceReviewRecap(), submitServiceReview(), local (+4 more)

### Community 120 - "deployment.md"
Cohesion: 0.20
Nodes (5): Batas analisis, Mekanisme dan akses saat ini, Usulan tahap berikutnya, Uji perangkat toko Safar Gold, Safar Gold

### Community 121 - "document-links.ts"
Cohesion: 0.23
Nodes (11): createDocumentLink(), digest(), Kind, names, openSharedDocument(), pdf, shareLinkHours, whatsappTarget() (+3 more)

### Community 122 - "payment_requests"
Cohesion: 0.33
Nodes (7): invoice_counters, payment_events, payment_events_created_idx, payment_requests, payment_requests_submitted_idx, payment_requests_ticket_idx, payment_gp_entries

### Community 123 - "akad.ts"
Cohesion: 0.10
Nodes (21): AkadInput, AkadItem, AkadPart, akadParts(), AkadPlaceholder, akadPlaceholderHelp, akadPlaceholders, AkadValueItem (+13 more)

### Community 124 - "price-pages.ts"
Cohesion: 0.14
Nodes (11): PublicRow, useSaved(), cardsPerSlide, chunk(), GroupKey, priceGroups, PriceSlide, priceSlides() (+3 more)

### Community 125 - "test-customer-confirmation-ui.mjs"
Cohesion: 0.27
Nodes (7): gql(), login(), origin, parse(), ref(), runCs, runTb

### Community 126 - "test-stock-ui.mjs"
Cohesion: 0.24
Nodes (8): click(), fill(), items, mock, movements, origin, run(), value()

### Community 127 - "test-customer-tablet-layout-ui.mjs"
Cohesion: 0.22
Nodes (10): agreement, akad, base, check(), items, read(), run(), service (+2 more)

### Community 129 - "test-market-prices-ui.mjs"
Cohesion: 0.16
Nodes (8): ids, origin, pool, run(), value(), defaultInputs, defaultParameters, local

### Community 131 - "item-photos/+server.ts"
Cohesion: 0.38
Nodes (9): getItemPhoto(), listItemPhotos(), photoLimit, resolvePhotoRequest(), saveItemPhoto(), actor(), GET(), headers (+1 more)

### Community 132 - "customer-inspection.ts"
Cohesion: 0.43
Nodes (6): checkKinds, checkStatus, CustomerInspection, decimal(), inspectionComparison(), inspectionValue()

### Community 133 - "customer-session-refresh.ts"
Cohesion: 0.32
Nodes (6): CustomerSessionState, reconnectGrace, refreshInterval, watchCustomerSession(), refresh(), visibilityChanged()

### Community 135 - "Uji coba kamera alat uji"
Cohesion: 0.14
Nodes (14): C1. Pemasangan dan pendaftaran, C2. Area layar dan pencahayaan, C3. Antrean alat dengan 4 meja bersamaan, Jaringan, Kriteria lulus, Langkah uji, Latar belakang, Memakai kamera saat pelayanan (+6 more)

### Community 136 - "tick"
Cohesion: 0.13
Nodes (20): tick(), viewPublication(), cancelDeviceEdit(), cancelRename(), startDeviceEdit(), startRename(), ./$types, act() (+12 more)

### Community 137 - "signature.ts"
Cohesion: 0.22
Nodes (7): Signature, signatureHeight, signatureLength(), signaturePath(), signatureWidth, strokeLength(), line

### Community 138 - "ui-login-hydration.mjs"
Cohesion: 0.12
Nodes (11): advance(), base, check(), run(), base, base, check(), run() (+3 more)

### Community 139 - "SessionTransfer.svelte"
Cohesion: 0.08
Nodes (25): serviceDate(), problem(), busy, choices, clearResult(), date, error, loadRecipients() (+17 more)

### Community 140 - "InspectionNotes.svelte"
Cohesion: 0.11
Nodes (23): cameraAddress, frameUrl(), gathered(), localHosts, openStream(), query(), stallWatch(), takeFrame() (+15 more)

### Community 141 - "Backup dan pemulihan PostgreSQL Safar Gold"
Cohesion: 0.40
Nodes (5): Backup dan latihan restore, Backup dan pemulihan PostgreSQL Safar Gold, Bukti latihan lokal, Sebelum digunakan, Video dan database

### Community 142 - "tv-layouts.ts"
Cohesion: 0.18
Nodes (8): ItemKind, maxItemsPerZone, maxLayouts, maxVideoZones, TemplateId, templateIds, templates, Zone

### Community 143 - "Daftar periksa grand opening Safar Gold"
Cohesion: 0.40
Nodes (5): Akun dan layanan, Bahan resmi dan aturan, Daftar periksa grand opening Safar Gold, Keputusan pemilik sistem, Perangkat toko

### Community 144 - "processing.ts"
Cohesion: 0.38
Nodes (11): estimateGrams(), karatGroup, karatGroups, lowest, pow10(), readDecimal(), scaled(), subtractDecimals() (+3 more)

### Community 145 - "tv-links.ts"
Cohesion: 0.36
Nodes (7): LinkKind, linkLabels, linkSource(), linkThumbnail(), ParsedLink, parseLink(), youtubeHosts

### Community 147 - "test-account-ui.mjs"
Cohesion: 0.43
Nodes (5): origin, run(), state(), submit(), value()

### Community 148 - "#lib/admin-workspace.css"
Cohesion: 0.07
Nodes (13): render, item(), day(), graphql(), load(), release(), active, collapseGroup() (+5 more)

### Community 149 - "purchase.ts"
Cohesion: 0.08
Nodes (51): checklistComplete(), fixSessionPublication(), latestNoteSql(), latestPublication(), latestPuritySql(), Note, Phase, phaseBasis() (+43 more)

### Community 150 - "#lib/assets/safar-logo.webp"
Cohesion: 0.11
Nodes (13): draft(), src_lib_video_tokens, adminArea, message, showDashboard, staffArea, staffPrefixes, index() (+5 more)

### Community 151 - "item-price.ts"
Cohesion: 0.27
Nodes (9): decimal(), hundredthsOf(), itemPrice, PriceInput, priceProblemText, table, karatKey(), PriceTable (+1 more)

### Community 152 - "review-format.ts"
Cohesion: 0.36
Nodes (7): average(), clock(), fewScores, jakartaDay(), Person, reviewTime(), storeSummary()

### Community 153 - "sale-agreements.ts"
Cohesion: 0.09
Nodes (44): akadText(), fillAkad(), hasAkadPlaceholder(), ring, identityConfirmedSql(), connectDeskTablet(), connectTablet(), customerView() (+36 more)

### Community 154 - "ref_node_child_process"
Cohesion: 0.11
Nodes (14): ref_node_child_process, ref_node_timers, docker(), videoMatches(), origin, docker(), run(), started (+6 more)

### Community 155 - "test-video-page-ui.mjs"
Cohesion: 0.23
Nodes (11): clickLabel(), clickText(), dialog(), folder, image, mock, origin, run() (+3 more)

### Community 156 - "payments.test.ts"
Cohesion: 0.10
Nodes (33): documentSharing(), ConsentKind, consentKinds, currentInspectionConsentPublication(), kindOf(), listInspectionConsentDrafts(), lockPublications(), publicationLock() (+25 more)

### Community 157 - "DeskAssignment.svelte"
Cohesion: 0.27
Nodes (10): atMyDesk, busy, loaded, loading, message, place(), refresh(), release() (+2 more)

### Community 158 - "kios/+page.svelte"
Cohesion: 0.15
Nodes (15): CALL_NAME_MAX, callNameProblem(), normalizeCallName(), erased(), key(), load(), reset(), submit() (+7 more)

### Community 159 - "071_processing_handovers.sql"
Cohesion: 0.29
Nodes (10): processing_handover_cancellations, processing_handover_counters, processing_handover_items, processing_handover_items_item, processing_handover_results, processing_handovers, processing_handovers_created, stock_intake_fixes (+2 more)

### Community 160 - "PureGold.svelte"
Cohesion: 0.32
Nodes (7): grams(), close(), dirty, open(), review(), save(), signed()

### Community 161 - "test-consent-texts-ui.mjs"
Cohesion: 0.29
Nodes (5): long, mock, origin, run(), value()

### Community 162 - "test-desks-page-ui.mjs"
Cohesion: 0.43
Nodes (5): errorsIn(), origin, run(), unsaved(), value()

### Community 163 - "test-kiosk-logout.mjs"
Cohesion: 0.29
Nodes (5): base, cookie, headers, newCookie, input()

### Community 164 - "device_reservations"
Cohesion: 0.29
Nodes (10): device_reservations, device_reservations_open_cs, device_reservations_open_device, device_reservations_ticket, inspection_devices, inspection_devices_label, device_queue_entries, device_queue_open_cs (+2 more)

### Community 166 - "processing-client.ts"
Cohesion: 0.18
Nodes (11): karatLabel(), baseReadback(), gapReadback(), movementText(), shown(), grams2(), purity(), rupiah() (+3 more)

### Community 167 - "test-cs-cancel-ui.mjs"
Cohesion: 0.43
Nodes (5): browser(), graphql(), origin, run(), value()

### Community 169 - "better-auth"
Cohesion: 0.20
Nodes (7): better-auth, ref_node_process, [name, email], pool, target, url, pool

### Community 171 - "lib/tablet/PurchaseCalculator.svelte"
Cohesion: 0.12
Nodes (10): editing, lines, rupiah, sendId, sent, total, below1000(), ones (+2 more)

### Community 173 - "test-admin-ui.mjs"
Cohesion: 0.50
Nodes (3): base, browser(), run()

### Community 174 - "test-cs-stage-ui.mjs"
Cohesion: 0.50
Nodes (3): base, browser(), run()

### Community 175 - "test-kiosk-password-visibility.mjs"
Cohesion: 0.50
Nodes (3): base, check(), run()

### Community 176 - "portrait_videos"
Cohesion: 0.18
Nodes (11): portrait_video_publication, portrait_videos, tv_playlist_items, tv_playlist_items_media, tv_playlist_publication, tv_layout_items, tv_layout_items_media, tv_layouts (+3 more)

### Community 177 - "ref_node_fs"
Cohesion: 0.12
Nodes (13): ref_node_fs, ref_node_os, ref_node_path, files, pool, target, base, browser (+5 more)

### Community 179 - "price-stamp.ts"
Cohesion: 0.43
Nodes (5): day, long, priceStamp(), weekday, wibDay()

### Community 181 - "portrait-video.ts"
Cohesion: 0.14
Nodes (32): addLink(), currentPublication(), deleteLayout(), deleteMedia(), filesPresent(), imageLimit, Invalid, Item (+24 more)

### Community 198 - "CustomerPayout.svelte"
Cohesion: 0.36
Nodes (6): banks, joinBank(), otherBank, splitBank(), load(), showBank()

### Community 199 - "Rencana implementasi Safar Gold V1"
Cohesion: 0.25
Nodes (8): Hal yang tidak boleh diasumsikan selesai, Rencana implementasi Safar Gold V1, Tahap 1 — fondasi terisolasi, Tahap 2 — antrean dan sesi, Tahap 3 — pemeriksaan dan persetujuan, Tahap 4 — harga, dokumen dan Finance, Tahap 5 — review dan kesiapan operasional, Tahap 6 — transisi dan landing page

### Community 207 - "Layar video TV portrait"
Cohesion: 0.40
Nodes (4): Kebutuhan yang disepakati, Kriteria verifikasi, Layar video TV portrait, Rancangan tahap awal

## Knowledge Gaps
- **790 isolated node(s):** `public.app_settings`, `public.customers`, `public.eod_reports`, `public.user_profiles`, `queue_counters` (+785 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1117 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **50 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `ref_node_crypto` to `test-market-prices-ui.mjs`, `customer-inspection.ts`, `customer-session-refresh.ts`, `ringkasan-harian/+page.svelte`, `signature.ts`, `SessionTransfer.svelte`, `InspectionNotes.svelte`, `CustomerIdentity.svelte`, `processing.ts`, `tv-links.ts`, `market-prices.ts`, `item-price.ts`, `review-format.ts`, `sale-agreements.ts`, `payments.test.ts`, `processing-client.ts`, `package.json`, `price-stamp.ts`, `customer-profile.ts`, `processing-handovers.ts`, `svelte`, `lib/price-display.ts`, `reference-price-formula.ts`, `CustomerPayout.svelte`, `auth.ts`, `tv/+page.svelte`, `portrait-video.test.ts`, `authPool`, `graphql.ts`, `users.test.ts`, `CSDesk.svelte`, `inspection-devices.test.ts`, `antrean/+page.svelte`, `price-groups.ts`, `customer-confirmations.test.ts`, `akad.ts`, `price-pages.ts`?**
  _High betweenness centrality (0.101) - this node is a cross-community bridge._
- **Why does `pg` connect `ref_node_crypto` to `test-market-prices-ui.mjs`, `item-photos/+server.ts`, `test-inspection-devices-ui.mjs`, `ringkasan-harian/+page.svelte`, `purchase.ts`, `market-prices.ts`, `sale-agreements.ts`, `test-sale-agreement-ui.mjs`, `payments.test.ts`, `better-auth`, `package.json`, `ref_node_fs`, `test-full-journey-ui.mjs`, `portrait-video.ts`, `#lib/QueueIcon.svelte`, `documents.ts`, `customer-profile.ts`, `processing-handovers.ts`, `lib/price-display.ts`, `auth.ts`, `test-inspection-transparency-ui.mjs`, `test-landing-ui.mjs`, `graphql.ts`, `test-finance-payment-ui.mjs`, `users.test.ts`, `inspection-devices.test.ts`, `customer-confirmations.ts`, `reference-prices.ts`, `test-service-review-ui.mjs`, `customer-confirmations.test.ts`, `document-links.ts`?**
  _High betweenness centrality (0.084) - this node is a cross-community bridge._
- **Why does `Safar Gold — akses yang tersedia saat ini` connect `processing-handovers.ts` to `deployment.md`, `graphql.ts`, `allKeys`, `ref_node_crypto`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **What connects `public.app_settings`, `public.customers`, `public.eod_reports` to the rest of the system?**
  _790 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pekerjaan Selesai` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Should `test-inspection-devices-ui.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.062388591800356503 - nodes in this community are weakly interconnected._
- **Should `ringkasan-harian/+page.svelte` be split into smaller, more focused modules?**
  _Cohesion score 0.050314465408805034 - nodes in this community are weakly interconnected._