# Graph Report - safar-gold  (2026-12-09)

## Corpus Check
- 304 files · ~376,998 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 11 file(s) not represented in the graph (top: (none) 5, .css 3, .woff2 2)

## Summary
- 1515 nodes · 3024 edges · 129 communities (96 shown, 33 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 81 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e8dea952`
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
- auth.ts
- usulan-ikon-kios-tv.md
- app.d.ts
- Safar Gold — Spesifikasi awal perombakan V1
- Safar Gold: stack research
- json
- market-prices.ts
- test-cs-customer-ui.mjs
- antrean/+page.svelte
- transaction-versions.test.ts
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
- customer-profile.test.ts
- deployment.md
- routes/+page.svelte
- temporary-signed-notes/+server.ts
- test-kiosk-logout.mjs
- Gold Type Modal Design
- pembayaran/+page.svelte
- svelte
- CSDesk.svelte
- Kebijakan data pelanggan (CRM)
- customer-confirmations.ts
- brief-analisis-proyek.md
- ref_node_child_process
- graphql.ts
- argvinput
- deploy-production.sh
- Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?
- 046_desk_tablets.sql
- Q: Apalagi untuk selanjutnya?
- session-readonly.ts
- src_app_globals
- waitForLoginHydration
- Rencana implementasi Safar Gold V1
- intake-options.ts
- Fondasi transaksi dan dokumen Safar Gold V1
- application
- #lib/admin-workspace.css
- Layar video TV portrait
- Pengalihan sesi pelayanan
- followHistory
- test-landing-ui.mjs
- pg
- usulan-tiga-referensi-antrean.md
- test-market-prices-ui.mjs
- DeskAssignment.svelte
- test-finance-payment-ui.mjs
- Spec: Order Lifecycle Hardening
- 044_customer_data_requests.sql
- SessionTransfer.svelte
- graphql.queue.test.ts
- test-cs-cancel-ui.mjs
- test-admin-running-ui.mjs
- test-kiosk-print.mjs
- test-tv-ui.mjs
- Deployment Safar Gold
- CustomerIdentity.svelte
- ui-login-hydration.mjs
- session-cancellation.test.ts
- +error.svelte
- test-admin-ui.mjs
- test-kiosk-ticket-guidance.mjs
- users.test.ts
- queue.ts
- health.test.ts
- test-customer-confirmation-ui.mjs
- ref_node_crypto
- routes/pelanggan/+page.svelte
- customer-session-refresh.ts
- waitingBarWidth.ts
- call-highlight.ts
- payment_requests
- lib/service-stage.ts
- queue-audio.test.ts
- invoice/+page.svelte
- closeMore
- market_price_snapshots
- create-first-admin.mjs

## God Nodes (most connected - your core abstractions)
1. `yoga` - 98 edges
2. `authPool` - 46 edges
3. `"user"` - 43 edges
4. `pg` - 42 edges
5. `vitest` - 41 edges
6. `auth` - 40 edges
7. `@sveltejs/kit` - 38 edges
8. `waitForLoginHydration()` - 25 edges
9. `session()` - 20 edges
10. `placedToday()` - 19 edges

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
- None detected.

## Communities (129 total, 33 thin omitted)

### Community 0 - "Pekerjaan Selesai"
Cohesion: 0.06
Nodes (31): Backlog Audit Pre-Deployment, Browser, Accessibility, dan Performance, CI/CD dan Release Safety, Dashboard Analitik, Dashboard Performa CS, Definition of Done Backlog, Dependency Security, Error Handling dan Observability (+23 more)

### Community 4 - "portrait-video.test.ts"
Cohesion: 0.07
Nodes (37): ref_node_fs, ref_node_path, ref_node_stream, ref_node_timers, docker(), videoMatches(), files, pool (+29 more)

### Community 9 - "DESIGN.md — Safar Gold "Atelier""
Cohesion: 0.10
Nodes (18): Buttons, Component vocabulary, DESIGN.md — Safar Gold "Atelier", Layout / shell, Radius scale, Shadows, State patterns, Typography conventions (+10 more)

### Community 11 - "Product"
Cohesion: 0.22
Nodes (8): Brand Commitments, Capabilities and Constraints, Evidence on Hand, Operating Context, Platform, Product, Product Purpose, Users

### Community 13 - "queue_tickets"
Cohesion: 0.12
Nodes (10): queue_counters, queue_tickets, queue_call_events, queue_recall_events, queue_recall_events_ticket_time, queue_absence_events, queue_cancellation_events, queue_audio_events (+2 more)

### Community 14 - "sv"
Cohesion: 0.33
Nodes (5): Adding features, Building, Creating a project, Developing, sv

### Community 15 - "auth.ts"
Cohesion: 0.08
Nodes (15): better-auth, @sveltejs/kit, ref_types, url, requireAdmin(), publicQueueDisplay(), load(), load() (+7 more)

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
Nodes (45): init(), antamChange(), AntamData, antamView(), Env, ErrorType, Fetch, fetchAntam() (+37 more)

### Community 23 - "test-cs-customer-ui.mjs"
Cohesion: 0.36
Nodes (7): browser(), graphql(), newSession(), openSession(), origin, run(), value()

### Community 26 - "antrean/+page.svelte"
Cohesion: 0.04
Nodes (37): ref_app, cancelError, cancelOpen, cancelReason, customerName, { data }, dateFormat, identityDirty (+29 more)

### Community 27 - "transaction-versions.test.ts"
Cohesion: 0.35
Nodes (9): submitPayment(), reviewReadySql(), basisSql(), latestInspectionsSql(), listTransactionVersions(), saveTransactionVersion(), local, TransactionAmount (+1 more)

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
Cohesion: 0.29
Nodes (6): svelte, InspectionNote, latestInspectionNotes(), validPurity(), refresh(), save()

### Community 56 - "Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa, Source Nodes

### Community 58 - "customer-profile.test.ts"
Cohesion: 0.17
Nodes (23): maskNik(), Customer, CustomerSearch, eraseCustomerIdentity(), groupVisits(), listCustomers(), phoneKey(), previousVisits() (+15 more)

### Community 59 - "deployment.md"
Cohesion: 0.12
Nodes (11): Batas analisis, Mekanisme dan akses saat ini, Usulan tahap berikutnya, Backup dan latihan restore, Backup dan pemulihan PostgreSQL Safar Gold, Bukti latihan lokal, Sebelum digunakan, Video dan database (+3 more)

### Community 60 - "routes/+page.svelte"
Cohesion: 0.10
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

### Community 65 - "svelte"
Cohesion: 0.09
Nodes (5): render, src_lib_video_tokens, active, ./$types, closeStaff()

### Community 66 - "CSDesk.svelte"
Cohesion: 0.18
Nodes (17): actionError, call(), day(), graphql(), load(), loadDesk(), loadError, loading (+9 more)

### Community 67 - "Kebijakan data pelanggan (CRM)"
Cohesion: 0.33
Nodes (5): Akses, Data yang dicatat, Hak pelanggan atas datanya (UU 27/2022 tentang Pelindungan Data Pribadi), Izin dihubungi lewat WhatsApp, Kebijakan data pelanggan (CRM)

### Community 68 - "customer-confirmations.ts"
Cohesion: 0.11
Nodes (37): answerCustomerConfirmation(), ConfirmationState, ConfirmationStatus, confirmationViewSql(), customerConfirmationStatus(), digest(), RawConfirmation, requestCustomerConfirmation() (+29 more)

### Community 69 - "brief-analisis-proyek.md"
Cohesion: 0.13
Nodes (13): Alur yang dituju, Cakupan analisis, Keputusan yang diperlukan, Kondisi berdasarkan dokumentasi, Prioritas yang diusulkan, Teknologi dan batasan, Tujuan dan pengguna, Alur layanan yang perlu dibangun (+5 more)

### Community 70 - "ref_node_child_process"
Cohesion: 0.18
Nodes (9): ref_node_child_process, result, script, base, check(), run(), base, check() (+1 more)

### Community 71 - "graphql.ts"
Cohesion: 0.10
Nodes (36): adminAccess(), financeAccess(), kioskAccess(), paidError(), queueAccess(), yoga, currentInspectionConsentPublication(), listInspectionConsentDrafts() (+28 more)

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

### Community 77 - "session-readonly.ts"
Cohesion: 0.15
Nodes (4): completedKey, key, provideSessionCompleted(), provideSessionReadonly()

### Community 79 - "waitForLoginHydration"
Cohesion: 0.22
Nodes (13): adminGraphql(), browser(), cancelLeftovers(), issued, issueLm(), lmButton(), login(), origin (+5 more)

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
Cohesion: 0.15
Nodes (3): user(), ./$types, ./$types

### Community 85 - "Layar video TV portrait"
Cohesion: 0.40
Nodes (4): Kebutuhan yang disepakati, Kriteria verifikasi, Layar video TV portrait, Rancangan tahap awal

### Community 86 - "Pengalihan sesi pelayanan"
Cohesion: 0.22
Nodes (7): Belum ditetapkan atau belum diimplementasikan, Safar Gold — akses yang tersedia saat ini, Batas implementasi, Dampak yang harus ditangani, Hasil pengujian lokal, Kriteria pengujian, Pengalihan sesi pelayanan

### Community 87 - "followHistory"
Cohesion: 0.39
Nodes (8): closeSession(), followHistory(), leaveSession(), linkedSession(), loadSessions(), onHistory(), openSession(), selectSession()

### Community 88 - "test-landing-ui.mjs"
Cohesion: 0.24
Nodes (7): marketIds, open(), origin, pool, publicationId, run(), value()

### Community 89 - "pg"
Cohesion: 0.27
Nodes (7): pg, pool, InspectionInput, listInspectionNotes(), listPendingInspections(), pendingInspectionSummary(), local

### Community 90 - "usulan-tiga-referensi-antrean.md"
Cohesion: 0.33
Nodes (5): Arah visual, Kios: pilihan layanan, Kios: tiket, TV antrean, Validasi dan urutan

### Community 91 - "test-market-prices-ui.mjs"
Cohesion: 0.13
Nodes (14): Design tokens, Fonts, gold(), ids, origin, pool, run(), value() (+6 more)

### Community 93 - "DeskAssignment.svelte"
Cohesion: 0.67
Nodes (5): place(), refresh(), release(), request(), warn

### Community 94 - "test-finance-payment-ui.mjs"
Cohesion: 0.16
Nodes (17): accounts, admin, as(), base, browser(), call(), click(), confirmDialog() (+9 more)

### Community 95 - "Spec: Order Lifecycle Hardening"
Cohesion: 0.12
Nodes (16): Boundaries, Cancel, Code Style, Commands, Create, Edit, EOD, Objective (+8 more)

### Community 97 - "SessionTransfer.svelte"
Cohesion: 0.15
Nodes (12): busy, date, email, error, lane, notice, query(), resolvePending() (+4 more)

### Community 98 - "graphql.queue.test.ts"
Cohesion: 0.16
Nodes (14): issuedTickets, issueTicket(), local, testDesks, getItemPhoto(), listItemPhotos(), photoLimit, resolvePhotoRequest() (+6 more)

### Community 99 - "test-cs-cancel-ui.mjs"
Cohesion: 0.43
Nodes (5): browser(), graphql(), origin, run(), value()

### Community 100 - "test-admin-running-ui.mjs"
Cohesion: 0.29
Nodes (9): browser(), graphql(), newService(), origin, ref(), run(), sessions, signIn() (+1 more)

### Community 101 - "test-kiosk-print.mjs"
Cohesion: 0.33
Nodes (4): ref_node_os, base, browser, run()

### Community 102 - "test-tv-ui.mjs"
Cohesion: 0.43
Nodes (6): base, checkAudioLayout(), evaluate(), prices, run(), tickets

### Community 103 - "Deployment Safar Gold"
Cohesion: 0.33
Nodes (6): Deployment Safar Gold, GitHub, Kebutuhan VPS, Membuat admin pertama, Migrasi dan deploy, Rollback

### Community 104 - "CustomerIdentity.svelte"
Cohesion: 0.10
Nodes (24): intentLabels, ticketNumber(), whatsappConsentWording, busy, changed(), confirmationText(), confirmBusy, confirmMessage (+16 more)

### Community 105 - "ui-login-hydration.mjs"
Cohesion: 0.13
Nodes (10): base, browser(), run(), origin, run(), base, run(), base (+2 more)

### Community 107 - "session-cancellation.test.ts"
Cohesion: 0.13
Nodes (28): addInspectionNote(), isSessionPaid(), refuseWhenPaid(), addServiceItem(), listServiceItems(), cancelServiceSession(), completeServiceSession(), findServiceSession() (+20 more)

### Community 108 - "+error.svelte"
Cohesion: 0.33
Nodes (5): adminArea, message, showDashboard, staffArea, staffPrefixes

### Community 109 - "test-admin-ui.mjs"
Cohesion: 0.50
Nodes (3): base, browser(), run()

### Community 111 - "test-kiosk-ticket-guidance.mjs"
Cohesion: 0.50
Nodes (3): base, check(), run()

### Community 113 - "users.test.ts"
Cohesion: 0.19
Nodes (11): actions, actions, deskEvent(), event(), local, testDesks, actor(), GET() (+3 more)

### Community 114 - "queue.ts"
Cohesion: 0.13
Nodes (15): adminActiveServices(), callTicket(), local, local, issueTicket(), listTodayTicketPage(), listTodayTickets(), myQueueDesk() (+7 more)

### Community 116 - "test-customer-confirmation-ui.mjs"
Cohesion: 0.27
Nodes (7): gql(), login(), origin, parse(), ref(), runCs, runTb

### Community 117 - "ref_node_crypto"
Cohesion: 0.10
Nodes (19): ref_node_crypto, vitest, auth, authPool, isLocal, local, issuedTickets, issueTicket() (+11 more)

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
Cohesion: 0.24
Nodes (9): order_drafts, transaction_version_items, transaction_versions, invoice_counters, payment_events, payment_events_created_idx, payment_requests, payment_requests_submitted_idx (+1 more)

### Community 123 - "lib/service-stage.ts"
Cohesion: 0.16
Nodes (5): customerNow(), stageSentence, ServiceStage, serviceStages, warn

### Community 124 - "queue-audio.test.ts"
Cohesion: 0.70
Nodes (3): local, publicQueueAudio(), GET()

### Community 126 - "invoice/+page.svelte"
Cohesion: 0.40
Nodes (3): string, ticket, ./$types

### Community 127 - "closeMore"
Cohesion: 0.50
Nodes (4): closeMore(), menuKeys(), showHistory(), toggleMore()

### Community 129 - "create-first-admin.mjs"
Cohesion: 0.40
Nodes (4): ref_node_process, [name, email], pool, target

## Knowledge Gaps
- **478 isolated node(s):** `public.app_settings`, `public.customers`, `public.eod_reports`, `public.user_profiles`, `queue_counters` (+473 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 664 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **33 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `ref_node_crypto` to `portrait-video.test.ts`, `market-prices.ts`, `transaction-versions.test.ts`, `payments.test.ts`, `package.json`, `InspectionNotes.svelte`, `customer-profile.test.ts`, `temporary-signed-notes/+server.ts`, `customer-confirmations.ts`, `graphql.ts`, `intake-options.ts`, `pg`, `graphql.queue.test.ts`, `session-cancellation.test.ts`, `users.test.ts`, `queue.ts`, `health.test.ts`, `routes/pelanggan/+page.svelte`, `customer-session-refresh.ts`, `waitingBarWidth.ts`, `call-highlight.ts`, `lib/service-stage.ts`, `queue-audio.test.ts`?**
  _High betweenness centrality (0.091) - this node is a cross-community bridge._
- **Why does `Safar Gold — sistem baru` connect `deployment.md` to `queue.ts`, `portrait-video.test.ts`, `market-prices.ts`?**
  _High betweenness centrality (0.088) - this node is a cross-community bridge._
- **Why does `pg` connect `pg` to `create-first-admin.mjs`, `graphql.queue.test.ts`, `portrait-video.test.ts`, `customer-confirmations.ts`, `graphql.ts`, `transaction-versions.test.ts`, `package.json`, `session-cancellation.test.ts`, `auth.ts`, `queue.ts`, `ref_node_crypto`, `market-prices.ts`, `test-landing-ui.mjs`, `customer-profile.test.ts`, `test-market-prices-ui.mjs`, `queue-audio.test.ts`, `temporary-signed-notes/+server.ts`, `payments.test.ts`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **What connects `public.app_settings`, `public.customers`, `public.eod_reports` to the rest of the system?**
  _478 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pekerjaan Selesai` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Should `portrait-video.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07372549019607844 - nodes in this community are weakly interconnected._
- **Should `DESIGN.md — Safar Gold "Atelier"` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._