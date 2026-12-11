# Graph Report - safar-gold  (2026-12-11)

## Corpus Check
- 353 files · ~437,336 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 6, .css 3, .woff2 2)

## Summary
- 1894 nodes · 3856 edges · 158 communities (122 shown, 36 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 72 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `3f87c3e9`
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
- usulan-desain-tv-antrean.md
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
- payments.test.ts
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
- sale-agreements.ts
- Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa
- customer-profile.ts
- Safar Gold — sistem baru
- ref_types
- users.test.ts
- test-kiosk-logout.mjs
- Gold Type Modal Design
- pembayaran/+page.svelte
- ref_node_child_process
- CSDesk.svelte
- Kebijakan data pelanggan (CRM)
- customer-pairing.ts
- brief-analisis-proyek.md
- devDependencies
- graphql.ts
- argvinput
- deploy-production.sh
- Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?
- 046_desk_tablets.sql
- Q: Apalagi untuk selanjutnya?
- test-production-compose.mjs
- src_app_globals
- test-cs-desk-ui.mjs
- Rencana implementasi Safar Gold V1
- tv/+page.svelte
- Fondasi transaksi dan dokumen Safar Gold V1
- application
- test-inspection-transparency-ui.mjs
- Layar video TV portrait
- Pengalihan sesi pelayanan
- scripts
- test-landing-ui.mjs
- tutup-kas/+page.svelte
- usulan-tiga-referensi-antrean.md
- test-transaction-detail-ui.mjs
- Pemasangan server kamera alat
- test-finance-payment-ui.mjs
- test-kiosk-ticket-guidance.mjs
- 044_customer_data_requests.sql
- SessionTransfer.svelte
- vitest
- #lib/assets/safar-logo.webp
- test-admin-running-ui.mjs
- admin/+layout.svelte
- test-tv-ui.mjs
- Deployment Safar Gold
- InspectionNotes.svelte
- test-camera-pilot-ui.mjs
- ref_node_crypto
- test-market-prices-ui.mjs
- portrait-video.test.ts
- session-readonly.ts
- Spec: Order Lifecycle Hardening
- inspection-devices.ts
- auth.ts
- waitForLoginHydration
- test-service-review-ui.mjs
- routes/pelanggan/+page.svelte
- dependencies
- deployment.md
- backup-restore-drill.mjs
- transaction_versions
- test-cs-cancel-ui.mjs
- inspection_consent_requests
- routes/+page.svelte
- invoice/+page.svelte
- graphql.queue.test.ts
- market_price_snapshots
- better-auth
- #lib/admin-workspace.css
- customer-inspection.ts
- customer-session-refresh.ts
- Uji coba kamera alat uji
- service_reviews
- camera-pilot.ts
- customer-confirmations.ts
- document-links.ts
- item_photos
- Backup dan pemulihan PostgreSQL Safar Gold
- inspection-consent-drafts.ts
- Daftar periksa grand opening Safar Gold
- DESIGN.md — Safar Gold "Atelier"
- placedToday
- price-timing.test.ts
- svelte
- AdminActiveServices.svelte
- ref_node_fs
- CustomerPayout.svelte
- lib/service-stage.ts
- graphql
- customer-identity/+server.ts
- seed-local-test-accounts.mjs
- DeskAssignment.svelte
- test-kiosk-password-visibility.mjs

## God Nodes (most connected - your core abstractions)
1. `yoga` - 108 edges
2. `authPool` - 54 edges
3. `pg` - 53 edges
4. `"user"` - 48 edges
5. `vitest` - 47 edges
6. `auth` - 47 edges
7. `@sveltejs/kit` - 44 edges
8. `waitForLoginHydration()` - 37 edges
9. `placedToday()` - 26 edges
10. `service_sessions` - 20 edges

## Surprising Connections (you probably didn't know these)
- `Testing Strategy` --references--> `admin()`  [INFERRED]
  specs/order-lifecycle-hardening.md → src/routes/api/portrait-videos/+server.ts
- `Hardening Autentikasi dan Otorisasi API` --references--> `admin()`  [INFERRED]
  tasks/todo.md → src/routes/api/portrait-videos/+server.ts
- `Safar Gold — sistem baru` --references--> `publicMarketPrices()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/server/market-prices.ts
- `Dampak yang harus ditangani` --references--> `openDraftOrder()`  [INFERRED]
  specs/session-transfer.md → src/lib/server/order-drafts.ts
- `Safar Gold — sistem baru` --references--> `myQueueDesk()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/server/queue.ts

## Import Cycles
- 3-file cycle: `src/lib/server/sale-agreements.ts -> src/lib/server/transaction-versions.ts -> src/lib/server/service-stage.ts -> src/lib/server/sale-agreements.ts`

## Communities (158 total, 36 thin omitted)

### Community 0 - "Pekerjaan Selesai"
Cohesion: 0.06
Nodes (31): Backlog Audit Pre-Deployment, Browser, Accessibility, dan Performance, CI/CD dan Release Safety, Dashboard Analitik, Dashboard Performa CS, Definition of Done Backlog, Dependency Security, Error Handling dan Observability (+23 more)

### Community 4 - "test-inspection-devices-ui.mjs"
Cohesion: 0.06
Nodes (26): accounts, admin, as(), asked, assignmentId, browser(), cameraPort, cs (+18 more)

### Community 9 - "usulan-desain-tv-antrean.md"
Cohesion: 0.15
Nodes (10): Arah yang diusulkan, Kriteria penerimaan, Referensi dan batasan, Temuan, Tujuan, Kriteria validasi, Referensi, Temuan (+2 more)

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
Cohesion: 0.11
Nodes (20): intentLabels, ticketNumber(), busy, changed(), confirmationText(), confirmBusy, confirmMessage, confirmUrl (+12 more)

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
Nodes (46): ref_app, init(), antamChange(), AntamData, antamView(), Env, ErrorType, Fetch (+38 more)

### Community 23 - "test-cs-customer-ui.mjs"
Cohesion: 0.36
Nodes (7): browser(), graphql(), newSession(), openSession(), origin, run(), value()

### Community 26 - "antrean/+page.svelte"
Cohesion: 0.16
Nodes (20): discoverySources, goldOwnerships, joinChoice(), maxDetailLength, other, splitChoice(), validChoice(), closeMore() (+12 more)

### Community 27 - "test-sale-agreement-ui.mjs"
Cohesion: 0.15
Nodes (20): accounts, admin, as(), browser(), cs, csAgreement(), graphql(), inSection() (+12 more)

### Community 30 - "payments.test.ts"
Cohesion: 0.14
Nodes (23): addEvent(), cancelPaymentConfirmation(), cashDay(), clean(), closeCashDay(), confirmPayment(), dayClosed(), financeDashboard() (+15 more)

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
Cohesion: 0.16
Nodes (13): "user", session_transfer_cancellations, portrait_video_publication, portrait_videos, portrait_video_upload_cancellations, stock_items, stock_movement_cancellations, stock_movements (+5 more)

### Community 39 - "service_items"
Cohesion: 0.20
Nodes (11): service_items, service_items_ticket_order, inspection_notes, inspection_notes_item_order, photo_request_cancellations, device_reservations, device_reservations_open_cs, device_reservations_open_device (+3 more)

### Community 40 - "002_auth.sql"
Cohesion: 0.43
Nodes (6): "account", account_userId_idx, "session", session_userId_idx, "verification", verification_identifier_idx

### Community 41 - "service_desk_assignments"
Cohesion: 0.29
Nodes (7): service_desk_active_label, service_desk_active_ticket, service_desk_assignments, customer_pairings, customer_confirmation_answers, customer_confirmation_requests, customer_confirmation_requests_session

### Community 42 - "package.json"
Cohesion: 0.12
Nodes (16): imports, #lib, name, private, type, version, dataloader, graphql (+8 more)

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

### Community 54 - "sale-agreements.ts"
Cohesion: 0.20
Nodes (20): isSessionPaid(), submitPayment(), createSaleAgreementRequest(), decideSaleAgreement(), digest(), latestText(), payoutMatchSql(), SaleAgreementInput (+12 more)

### Community 56 - "Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa, Source Nodes

### Community 58 - "customer-profile.ts"
Cohesion: 0.17
Nodes (23): maskNik(), Customer, CustomerSearch, eraseCustomerIdentity(), groupVisits(), listCustomers(), phoneKey(), previousVisits() (+15 more)

### Community 59 - "Safar Gold — sistem baru"
Cohesion: 0.25
Nodes (5): Batas analisis, Mekanisme dan akses saat ini, Usulan tahap berikutnya, Safar Gold, Safar Gold — sistem baru

### Community 60 - "ref_types"
Cohesion: 0.05
Nodes (38): @sveltejs/kit, ref_types, requireAdmin(), agreementPdf(), basis(), decimal(), handoverPdf(), Inspection (+30 more)

### Community 61 - "users.test.ts"
Cohesion: 0.11
Nodes (20): issuedTickets, issueTicket(), local, getNote(), listNotes(), noteLimit, resolveNote(), saveNote() (+12 more)

### Community 62 - "test-kiosk-logout.mjs"
Cohesion: 0.33
Nodes (4): base, cookie, headers, newCookie

### Community 63 - "Gold Type Modal Design"
Cohesion: 0.40
Nodes (4): Add and Edit, Delete, Gold Type Modal Design, Shared Language

### Community 64 - "pembayaran/+page.svelte"
Cohesion: 0.10
Nodes (23): act(), cancelConfirmation(), confirm(), date, detailError, detailLoading, filter(), finance (+15 more)

### Community 65 - "ref_node_child_process"
Cohesion: 0.09
Nodes (14): ref_node_child_process, base, browser(), run(), base, browser(), run(), origin (+6 more)

### Community 66 - "CSDesk.svelte"
Cohesion: 0.13
Nodes (19): actionError, call(), day(), graphql(), load(), loadDesk(), loadError, loading (+11 more)

### Community 67 - "Kebijakan data pelanggan (CRM)"
Cohesion: 0.33
Nodes (5): Akses, Data yang dicatat, Hak pelanggan atas datanya (UU 27/2022 tentang Pelindungan Data Pribadi), Izin dihubungi lewat WhatsApp, Kebijakan data pelanggan (CRM)

### Community 68 - "customer-pairing.ts"
Cohesion: 0.11
Nodes (32): confirmationViewSql(), tabletConfirmation, local, connectDeskTablet(), connectTablet(), customerView(), decideInspectionConsent(), digest() (+24 more)

### Community 69 - "brief-analisis-proyek.md"
Cohesion: 0.13
Nodes (13): Alur yang dituju, Cakupan analisis, Keputusan yang diperlukan, Kondisi berdasarkan dokumentasi, Prioritas yang diusulkan, Teknologi dan batasan, Tujuan dan pengguna, Alur layanan yang perlu dibangun (+5 more)

### Community 70 - "devDependencies"
Cohesion: 0.18
Nodes (11): devDependencies, svelte, svelte-check, @sveltejs/adapter-auto, @sveltejs/adapter-node, @sveltejs/kit, @sveltejs/vite-plugin-svelte, @types/pg (+3 more)

### Community 71 - "graphql.ts"
Cohesion: 0.09
Nodes (43): adminAccess(), financeAccess(), kioskAccess(), paidError(), queueAccess(), yoga, InspectionInput, listInspectionNotes() (+35 more)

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

### Community 77 - "test-production-compose.mjs"
Cohesion: 0.15
Nodes (9): ref_node_os, ref_node_path, base, browser, base, dir, env, override (+1 more)

### Community 79 - "test-cs-desk-ui.mjs"
Cohesion: 0.20
Nodes (14): adminGraphql(), browser(), cancelLeftovers(), issued, issueLm(), lmButton(), login(), origin (+6 more)

### Community 80 - "Rencana implementasi Safar Gold V1"
Cohesion: 0.25
Nodes (8): Hal yang tidak boleh diasumsikan selesai, Rencana implementasi Safar Gold V1, Tahap 1 — fondasi terisolasi, Tahap 2 — antrean dan sesi, Tahap 3 — pemeriksaan dan persetujuan, Tahap 4 — harga, dokumen dan Finance, Tahap 5 — review dan kesiapan operasional, Tahap 6 — transisi dan landing page

### Community 81 - "tv/+page.svelte"
Cohesion: 0.19
Nodes (5): CalledByLane, detectNewCalls(), SeenCalls, serviceDay(), formatAmount()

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
Cohesion: 0.40
Nodes (4): Batas implementasi, Hasil pengujian lokal, Kriteria pengujian, Pengalihan sesi pelayanan

### Community 87 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, check, check:watch, dev, prepare, preview, seed:local-accounts (+1 more)

### Community 88 - "test-landing-ui.mjs"
Cohesion: 0.22
Nodes (8): goldYesterdayId, marketIds, open(), origin, pool, publicationId, run(), value()

### Community 89 - "tutup-kas/+page.svelte"
Cohesion: 0.10
Nodes (22): label(), actionError, busy, closeDay(), date, downloadCsv(), finance, graphql() (+14 more)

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
Cohesion: 0.14
Nodes (19): accounts, admin, agreement, as(), base, browser(), call(), click() (+11 more)

### Community 95 - "test-kiosk-ticket-guidance.mjs"
Cohesion: 0.50
Nodes (3): base, check(), run()

### Community 97 - "SessionTransfer.svelte"
Cohesion: 0.12
Nodes (15): svelte, busy, date, email, error, lane, notice, query() (+7 more)

### Community 98 - "vitest"
Cohesion: 0.12
Nodes (22): vitest, Dampak yang harus ditangani, ask(), local, session(), adminActiveServices(), announcedDesk(), callTicket() (+14 more)

### Community 99 - "#lib/assets/safar-logo.webp"
Cohesion: 0.13
Nodes (7): src_lib_video_tokens, adminArea, message, showDashboard, staffArea, staffPrefixes, closeStaff()

### Community 100 - "test-admin-running-ui.mjs"
Cohesion: 0.29
Nodes (9): browser(), graphql(), newService(), origin, ref(), run(), sessions, signIn() (+1 more)

### Community 101 - "admin/+layout.svelte"
Cohesion: 0.20
Nodes (3): render, active, ./$types

### Community 102 - "test-tv-ui.mjs"
Cohesion: 0.43
Nodes (6): base, checkAudioLayout(), evaluate(), prices, run(), tickets

### Community 103 - "Deployment Safar Gold"
Cohesion: 0.29
Nodes (7): Deployment Safar Gold, GitHub, Kebutuhan VPS, Membuat admin pertama, Migrasi dan deploy, Rollback, Setelah deploy pertama

### Community 104 - "InspectionNotes.svelte"
Cohesion: 0.18
Nodes (14): InspectionNote, latestInspectionNotes(), photoLimit, PreparedPhoto, preparePhoto(), signatureMatches(), steps, validPurity() (+6 more)

### Community 105 - "test-camera-pilot-ui.mjs"
Cohesion: 0.12
Nodes (14): accounts, as(), browser(), cs, finance, login(), origin, read() (+6 more)

### Community 107 - "ref_node_crypto"
Cohesion: 0.16
Nodes (23): ref_node_crypto, pg, addInspectionNote(), releaseOnRecord(), openDraftOrder(), refuseWhenPaid(), local, agreedSql() (+15 more)

### Community 108 - "test-market-prices-ui.mjs"
Cohesion: 0.29
Nodes (5): ids, origin, pool, run(), value()

### Community 109 - "portrait-video.test.ts"
Cohesion: 0.25
Nodes (16): ref_node_stream, currentVideo(), directory(), listVideos(), publishVideo(), resolveVideoUpload(), local, uploadVideo() (+8 more)

### Community 111 - "session-readonly.ts"
Cohesion: 0.12
Nodes (4): completedKey, key, provideSessionCompleted(), provideSessionReadonly()

### Community 113 - "Spec: Order Lifecycle Hardening"
Cohesion: 0.12
Nodes (16): Boundaries, Cancel, Code Style, Commands, Create, Edit, EOD, Objective (+8 more)

### Community 114 - "inspection-devices.ts"
Cohesion: 0.14
Nodes (21): adminReleaseInspectionDevice(), cameraAllowed(), closeLapsed(), Device, deviceKinds, inForceSql(), listInspectionDevices(), mac() (+13 more)

### Community 115 - "auth.ts"
Cohesion: 0.10
Nodes (17): url, auth, authPool, isLocal, local, local, local, publicQueueAudio() (+9 more)

### Community 116 - "waitForLoginHydration"
Cohesion: 0.25
Nodes (8): gql(), login(), origin, parse(), ref(), runCs, runTb, waitForLoginHydration()

### Community 117 - "test-service-review-ui.mjs"
Cohesion: 0.13
Nodes (13): accounts, admin, as(), assignmentId, browser(), login(), origin, pool (+5 more)

### Community 118 - "routes/pelanggan/+page.svelte"
Cohesion: 0.04
Nodes (40): agreementFor, allChecks, answeredConfirmation, centered, choiceFor, comment, compact, consentFor (+32 more)

### Community 119 - "dependencies"
Cohesion: 0.29
Nodes (7): dependencies, better-auth, dataloader, graphql, graphql-yoga, pdf-lib, pg

### Community 120 - "deployment.md"
Cohesion: 0.33
Nodes (3): Belum ditetapkan atau belum diimplementasikan, Safar Gold — akses yang tersedia saat ini, Uji perangkat toko Safar Gold

### Community 121 - "backup-restore-drill.mjs"
Cohesion: 0.40
Nodes (3): ref_node_timers, docker(), videoMatches()

### Community 122 - "transaction_versions"
Cohesion: 0.24
Nodes (9): order_drafts, transaction_version_items, transaction_versions, invoice_counters, payment_events, payment_events_created_idx, payment_requests, payment_requests_submitted_idx (+1 more)

### Community 123 - "test-cs-cancel-ui.mjs"
Cohesion: 0.43
Nodes (5): browser(), graphql(), origin, run(), value()

### Community 124 - "inspection_consent_requests"
Cohesion: 0.50
Nodes (3): inspection_consent_requests, inspection_consent_requests_session, inspection_consent_decisions

### Community 125 - "routes/+page.svelte"
Cohesion: 0.09
Nodes (5): landingContact, change(), src_routes_landing, onScroll(), ./$types

### Community 126 - "invoice/+page.svelte"
Cohesion: 0.40
Nodes (3): string, ticket, ./$types

### Community 127 - "graphql.queue.test.ts"
Cohesion: 0.13
Nodes (17): issuedTickets, issueTicket(), local, testDesks, getItemPhoto(), listItemPhotos(), photoLimit, resolvePhotoRequest() (+9 more)

### Community 129 - "better-auth"
Cohesion: 0.25
Nodes (6): better-auth, ref_node_process, [name, email], pool, target, pool

### Community 131 - "#lib/admin-workspace.css"
Cohesion: 0.13
Nodes (5): deviceKinds, ./$types, ratingNames, ./$types, ./$types

### Community 132 - "customer-inspection.ts"
Cohesion: 0.22
Nodes (11): checkKinds, checkStatus, CustomerInspection, decimal(), inspectionComparison(), inspectionValue(), active, #each() (+3 more)

### Community 133 - "customer-session-refresh.ts"
Cohesion: 0.32
Nodes (6): CustomerSessionState, reconnectGrace, refreshInterval, watchCustomerSession(), refresh(), visibilityChanged()

### Community 135 - "Uji coba kamera alat uji"
Cohesion: 0.20
Nodes (9): Jaringan, Kriteria lulus, Langkah uji, Latar belakang, Memakai kamera saat pelayanan, Penempatan kamera, Perangkat untuk uji coba, Uji coba kamera alat uji (+1 more)

### Community 136 - "service_reviews"
Cohesion: 0.83
Nodes (3): service_reviews, service_reviews_cs_recent, service_reviews_recent

### Community 137 - "camera-pilot.ts"
Cohesion: 0.24
Nodes (10): cameraAddress, frameUrl(), gathered(), localHosts, openStream(), query(), stallWatch(), takeFrame() (+2 more)

### Community 138 - "customer-confirmations.ts"
Cohesion: 0.23
Nodes (12): answerCustomerConfirmation(), ConfirmationState, ConfirmationStatus, customerConfirmationStatus(), digest(), RawConfirmation, requestCustomerConfirmation(), actor() (+4 more)

### Community 139 - "document-links.ts"
Cohesion: 0.22
Nodes (12): createDocumentLink(), digest(), documentSharing(), Kind, names, openSharedDocument(), pdf, shareLinkHours (+4 more)

### Community 140 - "item_photos"
Cohesion: 0.50
Nodes (3): item_photos, item_photos_item_order, item_photos_note

### Community 141 - "Backup dan pemulihan PostgreSQL Safar Gold"
Cohesion: 0.40
Nodes (5): Backup dan latihan restore, Backup dan pemulihan PostgreSQL Safar Gold, Bukti latihan lokal, Sebelum digunakan, Video dan database

### Community 142 - "inspection-consent-drafts.ts"
Cohesion: 0.33
Nodes (9): ConsentKind, consentKinds, currentInspectionConsentPublication(), kindOf(), listInspectionConsentDrafts(), lockPublications(), publicationLock(), publishInspectionConsentDraft() (+1 more)

### Community 143 - "Daftar periksa grand opening Safar Gold"
Cohesion: 0.40
Nodes (5): Akun dan layanan, Bahan resmi dan aturan, Daftar periksa grand opening Safar Gold, Keputusan pemilik sistem, Perangkat toko

### Community 144 - "DESIGN.md — Safar Gold "Atelier""
Cohesion: 0.18
Nodes (11): Buttons, Component vocabulary, DESIGN.md — Safar Gold "Atelier", Design tokens, Fonts, Layout / shell, Radius scale, Shadows (+3 more)

### Community 145 - "placedToday"
Cohesion: 0.29
Nodes (8): placedToday(), createInspectionConsentRequest(), inspectionConsentContext(), inspectionConsentHistory(), resolveInspectionConsentRequest(), activeDesk(), myDesk(), selectMyDesk()

### Community 149 - "AdminActiveServices.svelte"
Cohesion: 0.31
Nodes (3): graphql(), load(), release()

### Community 150 - "ref_node_fs"
Cohesion: 0.25
Nodes (7): ref_node_fs, files, pool, target, docker(), run(), started

### Community 151 - "CustomerPayout.svelte"
Cohesion: 0.36
Nodes (6): banks, joinBank(), otherBank, splitBank(), load(), showBank()

### Community 152 - "lib/service-stage.ts"
Cohesion: 0.33
Nodes (6): customerNow, stageLines, displayStage, displayStages, ServiceStage, serviceStages

### Community 153 - "graphql"
Cohesion: 0.28
Nodes (6): release(), withoutCamera(), cancelSession(), graphql(), number(), ./$types

### Community 154 - "customer-identity/+server.ts"
Cohesion: 0.43
Nodes (5): whatsappConsentWording, actor(), GET(), headers, POST()

### Community 155 - "seed-local-test-accounts.mjs"
Cohesion: 0.40
Nodes (5): accounts, file, password(), pool, cookie()

### Community 156 - "DeskAssignment.svelte"
Cohesion: 0.67
Nodes (5): place(), refresh(), release(), request(), warn

### Community 157 - "test-kiosk-password-visibility.mjs"
Cohesion: 0.50
Nodes (3): base, check(), run()

## Knowledge Gaps
- **598 isolated node(s):** `public.app_settings`, `public.customers`, `public.eod_reports`, `public.user_profiles`, `queue_counters` (+593 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 835 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **36 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `pg` connect `ref_node_crypto` to `better-auth`, `test-inspection-devices-ui.mjs`, `customer-confirmations.ts`, `document-links.ts`, `inspection-consent-drafts.ts`, `placedToday`, `ref_node_fs`, `market-prices.ts`, `test-sale-agreement-ui.mjs`, `seed-local-test-accounts.mjs`, `payments.test.ts`, `package.json`, `test-full-journey-ui.mjs`, `sale-agreements.ts`, `customer-profile.ts`, `ref_types`, `users.test.ts`, `customer-pairing.ts`, `graphql.ts`, `test-inspection-transparency-ui.mjs`, `test-landing-ui.mjs`, `test-finance-payment-ui.mjs`, `vitest`, `test-market-prices-ui.mjs`, `portrait-video.test.ts`, `inspection-devices.ts`, `auth.ts`, `test-service-review-ui.mjs`, `graphql.queue.test.ts`?**
  _High betweenness centrality (0.114) - this node is a cross-community bridge._
- **Why does `Safar Gold — sistem baru` connect `Safar Gold — sistem baru` to `vitest`, `ref_types`, `portrait-video.test.ts`, `market-prices.ts`?**
  _High betweenness centrality (0.073) - this node is a cross-community bridge._
- **Why does `vitest` connect `vitest` to `customer-inspection.ts`, `customer-session-refresh.ts`, `camera-pilot.ts`, `price-timing.test.ts`, `svelte`, `market-prices.ts`, `CustomerPayout.svelte`, `lib/service-stage.ts`, `antrean/+page.svelte`, `payments.test.ts`, `package.json`, `customer-profile.ts`, `ref_types`, `users.test.ts`, `customer-pairing.ts`, `graphql.ts`, `tv/+page.svelte`, `SessionTransfer.svelte`, `InspectionNotes.svelte`, `ref_node_crypto`, `portrait-video.test.ts`, `auth.ts`, `graphql.queue.test.ts`?**
  _High betweenness centrality (0.056) - this node is a cross-community bridge._
- **What connects `public.app_settings`, `public.customers`, `public.eod_reports` to the rest of the system?**
  _598 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pekerjaan Selesai` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Should `test-inspection-devices-ui.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.062388591800356503 - nodes in this community are weakly interconnected._
- **Should `queue_tickets` be split into smaller, more focused modules?**
  _Cohesion score 0.11764705882352941 - nodes in this community are weakly interconnected._