# Graph Report - safar-gold  (2026-12-11)

## Corpus Check
- 351 files · ~429,774 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 6, .css 3, .woff2 2)

## Summary
- 1917 nodes · 3876 edges · 147 communities (113 shown, 34 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 78 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a7dae851`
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
- routes/+page.svelte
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
- test-camera-pilot-ui.mjs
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
- inspection-devices.test.ts
- Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa
- customer-profile.ts
- deployment.md
- ref_types
- temporary-signed-notes/+server.ts
- test-kiosk-logout.mjs
- Gold Type Modal Design
- pembayaran/+page.svelte
- #lib/assets/safar-logo.webp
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
- DeskAssignment.svelte
- src_app_globals
- waitForLoginHydration
- Rencana implementasi Safar Gold V1
- Spec: Order Lifecycle Hardening
- Fondasi transaksi dan dokumen Safar Gold V1
- application
- #lib/admin-workspace.css
- Layar video TV portrait
- Pengalihan sesi pelayanan
- scripts
- test-landing-ui.mjs
- test-production-compose.mjs
- usulan-tiga-referensi-antrean.md
- test-transaction-detail-ui.mjs
- Pemasangan server kamera alat
- test-finance-payment-ui.mjs
- test-sale-agreement-ui.mjs
- 044_customer_data_requests.sql
- SessionTransfer.svelte
- ref_node_crypto
- authPool
- test-admin-running-ui.mjs
- graphql.queue.test.ts
- test-tv-ui.mjs
- Deployment Safar Gold
- InspectionNotes.svelte
- ref_node_child_process
- session-cancellation.test.ts
- test-market-prices-ui.mjs
- portrait-video.test.ts
- svelte
- service-reviews.test.ts
- ref_node_fs
- reference-prices.ts
- test-customer-confirmation-ui.mjs
- test-service-review-ui.mjs
- routes/pelanggan/+page.svelte
- dependencies
- camera-pilot.ts
- customer-confirmations.ts
- transaction_versions
- test-cs-cancel-ui.mjs
- inspection_consent_requests
- test-inspection-transparency-ui.mjs
- invoice/+page.svelte
- service-session.ts
- market_price_snapshots
- better-auth
- auth.ts
- customer-inspection.ts
- customer-session-refresh.ts
- backup-restore-drill.mjs
- Uji coba kamera alat uji
- service_reviews
- number
- graphql
- seed-local-test-accounts.mjs
- item_photos
- test-cs-stage-ui.mjs
- inspection-consent-drafts.ts
- test-admin-ui.mjs
- test-kiosk-password-visibility.mjs
- statusOf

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

## Communities (147 total, 34 thin omitted)

### Community 0 - "Pekerjaan Selesai"
Cohesion: 0.06
Nodes (31): Backlog Audit Pre-Deployment, Browser, Accessibility, dan Performance, CI/CD dan Release Safety, Dashboard Analitik, Dashboard Performa CS, Definition of Done Backlog, Dependency Security, Error Handling dan Observability (+23 more)

### Community 4 - "test-inspection-devices-ui.mjs"
Cohesion: 0.06
Nodes (26): accounts, admin, as(), asked, assignmentId, browser(), cameraPort, cs (+18 more)

### Community 9 - "routes/+page.svelte"
Cohesion: 0.04
Nodes (26): Buttons, Component vocabulary, DESIGN.md — Safar Gold "Atelier", Design tokens, Fonts, Layout / shell, Radius scale, Shadows (+18 more)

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
Cohesion: 0.09
Nodes (26): banks, joinBank(), otherBank, splitBank(), intentLabels, ticketNumber(), busy, changed() (+18 more)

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
Cohesion: 0.04
Nodes (53): discoverySources, goldOwnerships, joinChoice(), maxDetailLength, other, splitChoice(), validChoice(), barHeight (+45 more)

### Community 27 - "test-camera-pilot-ui.mjs"
Cohesion: 0.18
Nodes (11): accounts, as(), browser(), cs, finance, login(), origin, ref() (+3 more)

### Community 30 - "payments.test.ts"
Cohesion: 0.14
Nodes (22): addEvent(), cancelPaymentConfirmation(), cashDay(), clean(), closeCashDay(), confirmPayment(), dayClosed(), financeDashboard() (+14 more)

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

### Community 54 - "inspection-devices.test.ts"
Cohesion: 0.14
Nodes (24): cameraAllowed(), cameraToken(), closeLapsed(), Device, deviceKinds, inForceSql(), listInspectionDevices(), mac() (+16 more)

### Community 56 - "Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa, Source Nodes

### Community 58 - "customer-profile.ts"
Cohesion: 0.11
Nodes (30): maskNik(), Customer, CustomerSearch, eraseCustomerIdentity(), groupVisits(), listCustomers(), phoneKey(), previousVisits() (+22 more)

### Community 59 - "deployment.md"
Cohesion: 0.12
Nodes (11): Batas analisis, Mekanisme dan akses saat ini, Usulan tahap berikutnya, Backup dan latihan restore, Backup dan pemulihan PostgreSQL Safar Gold, Bukti latihan lokal, Sebelum digunakan, Video dan database (+3 more)

### Community 60 - "ref_types"
Cohesion: 0.06
Nodes (29): @sveltejs/kit, ref_types, agreementPdf(), basis(), decimal(), handoverPdf(), Inspection, invoicePdf() (+21 more)

### Community 61 - "temporary-signed-notes/+server.ts"
Cohesion: 0.32
Nodes (10): getNote(), listNotes(), noteLimit, resolveNote(), saveNote(), local, actor(), GET() (+2 more)

### Community 62 - "test-kiosk-logout.mjs"
Cohesion: 0.33
Nodes (4): base, cookie, headers, newCookie

### Community 63 - "Gold Type Modal Design"
Cohesion: 0.40
Nodes (4): Add and Edit, Delete, Gold Type Modal Design, Shared Language

### Community 64 - "pembayaran/+page.svelte"
Cohesion: 0.05
Nodes (44): act(), cancelConfirmation(), confirm(), date, detailError, detailLoading, filter(), finance (+36 more)

### Community 65 - "#lib/assets/safar-logo.webp"
Cohesion: 0.11
Nodes (9): render, src_lib_video_tokens, active, ./$types, adminArea, message, showDashboard, staffArea (+1 more)

### Community 66 - "CSDesk.svelte"
Cohesion: 0.06
Nodes (30): typescript, customerNow(), stageSentence, welcome, displayStage, displayStages, ServiceStage, serviceStages (+22 more)

### Community 67 - "Kebijakan data pelanggan (CRM)"
Cohesion: 0.33
Nodes (5): Akses, Data yang dicatat, Hak pelanggan atas datanya (UU 27/2022 tentang Pelindungan Data Pribadi), Izin dihubungi lewat WhatsApp, Kebijakan data pelanggan (CRM)

### Community 68 - "customer-pairing.ts"
Cohesion: 0.17
Nodes (24): confirmationViewSql(), tabletConfirmation, connectDeskTablet(), connectTablet(), customerView(), decideInspectionConsent(), digest(), disconnectTablet() (+16 more)

### Community 69 - "brief-analisis-proyek.md"
Cohesion: 0.13
Nodes (13): Alur yang dituju, Cakupan analisis, Keputusan yang diperlukan, Kondisi berdasarkan dokumentasi, Prioritas yang diusulkan, Teknologi dan batasan, Tujuan dan pengguna, Alur layanan yang perlu dibangun (+5 more)

### Community 70 - "devDependencies"
Cohesion: 0.18
Nodes (11): devDependencies, svelte, svelte-check, @sveltejs/adapter-auto, @sveltejs/adapter-node, @sveltejs/kit, @sveltejs/vite-plugin-svelte, @types/pg (+3 more)

### Community 71 - "graphql.ts"
Cohesion: 0.08
Nodes (45): adminAccess(), financeAccess(), kioskAccess(), paidError(), queueAccess(), yoga, createInspectionConsentRequest(), inspectionConsentContext() (+37 more)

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

### Community 77 - "DeskAssignment.svelte"
Cohesion: 0.67
Nodes (5): place(), refresh(), release(), request(), warn

### Community 79 - "waitForLoginHydration"
Cohesion: 0.22
Nodes (13): adminGraphql(), browser(), cancelLeftovers(), issued, issueLm(), lmButton(), login(), origin (+5 more)

### Community 80 - "Rencana implementasi Safar Gold V1"
Cohesion: 0.25
Nodes (8): Hal yang tidak boleh diasumsikan selesai, Rencana implementasi Safar Gold V1, Tahap 1 — fondasi terisolasi, Tahap 2 — antrean dan sesi, Tahap 3 — pemeriksaan dan persetujuan, Tahap 4 — harga, dokumen dan Finance, Tahap 5 — review dan kesiapan operasional, Tahap 6 — transisi dan landing page

### Community 81 - "Spec: Order Lifecycle Hardening"
Cohesion: 0.12
Nodes (16): Boundaries, Cancel, Code Style, Commands, Create, Edit, EOD, Objective (+8 more)

### Community 82 - "Fondasi transaksi dan dokumen Safar Gold V1"
Cohesion: 0.25
Nodes (8): Aturan teknis untuk implementasi berikutnya, Bahan dan keputusan yang masih diperlukan, Dasar yang sudah diputuskan, Fondasi transaksi dan dokumen Safar Gold V1, Kriteria pengujian saat aturan tersedia, Pemisahan data dan tanggung jawab, Rancangan rinci untuk implementasi saat bahan tersedia, Verifikasi draf di browser lokal

### Community 84 - "#lib/admin-workspace.css"
Cohesion: 0.12
Nodes (5): deviceKinds, ./$types, ratingNames, ./$types, ./$types

### Community 85 - "Layar video TV portrait"
Cohesion: 0.40
Nodes (4): Kebutuhan yang disepakati, Kriteria verifikasi, Layar video TV portrait, Rancangan tahap awal

### Community 86 - "Pengalihan sesi pelayanan"
Cohesion: 0.22
Nodes (7): Belum ditetapkan atau belum diimplementasikan, Safar Gold — akses yang tersedia saat ini, Batas implementasi, Dampak yang harus ditangani, Hasil pengujian lokal, Kriteria pengujian, Pengalihan sesi pelayanan

### Community 87 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, check, check:watch, dev, prepare, preview, seed:local-accounts (+1 more)

### Community 88 - "test-landing-ui.mjs"
Cohesion: 0.24
Nodes (7): marketIds, open(), origin, pool, publicationId, run(), value()

### Community 89 - "test-production-compose.mjs"
Cohesion: 0.15
Nodes (9): ref_node_os, ref_node_path, base, browser, base, dir, env, override (+1 more)

### Community 90 - "usulan-tiga-referensi-antrean.md"
Cohesion: 0.33
Nodes (5): Arah visual, Kios: pilihan layanan, Kios: tiket, TV antrean, Validasi dan urutan

### Community 91 - "test-transaction-detail-ui.mjs"
Cohesion: 0.33
Nodes (6): base, browser(), call(), reloadDraft(), run(), text()

### Community 93 - "Pemasangan server kamera alat"
Cohesion: 0.20
Nodes (9): Cara kerja, Kendala yang mungkin muncul, Memeriksa hasil pemasangan, Mendaftarkan alat di aplikasi, Pemasangan di mini PC (Ubuntu 24.04, disarankan), Pemasangan server kamera alat, Pengamanan kamera, Uji di komputer pengembang (+1 more)

### Community 94 - "test-finance-payment-ui.mjs"
Cohesion: 0.14
Nodes (19): accounts, admin, agreement, as(), base, browser(), call(), click() (+11 more)

### Community 95 - "test-sale-agreement-ui.mjs"
Cohesion: 0.15
Nodes (20): accounts, admin, as(), browser(), cs, csAgreement(), graphql(), inSection() (+12 more)

### Community 97 - "SessionTransfer.svelte"
Cohesion: 0.12
Nodes (14): svelte, busy, date, email, error, lane, notice, query() (+6 more)

### Community 98 - "ref_node_crypto"
Cohesion: 0.15
Nodes (17): ref_node_crypto, pg, vitest, isLocal, local, adminActiveServices(), local, local (+9 more)

### Community 99 - "authPool"
Cohesion: 0.09
Nodes (18): auth, authPool, local, local, local, issuedTickets, local, local (+10 more)

### Community 100 - "test-admin-running-ui.mjs"
Cohesion: 0.29
Nodes (9): browser(), graphql(), newService(), origin, ref(), run(), sessions, signIn() (+1 more)

### Community 101 - "graphql.queue.test.ts"
Cohesion: 0.11
Nodes (22): issuedTickets, issueTicket(), local, testDesks, session(), getItemPhoto(), listItemPhotos(), photoLimit (+14 more)

### Community 102 - "test-tv-ui.mjs"
Cohesion: 0.43
Nodes (6): base, checkAudioLayout(), evaluate(), prices, run(), tickets

### Community 103 - "Deployment Safar Gold"
Cohesion: 0.33
Nodes (6): Deployment Safar Gold, GitHub, Kebutuhan VPS, Membuat admin pertama, Migrasi dan deploy, Rollback

### Community 104 - "InspectionNotes.svelte"
Cohesion: 0.18
Nodes (14): InspectionNote, latestInspectionNotes(), photoLimit, PreparedPhoto, preparePhoto(), signatureMatches(), steps, validPurity() (+6 more)

### Community 105 - "ref_node_child_process"
Cohesion: 0.10
Nodes (12): ref_node_child_process, origin, result, script, base, base, check(), run() (+4 more)

### Community 107 - "session-cancellation.test.ts"
Cohesion: 0.12
Nodes (26): addInspectionNote(), releaseOnRecord(), InspectionInput, listInspectionNotes(), listPendingInspections(), pendingInspectionSummary(), listTodayTicketPage(), recallTicket() (+18 more)

### Community 108 - "test-market-prices-ui.mjs"
Cohesion: 0.29
Nodes (5): ids, origin, pool, run(), value()

### Community 109 - "portrait-video.test.ts"
Cohesion: 0.25
Nodes (16): ref_node_stream, currentVideo(), directory(), listVideos(), publishVideo(), resolveVideoUpload(), local, uploadVideo() (+8 more)

### Community 111 - "svelte"
Cohesion: 0.10
Nodes (5): completedKey, key, provideSessionCompleted(), provideSessionReadonly(), waitingBarWidth()

### Community 113 - "service-reviews.test.ts"
Cohesion: 0.21
Nodes (11): tabletState(), digest(), reviewMinutes, serviceReviewPrompt(), serviceReviewRecap(), submitServiceReview(), local, thanksMinutes (+3 more)

### Community 114 - "ref_node_fs"
Cohesion: 0.25
Nodes (7): ref_node_fs, files, pool, target, docker(), run(), started

### Community 115 - "reference-prices.ts"
Cohesion: 0.38
Nodes (5): currentReferencePrices(), Entry, publishReferencePrices(), referencePriceHistory(), GET()

### Community 116 - "test-customer-confirmation-ui.mjs"
Cohesion: 0.27
Nodes (7): gql(), login(), origin, parse(), ref(), runCs, runTb

### Community 117 - "test-service-review-ui.mjs"
Cohesion: 0.13
Nodes (13): accounts, admin, as(), assignmentId, browser(), login(), origin, pool (+5 more)

### Community 118 - "routes/pelanggan/+page.svelte"
Cohesion: 0.04
Nodes (39): agreementFor, allChecks, answeredConfirmation, centered, choiceFor, comment, consentFor, consentSignature (+31 more)

### Community 119 - "dependencies"
Cohesion: 0.29
Nodes (7): dependencies, better-auth, dataloader, graphql, graphql-yoga, pdf-lib, pg

### Community 120 - "camera-pilot.ts"
Cohesion: 0.18
Nodes (12): read(), status(), cameraAddress, frameUrl(), gathered(), localHosts, openStream(), query() (+4 more)

### Community 121 - "customer-confirmations.ts"
Cohesion: 0.20
Nodes (13): answerCustomerConfirmation(), ConfirmationState, ConfirmationStatus, customerConfirmationStatus(), digest(), RawConfirmation, requestCustomerConfirmation(), whatsappConsentWording (+5 more)

### Community 122 - "transaction_versions"
Cohesion: 0.24
Nodes (9): order_drafts, transaction_version_items, transaction_versions, invoice_counters, payment_events, payment_events_created_idx, payment_requests, payment_requests_submitted_idx (+1 more)

### Community 123 - "test-cs-cancel-ui.mjs"
Cohesion: 0.43
Nodes (5): browser(), graphql(), origin, run(), value()

### Community 124 - "inspection_consent_requests"
Cohesion: 0.50
Nodes (3): inspection_consent_requests, inspection_consent_requests_session, inspection_consent_decisions

### Community 125 - "test-inspection-transparency-ui.mjs"
Cohesion: 0.09
Nodes (19): ref_node_zlib, accounts, as(), assignmentId, browser(), cs, folder, image (+11 more)

### Community 126 - "invoice/+page.svelte"
Cohesion: 0.40
Nodes (3): string, ticket, ./$types

### Community 127 - "service-session.ts"
Cohesion: 0.17
Nodes (20): isSessionPaid(), refuseWhenPaid(), submitPayment(), createSaleAgreementRequest(), versionAgreed(), cancelServiceSession(), completeServiceSession(), findServiceSession() (+12 more)

### Community 129 - "better-auth"
Cohesion: 0.25
Nodes (6): better-auth, ref_node_process, [name, email], pool, target, pool

### Community 131 - "auth.ts"
Cohesion: 0.12
Nodes (18): url, requireAdmin(), event, getSession, load(), load(), actions, load() (+10 more)

### Community 132 - "customer-inspection.ts"
Cohesion: 0.27
Nodes (9): checkKinds, checkStatus, CustomerInspection, decimal(), inspectionComparison(), inspectionValue(), active, notes() (+1 more)

### Community 133 - "customer-session-refresh.ts"
Cohesion: 0.32
Nodes (6): CustomerSessionState, reconnectGrace, refreshInterval, watchCustomerSession(), refresh(), visibilityChanged()

### Community 134 - "backup-restore-drill.mjs"
Cohesion: 0.40
Nodes (3): ref_node_timers, docker(), videoMatches()

### Community 135 - "Uji coba kamera alat uji"
Cohesion: 0.20
Nodes (9): Jaringan, Kriteria lulus, Langkah uji, Latar belakang, Memakai kamera saat pelayanan, Penempatan kamera, Perangkat untuk uji coba, Uji coba kamera alat uji (+1 more)

### Community 136 - "service_reviews"
Cohesion: 0.83
Nodes (3): service_reviews, service_reviews_cs_recent, service_reviews_recent

### Community 137 - "number"
Cohesion: 0.13
Nodes (7): ./$types, graphql(), load(), release(), number(), searchSession(), closeStaff()

### Community 138 - "graphql"
Cohesion: 0.22
Nodes (11): release(), withoutCamera(), cancelSession(), closeSession(), followHistory(), graphql(), leaveSession(), linkedSession() (+3 more)

### Community 139 - "seed-local-test-accounts.mjs"
Cohesion: 0.40
Nodes (5): accounts, file, password(), pool, cookie()

### Community 140 - "item_photos"
Cohesion: 0.50
Nodes (3): item_photos, item_photos_item_order, item_photos_note

### Community 141 - "test-cs-stage-ui.mjs"
Cohesion: 0.50
Nodes (3): base, browser(), run()

### Community 142 - "inspection-consent-drafts.ts"
Cohesion: 0.33
Nodes (9): ConsentKind, consentKinds, currentInspectionConsentPublication(), kindOf(), listInspectionConsentDrafts(), lockPublications(), publicationLock(), publishInspectionConsentDraft() (+1 more)

### Community 143 - "test-admin-ui.mjs"
Cohesion: 0.50
Nodes (3): base, browser(), run()

### Community 144 - "test-kiosk-password-visibility.mjs"
Cohesion: 0.50
Nodes (3): base, check(), run()

## Knowledge Gaps
- **626 isolated node(s):** `public.app_settings`, `public.customers`, `public.eod_reports`, `public.user_profiles`, `queue_counters` (+621 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 863 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **34 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `pg` connect `ref_node_crypto` to `better-auth`, `auth.ts`, `test-inspection-devices-ui.mjs`, `seed-local-test-accounts.mjs`, `inspection-consent-drafts.ts`, `market-prices.ts`, `payments.test.ts`, `package.json`, `test-full-journey-ui.mjs`, `inspection-devices.test.ts`, `customer-profile.ts`, `ref_types`, `temporary-signed-notes/+server.ts`, `customer-pairing.ts`, `graphql.ts`, `test-landing-ui.mjs`, `test-finance-payment-ui.mjs`, `test-sale-agreement-ui.mjs`, `authPool`, `graphql.queue.test.ts`, `session-cancellation.test.ts`, `test-market-prices-ui.mjs`, `portrait-video.test.ts`, `service-reviews.test.ts`, `ref_node_fs`, `reference-prices.ts`, `test-service-review-ui.mjs`, `customer-confirmations.ts`, `test-inspection-transparency-ui.mjs`, `service-session.ts`?**
  _High betweenness centrality (0.096) - this node is a cross-community bridge._
- **Why does `Safar Gold — sistem baru` connect `deployment.md` to `ref_node_crypto`, `ref_types`, `portrait-video.test.ts`, `market-prices.ts`?**
  _High betweenness centrality (0.075) - this node is a cross-community bridge._
- **Why does `vitest` connect `ref_node_crypto` to `auth.ts`, `customer-inspection.ts`, `customer-session-refresh.ts`, `CustomerIdentity.svelte`, `market-prices.ts`, `antrean/+page.svelte`, `payments.test.ts`, `package.json`, `inspection-devices.test.ts`, `ref_types`, `temporary-signed-notes/+server.ts`, `CSDesk.svelte`, `customer-pairing.ts`, `graphql.ts`, `SessionTransfer.svelte`, `authPool`, `graphql.queue.test.ts`, `InspectionNotes.svelte`, `session-cancellation.test.ts`, `portrait-video.test.ts`, `svelte`, `service-reviews.test.ts`, `camera-pilot.ts`, `service-session.ts`?**
  _High betweenness centrality (0.062) - this node is a cross-community bridge._
- **What connects `public.app_settings`, `public.customers`, `public.eod_reports` to the rest of the system?**
  _626 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pekerjaan Selesai` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Should `test-inspection-devices-ui.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.062388591800356503 - nodes in this community are weakly interconnected._
- **Should `routes/+page.svelte` be split into smaller, more focused modules?**
  _Cohesion score 0.043478260869565216 - nodes in this community are weakly interconnected._