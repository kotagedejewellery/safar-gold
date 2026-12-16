# Graph Report - safar-gold  (2026-12-16)

## Corpus Check
- 399 files · ~520,283 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 6, .css 3, .woff2 2)

## Summary
- 2331 nodes · 4806 edges · 179 communities (140 shown, 39 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 147 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `3e29ab4d`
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
- antrean/+page.svelte
- test-sale-agreement-ui.mjs
- routes/+page.svelte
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
- reference_price_publications
- test-desk-tablet-ui.mjs
- Q: Scraping tool apa untuk fallback XAU XAG dan XPD?
- Spec: Dashboard Performa CS
- Migrasi v17 — Proteksi Data Operasional dan Pelanggan
- Analytics Chart Visual System
- Q: Task todo.md mana yang penting dikerjakan lebih dahulu tanpa overengineering?
- Stock Correction
- test-full-journey-ui.mjs
- #lib/admin-workspace.css
- Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa
- customer-profile.ts
- sale-agreements.ts
- documents.ts
- temporary-signed-notes/+server.ts
- svelte
- Gold Type Modal Design
- test-review-recap-ui.mjs
- portrait-videos/+server.ts
- reference-price-formula.ts
- Kebijakan data pelanggan (CRM)
- graphql
- brief-analisis-proyek.md
- portrait-video.test.ts
- graphql.ts
- argvinput
- deploy-production.sh
- Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?
- 046_desk_tablets.sql
- Q: Apalagi untuk selanjutnya?
- test-queue-list-ui.mjs
- src_app_globals
- test-cs-desk-ui.mjs
- Rencana implementasi Safar Gold V1
- Spec: Order Lifecycle Hardening
- Fondasi transaksi dan dokumen Safar Gold V1
- application
- test-inspection-transparency-ui.mjs
- Layar video TV portrait
- Pengalihan sesi pelayanan
- auth.ts
- test-landing-ui.mjs
- harga/+page.svelte
- usulan-tiga-referensi-antrean.md
- test-transaction-detail-ui.mjs
- Pemasangan server kamera alat
- test-finance-payment-ui.mjs
- test-account-ui.mjs
- 044_customer_data_requests.sql
- []
- index
- InspectionNotes.svelte
- test-admin-running-ui.mjs
- payments.test.ts
- test-tv-ui.mjs
- Deployment Safar Gold
- customer-pairing.ts
- test-users-ui.mjs
- graphql.queue.test.ts
- test-session-transfer-ui.mjs
- inspection-devices.test.ts
- test-camera-pilot-ui.mjs
- authPool
- ref_node_fs
- test-queue-recall-ui.mjs
- document-links.ts
- test-service-review-ui.mjs
- routes/pelanggan/+page.svelte
- pg
- deployment.md
- camera-pilot.ts
- payment_requests
- tv/video/+page.svelte
- key
- item_photos
- test-stock-ui.mjs
- test-customer-tablet-layout-ui.mjs
- market_price_snapshots
- waitForLoginHydration
- test-cs-cancel-ui.mjs
- customer-inspection.ts
- customer-session-refresh.ts
- Uji coba kamera alat uji
- service_reviews
- pembayaran/+page.svelte
- users.test.ts
- SessionTransfer.svelte
- daily-summary.test.ts
- Backup dan pemulihan PostgreSQL Safar Gold
- confirmation/+server.ts
- Daftar periksa grand opening Safar Gold
- signature.ts
- review-format.ts
- customer-confirmations.ts
- CSDesk.svelte
- ref_node_crypto
- test-video-page-ui.mjs
- test-consent-texts-ui.mjs
- tv-links.ts
- seed-local-test-accounts.mjs
- test-kiosk-logout.mjs
- DeskAssignment.svelte
- session-readonly.ts
- test-desks-page-ui.mjs
- test-tv-video-ui.mjs
- payment-gp.ts
- ref_node_child_process
- item-photos/+server.ts
- tv/+page.svelte
- daily-summary.ts
- portrait-video/[id]/+server.ts
- lib/service-stage.ts
- test-kiosk-ticket-guidance.mjs
- test-kiosk-password-visibility.mjs
- inspection-consent-drafts.ts
- portrait_videos
- test-kiosk-idle-return.mjs
- DeviceStatus.svelte
- at
- reference_price_formulas
- portrait-video.ts
- create-first-admin.mjs
- ServiceStage.svelte

## God Nodes (most connected - your core abstractions)
1. `yoga` - 114 edges
2. `authPool` - 58 edges
3. `pg` - 55 edges
4. `vitest` - 54 edges
5. `"user"` - 51 edges
6. `waitForLoginHydration()` - 50 edges
7. `auth` - 50 edges
8. `@sveltejs/kit` - 47 edges
9. `placedToday()` - 28 edges
10. `service_sessions` - 20 edges

## Surprising Connections (you probably didn't know these)
- `Safar Gold — sistem baru` --references--> `publicMarketPrices()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/server/market-prices.ts
- `Dampak yang harus ditangani` --references--> `openDraftOrder()`  [INFERRED]
  specs/session-transfer.md → src/lib/server/order-drafts.ts
- `Safar Gold — sistem baru` --references--> `myQueueDesk()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/server/queue.ts
- `Safar Gold — akses yang tersedia saat ini` --references--> `saleStockItems()`  [INFERRED]
  docs/access-matrix.md → src/lib/server/service-items.ts
- `Safar Gold — sistem baru` --references--> `openServiceSession()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/server/service-session.ts

## Import Cycles
- 3-file cycle: `src/lib/server/customer-confirmations.ts -> src/lib/server/service-stage.ts -> src/lib/server/sale-agreements.ts -> src/lib/server/customer-confirmations.ts`
- 3-file cycle: `src/lib/server/sale-agreements.ts -> src/lib/server/transaction-versions.ts -> src/lib/server/service-stage.ts -> src/lib/server/sale-agreements.ts`

## Communities (179 total, 39 thin omitted)

### Community 0 - "Pekerjaan Selesai"
Cohesion: 0.06
Nodes (31): Backlog Audit Pre-Deployment, Browser, Accessibility, dan Performance, CI/CD dan Release Safety, Dashboard Analitik, Dashboard Performa CS, Definition of Done Backlog, Dependency Security, Error Handling dan Observability (+23 more)

### Community 4 - "test-inspection-devices-ui.mjs"
Cohesion: 0.06
Nodes (26): accounts, admin, as(), asked, assignmentId, browser(), cameraPort, cs (+18 more)

### Community 9 - "ringkasan-harian/+page.svelte"
Cohesion: 0.09
Nodes (13): attemptId, change, dirty, gpInvalid, gpValue, isToday, noteValue, nothing (+5 more)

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
Cohesion: 0.07
Nodes (34): banks, joinBank(), otherBank, splitBank(), intentLabels, ticketNumber(), nikProblem(), whatsappConsentWording (+26 more)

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
Cohesion: 0.07
Nodes (46): init(), antamChange(), AntamData, antamView(), Env, ErrorType, Fetch, fetchAntam() (+38 more)

### Community 23 - "test-cs-customer-ui.mjs"
Cohesion: 0.36
Nodes (7): browser(), graphql(), newSession(), openSession(), origin, run(), value()

### Community 26 - "antrean/+page.svelte"
Cohesion: 0.10
Nodes (28): ref_app, discoverySources, goldOwnerships, joinChoice(), maxDetailLength, other, splitChoice(), validChoice() (+20 more)

### Community 27 - "test-sale-agreement-ui.mjs"
Cohesion: 0.15
Nodes (21): accounts, admin, as(), browser(), confirmIdentity(), cs, csAgreement(), graphql() (+13 more)

### Community 30 - "routes/+page.svelte"
Cohesion: 0.09
Nodes (4): landingContact, src_routes_landing, onScroll(), ./$types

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
Cohesion: 0.13
Nodes (12): service_sessions, service_stage_events, session_transfer_events, session_transfer_events_ticket_order, inspection_consent_request_cancellations, temporary_signed_note_cancellations, temporary_signed_notes, temporary_signed_notes_session (+4 more)

### Community 38 - ""user""
Cohesion: 0.18
Nodes (11): "user", session_transfer_cancellations, portrait_video_upload_cancellations, stock_items, stock_movement_cancellations, stock_movements, stock_movements_item_history, stock_correction_cancellations (+3 more)

### Community 39 - "service_items"
Cohesion: 0.16
Nodes (13): service_items, service_items_ticket_order, inspection_notes, inspection_notes_item_order, photo_request_cancellations, device_reservations, device_reservations_open_cs, device_reservations_open_device (+5 more)

### Community 40 - "002_auth.sql"
Cohesion: 0.43
Nodes (6): "account", account_userId_idx, "session", session_userId_idx, "verification", verification_identifier_idx

### Community 41 - "service_desk_assignments"
Cohesion: 0.18
Nodes (10): service_desk_active_label, service_desk_active_ticket, service_desk_assignments, customer_pairings, inspection_consent_requests, inspection_consent_requests_session, inspection_consent_decisions, customer_confirmation_answers (+2 more)

### Community 42 - "package.json"
Cohesion: 0.05
Nodes (43): dependencies, better-auth, dataloader, graphql, graphql-yoga, pdf-lib, pg, devDependencies (+35 more)

### Community 43 - "inspection_consent_publications"
Cohesion: 0.29
Nodes (7): inspection_consent_drafts, inspection_consent_drafts_recent, inspection_consent_publications, inspection_consent_publications_kind, sale_agreement_decisions, sale_agreement_requests, sale_agreement_requests_session

### Community 44 - "supabase-migration.sql"
Cohesion: 0.13
Nodes (25): idx_price_date, idx_price_type_date, idx_stock_brand, idx_stock_movements_brand, idx_stock_movements_correction_of, idx_stock_movements_created_by, public.adjust_stock_atomic(), public.app_settings (+17 more)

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

### Community 56 - "Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa, Source Nodes

### Community 58 - "customer-profile.ts"
Cohesion: 0.14
Nodes (29): Customer, customerDetail(), CustomerSearch, eraseCustomerIdentity(), groupVisits(), listCustomers(), maskAccount(), phoneKey() (+21 more)

### Community 59 - "sale-agreements.ts"
Cohesion: 0.31
Nodes (13): identityConfirmedSql(), agreedSql(), createSaleAgreementRequest(), decideSaleAgreement(), digest(), latestText(), payoutMatchSql(), SaleAgreementInput (+5 more)

### Community 60 - "documents.ts"
Cohesion: 0.15
Nodes (20): paymentMethodText(), agreementPdf(), basis(), decimal(), handoverPdf(), Inspection, invoicePdf(), kinds (+12 more)

### Community 61 - "temporary-signed-notes/+server.ts"
Cohesion: 0.32
Nodes (10): getNote(), listNotes(), noteLimit, resolveNote(), saveNote(), local, actor(), GET() (+2 more)

### Community 62 - "svelte"
Cohesion: 0.13
Nodes (4): render, active, ./$types, waitingBarWidth()

### Community 63 - "Gold Type Modal Design"
Cohesion: 0.40
Nodes (4): Add and Edit, Delete, Gold Type Modal Design, Shared Language

### Community 64 - "test-review-recap-ui.mjs"
Cohesion: 0.11
Nodes (19): ref_devalue, base, body, check(), has(), read(), run(), summary (+11 more)

### Community 65 - "portrait-videos/+server.ts"
Cohesion: 0.26
Nodes (17): currentPublication(), deleteLayout(), deleteMedia(), listLayouts(), listMedia(), locked(), publishLayout(), resolveVideoUpload() (+9 more)

### Community 66 - "reference-price-formula.ts"
Cohesion: 0.10
Nodes (36): Safar Gold — sistem baru, allKeys(), computePriceTable(), defaultParameters, fixedWeights, FormulaInputs, FormulaParameters, hundredths() (+28 more)

### Community 67 - "Kebijakan data pelanggan (CRM)"
Cohesion: 0.33
Nodes (5): Akses, Data yang dicatat, Hak pelanggan atas datanya (UU 27/2022 tentang Pelindungan Data Pribadi), Izin dihubungi lewat WhatsApp, Kebijakan data pelanggan (CRM)

### Community 68 - "graphql"
Cohesion: 0.18
Nodes (11): release(), withoutCamera(), graphql(), completeService(), completing, refresh(), save(), sendAgreement() (+3 more)

### Community 69 - "brief-analisis-proyek.md"
Cohesion: 0.13
Nodes (13): Alur yang dituju, Cakupan analisis, Keputusan yang diperlukan, Kondisi berdasarkan dokumentasi, Prioritas yang diusulkan, Teknologi dan batasan, Tujuan dan pengguna, Alur layanan yang perlu dibangun (+5 more)

### Community 70 - "portrait-video.test.ts"
Cohesion: 0.17
Nodes (11): imageLimit, legacyVideo(), publicPlaylist(), jpeg, local, mp4, png, webp (+3 more)

### Community 71 - "graphql.ts"
Cohesion: 0.07
Nodes (52): adminAccess(), buyingCodes, financeAccess(), kioskAccess(), paidError(), queueAccess(), sessionError(), yoga (+44 more)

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

### Community 79 - "test-cs-desk-ui.mjs"
Cohesion: 0.20
Nodes (14): adminGraphql(), browser(), cancelLeftovers(), issued, issueLm(), lmButton(), login(), origin (+6 more)

### Community 80 - "Rencana implementasi Safar Gold V1"
Cohesion: 0.25
Nodes (8): Hal yang tidak boleh diasumsikan selesai, Rencana implementasi Safar Gold V1, Tahap 1 — fondasi terisolasi, Tahap 2 — antrean dan sesi, Tahap 3 — pemeriksaan dan persetujuan, Tahap 4 — harga, dokumen dan Finance, Tahap 5 — review dan kesiapan operasional, Tahap 6 — transisi dan landing page

### Community 81 - "Spec: Order Lifecycle Hardening"
Cohesion: 0.12
Nodes (16): Boundaries, Cancel, Code Style, Commands, Create, Edit, EOD, Objective (+8 more)

### Community 82 - "Fondasi transaksi dan dokumen Safar Gold V1"
Cohesion: 0.25
Nodes (8): Aturan teknis untuk implementasi berikutnya, Bahan dan keputusan yang masih diperlukan, Dasar yang sudah diputuskan, Fondasi transaksi dan dokumen Safar Gold V1, Kriteria pengujian saat aturan tersedia, Pemisahan data dan tanggung jawab, Rancangan rinci untuk implementasi saat bahan tersedia, Verifikasi draf di browser lokal

### Community 84 - "test-inspection-transparency-ui.mjs"
Cohesion: 0.09
Nodes (19): ref_node_zlib, accounts, as(), assignmentId, browser(), cs, folder, image (+11 more)

### Community 85 - "Layar video TV portrait"
Cohesion: 0.40
Nodes (4): Kebutuhan yang disepakati, Kriteria verifikasi, Layar video TV portrait, Rancangan tahap awal

### Community 86 - "Pengalihan sesi pelayanan"
Cohesion: 0.33
Nodes (5): Batas implementasi, Dampak yang harus ditangani, Hasil pengujian lokal, Kriteria pengujian, Pengalihan sesi pelayanan

### Community 87 - "auth.ts"
Cohesion: 0.08
Nodes (18): @sveltejs/kit, ref_types, requireAdmin(), event, getSession, load(), load(), load() (+10 more)

### Community 88 - "test-landing-ui.mjs"
Cohesion: 0.22
Nodes (8): goldYesterdayId, marketIds, open(), origin, pool, publicationId, run(), value()

### Community 89 - "harga/+page.svelte"
Cohesion: 0.15
Nodes (4): item(), #each(), statusOf(), formatAmount()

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

### Community 95 - "test-account-ui.mjs"
Cohesion: 0.43
Nodes (5): origin, run(), state(), submit(), value()

### Community 97 - "[]"
Cohesion: 0.15
Nodes (10): [], byCs, counts, csFilter, csNames, now, ratingNames, shown (+2 more)

### Community 98 - "index"
Cohesion: 0.39
Nodes (6): erased(), load(), reset(), submit(), toggleNik(), index()

### Community 99 - "InspectionNotes.svelte"
Cohesion: 0.18
Nodes (14): InspectionNote, latestInspectionNotes(), photoLimit, PreparedPhoto, preparePhoto(), signatureMatches(), steps, validPurity() (+6 more)

### Community 100 - "test-admin-running-ui.mjs"
Cohesion: 0.29
Nodes (9): browser(), graphql(), newService(), origin, ref(), run(), sessions, signIn() (+1 more)

### Community 101 - "payments.test.ts"
Cohesion: 0.11
Nodes (31): isSessionPaid(), addEvent(), cancelPaymentConfirmation(), cashDay(), clean(), closeCashDay(), confirmPayment(), dayClosed() (+23 more)

### Community 102 - "test-tv-ui.mjs"
Cohesion: 0.43
Nodes (6): base, checkAudioLayout(), evaluate(), prices, run(), tickets

### Community 103 - "Deployment Safar Gold"
Cohesion: 0.29
Nodes (7): Deployment Safar Gold, GitHub, Kebutuhan VPS, Membuat admin pertama, Migrasi dan deploy, Rollback, Setelah deploy pertama

### Community 104 - "customer-pairing.ts"
Cohesion: 0.19
Nodes (17): confirmationViewSql(), local, connectTablet(), customerView(), decideInspectionConsent(), digest(), disconnectTablet(), tabletPhoto() (+9 more)

### Community 105 - "test-users-ui.mjs"
Cohesion: 0.36
Nodes (7): click(), clickText(), errorsIn(), origin, run(), unsaved(), value()

### Community 107 - "graphql.queue.test.ts"
Cohesion: 0.09
Nodes (29): vitest, issuedTickets, issueTicket(), local, testDesks, session(), issuedTickets, issueTicket() (+21 more)

### Community 108 - "test-session-transfer-ui.mjs"
Cohesion: 0.18
Nodes (14): answer(), base, check(), data, dayLabel, found, press(), read() (+6 more)

### Community 109 - "inspection-devices.test.ts"
Cohesion: 0.14
Nodes (25): cameraAllowed(), cameraToken(), closeLapsed(), Device, deviceKinds, inForceSql(), listInspectionDevices(), mac() (+17 more)

### Community 111 - "test-camera-pilot-ui.mjs"
Cohesion: 0.15
Nodes (13): accounts, as(), browser(), cs, finance, login(), origin, read() (+5 more)

### Community 113 - "authPool"
Cohesion: 0.08
Nodes (14): better-auth, url, pool, auth, authPool, cookie(), isLocal, local (+6 more)

### Community 114 - "ref_node_fs"
Cohesion: 0.08
Nodes (21): ref_node_fs, ref_node_os, ref_node_path, ref_node_timers, docker(), videoMatches(), files, pool (+13 more)

### Community 115 - "test-queue-recall-ui.mjs"
Cohesion: 0.23
Nodes (11): absentTicket, base, check(), confirm(), countMutations(), desk(), read(), ref() (+3 more)

### Community 116 - "document-links.ts"
Cohesion: 0.22
Nodes (12): createDocumentLink(), digest(), documentSharing(), Kind, names, openSharedDocument(), pdf, shareLinkHours (+4 more)

### Community 117 - "test-service-review-ui.mjs"
Cohesion: 0.13
Nodes (13): accounts, admin, as(), assignmentId, browser(), login(), origin, pool (+5 more)

### Community 118 - "routes/pelanggan/+page.svelte"
Cohesion: 0.03
Nodes (50): agreedDeal, agreementFor, allChecks, answeredConfirmation, basisOf(), Boolean(), buying, centered (+42 more)

### Community 119 - "pg"
Cohesion: 0.14
Nodes (29): pg, local, addInspectionNote(), releaseOnRecord(), InspectionInput, openDraftOrder(), refuseWhenPaid(), addServiceItem() (+21 more)

### Community 120 - "deployment.md"
Cohesion: 0.17
Nodes (7): Belum ditetapkan atau belum diimplementasikan, Safar Gold — akses yang tersedia saat ini, Batas analisis, Mekanisme dan akses saat ini, Usulan tahap berikutnya, Uji perangkat toko Safar Gold, Safar Gold

### Community 121 - "camera-pilot.ts"
Cohesion: 0.30
Nodes (9): cameraAddress, frameUrl(), gathered(), localHosts, openStream(), query(), stallWatch(), takeFrame() (+1 more)

### Community 122 - "payment_requests"
Cohesion: 0.20
Nodes (10): order_drafts, transaction_version_items, transaction_versions, invoice_counters, payment_events, payment_events_created_idx, payment_requests, payment_requests_submitted_idx (+2 more)

### Community 123 - "tv/video/+page.svelte"
Cohesion: 0.12
Nodes (12): src_lib_video_tokens, adminArea, message, showDashboard, staffArea, staffPrefixes, refresh(), empty (+4 more)

### Community 124 - "key"
Cohesion: 0.36
Nodes (4): key(), checkSession(), finish(), issue()

### Community 125 - "item_photos"
Cohesion: 0.50
Nodes (3): item_photos, item_photos_item_order, item_photos_note

### Community 126 - "test-stock-ui.mjs"
Cohesion: 0.24
Nodes (8): click(), fill(), items, mock, movements, origin, run(), value()

### Community 127 - "test-customer-tablet-layout-ui.mjs"
Cohesion: 0.22
Nodes (10): agreement, akad, base, check(), items, read(), run(), service (+2 more)

### Community 129 - "waitForLoginHydration"
Cohesion: 0.25
Nodes (8): gql(), login(), origin, parse(), ref(), runCs, runTb, waitForLoginHydration()

### Community 131 - "test-cs-cancel-ui.mjs"
Cohesion: 0.43
Nodes (5): browser(), graphql(), origin, run(), value()

### Community 132 - "customer-inspection.ts"
Cohesion: 0.27
Nodes (9): checkKinds, checkStatus, CustomerInspection, decimal(), inspectionComparison(), inspectionValue(), active, notes() (+1 more)

### Community 133 - "customer-session-refresh.ts"
Cohesion: 0.32
Nodes (6): CustomerSessionState, reconnectGrace, refreshInterval, watchCustomerSession(), refresh(), visibilityChanged()

### Community 135 - "Uji coba kamera alat uji"
Cohesion: 0.20
Nodes (9): Jaringan, Kriteria lulus, Langkah uji, Latar belakang, Memakai kamera saat pelayanan, Penempatan kamera, Perangkat untuk uji coba, Uji coba kamera alat uji (+1 more)

### Community 136 - "service_reviews"
Cohesion: 0.83
Nodes (3): service_reviews, service_reviews_cs_recent, service_reviews_recent

### Community 137 - "pembayaran/+page.svelte"
Cohesion: 0.05
Nodes (45): act(), cancelConfirmation(), confirm(), date, detailError, detailLoading, filter(), finance (+37 more)

### Community 138 - "users.test.ts"
Cohesion: 0.19
Nodes (16): connectDeskTablet(), placedToday(), activeDesk(), assignDesk(), myDesk(), placeSessionAtMyDesk(), renameDesk(), selectMyDesk() (+8 more)

### Community 139 - "SessionTransfer.svelte"
Cohesion: 0.09
Nodes (24): serviceDate(), problem(), label(), busy, choices, clearResult(), date, error (+16 more)

### Community 140 - "daily-summary.test.ts"
Cohesion: 0.20
Nodes (3): Event, Item, local

### Community 141 - "Backup dan pemulihan PostgreSQL Safar Gold"
Cohesion: 0.40
Nodes (5): Backup dan latihan restore, Backup dan pemulihan PostgreSQL Safar Gold, Bukti latihan lokal, Sebelum digunakan, Video dan database

### Community 142 - "confirmation/+server.ts"
Cohesion: 0.29
Nodes (9): customerConfirmationStatus(), requestCustomerConfirmation(), actor(), GET(), headers, POST(), reasons, GET() (+1 more)

### Community 143 - "Daftar periksa grand opening Safar Gold"
Cohesion: 0.40
Nodes (5): Akun dan layanan, Bahan resmi dan aturan, Daftar periksa grand opening Safar Gold, Keputusan pemilik sistem, Perangkat toko

### Community 144 - "signature.ts"
Cohesion: 0.22
Nodes (7): Signature, signatureHeight, signatureLength(), signaturePath(), signatureWidth, strokeLength(), line

### Community 145 - "review-format.ts"
Cohesion: 0.27
Nodes (8): average(), clock(), fewScores, jakartaDay(), Person, reviewTime(), storeSummary(), ./$types

### Community 147 - "customer-confirmations.ts"
Cohesion: 0.28
Nodes (8): maskNik(), answerCustomerConfirmation(), ConfirmationState, ConfirmationStatus, digest(), fixFields, RawConfirmation, tabletConfirmation

### Community 148 - "CSDesk.svelte"
Cohesion: 0.35
Nodes (9): call(), changeAbsence(), graphql(), load(), loadDesk(), recall(), saveDesk(), start() (+1 more)

### Community 149 - "ref_node_crypto"
Cohesion: 0.23
Nodes (9): ref_node_crypto, digest(), reviewMinutes, serviceReviewPrompt(), serviceReviewRecap(), submitServiceReview(), local, thanksMinutes (+1 more)

### Community 150 - "test-video-page-ui.mjs"
Cohesion: 0.05
Nodes (37): Buttons, Component vocabulary, DESIGN.md — Safar Gold "Atelier", Design tokens, Fonts, Layout / shell, Radius scale, Shadows (+29 more)

### Community 151 - "test-consent-texts-ui.mjs"
Cohesion: 0.25
Nodes (6): draft(), long, mock, origin, run(), value()

### Community 152 - "tv-links.ts"
Cohesion: 0.31
Nodes (8): addLink(), LinkKind, linkLabels, linkSource(), linkThumbnail(), ParsedLink, parseLink(), youtubeHosts

### Community 153 - "seed-local-test-accounts.mjs"
Cohesion: 0.50
Nodes (4): accounts, file, password(), pool

### Community 154 - "test-kiosk-logout.mjs"
Cohesion: 0.33
Nodes (4): base, cookie, headers, newCookie

### Community 155 - "DeskAssignment.svelte"
Cohesion: 0.67
Nodes (5): place(), refresh(), release(), request(), warn

### Community 156 - "session-readonly.ts"
Cohesion: 0.17
Nodes (5): svelte, completedKey, key, provideSessionCompleted(), provideSessionReadonly()

### Community 157 - "test-desks-page-ui.mjs"
Cohesion: 0.43
Nodes (5): errorsIn(), origin, run(), unsaved(), value()

### Community 159 - "test-tv-video-ui.mjs"
Cohesion: 0.60
Nodes (4): base, evaluate(), run(), unroute()

### Community 160 - "payment-gp.ts"
Cohesion: 0.38
Nodes (5): gpRupiah(), parseGp(), saveGp(), requestSql, checkBeforeSave()

### Community 161 - "ref_node_child_process"
Cohesion: 0.09
Nodes (13): ref_node_child_process, base, browser(), run(), base, browser(), run(), origin (+5 more)

### Community 163 - "item-photos/+server.ts"
Cohesion: 0.38
Nodes (9): getItemPhoto(), listItemPhotos(), photoLimit, resolvePhotoRequest(), saveItemPhoto(), actor(), GET(), headers (+1 more)

### Community 164 - "tv/+page.svelte"
Cohesion: 0.15
Nodes (10): typescript, day(), CalledByLane, detectNewCalls(), SeenCalls, serviceDay(), markNewCalls(), refreshPrices() (+2 more)

### Community 166 - "daily-summary.ts"
Cohesion: 0.43
Nodes (6): dailySummary(), gpTotals(), itemGramsSql(), paidOnSql(), Side, Transaction

### Community 170 - "portrait-video/[id]/+server.ts"
Cohesion: 0.24
Nodes (10): ref_node_stream, directory(), filesPresent(), isOnAir(), matches(), MediaKind, mediaPath(), uploadVideo() (+2 more)

### Community 171 - "lib/service-stage.ts"
Cohesion: 0.16
Nodes (12): customerNow, NowContext, stageLines, PaymentMethod, paymentMethodForCustomer(), paymentMethods, displayStage, displayStages (+4 more)

### Community 172 - "test-kiosk-ticket-guidance.mjs"
Cohesion: 0.50
Nodes (3): base, check(), run()

### Community 173 - "test-kiosk-password-visibility.mjs"
Cohesion: 0.50
Nodes (3): base, check(), run()

### Community 174 - "inspection-consent-drafts.ts"
Cohesion: 0.33
Nodes (9): ConsentKind, consentKinds, currentInspectionConsentPublication(), kindOf(), listInspectionConsentDrafts(), lockPublications(), publicationLock(), publishInspectionConsentDraft() (+1 more)

### Community 176 - "portrait_videos"
Cohesion: 0.18
Nodes (11): portrait_video_publication, portrait_videos, tv_playlist_items, tv_playlist_items_media, tv_playlist_publication, tv_layout_items, tv_layout_items_media, tv_layouts (+3 more)

### Community 177 - "test-kiosk-idle-return.mjs"
Cohesion: 0.47
Nodes (4): advance(), base, check(), run()

### Community 178 - "DeviceStatus.svelte"
Cohesion: 0.70
Nodes (3): graphql(), load(), release()

### Community 179 - "at"
Cohesion: 0.50
Nodes (4): at(), fullShortDate(), longDate(), shortDate()

### Community 181 - "portrait-video.ts"
Cohesion: 0.13
Nodes (20): Invalid, Item, ItemInput, LayoutInput, mediaTypes, problem(), Queryable, SavedLayout (+12 more)

### Community 182 - "create-first-admin.mjs"
Cohesion: 0.40
Nodes (4): ref_node_process, [name, email], pool, target

## Knowledge Gaps
- **719 isolated node(s):** `public.app_settings`, `public.customers`, `public.eod_reports`, `public.user_profiles`, `queue_counters` (+714 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1017 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **39 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `pg` connect `pg` to `test-inspection-devices-ui.mjs`, `users.test.ts`, `customer-confirmations.ts`, `ref_node_crypto`, `test-video-page-ui.mjs`, `market-prices.ts`, `seed-local-test-accounts.mjs`, `test-sale-agreement-ui.mjs`, `payment-gp.ts`, `item-photos/+server.ts`, `daily-summary.ts`, `package.json`, `inspection-consent-drafts.ts`, `test-full-journey-ui.mjs`, `create-first-admin.mjs`, `portrait-video.ts`, `customer-profile.ts`, `sale-agreements.ts`, `documents.ts`, `temporary-signed-notes/+server.ts`, `reference-price-formula.ts`, `graphql.ts`, `test-inspection-transparency-ui.mjs`, `auth.ts`, `test-landing-ui.mjs`, `test-finance-payment-ui.mjs`, `payments.test.ts`, `customer-pairing.ts`, `graphql.queue.test.ts`, `inspection-devices.test.ts`, `authPool`, `ref_node_fs`, `document-links.ts`, `test-service-review-ui.mjs`?**
  _High betweenness centrality (0.081) - this node is a cross-community bridge._
- **Why does `Safar Gold — sistem baru` connect `reference-price-formula.ts` to `graphql.queue.test.ts`, `CSDesk.svelte`, `market-prices.ts`, `deployment.md`, `documents.ts`?**
  _High betweenness centrality (0.064) - this node is a cross-community bridge._
- **Why does `vitest` connect `graphql.queue.test.ts` to `customer-inspection.ts`, `customer-session-refresh.ts`, `users.test.ts`, `daily-summary.test.ts`, `CustomerIdentity.svelte`, `signature.ts`, `review-format.ts`, `ref_node_crypto`, `market-prices.ts`, `tv-links.ts`, `antrean/+page.svelte`, `tv/+page.svelte`, `package.json`, `lib/service-stage.ts`, `customer-profile.ts`, `temporary-signed-notes/+server.ts`, `svelte`, `reference-price-formula.ts`, `portrait-video.test.ts`, `graphql.ts`, `auth.ts`, `harga/+page.svelte`, `InspectionNotes.svelte`, `payments.test.ts`, `customer-pairing.ts`, `inspection-devices.test.ts`, `authPool`, `pg`, `camera-pilot.ts`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **What connects `public.app_settings`, `public.customers`, `public.eod_reports` to the rest of the system?**
  _719 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pekerjaan Selesai` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Should `test-inspection-devices-ui.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.062388591800356503 - nodes in this community are weakly interconnected._
- **Should `ringkasan-harian/+page.svelte` be split into smaller, more focused modules?**
  _Cohesion score 0.08695652173913043 - nodes in this community are weakly interconnected._