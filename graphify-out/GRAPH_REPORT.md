# Graph Report - safar-gold  (2026-12-11)

## Corpus Check
- 352 files · ~432,825 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 6, .css 3, .woff2 2)

## Summary
- 1924 nodes · 3887 edges · 151 communities (115 shown, 36 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 77 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0df83ceb`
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
- DESIGN.md — Safar Gold "Atelier"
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
- routes/+page.svelte
- Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa
- customer-profile.ts
- deployment.md
- documents.ts
- temporary-signed-notes/+server.ts
- test-kiosk-logout.mjs
- Gold Type Modal Design
- pembayaran/+page.svelte
- +error.svelte
- CSDesk.svelte
- Kebijakan data pelanggan (CRM)
- ref_node_crypto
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
- users.test.ts
- Layar video TV portrait
- Pengalihan sesi pelayanan
- scripts
- test-landing-ui.mjs
- test-sale-agreement-ui.mjs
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
- #lib/assets/safar-logo.webp
- test-tv-ui.mjs
- Deployment Safar Gold
- InspectionNotes.svelte
- ref_node_child_process
- pg
- test-market-prices-ui.mjs
- portrait-video.test.ts
- svelte
- document-links.ts
- authPool
- auth.ts
- waitForLoginHydration
- test-service-review-ui.mjs
- routes/pelanggan/+page.svelte
- dependencies
- camera-pilot.ts
- reference-prices.test.ts
- transaction_versions
- test-cs-cancel-ui.mjs
- inspection_consent_requests
- test-inspection-transparency-ui.mjs
- invoice/+page.svelte
- item-photos/+server.ts
- market_price_snapshots
- better-auth
- lib/service-stage.ts
- customer-inspection.ts
- customer-session-refresh.ts
- Uji coba kamera alat uji
- service_reviews
- #lib/admin-workspace.css
- graphql
- inspection-devices.test.ts
- item_photos
- test-cs-stage-ui.mjs
- inspection-consent-drafts.ts
- test-admin-ui.mjs
- seed-local-test-accounts.mjs
- statusOf
- waitingBarWidth.ts
- intake-options.ts
- AdminActiveServices.svelte
- call-highlight.ts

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
- `Hardening Autentikasi dan Otorisasi API` --references--> `admin()`  [INFERRED]
  tasks/todo.md → src/routes/api/portrait-videos/+server.ts
- `Safar Gold — sistem baru` --references--> `publicMarketPrices()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/server/market-prices.ts
- `Safar Gold — sistem baru` --references--> `myQueueDesk()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/server/queue.ts
- `Safar Gold — sistem baru` --references--> `admin()`  [INFERRED]
  SAFAR-STATUS.md → src/routes/api/portrait-videos/+server.ts
- `Testing Strategy` --references--> `admin()`  [INFERRED]
  specs/order-lifecycle-hardening.md → src/routes/api/portrait-videos/+server.ts

## Import Cycles
- 3-file cycle: `src/lib/server/sale-agreements.ts -> src/lib/server/transaction-versions.ts -> src/lib/server/service-stage.ts -> src/lib/server/sale-agreements.ts`

## Communities (151 total, 36 thin omitted)

### Community 0 - "Pekerjaan Selesai"
Cohesion: 0.06
Nodes (31): Backlog Audit Pre-Deployment, Browser, Accessibility, dan Performance, CI/CD dan Release Safety, Dashboard Analitik, Dashboard Performa CS, Definition of Done Backlog, Dependency Security, Error Handling dan Observability (+23 more)

### Community 4 - "test-inspection-devices-ui.mjs"
Cohesion: 0.06
Nodes (26): accounts, admin, as(), asked, assignmentId, browser(), cameraPort, cs (+18 more)

### Community 9 - "DESIGN.md — Safar Gold "Atelier""
Cohesion: 0.08
Nodes (21): Buttons, Component vocabulary, DESIGN.md — Safar Gold "Atelier", Design tokens, Fonts, Layout / shell, Radius scale, Shadows (+13 more)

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
Nodes (27): banks, joinBank(), otherBank, splitBank(), intentLabels, ticketNumber(), whatsappConsentWording, busy (+19 more)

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
Nodes (43): ref_app, init(), antamChange(), AntamData, antamView(), Env, ErrorType, Fetch (+35 more)

### Community 23 - "test-cs-customer-ui.mjs"
Cohesion: 0.36
Nodes (7): browser(), graphql(), newSession(), openSession(), origin, run(), value()

### Community 26 - "antrean/+page.svelte"
Cohesion: 0.04
Nodes (44): barHeight, cancelError, cancelOpen, cancelReason, closeMore(), customerDirty, customerName, { data } (+36 more)

### Community 27 - "test-camera-pilot-ui.mjs"
Cohesion: 0.18
Nodes (11): accounts, as(), browser(), cs, finance, login(), origin, ref() (+3 more)

### Community 30 - "payments.test.ts"
Cohesion: 0.12
Nodes (30): documentSharing(), addEvent(), cancelPaymentConfirmation(), cashDay(), clean(), closeCashDay(), confirmPayment(), dayClosed() (+22 more)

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

### Community 54 - "routes/+page.svelte"
Cohesion: 0.09
Nodes (4): landingContact, label(), src_routes_landing, ./$types

### Community 56 - "Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa, Source Nodes

### Community 58 - "customer-profile.ts"
Cohesion: 0.17
Nodes (23): maskNik(), Customer, CustomerSearch, eraseCustomerIdentity(), groupVisits(), listCustomers(), phoneKey(), previousVisits() (+15 more)

### Community 59 - "deployment.md"
Cohesion: 0.12
Nodes (11): Batas analisis, Mekanisme dan akses saat ini, Usulan tahap berikutnya, Backup dan latihan restore, Backup dan pemulihan PostgreSQL Safar Gold, Bukti latihan lokal, Sebelum digunakan, Video dan database (+3 more)

### Community 60 - "documents.ts"
Cohesion: 0.15
Nodes (19): agreementPdf(), basis(), decimal(), handoverPdf(), Inspection, invoicePdf(), kinds, Line (+11 more)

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

### Community 65 - "+error.svelte"
Cohesion: 0.33
Nodes (5): adminArea, message, showDashboard, staffArea, staffPrefixes

### Community 66 - "CSDesk.svelte"
Cohesion: 0.20
Nodes (15): actionError, call(), graphql(), load(), loadDesk(), loadError, loading, moreInspections (+7 more)

### Community 67 - "Kebijakan data pelanggan (CRM)"
Cohesion: 0.33
Nodes (5): Akses, Data yang dicatat, Hak pelanggan atas datanya (UU 27/2022 tentang Pelindungan Data Pribadi), Izin dihubungi lewat WhatsApp, Kebijakan data pelanggan (CRM)

### Community 68 - "ref_node_crypto"
Cohesion: 0.06
Nodes (65): ref_node_crypto, answerCustomerConfirmation(), ConfirmationState, ConfirmationStatus, confirmationViewSql(), customerConfirmationStatus(), digest(), RawConfirmation (+57 more)

### Community 69 - "brief-analisis-proyek.md"
Cohesion: 0.13
Nodes (13): Alur yang dituju, Cakupan analisis, Keputusan yang diperlukan, Kondisi berdasarkan dokumentasi, Prioritas yang diusulkan, Teknologi dan batasan, Tujuan dan pengguna, Alur layanan yang perlu dibangun (+5 more)

### Community 70 - "devDependencies"
Cohesion: 0.18
Nodes (11): devDependencies, svelte, svelte-check, @sveltejs/adapter-auto, @sveltejs/adapter-node, @sveltejs/kit, @sveltejs/vite-plugin-svelte, @types/pg (+3 more)

### Community 71 - "graphql.ts"
Cohesion: 0.11
Nodes (35): Dampak yang harus ditangani, adminAccess(), financeAccess(), kioskAccess(), paidError(), queueAccess(), yoga, adjustStock() (+27 more)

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
Cohesion: 0.20
Nodes (14): adminGraphql(), browser(), cancelLeftovers(), issued, issueLm(), lmButton(), login(), origin (+6 more)

### Community 80 - "Rencana implementasi Safar Gold V1"
Cohesion: 0.25
Nodes (8): Hal yang tidak boleh diasumsikan selesai, Rencana implementasi Safar Gold V1, Tahap 1 — fondasi terisolasi, Tahap 2 — antrean dan sesi, Tahap 3 — pemeriksaan dan persetujuan, Tahap 4 — harga, dokumen dan Finance, Tahap 5 — review dan kesiapan operasional, Tahap 6 — transisi dan landing page

### Community 81 - "tv/+page.svelte"
Cohesion: 0.21
Nodes (3): typescript, formatAmount(), nextPriceIndex()

### Community 82 - "Fondasi transaksi dan dokumen Safar Gold V1"
Cohesion: 0.25
Nodes (8): Aturan teknis untuk implementasi berikutnya, Bahan dan keputusan yang masih diperlukan, Dasar yang sudah diputuskan, Fondasi transaksi dan dokumen Safar Gold V1, Kriteria pengujian saat aturan tersedia, Pemisahan data dan tanggung jawab, Rancangan rinci untuk implementasi saat bahan tersedia, Verifikasi draf di browser lokal

### Community 84 - "users.test.ts"
Cohesion: 0.24
Nodes (9): actions, deskEvent(), event(), local, testDesks, actor(), GET(), headers (+1 more)

### Community 85 - "Layar video TV portrait"
Cohesion: 0.40
Nodes (4): Kebutuhan yang disepakati, Kriteria verifikasi, Layar video TV portrait, Rancangan tahap awal

### Community 86 - "Pengalihan sesi pelayanan"
Cohesion: 0.25
Nodes (6): Belum ditetapkan atau belum diimplementasikan, Safar Gold — akses yang tersedia saat ini, Batas implementasi, Hasil pengujian lokal, Kriteria pengujian, Pengalihan sesi pelayanan

### Community 87 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, check, check:watch, dev, prepare, preview, seed:local-accounts (+1 more)

### Community 88 - "test-landing-ui.mjs"
Cohesion: 0.22
Nodes (8): goldYesterdayId, marketIds, open(), origin, pool, publicationId, run(), value()

### Community 89 - "test-sale-agreement-ui.mjs"
Cohesion: 0.15
Nodes (20): accounts, admin, as(), browser(), cs, csAgreement(), graphql(), inSection() (+12 more)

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

### Community 95 - "test-kiosk-ticket-guidance.mjs"
Cohesion: 0.50
Nodes (3): base, check(), run()

### Community 97 - "SessionTransfer.svelte"
Cohesion: 0.16
Nodes (12): svelte, busy, date, email, error, lane, notice, query() (+4 more)

### Community 98 - "graphql.queue.test.ts"
Cohesion: 0.09
Nodes (27): vitest, issuedTickets, issueTicket(), local, testDesks, session(), adminActiveServices(), announcedDesk() (+19 more)

### Community 99 - "number"
Cohesion: 0.15
Nodes (6): ./$types, number(), ratingNames, ./$types, searchSession(), closeStaff()

### Community 100 - "test-admin-running-ui.mjs"
Cohesion: 0.29
Nodes (9): browser(), graphql(), newService(), origin, ref(), run(), sessions, signIn() (+1 more)

### Community 101 - "#lib/assets/safar-logo.webp"
Cohesion: 0.15
Nodes (4): render, src_lib_video_tokens, active, ./$types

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

### Community 107 - "pg"
Cohesion: 0.14
Nodes (28): pg, addInspectionNote(), releaseOnRecord(), InspectionInput, listInspectionNotes(), listPendingInspections(), pendingInspectionSummary(), isSessionPaid() (+20 more)

### Community 108 - "test-market-prices-ui.mjs"
Cohesion: 0.29
Nodes (5): ids, origin, pool, run(), value()

### Community 109 - "portrait-video.test.ts"
Cohesion: 0.05
Nodes (48): ref_node_fs, ref_node_path, ref_node_stream, ref_node_timers, docker(), videoMatches(), files, pool (+40 more)

### Community 111 - "svelte"
Cohesion: 0.11
Nodes (4): completedKey, key, provideSessionCompleted(), provideSessionReadonly()

### Community 113 - "document-links.ts"
Cohesion: 0.23
Nodes (11): createDocumentLink(), digest(), Kind, names, openSharedDocument(), pdf, shareLinkHours, whatsappTarget() (+3 more)

### Community 114 - "authPool"
Cohesion: 0.07
Nodes (22): url, auth, authPool, change(), isLocal, local, issuedTickets, issueTicket() (+14 more)

### Community 115 - "auth.ts"
Cohesion: 0.08
Nodes (18): @sveltejs/kit, ref_types, requireAdmin(), event, getSession, load(), load(), load() (+10 more)

### Community 116 - "waitForLoginHydration"
Cohesion: 0.25
Nodes (8): gql(), login(), origin, parse(), ref(), runCs, runTb, waitForLoginHydration()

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
Cohesion: 0.24
Nodes (10): cameraAddress, frameUrl(), gathered(), localHosts, openStream(), query(), stallWatch(), takeFrame() (+2 more)

### Community 121 - "reference-prices.test.ts"
Cohesion: 0.23
Nodes (7): publicMarketPrices(), currentReferencePrices(), Entry, local, GET(), load(), Prices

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
Cohesion: 0.07
Nodes (22): ref_node_os, ref_node_zlib, accounts, as(), assignmentId, browser(), cs, folder (+14 more)

### Community 126 - "invoice/+page.svelte"
Cohesion: 0.40
Nodes (3): string, ticket, ./$types

### Community 127 - "item-photos/+server.ts"
Cohesion: 0.38
Nodes (9): getItemPhoto(), listItemPhotos(), photoLimit, resolvePhotoRequest(), saveItemPhoto(), actor(), GET(), headers (+1 more)

### Community 129 - "better-auth"
Cohesion: 0.25
Nodes (6): better-auth, ref_node_process, [name, email], pool, target, pool

### Community 131 - "lib/service-stage.ts"
Cohesion: 0.29
Nodes (7): customerNow(), stageSentence, welcome, displayStage, displayStages, ServiceStage, serviceStages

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
Cohesion: 0.14
Nodes (3): deviceKinds, ./$types, ./$types

### Community 138 - "graphql"
Cohesion: 0.24
Nodes (8): read(), status(), release(), withoutCamera(), cancelSession(), graphql(), loadPage(), refresh()

### Community 139 - "inspection-devices.test.ts"
Cohesion: 0.13
Nodes (27): adminReleaseInspectionDevice(), cameraAllowed(), cameraToken(), closeLapsed(), Device, deviceKinds, inForceSql(), listInspectionDevices() (+19 more)

### Community 140 - "item_photos"
Cohesion: 0.50
Nodes (3): item_photos, item_photos_item_order, item_photos_note

### Community 141 - "test-cs-stage-ui.mjs"
Cohesion: 0.50
Nodes (3): base, browser(), run()

### Community 142 - "inspection-consent-drafts.ts"
Cohesion: 0.29
Nodes (10): ConsentKind, consentKinds, currentInspectionConsentPublication(), kindOf(), listInspectionConsentDrafts(), lockPublications(), publicationLock(), publishInspectionConsentDraft() (+2 more)

### Community 143 - "test-admin-ui.mjs"
Cohesion: 0.50
Nodes (3): base, browser(), run()

### Community 144 - "seed-local-test-accounts.mjs"
Cohesion: 0.40
Nodes (5): accounts, file, password(), pool, cookie()

### Community 148 - "intake-options.ts"
Cohesion: 0.20
Nodes (14): discoverySources, goldOwnerships, joinChoice(), maxDetailLength, other, splitChoice(), validChoice(), closeSession() (+6 more)

### Community 149 - "AdminActiveServices.svelte"
Cohesion: 0.31
Nodes (3): graphql(), load(), release()

### Community 152 - "call-highlight.ts"
Cohesion: 0.28
Nodes (6): day(), today(), CalledByLane, detectNewCalls(), SeenCalls, serviceDay()

## Knowledge Gaps
- **629 isolated node(s):** `public.app_settings`, `public.customers`, `public.eod_reports`, `public.user_profiles`, `queue_counters` (+624 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 868 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **36 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `pg` connect `pg` to `better-auth`, `test-inspection-devices-ui.mjs`, `inspection-devices.test.ts`, `inspection-consent-drafts.ts`, `seed-local-test-accounts.mjs`, `market-prices.ts`, `payments.test.ts`, `package.json`, `test-full-journey-ui.mjs`, `customer-profile.ts`, `documents.ts`, `temporary-signed-notes/+server.ts`, `ref_node_crypto`, `graphql.ts`, `test-landing-ui.mjs`, `test-sale-agreement-ui.mjs`, `test-finance-payment-ui.mjs`, `graphql.queue.test.ts`, `test-market-prices-ui.mjs`, `portrait-video.test.ts`, `document-links.ts`, `authPool`, `auth.ts`, `test-service-review-ui.mjs`, `reference-prices.test.ts`, `test-inspection-transparency-ui.mjs`, `item-photos/+server.ts`?**
  _High betweenness centrality (0.115) - this node is a cross-community bridge._
- **Why does `Safar Gold — sistem baru` connect `deployment.md` to `reference-prices.test.ts`, `graphql.queue.test.ts`, `documents.ts`, `portrait-video.test.ts`?**
  _High betweenness centrality (0.074) - this node is a cross-community bridge._
- **Why does `vitest` connect `graphql.queue.test.ts` to `lib/service-stage.ts`, `customer-inspection.ts`, `customer-session-refresh.ts`, `inspection-devices.test.ts`, `CustomerIdentity.svelte`, `waitingBarWidth.ts`, `intake-options.ts`, `market-prices.ts`, `call-highlight.ts`, `payments.test.ts`, `package.json`, `customer-profile.ts`, `temporary-signed-notes/+server.ts`, `ref_node_crypto`, `graphql.ts`, `tv/+page.svelte`, `users.test.ts`, `InspectionNotes.svelte`, `pg`, `portrait-video.test.ts`, `authPool`, `auth.ts`, `camera-pilot.ts`, `reference-prices.test.ts`?**
  _High betweenness centrality (0.057) - this node is a cross-community bridge._
- **What connects `public.app_settings`, `public.customers`, `public.eod_reports` to the rest of the system?**
  _629 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pekerjaan Selesai` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Should `test-inspection-devices-ui.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.062388591800356503 - nodes in this community are weakly interconnected._
- **Should `DESIGN.md — Safar Gold "Atelier"` be split into smaller, more focused modules?**
  _Cohesion score 0.08333333333333333 - nodes in this community are weakly interconnected._