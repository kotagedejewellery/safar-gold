# Graph Report - safar-gold  (2026-12-15)

## Corpus Check
- 394 files · ~506,879 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 6, .css 3, .woff2 2)

## Summary
- 2266 nodes · 4656 edges · 163 communities (124 shown, 39 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 142 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a2c59fb5`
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
- service-reviews.test.ts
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
- inspection-devices.test.ts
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
- key
- Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa
- customer-profile.ts
- test-video-page-ui.mjs
- documents.ts
- temporary-signed-notes/+server.ts
- confirmation/+server.ts
- Gold Type Modal Design
- test-review-recap-ui.mjs
- test-customer-confirmation-ui.mjs
- ringkasan-harian/+page.svelte
- Kebijakan data pelanggan (CRM)
- inspection.ts
- brief-analisis-proyek.md
- Safar Gold — sistem baru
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
- test-kiosk-idle-return.mjs
- usulan-tiga-referensi-antrean.md
- test-transaction-detail-ui.mjs
- Pemasangan server kamera alat
- test-finance-payment-ui.mjs
- test-account-ui.mjs
- 044_customer_data_requests.sql
- []
- stok/+page.svelte
- waitForLoginHydration
- test-admin-running-ui.mjs
- payments.test.ts
- test-tv-ui.mjs
- Deployment Safar Gold
- InspectionNotes.svelte
- test-users-ui.mjs
- ref_node_crypto
- test-session-transfer-ui.mjs
- reference-prices.test.ts
- devDependencies
- authPool
- ref_node_fs
- test-queue-recall-ui.mjs
- test-tv-video-ui.mjs
- test-service-review-ui.mjs
- routes/pelanggan/+page.svelte
- session-cancellation.test.ts
- deployment.md
- routes/+page.svelte
- payment_requests
- tv/video/+page.svelte
- seed-local-test-accounts.mjs
- item_photos
- test-stock-ui.mjs
- test-customer-tablet-layout-ui.mjs
- market_price_snapshots
- better-auth
- test-cs-cancel-ui.mjs
- index
- customer-session-refresh.ts
- Uji coba kamera alat uji
- service_reviews
- pembayaran/+page.svelte
- customer-pairing.ts
- SessionTransfer.svelte
- DeviceStatus.svelte
- Backup dan pemulihan PostgreSQL Safar Gold
- customer-payout/+server.ts
- Daftar periksa grand opening Safar Gold
- scripts
- manual-stock.test.ts
- dependencies
- CSDesk.svelte
- svelte
- test-kiosk-ticket-guidance.mjs
- test-consent-texts-ui.mjs
- health.test.ts
- DeskAssignment.svelte
- session-readonly.ts
- test-desks-page-ui.mjs
- test-market-prices-ui.mjs
- ref_node_child_process
- item-photos/+server.ts
- tv/+page.svelte
- portrait_videos
- portrait-video.ts

## God Nodes (most connected - your core abstractions)
1. `yoga` - 111 edges
2. `authPool` - 58 edges
3. `pg` - 55 edges
4. `vitest` - 53 edges
5. `"user"` - 50 edges
6. `waitForLoginHydration()` - 50 edges
7. `auth` - 50 edges
8. `@sveltejs/kit` - 47 edges
9. `placedToday()` - 28 edges
10. `service_sessions` - 20 edges

## Surprising Connections (you probably didn't know these)
- `DESIGN.md — Safar Gold "Atelier"` --references--> `dialog()`  [INFERRED]
  DESIGN.md → scripts/test-video-page-ui.mjs
- `Safar Gold — sistem baru` --references--> `publicMarketPrices()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/server/market-prices.ts
- `Safar Gold — sistem baru` --references--> `myQueueDesk()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/server/queue.ts
- `Safar Gold — akses yang tersedia saat ini` --references--> `saleStockItems()`  [INFERRED]
  docs/access-matrix.md → src/lib/server/service-items.ts
- `Safar Gold — sistem baru` --references--> `openServiceSession()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/server/service-session.ts

## Import Cycles
- 3-file cycle: `src/lib/server/sale-agreements.ts -> src/lib/server/transaction-versions.ts -> src/lib/server/service-stage.ts -> src/lib/server/sale-agreements.ts`

## Communities (163 total, 39 thin omitted)

### Community 0 - "Pekerjaan Selesai"
Cohesion: 0.06
Nodes (31): Backlog Audit Pre-Deployment, Browser, Accessibility, dan Performance, CI/CD dan Release Safety, Dashboard Analitik, Dashboard Performa CS, Definition of Done Backlog, Dependency Security, Error Handling dan Observability (+23 more)

### Community 4 - "test-inspection-devices-ui.mjs"
Cohesion: 0.06
Nodes (26): accounts, admin, as(), asked, assignmentId, browser(), cameraPort, cs (+18 more)

### Community 9 - "service-reviews.test.ts"
Cohesion: 0.21
Nodes (11): tabletState(), digest(), reviewMinutes, serviceReviewPrompt(), serviceReviewRecap(), submitServiceReview(), local, thanksMinutes (+3 more)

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
Cohesion: 0.06
Nodes (41): banks, joinBank(), otherBank, splitBank(), intentLabels, maskNik(), ticketNumber(), nikProblem() (+33 more)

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
Nodes (48): init(), antamChange(), AntamData, antamView(), Env, ErrorType, Fetch, fetchAntam() (+40 more)

### Community 23 - "test-cs-customer-ui.mjs"
Cohesion: 0.36
Nodes (7): browser(), graphql(), newSession(), openSession(), origin, run(), value()

### Community 26 - "antrean/+page.svelte"
Cohesion: 0.10
Nodes (28): ref_app, discoverySources, goldOwnerships, joinChoice(), maxDetailLength, other, splitChoice(), validChoice() (+20 more)

### Community 27 - "test-sale-agreement-ui.mjs"
Cohesion: 0.15
Nodes (20): accounts, admin, as(), browser(), cs, csAgreement(), graphql(), inSection() (+12 more)

### Community 30 - "inspection-devices.test.ts"
Cohesion: 0.12
Nodes (28): adminReleaseInspectionDevice(), cameraAllowed(), cameraToken(), closeLapsed(), Device, deviceKinds, inForceSql(), listInspectionDevices() (+20 more)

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

### Community 54 - "key"
Cohesion: 0.09
Nodes (12): if(), ./$types, erased(), key(), load(), reset(), submit(), toggleNik() (+4 more)

### Community 56 - "Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa, Source Nodes

### Community 58 - "customer-profile.ts"
Cohesion: 0.13
Nodes (29): local, Customer, customerDetail(), CustomerSearch, eraseCustomerIdentity(), groupVisits(), listCustomers(), maskAccount() (+21 more)

### Community 59 - "test-video-page-ui.mjs"
Cohesion: 0.23
Nodes (11): clickLabel(), clickText(), dialog(), folder, image, mock, origin, run() (+3 more)

### Community 60 - "documents.ts"
Cohesion: 0.08
Nodes (35): digest(), Kind, names, openSharedDocument(), pdf, shareLinkHours, wib(), agreementPdf() (+27 more)

### Community 61 - "temporary-signed-notes/+server.ts"
Cohesion: 0.32
Nodes (10): getNote(), listNotes(), noteLimit, resolveNote(), saveNote(), local, actor(), GET() (+2 more)

### Community 62 - "confirmation/+server.ts"
Cohesion: 0.29
Nodes (9): customerConfirmationStatus(), requestCustomerConfirmation(), actor(), GET(), headers, POST(), reasons, GET() (+1 more)

### Community 63 - "Gold Type Modal Design"
Cohesion: 0.40
Nodes (4): Add and Edit, Delete, Gold Type Modal Design, Shared Language

### Community 64 - "test-review-recap-ui.mjs"
Cohesion: 0.11
Nodes (19): ref_devalue, base, body, check(), has(), read(), run(), summary (+11 more)

### Community 65 - "test-customer-confirmation-ui.mjs"
Cohesion: 0.27
Nodes (7): gql(), login(), origin, parse(), ref(), runCs, runTb

### Community 66 - "ringkasan-harian/+page.svelte"
Cohesion: 0.05
Nodes (33): gpRupiah(), parseGp(), dailySummary(), gpTotals(), itemGramsSql(), paidOnSql(), Side, Event (+25 more)

### Community 67 - "Kebijakan data pelanggan (CRM)"
Cohesion: 0.33
Nodes (5): Akses, Data yang dicatat, Hak pelanggan atas datanya (UU 27/2022 tentang Pelindungan Data Pribadi), Izin dihubungi lewat WhatsApp, Kebijakan data pelanggan (CRM)

### Community 68 - "inspection.ts"
Cohesion: 0.38
Nodes (5): InspectionInput, listInspectionNotes(), listPendingInspections(), pendingInspectionSummary(), local

### Community 69 - "brief-analisis-proyek.md"
Cohesion: 0.13
Nodes (13): Alur yang dituju, Cakupan analisis, Keputusan yang diperlukan, Kondisi berdasarkan dokumentasi, Prioritas yang diusulkan, Teknologi dan batasan, Tujuan dan pengguna, Alur layanan yang perlu dibangun (+5 more)

### Community 70 - "Safar Gold — sistem baru"
Cohesion: 0.25
Nodes (5): Batas analisis, Mekanisme dan akses saat ini, Usulan tahap berikutnya, Safar Gold, Safar Gold — sistem baru

### Community 71 - "graphql.ts"
Cohesion: 0.08
Nodes (49): Dampak yang harus ditangani, local, createDocumentLink(), documentSharing(), whatsappTarget(), adminAccess(), buyingCodes, financeAccess() (+41 more)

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
Cohesion: 0.40
Nodes (4): Batas implementasi, Hasil pengujian lokal, Kriteria pengujian, Pengalihan sesi pelayanan

### Community 87 - "auth.ts"
Cohesion: 0.12
Nodes (19): requireAdmin(), event, getSession, load(), load(), actions, load(), load() (+11 more)

### Community 88 - "test-landing-ui.mjs"
Cohesion: 0.22
Nodes (8): goldYesterdayId, marketIds, open(), origin, pool, publicationId, run(), value()

### Community 89 - "test-kiosk-idle-return.mjs"
Cohesion: 0.47
Nodes (4): advance(), base, check(), run()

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
Cohesion: 0.10
Nodes (18): [], byCs, counts, csFilter, csNames, now, ratingNames, shown (+10 more)

### Community 99 - "waitForLoginHydration"
Cohesion: 0.07
Nodes (21): base, browser(), run(), accounts, as(), browser(), cs, finance (+13 more)

### Community 100 - "test-admin-running-ui.mjs"
Cohesion: 0.29
Nodes (9): browser(), graphql(), newService(), origin, ref(), run(), sessions, signIn() (+1 more)

### Community 101 - "payments.test.ts"
Cohesion: 0.11
Nodes (31): ConsentKind, consentKinds, currentInspectionConsentPublication(), kindOf(), listInspectionConsentDrafts(), lockPublications(), publicationLock(), publishInspectionConsentDraft() (+23 more)

### Community 102 - "test-tv-ui.mjs"
Cohesion: 0.43
Nodes (6): base, checkAudioLayout(), evaluate(), prices, run(), tickets

### Community 103 - "Deployment Safar Gold"
Cohesion: 0.29
Nodes (7): Deployment Safar Gold, GitHub, Kebutuhan VPS, Membuat admin pertama, Migrasi dan deploy, Rollback, Setelah deploy pertama

### Community 104 - "InspectionNotes.svelte"
Cohesion: 0.09
Nodes (29): svelte, read(), status(), cameraAddress, frameUrl(), gathered(), localHosts, openStream() (+21 more)

### Community 105 - "test-users-ui.mjs"
Cohesion: 0.36
Nodes (7): click(), clickText(), errorsIn(), origin, run(), unsaved(), value()

### Community 107 - "ref_node_crypto"
Cohesion: 0.11
Nodes (27): ref_node_crypto, pg, vitest, issuedTickets, issueTicket(), local, testDesks, local (+19 more)

### Community 108 - "test-session-transfer-ui.mjs"
Cohesion: 0.18
Nodes (14): answer(), base, check(), data, dayLabel, found, press(), read() (+6 more)

### Community 111 - "devDependencies"
Cohesion: 0.18
Nodes (11): devDependencies, svelte, svelte-check, @sveltejs/adapter-auto, @sveltejs/adapter-node, @sveltejs/kit, @sveltejs/vite-plugin-svelte, @types/pg (+3 more)

### Community 113 - "authPool"
Cohesion: 0.08
Nodes (13): ref_node_stream, @sveltejs/kit, ref_types, auth, authPool, isLocal, issuedTickets, issueTicket() (+5 more)

### Community 114 - "ref_node_fs"
Cohesion: 0.08
Nodes (19): ref_node_fs, ref_node_os, ref_node_path, url, files, pool, target, docker() (+11 more)

### Community 115 - "test-queue-recall-ui.mjs"
Cohesion: 0.23
Nodes (11): absentTicket, base, check(), confirm(), countMutations(), desk(), read(), ref() (+3 more)

### Community 116 - "test-tv-video-ui.mjs"
Cohesion: 0.60
Nodes (4): base, evaluate(), run(), unroute()

### Community 117 - "test-service-review-ui.mjs"
Cohesion: 0.13
Nodes (13): accounts, admin, as(), assignmentId, browser(), login(), origin, pool (+5 more)

### Community 118 - "routes/pelanggan/+page.svelte"
Cohesion: 0.03
Nodes (46): agreementFor, allChecks, answeredConfirmation, basisOf(), Boolean(), centered, choiceFor, clockTime (+38 more)

### Community 119 - "session-cancellation.test.ts"
Cohesion: 0.12
Nodes (31): addInspectionNote(), isSessionPaid(), refuseWhenPaid(), submitPayment(), addServiceItem(), cancelServiceSession(), completeServiceSession(), listServiceSessions() (+23 more)

### Community 120 - "deployment.md"
Cohesion: 0.33
Nodes (3): Belum ditetapkan atau belum diimplementasikan, Safar Gold — akses yang tersedia saat ini, Uji perangkat toko Safar Gold

### Community 121 - "routes/+page.svelte"
Cohesion: 0.09
Nodes (4): landingContact, src_routes_landing, onScroll(), ./$types

### Community 122 - "payment_requests"
Cohesion: 0.20
Nodes (10): order_drafts, transaction_version_items, transaction_versions, invoice_counters, payment_events, payment_events_created_idx, payment_requests, payment_requests_submitted_idx (+2 more)

### Community 123 - "tv/video/+page.svelte"
Cohesion: 0.13
Nodes (11): src_lib_video_tokens, adminArea, message, showDashboard, staffArea, staffPrefixes, empty, failed (+3 more)

### Community 124 - "seed-local-test-accounts.mjs"
Cohesion: 0.40
Nodes (5): accounts, file, password(), pool, cookie()

### Community 125 - "item_photos"
Cohesion: 0.50
Nodes (3): item_photos, item_photos_item_order, item_photos_note

### Community 126 - "test-stock-ui.mjs"
Cohesion: 0.24
Nodes (8): click(), fill(), items, mock, movements, origin, run(), value()

### Community 127 - "test-customer-tablet-layout-ui.mjs"
Cohesion: 0.22
Nodes (10): agreement, akad, base, check(), items, read(), run(), service (+2 more)

### Community 129 - "better-auth"
Cohesion: 0.25
Nodes (6): better-auth, ref_node_process, [name, email], pool, target, pool

### Community 131 - "test-cs-cancel-ui.mjs"
Cohesion: 0.43
Nodes (5): browser(), graphql(), origin, run(), value()

### Community 132 - "index"
Cohesion: 0.20
Nodes (12): checkKinds, checkStatus, CustomerInspection, decimal(), inspectionComparison(), inspectionValue(), index(), active (+4 more)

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

### Community 138 - "customer-pairing.ts"
Cohesion: 0.11
Nodes (37): confirmationViewSql(), connectDeskTablet(), connectTablet(), customerView(), decideInspectionConsent(), digest(), disconnectTablet(), tabletPhoto() (+29 more)

### Community 139 - "SessionTransfer.svelte"
Cohesion: 0.09
Nodes (24): serviceDate(), problem(), label(), busy, choices, clearResult(), date, error (+16 more)

### Community 140 - "DeviceStatus.svelte"
Cohesion: 0.70
Nodes (3): graphql(), load(), release()

### Community 141 - "Backup dan pemulihan PostgreSQL Safar Gold"
Cohesion: 0.40
Nodes (5): Backup dan latihan restore, Backup dan pemulihan PostgreSQL Safar Gold, Bukti latihan lokal, Sebelum digunakan, Video dan database

### Community 142 - "customer-payout/+server.ts"
Cohesion: 0.60
Nodes (4): actor(), GET(), headers, POST()

### Community 143 - "Daftar periksa grand opening Safar Gold"
Cohesion: 0.40
Nodes (5): Akun dan layanan, Bahan resmi dan aturan, Daftar periksa grand opening Safar Gold, Keputusan pemilik sistem, Perangkat toko

### Community 144 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, check, check:watch, dev, prepare, preview, seed:local-accounts (+1 more)

### Community 147 - "dependencies"
Cohesion: 0.29
Nodes (7): dependencies, better-auth, dataloader, graphql, graphql-yoga, pdf-lib, pg

### Community 148 - "CSDesk.svelte"
Cohesion: 0.16
Nodes (17): customerNow, stageLines, displayStage, displayStages, Intent, ServiceStage, serviceStages, stageName() (+9 more)

### Community 149 - "svelte"
Cohesion: 0.12
Nodes (4): render, active, ./$types, waitingBarWidth()

### Community 150 - "test-kiosk-ticket-guidance.mjs"
Cohesion: 0.50
Nodes (3): base, check(), run()

### Community 151 - "test-consent-texts-ui.mjs"
Cohesion: 0.25
Nodes (6): draft(), long, mock, origin, run(), value()

### Community 155 - "DeskAssignment.svelte"
Cohesion: 0.67
Nodes (5): place(), refresh(), release(), request(), warn

### Community 156 - "session-readonly.ts"
Cohesion: 0.11
Nodes (6): completedKey, key, provideSessionCompleted(), provideSessionReadonly(), refresh(), save()

### Community 157 - "test-desks-page-ui.mjs"
Cohesion: 0.43
Nodes (5): errorsIn(), origin, run(), unsaved(), value()

### Community 158 - "test-market-prices-ui.mjs"
Cohesion: 0.06
Nodes (26): Buttons, Component vocabulary, DESIGN.md — Safar Gold "Atelier", Design tokens, Fonts, Layout / shell, Radius scale, Shadows (+18 more)

### Community 160 - "ref_node_child_process"
Cohesion: 0.16
Nodes (10): ref_node_child_process, ref_node_timers, docker(), videoMatches(), base, browser(), run(), base (+2 more)

### Community 163 - "item-photos/+server.ts"
Cohesion: 0.38
Nodes (9): getItemPhoto(), listItemPhotos(), photoLimit, resolvePhotoRequest(), saveItemPhoto(), actor(), GET(), headers (+1 more)

### Community 164 - "tv/+page.svelte"
Cohesion: 0.14
Nodes (11): typescript, day(), CalledByLane, detectNewCalls(), SeenCalls, serviceDay(), markNewCalls(), refresh() (+3 more)

### Community 176 - "portrait_videos"
Cohesion: 0.18
Nodes (11): portrait_video_publication, portrait_videos, tv_playlist_items, tv_playlist_items_media, tv_playlist_publication, tv_layout_items, tv_layout_items_media, tv_layouts (+3 more)

### Community 181 - "portrait-video.ts"
Cohesion: 0.05
Nodes (69): base, cookie, headers, newCookie, addLink(), currentPublication(), deleteLayout(), deleteMedia() (+61 more)

## Knowledge Gaps
- **697 isolated node(s):** `public.app_settings`, `public.customers`, `public.eod_reports`, `public.user_profiles`, `queue_counters` (+692 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 988 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **39 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `pg` connect `ref_node_crypto` to `better-auth`, `test-inspection-devices-ui.mjs`, `service-reviews.test.ts`, `customer-pairing.ts`, `CustomerIdentity.svelte`, `market-prices.ts`, `test-sale-agreement-ui.mjs`, `test-market-prices-ui.mjs`, `inspection-devices.test.ts`, `item-photos/+server.ts`, `package.json`, `test-full-journey-ui.mjs`, `portrait-video.ts`, `customer-profile.ts`, `documents.ts`, `temporary-signed-notes/+server.ts`, `ringkasan-harian/+page.svelte`, `inspection.ts`, `graphql.ts`, `test-inspection-transparency-ui.mjs`, `auth.ts`, `test-landing-ui.mjs`, `test-finance-payment-ui.mjs`, `payments.test.ts`, `ref_node_fs`, `test-service-review-ui.mjs`, `session-cancellation.test.ts`, `seed-local-test-accounts.mjs`?**
  _High betweenness centrality (0.096) - this node is a cross-community bridge._
- **Why does `vitest` connect `ref_node_crypto` to `index`, `customer-session-refresh.ts`, `service-reviews.test.ts`, `customer-pairing.ts`, `CustomerIdentity.svelte`, `manual-stock.test.ts`, `CSDesk.svelte`, `svelte`, `market-prices.ts`, `health.test.ts`, `antrean/+page.svelte`, `inspection-devices.test.ts`, `tv/+page.svelte`, `package.json`, `portrait-video.ts`, `customer-profile.ts`, `documents.ts`, `temporary-signed-notes/+server.ts`, `ringkasan-harian/+page.svelte`, `inspection.ts`, `graphql.ts`, `auth.ts`, `[]`, `stok/+page.svelte`, `payments.test.ts`, `InspectionNotes.svelte`, `reference-prices.test.ts`, `authPool`, `session-cancellation.test.ts`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **Why does `Safar Gold — sistem baru` connect `Safar Gold — sistem baru` to `graphql.ts`, `ref_node_crypto`, `CSDesk.svelte`, `market-prices.ts`, `documents.ts`?**
  _High betweenness centrality (0.037) - this node is a cross-community bridge._
- **What connects `public.app_settings`, `public.customers`, `public.eod_reports` to the rest of the system?**
  _697 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pekerjaan Selesai` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Should `test-inspection-devices-ui.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.062388591800356503 - nodes in this community are weakly interconnected._
- **Should `queue_tickets` be split into smaller, more focused modules?**
  _Cohesion score 0.11764705882352941 - nodes in this community are weakly interconnected._