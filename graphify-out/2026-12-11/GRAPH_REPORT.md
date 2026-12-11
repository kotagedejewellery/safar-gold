# Graph Report - safar-gold  (2026-12-11)

## Corpus Check
- 353 files · ~435,697 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 6, .css 3, .woff2 2)

## Summary
- 1930 nodes · 3901 edges · 155 communities (116 shown, 39 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 78 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e4b6baf5`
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
- +layout.server.ts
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
- documents.ts
- users.test.ts
- test-kiosk-logout.mjs
- Gold Type Modal Design
- pembayaran/+page.svelte
- ref_node_crypto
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
- test-cs-desk-ui.mjs
- Rencana implementasi Safar Gold V1
- tv/+page.svelte
- Fondasi transaksi dan dokumen Safar Gold V1
- application
- test-sale-agreement-ui.mjs
- Layar video TV portrait
- Pengalihan sesi pelayanan
- scripts
- test-landing-ui.mjs
- auth.ts
- usulan-tiga-referensi-antrean.md
- test-transaction-detail-ui.mjs
- Pemasangan server kamera alat
- test-finance-payment-ui.mjs
- test-kiosk-ticket-guidance.mjs
- 044_customer_data_requests.sql
- SessionTransfer.svelte
- graphql.queue.test.ts
- number
- test-admin-running-ui.mjs
- admin/+layout.svelte
- test-tv-ui.mjs
- Deployment Safar Gold
- InspectionNotes.svelte
- waitForLoginHydration
- pg
- test-market-prices-ui.mjs
- test-inspection-transparency-ui.mjs
- svelte
- Spec: Order Lifecycle Hardening
- auth
- authPool
- test-customer-confirmation-ui.mjs
- test-service-review-ui.mjs
- routes/pelanggan/+page.svelte
- dependencies
- deployment.md
- CustomerPayout.svelte
- transaction_versions
- test-cs-cancel-ui.mjs
- inspection_consent_requests
- #lib/assets/safar-logo.webp
- invoice/+page.svelte
- item-photos/+server.ts
- market_price_snapshots
- create-first-admin.mjs
- lib/service-stage.ts
- customer-inspection.ts
- customer-session-refresh.ts
- Uji coba kamera alat uji
- service_reviews
- #lib/admin-workspace.css
- followHistory
- inspection-devices.test.ts
- item_photos
- Backup dan pemulihan PostgreSQL Safar Gold
- inspection-consent-drafts.ts
- Daftar periksa grand opening Safar Gold
- auth.test.ts
- statusOf
- price-timing.test.ts
- intake-options.ts
- AdminActiveServices.svelte
- reference-prices.test.ts
- test-admin-ui.mjs
- test-cs-stage-ui.mjs
- test-kiosk-password-visibility.mjs
- imports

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
- `Safar Gold — sistem baru` --references--> `myQueueDesk()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/server/queue.ts
- `Safar Gold — sistem baru` --references--> `openServiceSession()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/server/service-session.ts

## Import Cycles
- 3-file cycle: `src/lib/server/sale-agreements.ts -> src/lib/server/transaction-versions.ts -> src/lib/server/service-stage.ts -> src/lib/server/sale-agreements.ts`

## Communities (155 total, 39 thin omitted)

### Community 0 - "Pekerjaan Selesai"
Cohesion: 0.06
Nodes (31): Backlog Audit Pre-Deployment, Browser, Accessibility, dan Performance, CI/CD dan Release Safety, Dashboard Analitik, Dashboard Performa CS, Definition of Done Backlog, Dependency Security, Error Handling dan Observability (+23 more)

### Community 4 - "test-inspection-devices-ui.mjs"
Cohesion: 0.06
Nodes (26): accounts, admin, as(), asked, assignmentId, browser(), cameraPort, cs (+18 more)

### Community 9 - "routes/+page.svelte"
Cohesion: 0.04
Nodes (25): Buttons, Component vocabulary, DESIGN.md — Safar Gold "Atelier", Design tokens, Fonts, Layout / shell, Radius scale, Shadows (+17 more)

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
Nodes (21): intentLabels, ticketNumber(), whatsappConsentWording, busy, changed(), confirmationText(), confirmBusy, confirmMessage (+13 more)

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
Nodes (46): init(), antamChange(), AntamData, antamView(), Env, ErrorType, Fetch, fetchAntam() (+38 more)

### Community 23 - "test-cs-customer-ui.mjs"
Cohesion: 0.36
Nodes (7): browser(), graphql(), newSession(), openSession(), origin, run(), value()

### Community 26 - "antrean/+page.svelte"
Cohesion: 0.04
Nodes (45): ref_app, barHeight, cancelError, cancelOpen, cancelReason, closeMore(), customerDirty, customerName (+37 more)

### Community 27 - "+layout.server.ts"
Cohesion: 0.50
Nodes (3): event, getSession, load()

### Community 30 - "payments.test.ts"
Cohesion: 0.15
Nodes (21): addEvent(), cancelPaymentConfirmation(), cashDay(), clean(), closeCashDay(), confirmPayment(), dayClosed(), financeDashboard() (+13 more)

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
Cohesion: 0.13
Nodes (14): name, private, type, version, dataloader, graphql, graphql-yoga, pdf-lib (+6 more)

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
Nodes (19): submitPayment(), agreedSql(), createSaleAgreementRequest(), decideSaleAgreement(), digest(), latestText(), payoutMatchSql(), SaleAgreementInput (+11 more)

### Community 56 - "Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa, Source Nodes

### Community 58 - "customer-profile.ts"
Cohesion: 0.14
Nodes (27): maskNik(), Customer, CustomerSearch, eraseCustomerIdentity(), groupVisits(), listCustomers(), phoneKey(), previousVisits() (+19 more)

### Community 59 - "Safar Gold — sistem baru"
Cohesion: 0.25
Nodes (5): Batas analisis, Mekanisme dan akses saat ini, Usulan tahap berikutnya, Safar Gold, Safar Gold — sistem baru

### Community 60 - "documents.ts"
Cohesion: 0.08
Nodes (36): digest(), Kind, names, openSharedDocument(), pdf, shareLinkHours, wib(), agreementPdf() (+28 more)

### Community 61 - "users.test.ts"
Cohesion: 0.18
Nodes (15): getNote(), listNotes(), noteLimit, resolveNote(), saveNote(), actions, deskEvent(), event() (+7 more)

### Community 62 - "test-kiosk-logout.mjs"
Cohesion: 0.33
Nodes (4): base, cookie, headers, newCookie

### Community 63 - "Gold Type Modal Design"
Cohesion: 0.40
Nodes (4): Add and Edit, Delete, Gold Type Modal Design, Shared Language

### Community 64 - "pembayaran/+page.svelte"
Cohesion: 0.05
Nodes (44): act(), cancelConfirmation(), confirm(), date, detailError, detailLoading, filter(), finance (+36 more)

### Community 65 - "ref_node_crypto"
Cohesion: 0.13
Nodes (13): ref_node_child_process, ref_node_crypto, ref_node_os, ref_node_timers, docker(), videoMatches(), base, browser (+5 more)

### Community 66 - "CSDesk.svelte"
Cohesion: 0.16
Nodes (17): actionError, call(), day(), graphql(), load(), loadDesk(), loadError, loading (+9 more)

### Community 67 - "Kebijakan data pelanggan (CRM)"
Cohesion: 0.33
Nodes (5): Akses, Data yang dicatat, Hak pelanggan atas datanya (UU 27/2022 tentang Pelindungan Data Pribadi), Izin dihubungi lewat WhatsApp, Kebijakan data pelanggan (CRM)

### Community 68 - "customer-pairing.ts"
Cohesion: 0.08
Nodes (47): answerCustomerConfirmation(), ConfirmationState, ConfirmationStatus, confirmationViewSql(), customerConfirmationStatus(), digest(), RawConfirmation, requestCustomerConfirmation() (+39 more)

### Community 69 - "brief-analisis-proyek.md"
Cohesion: 0.13
Nodes (13): Alur yang dituju, Cakupan analisis, Keputusan yang diperlukan, Kondisi berdasarkan dokumentasi, Prioritas yang diusulkan, Teknologi dan batasan, Tujuan dan pengguna, Alur layanan yang perlu dibangun (+5 more)

### Community 70 - "devDependencies"
Cohesion: 0.18
Nodes (11): devDependencies, svelte, svelte-check, @sveltejs/adapter-auto, @sveltejs/adapter-node, @sveltejs/kit, @sveltejs/vite-plugin-svelte, @types/pg (+3 more)

### Community 71 - "graphql.ts"
Cohesion: 0.10
Nodes (36): createDocumentLink(), documentSharing(), whatsappTarget(), adminAccess(), financeAccess(), kioskAccess(), paidError(), queueAccess() (+28 more)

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

### Community 79 - "test-cs-desk-ui.mjs"
Cohesion: 0.23
Nodes (12): adminGraphql(), browser(), cancelLeftovers(), issued, issueLm(), lmButton(), origin, pageGraphql() (+4 more)

### Community 80 - "Rencana implementasi Safar Gold V1"
Cohesion: 0.25
Nodes (8): Hal yang tidak boleh diasumsikan selesai, Rencana implementasi Safar Gold V1, Tahap 1 — fondasi terisolasi, Tahap 2 — antrean dan sesi, Tahap 3 — pemeriksaan dan persetujuan, Tahap 4 — harga, dokumen dan Finance, Tahap 5 — review dan kesiapan operasional, Tahap 6 — transisi dan landing page

### Community 81 - "tv/+page.svelte"
Cohesion: 0.19
Nodes (5): CalledByLane, detectNewCalls(), SeenCalls, serviceDay(), formatAmount()

### Community 82 - "Fondasi transaksi dan dokumen Safar Gold V1"
Cohesion: 0.25
Nodes (8): Aturan teknis untuk implementasi berikutnya, Bahan dan keputusan yang masih diperlukan, Dasar yang sudah diputuskan, Fondasi transaksi dan dokumen Safar Gold V1, Kriteria pengujian saat aturan tersedia, Pemisahan data dan tanggung jawab, Rancangan rinci untuk implementasi saat bahan tersedia, Verifikasi draf di browser lokal

### Community 84 - "test-sale-agreement-ui.mjs"
Cohesion: 0.15
Nodes (20): accounts, admin, as(), browser(), cs, csAgreement(), graphql(), inSection() (+12 more)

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

### Community 89 - "auth.ts"
Cohesion: 0.13
Nodes (14): better-auth, url, pool, requireAdmin(), load(), load(), load(), load() (+6 more)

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
Cohesion: 0.13
Nodes (13): busy, date, email, error, lane, notice, query(), resolvePending() (+5 more)

### Community 98 - "graphql.queue.test.ts"
Cohesion: 0.08
Nodes (31): vitest, Dampak yang harus ditangani, issuedTickets, issueTicket(), local, testDesks, session(), openDraftOrder() (+23 more)

### Community 99 - "number"
Cohesion: 0.12
Nodes (10): ./$types, number(), ratingNames, ./$types, searchSession(), adminArea, message, showDashboard (+2 more)

### Community 100 - "test-admin-running-ui.mjs"
Cohesion: 0.29
Nodes (9): browser(), graphql(), newService(), origin, ref(), run(), sessions, signIn() (+1 more)

### Community 101 - "admin/+layout.svelte"
Cohesion: 0.12
Nodes (8): render, accounts, file, password(), pool, active, ./$types, waitingBarWidth()

### Community 102 - "test-tv-ui.mjs"
Cohesion: 0.43
Nodes (6): base, checkAudioLayout(), evaluate(), prices, run(), tickets

### Community 103 - "Deployment Safar Gold"
Cohesion: 0.29
Nodes (7): Deployment Safar Gold, GitHub, Kebutuhan VPS, Membuat admin pertama, Migrasi dan deploy, Rollback, Setelah deploy pertama

### Community 104 - "InspectionNotes.svelte"
Cohesion: 0.06
Nodes (40): accounts, as(), browser(), cs, finance, login(), origin, read() (+32 more)

### Community 105 - "waitForLoginHydration"
Cohesion: 0.13
Nodes (9): login(), ref(), origin, base, base, base, check(), run() (+1 more)

### Community 107 - "pg"
Cohesion: 0.13
Nodes (28): pg, addInspectionNote(), releaseOnRecord(), InspectionInput, listInspectionNotes(), listPendingInspections(), pendingInspectionSummary(), isSessionPaid() (+20 more)

### Community 108 - "test-market-prices-ui.mjs"
Cohesion: 0.29
Nodes (5): ids, origin, pool, run(), value()

### Community 109 - "test-inspection-transparency-ui.mjs"
Cohesion: 0.06
Nodes (45): ref_node_fs, ref_node_path, ref_node_stream, ref_node_zlib, files, pool, target, docker() (+37 more)

### Community 111 - "svelte"
Cohesion: 0.12
Nodes (5): svelte, completedKey, key, provideSessionCompleted(), provideSessionReadonly()

### Community 113 - "Spec: Order Lifecycle Hardening"
Cohesion: 0.12
Nodes (16): Boundaries, Cancel, Code Style, Commands, Create, Edit, EOD, Objective (+8 more)

### Community 114 - "auth"
Cohesion: 0.11
Nodes (11): auth, local, issuedTickets, issueTicket(), local, local, cancelWaitingTestTickets(), removeTestDesks() (+3 more)

### Community 115 - "authPool"
Cohesion: 0.10
Nodes (7): @sveltejs/kit, ref_types, authPool, actor(), GET(), headers, GET()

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

### Community 120 - "deployment.md"
Cohesion: 0.33
Nodes (3): Belum ditetapkan atau belum diimplementasikan, Safar Gold — akses yang tersedia saat ini, Uji perangkat toko Safar Gold

### Community 121 - "CustomerPayout.svelte"
Cohesion: 0.36
Nodes (6): banks, joinBank(), otherBank, splitBank(), load(), showBank()

### Community 122 - "transaction_versions"
Cohesion: 0.24
Nodes (9): order_drafts, transaction_version_items, transaction_versions, invoice_counters, payment_events, payment_events_created_idx, payment_requests, payment_requests_submitted_idx (+1 more)

### Community 123 - "test-cs-cancel-ui.mjs"
Cohesion: 0.43
Nodes (5): browser(), graphql(), origin, run(), value()

### Community 124 - "inspection_consent_requests"
Cohesion: 0.50
Nodes (3): inspection_consent_requests, inspection_consent_requests_session, inspection_consent_decisions

### Community 126 - "invoice/+page.svelte"
Cohesion: 0.40
Nodes (3): string, ticket, ./$types

### Community 127 - "item-photos/+server.ts"
Cohesion: 0.38
Nodes (9): getItemPhoto(), listItemPhotos(), photoLimit, resolvePhotoRequest(), saveItemPhoto(), actor(), GET(), headers (+1 more)

### Community 129 - "create-first-admin.mjs"
Cohesion: 0.40
Nodes (4): ref_node_process, [name, email], pool, target

### Community 131 - "lib/service-stage.ts"
Cohesion: 0.25
Nodes (6): customerNow, stageLines, displayStage, displayStages, ServiceStage, serviceStages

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

### Community 137 - "#lib/admin-workspace.css"
Cohesion: 0.15
Nodes (3): deviceKinds, ./$types, ./$types

### Community 138 - "followHistory"
Cohesion: 0.31
Nodes (9): cancelSession(), closeSession(), followHistory(), leaveSession(), linkedSession(), loadPage(), onHistory(), refresh() (+1 more)

### Community 139 - "inspection-devices.test.ts"
Cohesion: 0.13
Nodes (28): adminReleaseInspectionDevice(), cameraAllowed(), cameraToken(), closeLapsed(), Device, deviceKinds, inForceSql(), listInspectionDevices() (+20 more)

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

### Community 144 - "auth.test.ts"
Cohesion: 0.50
Nodes (3): change(), cookie(), isLocal

### Community 148 - "intake-options.ts"
Cohesion: 0.36
Nodes (8): discoverySources, goldOwnerships, joinChoice(), maxDetailLength, other, splitChoice(), validChoice(), normalized()

### Community 149 - "AdminActiveServices.svelte"
Cohesion: 0.31
Nodes (3): graphql(), load(), release()

### Community 151 - "test-admin-ui.mjs"
Cohesion: 0.50
Nodes (3): base, browser(), run()

### Community 152 - "test-cs-stage-ui.mjs"
Cohesion: 0.50
Nodes (3): base, browser(), run()

### Community 153 - "test-kiosk-password-visibility.mjs"
Cohesion: 0.50
Nodes (3): base, check(), run()

## Knowledge Gaps
- **633 isolated node(s):** `public.app_settings`, `public.customers`, `public.eod_reports`, `public.user_profiles`, `queue_counters` (+628 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 870 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **39 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `pg` connect `pg` to `create-first-admin.mjs`, `test-inspection-devices-ui.mjs`, `inspection-devices.test.ts`, `inspection-consent-drafts.ts`, `market-prices.ts`, `payments.test.ts`, `package.json`, `test-full-journey-ui.mjs`, `sale-agreements.ts`, `customer-profile.ts`, `documents.ts`, `users.test.ts`, `customer-pairing.ts`, `graphql.ts`, `test-sale-agreement-ui.mjs`, `test-landing-ui.mjs`, `auth.ts`, `test-finance-payment-ui.mjs`, `graphql.queue.test.ts`, `admin/+layout.svelte`, `test-market-prices-ui.mjs`, `test-inspection-transparency-ui.mjs`, `auth`, `test-service-review-ui.mjs`, `item-photos/+server.ts`?**
  _High betweenness centrality (0.116) - this node is a cross-community bridge._
- **Why does `Safar Gold — sistem baru` connect `Safar Gold — sistem baru` to `graphql.queue.test.ts`, `documents.ts`, `test-inspection-transparency-ui.mjs`, `market-prices.ts`?**
  _High betweenness centrality (0.094) - this node is a cross-community bridge._
- **Why does `vitest` connect `graphql.queue.test.ts` to `lib/service-stage.ts`, `customer-inspection.ts`, `customer-session-refresh.ts`, `inspection-devices.test.ts`, `auth.test.ts`, `price-timing.test.ts`, `intake-options.ts`, `market-prices.ts`, `reference-prices.test.ts`, `+layout.server.ts`, `payments.test.ts`, `package.json`, `customer-profile.ts`, `documents.ts`, `users.test.ts`, `customer-pairing.ts`, `graphql.ts`, `tv/+page.svelte`, `SessionTransfer.svelte`, `admin/+layout.svelte`, `InspectionNotes.svelte`, `pg`, `test-inspection-transparency-ui.mjs`, `auth`, `CustomerPayout.svelte`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **What connects `public.app_settings`, `public.customers`, `public.eod_reports` to the rest of the system?**
  _633 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pekerjaan Selesai` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Should `test-inspection-devices-ui.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.062388591800356503 - nodes in this community are weakly interconnected._
- **Should `routes/+page.svelte` be split into smaller, more focused modules?**
  _Cohesion score 0.043478260869565216 - nodes in this community are weakly interconnected._