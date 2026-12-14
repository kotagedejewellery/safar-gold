# Graph Report - safar-gold  (2026-12-14)

## Corpus Check
- 373 files · ~474,718 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 6, .css 3, .woff2 2)

## Summary
- 2108 nodes · 4278 edges · 176 communities (139 shown, 37 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 125 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ef95a5f3`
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
- auth.ts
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
- sale-agreements.ts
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
- payments.test.ts
- Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa
- customer-profile.ts
- placedToday
- documents.ts
- temporary-signed-notes/+server.ts
- test-kiosk-logout.mjs
- Gold Type Modal Design
- pembayaran/+page.svelte
- ref_node_child_process
- routes/+page.svelte
- Kebijakan data pelanggan (CRM)
- customer-pairing.ts
- brief-analisis-proyek.md
- graphql.queue.test.ts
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
- item-photos/+server.ts
- test-landing-ui.mjs
- lib/service-stage.ts
- usulan-tiga-referensi-antrean.md
- test-transaction-detail-ui.mjs
- Pemasangan server kamera alat
- test-finance-payment-ui.mjs
- test-account-ui.mjs
- 044_customer_data_requests.sql
- []
- key
- waitForLoginHydration
- test-admin-running-ui.mjs
- #lib/assets/safar-logo.webp
- test-tv-ui.mjs
- Deployment Safar Gold
- InspectionNotes.svelte
- test-users-ui.mjs
- ref_node_crypto
- test-session-transfer-ui.mjs
- portrait-video.test.ts
- admin/pelanggan/+page.svelte
- admin/video/+page.svelte
- ref_node_path
- test-queue-recall-ui.mjs
- camera-pilot.ts
- test-service-review-ui.mjs
- routes/pelanggan/+page.svelte
- pg
- deployment.md
- tv/+page.svelte
- transaction_versions
- test-kiosk-password-visibility.mjs
- inspection_consent_requests
- DESIGN.md — Safar Gold "Atelier"
- test-stock-ui.mjs
- test-customer-tablet-layout-ui.mjs
- market_price_snapshots
- create-first-admin.mjs
- test-cs-cancel-ui.mjs
- customer-inspection.ts
- customer-session-refresh.ts
- Uji coba kamera alat uji
- service_reviews
- tutup-kas/+page.svelte
- inspection-devices.ts
- SessionTransfer.svelte
- item_photos
- Backup dan pemulihan PostgreSQL Safar Gold
- inspection-consent-drafts.ts
- Daftar periksa grand opening Safar Gold
- test-customer-confirmation-ui.mjs
- customer-confirmations.ts
- CustomerPayout.svelte
- CSDesk.svelte
- AdminActiveServices.svelte
- DeviceStatus.svelte
- test-consent-texts-ui.mjs
- test-video-page-ui.mjs
- ref_types
- index
- DeskAssignment.svelte
- svelte
- test-desks-page-ui.mjs
- Safar Gold — sistem baru
- seed-local-test-accounts.mjs
- test-review-recap-ui.mjs
- test-market-prices-ui.mjs
- test-tv-video-ui.mjs
- ticket
- devDependencies
- reference-prices.test.ts
- basisOf
- act
- scripts
- ref_node_fs
- test-kiosk-ticket-guidance.mjs
- call-highlight.ts
- dependencies
- backup-restore-drill.mjs
- day

## God Nodes (most connected - your core abstractions)
1. `yoga` - 109 edges
2. `authPool` - 55 edges
3. `pg` - 53 edges
4. `vitest` - 49 edges
5. `waitForLoginHydration()` - 49 edges
6. `"user"` - 48 edges
7. `auth` - 48 edges
8. `@sveltejs/kit` - 45 edges
9. `placedToday()` - 28 edges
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

## Communities (176 total, 37 thin omitted)

### Community 0 - "Pekerjaan Selesai"
Cohesion: 0.06
Nodes (31): Backlog Audit Pre-Deployment, Browser, Accessibility, dan Performance, CI/CD dan Release Safety, Dashboard Analitik, Dashboard Performa CS, Definition of Done Backlog, Dependency Security, Error Handling dan Observability (+23 more)

### Community 4 - "test-inspection-devices-ui.mjs"
Cohesion: 0.06
Nodes (26): accounts, admin, as(), asked, assignmentId, browser(), cameraPort, cs (+18 more)

### Community 9 - "auth.ts"
Cohesion: 0.19
Nodes (14): better-auth, url, requireAdmin(), actions, load(), load(), actions, adminAuth() (+6 more)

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
Cohesion: 0.10
Nodes (21): intentLabels, ticketNumber(), busy, changed(), confirmationText(), confirmBusy, confirmMessage, confirmUrl (+13 more)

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
Nodes (42): init(), antamChange(), AntamData, antamView(), Env, ErrorType, Fetch, fetchAntam() (+34 more)

### Community 23 - "test-cs-customer-ui.mjs"
Cohesion: 0.36
Nodes (7): browser(), graphql(), newSession(), openSession(), origin, run(), value()

### Community 26 - "antrean/+page.svelte"
Cohesion: 0.12
Nodes (27): ref_app, discoverySources, goldOwnerships, joinChoice(), maxDetailLength, other, splitChoice(), ABSENT_AFTER_RECALLS (+19 more)

### Community 27 - "test-sale-agreement-ui.mjs"
Cohesion: 0.15
Nodes (20): accounts, admin, as(), browser(), cs, csAgreement(), graphql(), inSection() (+12 more)

### Community 30 - "sale-agreements.ts"
Cohesion: 0.14
Nodes (26): submitPayment(), agreedSql(), createSaleAgreementRequest(), decideSaleAgreement(), digest(), latestText(), payoutMatchSql(), SaleAgreementInput (+18 more)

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

### Community 54 - "payments.test.ts"
Cohesion: 0.14
Nodes (22): documentSharing(), addEvent(), cancelPaymentConfirmation(), cashDay(), clean(), closeCashDay(), confirmPayment(), dayClosed() (+14 more)

### Community 56 - "Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa, Source Nodes

### Community 58 - "customer-profile.ts"
Cohesion: 0.14
Nodes (29): maskNik(), Customer, customerDetail(), CustomerSearch, eraseCustomerIdentity(), groupVisits(), listCustomers(), maskAccount() (+21 more)

### Community 59 - "placedToday"
Cohesion: 0.22
Nodes (15): connectDeskTablet(), placedToday(), createInspectionConsentRequest(), inspectionConsentContext(), inspectionConsentHistory(), resolveInspectionConsentRequest(), local, activeDesk() (+7 more)

### Community 60 - "documents.ts"
Cohesion: 0.08
Nodes (37): createDocumentLink(), digest(), Kind, names, openSharedDocument(), pdf, shareLinkHours, whatsappTarget() (+29 more)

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
Cohesion: 0.11
Nodes (14): date, detailError, detailLoading, finance, listError, loading, note, q (+6 more)

### Community 65 - "ref_node_child_process"
Cohesion: 0.07
Nodes (19): ref_node_child_process, base, browser(), run(), base, browser(), run(), origin (+11 more)

### Community 66 - "routes/+page.svelte"
Cohesion: 0.09
Nodes (5): landingContact, change(), src_routes_landing, onScroll(), ./$types

### Community 67 - "Kebijakan data pelanggan (CRM)"
Cohesion: 0.33
Nodes (5): Akses, Data yang dicatat, Hak pelanggan atas datanya (UU 27/2022 tentang Pelindungan Data Pribadi), Izin dihubungi lewat WhatsApp, Kebijakan data pelanggan (CRM)

### Community 68 - "customer-pairing.ts"
Cohesion: 0.13
Nodes (24): confirmationViewSql(), tabletConfirmation, local, connectTablet(), customerView(), decideInspectionConsent(), digest(), disconnectTablet() (+16 more)

### Community 69 - "brief-analisis-proyek.md"
Cohesion: 0.13
Nodes (13): Alur yang dituju, Cakupan analisis, Keputusan yang diperlukan, Kondisi berdasarkan dokumentasi, Prioritas yang diusulkan, Teknologi dan batasan, Tujuan dan pengguna, Alur layanan yang perlu dibangun (+5 more)

### Community 70 - "graphql.queue.test.ts"
Cohesion: 0.10
Nodes (26): issuedTickets, issueTicket(), local, testDesks, ask(), local, session(), issueTicket() (+18 more)

### Community 71 - "graphql.ts"
Cohesion: 0.09
Nodes (40): adminAccess(), financeAccess(), kioskAccess(), paidError(), queueAccess(), yoga, adjustStock(), correctStockMovement() (+32 more)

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

### Community 87 - "item-photos/+server.ts"
Cohesion: 0.38
Nodes (9): getItemPhoto(), listItemPhotos(), photoLimit, resolvePhotoRequest(), saveItemPhoto(), actor(), GET(), headers (+1 more)

### Community 88 - "test-landing-ui.mjs"
Cohesion: 0.22
Nodes (8): goldYesterdayId, marketIds, open(), origin, pool, publicationId, run(), value()

### Community 89 - "lib/service-stage.ts"
Cohesion: 0.33
Nodes (6): customerNow, stageLines, displayStage, displayStages, ServiceStage, serviceStages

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

### Community 95 - "test-account-ui.mjs"
Cohesion: 0.43
Nodes (5): origin, run(), state(), submit(), value()

### Community 97 - "[]"
Cohesion: 0.11
Nodes (17): [], byCs, counts, csFilter, csNames, now, ratingNames, shown (+9 more)

### Community 98 - "key"
Cohesion: 0.08
Nodes (8): if(), ./$types, key(), ./$types, checkSession(), finish(), issue(), formatAmount()

### Community 99 - "waitForLoginHydration"
Cohesion: 0.18
Nodes (12): accounts, as(), browser(), cs, finance, login(), origin, ref() (+4 more)

### Community 100 - "test-admin-running-ui.mjs"
Cohesion: 0.29
Nodes (9): browser(), graphql(), newService(), origin, ref(), run(), sessions, signIn() (+1 more)

### Community 101 - "#lib/assets/safar-logo.webp"
Cohesion: 0.20
Nodes (6): src_lib_video_tokens, adminArea, message, showDashboard, staffArea, staffPrefixes

### Community 102 - "test-tv-ui.mjs"
Cohesion: 0.43
Nodes (6): base, checkAudioLayout(), evaluate(), prices, run(), tickets

### Community 103 - "Deployment Safar Gold"
Cohesion: 0.29
Nodes (7): Deployment Safar Gold, GitHub, Kebutuhan VPS, Membuat admin pertama, Migrasi dan deploy, Rollback, Setelah deploy pertama

### Community 104 - "InspectionNotes.svelte"
Cohesion: 0.15
Nodes (15): svelte, InspectionNote, latestInspectionNotes(), photoLimit, PreparedPhoto, preparePhoto(), signatureMatches(), steps (+7 more)

### Community 105 - "test-users-ui.mjs"
Cohesion: 0.36
Nodes (7): click(), clickText(), errorsIn(), origin, run(), unsaved(), value()

### Community 107 - "ref_node_crypto"
Cohesion: 0.09
Nodes (23): ref_node_crypto, vitest, auth, authPool, isLocal, addInspectionNote(), local, issuedTickets (+15 more)

### Community 108 - "test-session-transfer-ui.mjs"
Cohesion: 0.18
Nodes (14): answer(), base, check(), data, dayLabel, found, press(), read() (+6 more)

### Community 109 - "portrait-video.test.ts"
Cohesion: 0.25
Nodes (16): ref_node_stream, currentVideo(), directory(), listVideos(), publishVideo(), resolveVideoUpload(), local, uploadVideo() (+8 more)

### Community 111 - "admin/pelanggan/+page.svelte"
Cohesion: 0.48
Nodes (5): erased(), load(), reset(), submit(), toggleNik()

### Community 113 - "admin/video/+page.svelte"
Cohesion: 0.13
Nodes (20): active, busy, choose(), clearFile(), date, listMessage, listProblem, load() (+12 more)

### Community 114 - "ref_node_path"
Cohesion: 0.15
Nodes (9): ref_node_os, ref_node_path, base, browser, base, dir, env, override (+1 more)

### Community 115 - "test-queue-recall-ui.mjs"
Cohesion: 0.23
Nodes (11): absentTicket, base, check(), confirm(), countMutations(), desk(), read(), ref() (+3 more)

### Community 116 - "camera-pilot.ts"
Cohesion: 0.14
Nodes (15): read(), status(), cameraAddress, frameUrl(), gathered(), localHosts, openStream(), query() (+7 more)

### Community 117 - "test-service-review-ui.mjs"
Cohesion: 0.13
Nodes (13): accounts, admin, as(), assignmentId, browser(), login(), origin, pool (+5 more)

### Community 118 - "routes/pelanggan/+page.svelte"
Cohesion: 0.03
Nodes (44): agreementFor, allChecks, answeredConfirmation, centered, choiceFor, clockTime, comment, compact (+36 more)

### Community 119 - "pg"
Cohesion: 0.14
Nodes (18): pg, pool, validChoice(), releaseOnRecord(), InspectionInput, listInspectionNotes(), listPendingInspections(), pendingInspectionSummary() (+10 more)

### Community 120 - "deployment.md"
Cohesion: 0.33
Nodes (3): Belum ditetapkan atau belum diimplementasikan, Safar Gold — akses yang tersedia saat ini, Uji perangkat toko Safar Gold

### Community 121 - "tv/+page.svelte"
Cohesion: 0.27
Nodes (4): typescript, refreshPrices(), restartRotation(), nextPriceIndex()

### Community 122 - "transaction_versions"
Cohesion: 0.24
Nodes (9): order_drafts, transaction_version_items, transaction_versions, invoice_counters, payment_events, payment_events_created_idx, payment_requests, payment_requests_submitted_idx (+1 more)

### Community 123 - "test-kiosk-password-visibility.mjs"
Cohesion: 0.50
Nodes (3): base, check(), run()

### Community 124 - "inspection_consent_requests"
Cohesion: 0.50
Nodes (3): inspection_consent_requests, inspection_consent_requests_session, inspection_consent_decisions

### Community 125 - "DESIGN.md — Safar Gold "Atelier""
Cohesion: 0.08
Nodes (21): Buttons, Component vocabulary, DESIGN.md — Safar Gold "Atelier", Design tokens, Fonts, Layout / shell, Radius scale, Shadows (+13 more)

### Community 126 - "test-stock-ui.mjs"
Cohesion: 0.24
Nodes (8): click(), fill(), items, mock, movements, origin, run(), value()

### Community 127 - "test-customer-tablet-layout-ui.mjs"
Cohesion: 0.22
Nodes (10): agreement, akad, base, check(), items, read(), run(), service (+2 more)

### Community 129 - "create-first-admin.mjs"
Cohesion: 0.40
Nodes (4): ref_node_process, [name, email], pool, target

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

### Community 137 - "tutup-kas/+page.svelte"
Cohesion: 0.11
Nodes (19): actionError, busy, closeDay(), date, finance, graphql(), load(), loadError (+11 more)

### Community 138 - "inspection-devices.ts"
Cohesion: 0.16
Nodes (21): adminReleaseInspectionDevice(), cameraAllowed(), cameraToken(), closeLapsed(), Device, deviceKinds, inForceSql(), listInspectionDevices() (+13 more)

### Community 139 - "SessionTransfer.svelte"
Cohesion: 0.10
Nodes (23): serviceDate(), label(), busy, choices, clearResult(), date, error, loadRecipients() (+15 more)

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

### Community 144 - "test-customer-confirmation-ui.mjs"
Cohesion: 0.27
Nodes (7): gql(), login(), origin, parse(), ref(), runCs, runTb

### Community 145 - "customer-confirmations.ts"
Cohesion: 0.17
Nodes (15): answerCustomerConfirmation(), ConfirmationState, ConfirmationStatus, customerConfirmationStatus(), digest(), RawConfirmation, requestCustomerConfirmation(), whatsappConsentWording (+7 more)

### Community 147 - "CustomerPayout.svelte"
Cohesion: 0.36
Nodes (6): banks, joinBank(), otherBank, splitBank(), load(), showBank()

### Community 148 - "CSDesk.svelte"
Cohesion: 0.35
Nodes (9): call(), changeAbsence(), graphql(), load(), loadDesk(), recall(), saveDesk(), start() (+1 more)

### Community 149 - "AdminActiveServices.svelte"
Cohesion: 0.16
Nodes (3): render, active, ./$types

### Community 150 - "DeviceStatus.svelte"
Cohesion: 0.70
Nodes (3): graphql(), load(), release()

### Community 151 - "test-consent-texts-ui.mjs"
Cohesion: 0.25
Nodes (5): long, mock, origin, run(), value()

### Community 152 - "test-video-page-ui.mjs"
Cohesion: 0.24
Nodes (8): clickText(), folder, mock, origin, run(), text, value(), video

### Community 153 - "ref_types"
Cohesion: 0.08
Nodes (11): @sveltejs/kit, ref_types, event, getSession, load(), load(), load(), { query } (+3 more)

### Community 154 - "index"
Cohesion: 0.67
Nodes (3): index(), #each(), statusOf()

### Community 155 - "DeskAssignment.svelte"
Cohesion: 0.67
Nodes (5): place(), refresh(), release(), request(), warn

### Community 156 - "svelte"
Cohesion: 0.09
Nodes (6): completedKey, key, provideSessionCompleted(), provideSessionReadonly(), waitingBarWidth(), ./$types

### Community 157 - "test-desks-page-ui.mjs"
Cohesion: 0.43
Nodes (5): errorsIn(), origin, run(), unsaved(), value()

### Community 158 - "Safar Gold — sistem baru"
Cohesion: 0.25
Nodes (5): Batas analisis, Mekanisme dan akses saat ini, Usulan tahap berikutnya, Safar Gold, Safar Gold — sistem baru

### Community 159 - "seed-local-test-accounts.mjs"
Cohesion: 0.40
Nodes (5): accounts, file, password(), pool, cookie()

### Community 160 - "test-review-recap-ui.mjs"
Cohesion: 0.21
Nodes (10): ref_devalue, ago(), base, body, check(), entry(), page, press() (+2 more)

### Community 161 - "test-market-prices-ui.mjs"
Cohesion: 0.29
Nodes (5): ids, origin, pool, run(), value()

### Community 162 - "test-tv-video-ui.mjs"
Cohesion: 0.60
Nodes (4): base, evaluate(), run(), unroute()

### Community 163 - "ticket"
Cohesion: 0.25
Nodes (7): ./$types, confirm(), rupiah(), downloadCsv(), methodName(), ticket(), when()

### Community 164 - "devDependencies"
Cohesion: 0.18
Nodes (11): devDependencies, svelte, svelte-check, @sveltejs/adapter-auto, @sveltejs/adapter-node, @sveltejs/kit, @sveltejs/vite-plugin-svelte, @types/pg (+3 more)

### Community 166 - "reference-prices.test.ts"
Cohesion: 0.25
Nodes (6): publicMarketPrices(), currentReferencePrices(), local, GET(), load(), Prices

### Community 168 - "act"
Cohesion: 0.47
Nodes (6): act(), cancelConfirmation(), filter(), graphql(), load(), reloadDetail()

### Community 169 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, check, check:watch, dev, prepare, preview, seed:local-accounts (+1 more)

### Community 170 - "ref_node_fs"
Cohesion: 0.25
Nodes (7): ref_node_fs, files, pool, target, docker(), run(), started

### Community 171 - "test-kiosk-ticket-guidance.mjs"
Cohesion: 0.50
Nodes (3): base, check(), run()

### Community 172 - "call-highlight.ts"
Cohesion: 0.36
Nodes (6): CalledByLane, detectNewCalls(), SeenCalls, serviceDay(), markNewCalls(), refresh()

### Community 173 - "dependencies"
Cohesion: 0.29
Nodes (7): dependencies, better-auth, dataloader, graphql, graphql-yoga, pdf-lib, pg

### Community 174 - "backup-restore-drill.mjs"
Cohesion: 0.40
Nodes (3): ref_node_timers, docker(), videoMatches()

## Knowledge Gaps
- **660 isolated node(s):** `public.app_settings`, `public.customers`, `public.eod_reports`, `public.user_profiles`, `queue_counters` (+655 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 926 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **37 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `pg` connect `pg` to `create-first-admin.mjs`, `test-inspection-devices-ui.mjs`, `auth.ts`, `inspection-devices.ts`, `inspection-consent-drafts.ts`, `customer-confirmations.ts`, `market-prices.ts`, `test-sale-agreement-ui.mjs`, `sale-agreements.ts`, `seed-local-test-accounts.mjs`, `test-market-prices-ui.mjs`, `ref_node_fs`, `package.json`, `test-full-journey-ui.mjs`, `payments.test.ts`, `customer-profile.ts`, `placedToday`, `documents.ts`, `temporary-signed-notes/+server.ts`, `customer-pairing.ts`, `graphql.queue.test.ts`, `graphql.ts`, `test-inspection-transparency-ui.mjs`, `item-photos/+server.ts`, `test-landing-ui.mjs`, `test-finance-payment-ui.mjs`, `ref_node_crypto`, `portrait-video.test.ts`, `test-service-review-ui.mjs`?**
  _High betweenness centrality (0.095) - this node is a cross-community bridge._
- **Why does `Safar Gold — sistem baru` connect `Safar Gold — sistem baru` to `graphql.queue.test.ts`, `reference-prices.test.ts`, `graphql.ts`, `portrait-video.test.ts`, `CSDesk.svelte`, `documents.ts`?**
  _High betweenness centrality (0.077) - this node is a cross-community bridge._
- **Why does `vitest` connect `ref_node_crypto` to `customer-inspection.ts`, `customer-session-refresh.ts`, `auth.ts`, `CustomerPayout.svelte`, `market-prices.ts`, `ref_types`, `antrean/+page.svelte`, `svelte`, `reference-prices.test.ts`, `package.json`, `call-highlight.ts`, `payments.test.ts`, `customer-profile.ts`, `placedToday`, `documents.ts`, `temporary-signed-notes/+server.ts`, `customer-pairing.ts`, `graphql.queue.test.ts`, `graphql.ts`, `lib/service-stage.ts`, `[]`, `key`, `InspectionNotes.svelte`, `portrait-video.test.ts`, `camera-pilot.ts`, `pg`, `tv/+page.svelte`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._
- **What connects `public.app_settings`, `public.customers`, `public.eod_reports` to the rest of the system?**
  _660 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pekerjaan Selesai` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Should `test-inspection-devices-ui.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.062388591800356503 - nodes in this community are weakly interconnected._
- **Should `queue_tickets` be split into smaller, more focused modules?**
  _Cohesion score 0.11764705882352941 - nodes in this community are weakly interconnected._