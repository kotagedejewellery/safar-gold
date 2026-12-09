# Graph Report - safar-gold  (2026-12-09)

## Corpus Check
- 297 files · ~366,646 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 11 file(s) not represented in the graph (top: (none) 5, .css 3, .woff2 2)

## Summary
- 1452 nodes · 2873 edges · 129 communities (96 shown, 33 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 74 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `5b583453`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Pekerjaan Selesai
- openpyxl
- ref_fs
- os
- portrait-video.test.ts
- ref_node_url
- ref_path
- ref_server_only
- sys
- DESIGN.md — Safar Gold "Atelier"
- urllib_request
- Product
- queue_tickets
- sv
- @sveltejs/kit
- usulan-ikon-kios-tv.md
- app.d.ts
- Safar Gold — Spesifikasi awal perombakan V1
- Safar Gold: stack research
- json
- test-kiosk-print.mjs
- test-cs-customer-ui.mjs
- antrean/+page.svelte
- #lib/assets/safar-logo.webp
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
- inspection_consent_requests
- supabase-migration.sql
- reference_price_publications
- test-desk-tablet-ui.mjs
- Q: Scraping tool apa untuk fallback XAU XAG dan XPD?
- Spec: Dashboard Performa CS
- Migrasi v17 — Proteksi Data Operasional dan Pelanggan
- Analytics Chart Visual System
- Q: Task todo.md mana yang penting dikerjakan lebih dahulu tanpa overengineering?
- Stock Correction
- graphql
- InspectionNotes.svelte
- Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa
- auth
- deployment.md
- routes/+page.svelte
- temporary-signed-notes/+server.ts
- test-kiosk-logout.mjs
- Gold Type Modal Design
- pembayaran/+page.svelte
- admin/+layout.svelte
- CSDesk.svelte
- Kebijakan data pelanggan (CRM)
- graphql.queue.test.ts
- brief-analisis-proyek.md
- test-transaction-detail-ui.mjs
- graphql.ts
- argvinput
- deploy-production.sh
- Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?
- 046_desk_tablets.sql
- Q: Apalagi untuk selanjutnya?
- svelte
- src_app_globals
- test-cs-desk-ui.mjs
- Rencana implementasi Safar Gold V1
- intake-options.ts
- Fondasi transaksi dan dokumen Safar Gold V1
- application
- #lib/admin-workspace.css
- Layar video TV portrait
- Pengalihan sesi pelayanan
- followHistory
- test-landing-ui.mjs
- kiosk-logout.test.ts
- usulan-tiga-referensi-antrean.md
- ref_node_crypto
- session-cancellation.test.ts
- test-finance-payment-ui.mjs
- Spec: Order Lifecycle Hardening
- 044_customer_data_requests.sql
- SessionTransfer.svelte
- photos.test.ts
- test-cs-cancel-ui.mjs
- test-admin-running-ui.mjs
- users.test.ts
- test-tv-ui.mjs
- Deployment Safar Gold
- CustomerIdentity.svelte
- ref_node_child_process
- pg
- seed-local-test-accounts.mjs
- transaction-versions.test.ts
- create-first-admin.mjs
- auth.ts
- queue.ts
- ui-login-hydration.mjs
- waitForLoginHydration
- reference-prices.test.ts
- routes/pelanggan/+page.svelte
- customer-session-refresh.ts
- waitingBarWidth.ts
- call-highlight.ts
- payment_requests
- lib/service-stage.ts
- DeskAssignment.svelte
- test-kiosk-password-visibility.mjs
- invoice/+page.svelte
- transaction_versions

## God Nodes (most connected - your core abstractions)
1. `yoga` - 95 edges
2. `authPool` - 44 edges
3. `"user"` - 42 edges
4. `vitest` - 39 edges
5. `auth` - 39 edges
6. `@sveltejs/kit` - 38 edges
7. `pg` - 38 edges
8. `waitForLoginHydration()` - 24 edges
9. `placedToday()` - 19 edges
10. `session()` - 19 edges

## Surprising Connections (you probably didn't know these)
- `Testing Strategy` --references--> `admin()`  [INFERRED]
  specs/order-lifecycle-hardening.md → src/routes/api/portrait-videos/+server.ts
- `Hardening Autentikasi dan Otorisasi API` --references--> `admin()`  [INFERRED]
  tasks/todo.md → src/routes/api/portrait-videos/+server.ts
- `Design tokens` --references--> `text()`  [INFERRED]
  DESIGN.md → scripts/test-transaction-detail-ui.mjs
- `Safar Gold — sistem baru` --references--> `myQueueDesk()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/server/queue.ts
- `Safar Gold — sistem baru` --references--> `admin()`  [INFERRED]
  SAFAR-STATUS.md → src/routes/api/portrait-videos/+server.ts

## Import Cycles
- None detected.

## Communities (129 total, 33 thin omitted)

### Community 0 - "Pekerjaan Selesai"
Cohesion: 0.06
Nodes (31): Backlog Audit Pre-Deployment, Browser, Accessibility, dan Performance, CI/CD dan Release Safety, Dashboard Analitik, Dashboard Performa CS, Definition of Done Backlog, Dependency Security, Error Handling dan Observability (+23 more)

### Community 4 - "portrait-video.test.ts"
Cohesion: 0.09
Nodes (32): ref_node_fs, ref_node_path, ref_node_stream, ref_node_timers, docker(), videoMatches(), files, pool (+24 more)

### Community 9 - "DESIGN.md — Safar Gold "Atelier""
Cohesion: 0.09
Nodes (20): Buttons, Component vocabulary, DESIGN.md — Safar Gold "Atelier", Design tokens, Fonts, Layout / shell, Radius scale, Shadows (+12 more)

### Community 11 - "Product"
Cohesion: 0.22
Nodes (8): Brand Commitments, Capabilities and Constraints, Evidence on Hand, Operating Context, Platform, Product, Product Purpose, Users

### Community 13 - "queue_tickets"
Cohesion: 0.12
Nodes (10): queue_counters, queue_tickets, queue_call_events, queue_recall_events, queue_recall_events_ticket_time, queue_absence_events, queue_cancellation_events, queue_audio_events (+2 more)

### Community 14 - "sv"
Cohesion: 0.33
Nodes (5): Adding features, Building, Creating a project, Developing, sv

### Community 15 - "@sveltejs/kit"
Cohesion: 0.10
Nodes (7): @sveltejs/kit, ref_types, publicQueueDisplay(), event, getSession, load(), GET()

### Community 16 - "usulan-ikon-kios-tv.md"
Cohesion: 0.50
Nodes (3): Kondisi, Usulan, Validasi

### Community 18 - "Safar Gold — Spesifikasi awal perombakan V1"
Cohesion: 0.14
Nodes (14): Aktor dan perangkat, Alur yang diminta, Arsitektur yang disepakati sebagai arah awal, Buyback perhiasan, Jual beli logam mulia, Keputusan terbuka sebelum implementasi yang bergantung padanya, Perilaku dan kriteria penerimaan awal, Referensi video dan arahan pengguna (+6 more)

### Community 19 - "Safar Gold: stack research"
Cohesion: 0.40
Nodes (4): Data and operations, Decisions before committing, Recommendation, Safar Gold: stack research

### Community 22 - "test-kiosk-print.mjs"
Cohesion: 0.33
Nodes (4): ref_node_os, base, browser, run()

### Community 23 - "test-cs-customer-ui.mjs"
Cohesion: 0.36
Nodes (7): browser(), graphql(), newSession(), openSession(), origin, run(), value()

### Community 26 - "antrean/+page.svelte"
Cohesion: 0.04
Nodes (41): ref_app, cancelError, cancelOpen, cancelReason, closeMore(), customerName, { data }, dateFormat (+33 more)

### Community 30 - "payments.test.ts"
Cohesion: 0.17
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
Cohesion: 0.16
Nodes (10): service_sessions, service_stage_events, session_transfer_events, session_transfer_events_ticket_order, inspection_consent_request_cancellations, temporary_signed_note_cancellations, temporary_signed_notes, temporary_signed_notes_session (+2 more)

### Community 38 - ""user""
Cohesion: 0.16
Nodes (13): "user", session_transfer_cancellations, portrait_video_publication, portrait_videos, portrait_video_upload_cancellations, stock_items, stock_movement_cancellations, stock_movements (+5 more)

### Community 39 - "service_items"
Cohesion: 0.24
Nodes (7): service_items, service_items_ticket_order, inspection_notes, inspection_notes_item_order, item_photos, item_photos_item_order, photo_request_cancellations

### Community 40 - "002_auth.sql"
Cohesion: 0.43
Nodes (6): "account", account_userId_idx, "session", session_userId_idx, "verification", verification_identifier_idx

### Community 41 - "service_desk_assignments"
Cohesion: 0.29
Nodes (7): service_desk_active_label, service_desk_active_ticket, service_desk_assignments, customer_pairings, customer_confirmation_answers, customer_confirmation_requests, customer_confirmation_requests_session

### Community 42 - "package.json"
Cohesion: 0.04
Nodes (43): dependencies, better-auth, dataloader, graphql, graphql-yoga, pg, devDependencies, svelte (+35 more)

### Community 43 - "inspection_consent_requests"
Cohesion: 0.24
Nodes (6): inspection_consent_drafts, inspection_consent_drafts_recent, inspection_consent_publications, inspection_consent_requests, inspection_consent_requests_session, inspection_consent_decisions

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

### Community 53 - "graphql"
Cohesion: 0.17
Nodes (17): call(), cancelSession(), changeAbsence(), changeCancellation(), discardAbsence(), discardCancellation(), graphql(), issue() (+9 more)

### Community 54 - "InspectionNotes.svelte"
Cohesion: 0.33
Nodes (5): InspectionNote, latestInspectionNotes(), validPurity(), refresh(), save()

### Community 56 - "Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa, Source Nodes

### Community 58 - "auth"
Cohesion: 0.17
Nodes (23): auth, Customer, CustomerSearch, eraseCustomerIdentity(), groupVisits(), listCustomers(), phoneKey(), previousVisits() (+15 more)

### Community 59 - "deployment.md"
Cohesion: 0.12
Nodes (11): Batas analisis, Mekanisme dan akses saat ini, Usulan tahap berikutnya, Backup dan latihan restore, Backup dan pemulihan PostgreSQL Safar Gold, Bukti latihan lokal, Sebelum digunakan, Video dan database (+3 more)

### Community 60 - "routes/+page.svelte"
Cohesion: 0.11
Nodes (4): landingContact, label(), src_routes_landing, ./$types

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

### Community 65 - "admin/+layout.svelte"
Cohesion: 0.13
Nodes (8): render, active, ./$types, adminArea, message, showDashboard, staffArea, staffPrefixes

### Community 66 - "CSDesk.svelte"
Cohesion: 0.18
Nodes (17): actionError, call(), day(), graphql(), load(), loadDesk(), loadError, loading (+9 more)

### Community 67 - "Kebijakan data pelanggan (CRM)"
Cohesion: 0.33
Nodes (5): Akses, Data yang dicatat, Hak pelanggan atas datanya (UU 27/2022 tentang Pelindungan Data Pribadi), Izin dihubungi lewat WhatsApp, Kebijakan data pelanggan (CRM)

### Community 68 - "graphql.queue.test.ts"
Cohesion: 0.09
Nodes (39): maskNik(), answerCustomerConfirmation(), ConfirmationState, ConfirmationStatus, confirmationViewSql(), customerConfirmationStatus(), digest(), RawConfirmation (+31 more)

### Community 69 - "brief-analisis-proyek.md"
Cohesion: 0.13
Nodes (13): Alur yang dituju, Cakupan analisis, Keputusan yang diperlukan, Kondisi berdasarkan dokumentasi, Prioritas yang diusulkan, Teknologi dan batasan, Tujuan dan pengguna, Alur layanan yang perlu dibangun (+5 more)

### Community 70 - "test-transaction-detail-ui.mjs"
Cohesion: 0.22
Nodes (9): base, check(), run(), base, browser(), call(), reloadDraft(), run() (+1 more)

### Community 71 - "graphql.ts"
Cohesion: 0.10
Nodes (40): Dampak yang harus ditangani, adminAccess(), financeAccess(), kioskAccess(), paidError(), queueAccess(), yoga, currentInspectionConsentPublication() (+32 more)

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

### Community 77 - "svelte"
Cohesion: 0.10
Nodes (6): svelte, completedKey, key, provideSessionCompleted(), provideSessionReadonly(), warn

### Community 79 - "test-cs-desk-ui.mjs"
Cohesion: 0.23
Nodes (12): adminGraphql(), browser(), cancelLeftovers(), issued, issueLm(), lmButton(), login(), origin (+4 more)

### Community 80 - "Rencana implementasi Safar Gold V1"
Cohesion: 0.25
Nodes (8): Hal yang tidak boleh diasumsikan selesai, Rencana implementasi Safar Gold V1, Tahap 1 — fondasi terisolasi, Tahap 2 — antrean dan sesi, Tahap 3 — pemeriksaan dan persetujuan, Tahap 4 — harga, dokumen dan Finance, Tahap 5 — review dan kesiapan operasional, Tahap 6 — transisi dan landing page

### Community 81 - "intake-options.ts"
Cohesion: 0.36
Nodes (8): discoverySources, goldOwnerships, joinChoice(), maxDetailLength, other, splitChoice(), validChoice(), normalized()

### Community 82 - "Fondasi transaksi dan dokumen Safar Gold V1"
Cohesion: 0.25
Nodes (8): Aturan teknis untuk implementasi berikutnya, Bahan dan keputusan yang masih diperlukan, Dasar yang sudah diputuskan, Fondasi transaksi dan dokumen Safar Gold V1, Kriteria pengujian saat aturan tersedia, Pemisahan data dan tanggung jawab, Rancangan rinci untuk implementasi saat bahan tersedia, Verifikasi draf di browser lokal

### Community 84 - "#lib/admin-workspace.css"
Cohesion: 0.16
Nodes (7): user(), graphql(), loadCurrent(), loadHistory(), publish(), ./$types, ./$types

### Community 85 - "Layar video TV portrait"
Cohesion: 0.40
Nodes (4): Kebutuhan yang disepakati, Kriteria verifikasi, Layar video TV portrait, Rancangan tahap awal

### Community 86 - "Pengalihan sesi pelayanan"
Cohesion: 0.25
Nodes (6): Belum ditetapkan atau belum diimplementasikan, Safar Gold — akses yang tersedia saat ini, Batas implementasi, Hasil pengujian lokal, Kriteria pengujian, Pengalihan sesi pelayanan

### Community 87 - "followHistory"
Cohesion: 0.39
Nodes (8): closeSession(), followHistory(), leaveSession(), linkedSession(), loadSessions(), onHistory(), openSession(), selectSession()

### Community 88 - "test-landing-ui.mjs"
Cohesion: 0.28
Nodes (6): open(), origin, pool, publicationId, run(), value()

### Community 89 - "kiosk-logout.test.ts"
Cohesion: 0.17
Nodes (9): issuedTickets, issueTicket(), local, issueTicket(), cancelWaitingTestTickets(), removeTestDesks(), local, POST() (+1 more)

### Community 90 - "usulan-tiga-referensi-antrean.md"
Cohesion: 0.33
Nodes (5): Arah visual, Kios: pilihan layanan, Kios: tiket, TV antrean, Validasi dan urutan

### Community 91 - "ref_node_crypto"
Cohesion: 0.14
Nodes (12): ref_node_crypto, vitest, authPool, isLocal, local, local, local, publicQueueAudio() (+4 more)

### Community 93 - "session-cancellation.test.ts"
Cohesion: 0.20
Nodes (12): cancelServiceSession(), completeServiceSession(), findServiceSession(), getServiceIntake(), listServiceSessions(), saveTransactionIntent(), jpeg, local (+4 more)

### Community 94 - "test-finance-payment-ui.mjs"
Cohesion: 0.16
Nodes (17): accounts, admin, as(), base, browser(), call(), click(), confirmDialog() (+9 more)

### Community 95 - "Spec: Order Lifecycle Hardening"
Cohesion: 0.12
Nodes (16): Boundaries, Cancel, Code Style, Commands, Create, Edit, EOD, Objective (+8 more)

### Community 97 - "SessionTransfer.svelte"
Cohesion: 0.14
Nodes (12): busy, date, email, error, lane, notice, query(), resolvePending() (+4 more)

### Community 98 - "photos.test.ts"
Cohesion: 0.29
Nodes (10): getItemPhoto(), listItemPhotos(), photoLimit, resolvePhotoRequest(), saveItemPhoto(), local, actor(), GET() (+2 more)

### Community 99 - "test-cs-cancel-ui.mjs"
Cohesion: 0.43
Nodes (5): browser(), graphql(), origin, run(), value()

### Community 100 - "test-admin-running-ui.mjs"
Cohesion: 0.29
Nodes (9): browser(), graphql(), newService(), origin, ref(), run(), sessions, signIn() (+1 more)

### Community 101 - "users.test.ts"
Cohesion: 0.22
Nodes (10): actions, actions, deskEvent(), event(), local, testDesks, actor(), GET() (+2 more)

### Community 102 - "test-tv-ui.mjs"
Cohesion: 0.43
Nodes (6): base, checkAudioLayout(), evaluate(), prices, run(), tickets

### Community 103 - "Deployment Safar Gold"
Cohesion: 0.33
Nodes (6): Deployment Safar Gold, GitHub, Kebutuhan VPS, Membuat admin pertama, Migrasi dan deploy, Rollback

### Community 104 - "CustomerIdentity.svelte"
Cohesion: 0.10
Nodes (24): intentLabels, ticketNumber(), whatsappConsentWording, busy, changed(), confirmationText(), confirmBusy, confirmMessage (+16 more)

### Community 105 - "ref_node_child_process"
Cohesion: 0.17
Nodes (7): ref_node_child_process, origin, run(), result, script, base, run()

### Community 107 - "pg"
Cohesion: 0.16
Nodes (20): pg, addInspectionNote(), InspectionInput, listInspectionNotes(), listPendingInspections(), pendingInspectionSummary(), refuseWhenPaid(), local (+12 more)

### Community 108 - "seed-local-test-accounts.mjs"
Cohesion: 0.40
Nodes (5): accounts, file, password(), pool, cookie()

### Community 109 - "transaction-versions.test.ts"
Cohesion: 0.33
Nodes (10): isSessionPaid(), submitPayment(), reviewReadySql(), basisSql(), latestInspectionsSql(), listTransactionVersions(), saveTransactionVersion(), local (+2 more)

### Community 111 - "create-first-admin.mjs"
Cohesion: 0.40
Nodes (4): ref_node_process, [name, email], pool, target

### Community 113 - "auth.ts"
Cohesion: 0.16
Nodes (11): better-auth, url, pool, requireAdmin(), load(), load(), load(), adminAuth() (+3 more)

### Community 114 - "queue.ts"
Cohesion: 0.14
Nodes (14): adminActiveServices(), callTicket(), local, local, listTodayTicketPage(), listTodayTickets(), myQueueDesk(), queueHistory() (+6 more)

### Community 115 - "ui-login-hydration.mjs"
Cohesion: 0.12
Nodes (12): base, browser(), run(), base, browser(), run(), base, run() (+4 more)

### Community 116 - "waitForLoginHydration"
Cohesion: 0.25
Nodes (8): gql(), login(), origin, parse(), ref(), runCs, runTb, waitForLoginHydration()

### Community 117 - "reference-prices.test.ts"
Cohesion: 0.27
Nodes (5): currentReferencePrices(), local, GET(), load(), Prices

### Community 118 - "routes/pelanggan/+page.svelte"
Cohesion: 0.12
Nodes (15): CustomerInspection, decimal(), inspectionComparison(), inspectionValue(), answeredConfirmation, decidedConsent, notes(), now (+7 more)

### Community 119 - "customer-session-refresh.ts"
Cohesion: 0.32
Nodes (6): CustomerSessionState, reconnectGrace, refreshInterval, watchCustomerSession(), refresh(), visibilityChanged()

### Community 121 - "call-highlight.ts"
Cohesion: 0.47
Nodes (4): CalledByLane, detectNewCalls(), SeenCalls, serviceDay()

### Community 122 - "payment_requests"
Cohesion: 0.48
Nodes (6): invoice_counters, payment_events, payment_events_created_idx, payment_requests, payment_requests_submitted_idx, payment_requests_ticket_idx

### Community 123 - "lib/service-stage.ts"
Cohesion: 0.28
Nodes (4): customerNow(), stageSentence, ServiceStage, serviceStages

### Community 124 - "DeskAssignment.svelte"
Cohesion: 0.67
Nodes (5): place(), refresh(), release(), request(), warn

### Community 125 - "test-kiosk-password-visibility.mjs"
Cohesion: 0.50
Nodes (3): base, check(), run()

### Community 126 - "invoice/+page.svelte"
Cohesion: 0.40
Nodes (3): string, ticket, ./$types

### Community 127 - "transaction_versions"
Cohesion: 0.50
Nodes (3): order_drafts, transaction_version_items, transaction_versions

## Knowledge Gaps
- **460 isolated node(s):** `public.app_settings`, `public.customers`, `public.eod_reports`, `public.user_profiles`, `queue_counters` (+455 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 638 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **33 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Safar Gold — sistem baru` connect `deployment.md` to `queue.ts`, `portrait-video.test.ts`?**
  _High betweenness centrality (0.080) - this node is a cross-community bridge._
- **Why does `admin()` connect `portrait-video.test.ts` to `Pekerjaan Selesai`, `deployment.md`, `Spec: Order Lifecycle Hardening`?**
  _High betweenness centrality (0.073) - this node is a cross-community bridge._
- **Why does `myQueueDesk()` connect `queue.ts` to `deployment.md`, `graphql.queue.test.ts`, `session-cancellation.test.ts`, `graphql.ts`?**
  _High betweenness centrality (0.064) - this node is a cross-community bridge._
- **What connects `public.app_settings`, `public.customers`, `public.eod_reports` to the rest of the system?**
  _460 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pekerjaan Selesai` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Should `portrait-video.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08787878787878788 - nodes in this community are weakly interconnected._
- **Should `DESIGN.md — Safar Gold "Atelier"` be split into smaller, more focused modules?**
  _Cohesion score 0.08695652173913043 - nodes in this community are weakly interconnected._