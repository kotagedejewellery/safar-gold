# Graph Report - safar-gold  (2026-12-04)

## Corpus Check
- 219 files · ~287,103 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 9 file(s) not represented in the graph (top: (none) 4, .css 2, .woff2 2)

## Summary
- 950 nodes · 1669 edges · 104 communities (69 shown, 35 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 31 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b63ee9fe`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Pekerjaan Selesai
- openpyxl
- ref_fs
- os
- auth
- ref_node_url
- ref_path
- ref_server_only
- sys
- DESIGN.md — Safar Gold "Atelier"
- urllib_request
- Product
- queue_tickets
- sv
- InspectionNotes.svelte
- usulan-ikon-kios-tv.md
- app.d.ts
- Safar Gold — Spesifikasi awal perombakan V1
- Safar Gold: stack research
- json
- queue_recall_events
- antrean/+page.svelte
- queue.ts
- Spec: Order Lifecycle Hardening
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
- session_transfer_events
- Q: Scraping tool apa untuk fallback XAU XAG dan XPD?
- Spec: Dashboard Performa CS
- Migrasi v17 — Proteksi Data Operasional dan Pelanggan
- Analytics Chart Visual System
- Q: Task todo.md mana yang penting dikerjakan lebih dahulu tanpa overengineering?
- Stock Correction
- portrait_video_publication
- ref_node_crypto
- Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa
- graphql.queue.test.ts
- deployment.md
- routes/+layout.svelte
- DeskAssignment.svelte
- test-kiosk-logout.mjs
- Gold Type Modal Design
- auth.ts
- ref_node_child_process
- price-timing.test.ts
- graphql
- temporary-signed-notes/+server.ts
- brief-analisis-proyek.md
- better-auth
- devDependencies
- argvinput
- deploy-production.sh
- Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?
- pg
- Q: Apalagi untuk selanjutnya?
- svelte
- src_app_globals
- item-photos/+server.ts
- Rencana implementasi Safar Gold V1
- test-kiosk-ticket-guidance.mjs
- Fondasi transaksi dan dokumen Safar Gold V1
- application
- brief-system-requirement-safar-gold-v1.md
- Layar video TV portrait
- Alur yang diminta
- session
- order-drafts.ts
- pelanggan/+page.svelte
- usulan-tiga-referensi-antrean.md
- graphql.ts
- test-kiosk-mismatch.mjs
- test-tv-ui.mjs
- test-kiosk-ui.mjs
- test-admin-ui.mjs
- test-cs-stage-ui.mjs
- test-login-ui.mjs
- test-kiosk-password-visibility.mjs
- number
- service-session.ts
- scripts
- dependencies
- svelte

## God Nodes (most connected - your core abstractions)
1. `yoga` - 73 edges
2. `"user"` - 33 edges
3. `authPool` - 30 edges
4. `vitest` - 28 edges
5. `pg` - 27 edges
6. `@sveltejs/kit` - 25 edges
7. `auth` - 25 edges
8. `graphql()` - 18 edges
9. `session()` - 13 edges
10. `service_sessions` - 12 edges

## Surprising Connections (you probably didn't know these)
- `Safar Gold — sistem baru` --references--> `admin()`  [INFERRED]
  SAFAR-STATUS.md → src/routes/api/portrait-videos/+server.ts
- `Testing Strategy` --references--> `admin()`  [INFERRED]
  specs/order-lifecycle-hardening.md → src/routes/api/portrait-videos/+server.ts
- `Hardening Autentikasi dan Otorisasi API` --references--> `admin()`  [INFERRED]
  tasks/todo.md → src/routes/api/portrait-videos/+server.ts
- `run()` --indirect_call--> `session()`  [INFERRED]
  scripts/test-kiosk-mismatch.mjs → src/lib/server/kiosk-logout.test.ts
- `run()` --indirect_call--> `session()`  [INFERRED]
  scripts/test-kiosk-ui.mjs → src/lib/server/kiosk-logout.test.ts

## Import Cycles
- None detected.

## Communities (104 total, 35 thin omitted)

### Community 0 - "Pekerjaan Selesai"
Cohesion: 0.06
Nodes (31): Backlog Audit Pre-Deployment, Browser, Accessibility, dan Performance, CI/CD dan Release Safety, Dashboard Analitik, Dashboard Performa CS, Definition of Done Backlog, Dependency Security, Error Handling dan Observability (+23 more)

### Community 4 - "auth"
Cohesion: 0.10
Nodes (31): ref_node_fs, ref_node_os, ref_node_path, ref_node_stream, url, files, pool, target (+23 more)

### Community 9 - "DESIGN.md — Safar Gold "Atelier""
Cohesion: 0.09
Nodes (20): Buttons, Component vocabulary, DESIGN.md — Safar Gold "Atelier", Design tokens, Fonts, Layout / shell, Radius scale, Shadows (+12 more)

### Community 11 - "Product"
Cohesion: 0.22
Nodes (8): Brand Commitments, Capabilities and Constraints, Evidence on Hand, Operating Context, Platform, Product, Product Purpose, Users

### Community 13 - "queue_tickets"
Cohesion: 0.13
Nodes (8): queue_counters, queue_tickets, queue_call_events, queue_absence_events, queue_cancellation_events, queue_audio_events, kiosk_pending_tickets, kiosk_completed_tickets

### Community 14 - "sv"
Cohesion: 0.33
Nodes (5): Adding features, Building, Creating a project, Developing, sv

### Community 15 - "InspectionNotes.svelte"
Cohesion: 0.33
Nodes (5): InspectionNote, latestInspectionNotes(), validPurity(), refresh(), save()

### Community 16 - "usulan-ikon-kios-tv.md"
Cohesion: 0.50
Nodes (3): Kondisi, Usulan, Validasi

### Community 18 - "Safar Gold — Spesifikasi awal perombakan V1"
Cohesion: 0.20
Nodes (10): Aktor dan perangkat, Arsitektur yang disepakati sebagai arah awal, Keputusan terbuka sebelum implementasi yang bergantung padanya, Perilaku dan kriteria penerimaan awal, Referensi video dan arahan pengguna, Safar Gold — Spesifikasi awal perombakan V1, Sistem saat ini dan migrasi, Tahapan dan kriteria handoff (+2 more)

### Community 19 - "Safar Gold: stack research"
Cohesion: 0.40
Nodes (4): Data and operations, Decisions before committing, Recommendation, Safar Gold: stack research

### Community 26 - "antrean/+page.svelte"
Cohesion: 0.06
Nodes (25): { data }, identityDirty, inspectionsError, inspectionsLoading, intakeBusy, intakeError, intakeMessage, intent (+17 more)

### Community 27 - "queue.ts"
Cohesion: 0.17
Nodes (12): local, listTodayTicketPage(), listTodayTickets(), publicQueueAudio(), queueHistory(), QueueLane, recallTicket(), setAbsence() (+4 more)

### Community 30 - "Spec: Order Lifecycle Hardening"
Cohesion: 0.12
Nodes (16): Boundaries, Cancel, Code Style, Commands, Create, Edit, EOD, Objective (+8 more)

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
Cohesion: 0.20
Nodes (7): service_sessions, order_drafts, service_stage_events, inspection_consent_request_cancellations, temporary_signed_note_cancellations, temporary_signed_notes, temporary_signed_notes_session

### Community 38 - ""user""
Cohesion: 0.22
Nodes (10): "user", session_transfer_cancellations, portrait_video_upload_cancellations, stock_items, stock_movement_cancellations, stock_movements, stock_movements_item_history, stock_correction_cancellations (+2 more)

### Community 39 - "service_items"
Cohesion: 0.24
Nodes (7): service_items, service_items_ticket_order, inspection_notes, inspection_notes_item_order, item_photos, item_photos_item_order, photo_request_cancellations

### Community 40 - "002_auth.sql"
Cohesion: 0.43
Nodes (6): "account", account_userId_idx, "session", session_userId_idx, "verification", verification_identifier_idx

### Community 41 - "service_desk_assignments"
Cohesion: 0.47
Nodes (4): service_desk_active_label, service_desk_active_ticket, service_desk_assignments, customer_pairings

### Community 42 - "package.json"
Cohesion: 0.12
Nodes (15): imports, #lib, name, private, type, version, dataloader, graphql (+7 more)

### Community 43 - "inspection_consent_requests"
Cohesion: 0.24
Nodes (6): inspection_consent_drafts, inspection_consent_drafts_recent, inspection_consent_publications, inspection_consent_requests, inspection_consent_requests_session, inspection_consent_decisions

### Community 44 - "supabase-migration.sql"
Cohesion: 0.13
Nodes (25): idx_price_date, idx_price_type_date, idx_stock_brand, idx_stock_movements_brand, idx_stock_movements_correction_of, idx_stock_movements_created_by, public.adjust_stock_atomic(), public.app_settings (+17 more)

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

### Community 54 - "ref_node_crypto"
Cohesion: 0.16
Nodes (7): ref_node_crypto, vitest, local, local, local, issueTicket(), GET()

### Community 56 - "Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa, Source Nodes

### Community 58 - "graphql.queue.test.ts"
Cohesion: 0.13
Nodes (12): Dampak yang harus ditangani, local, openDraftOrder(), callTicket(), activeDesk(), assignDesk(), releaseDesk(), addServiceItem() (+4 more)

### Community 59 - "deployment.md"
Cohesion: 0.07
Nodes (23): Belum ditetapkan atau belum diimplementasikan, Safar Gold — akses yang tersedia saat ini, Batas analisis, Mekanisme dan akses saat ini, Usulan tahap berikutnya, Backup dan latihan restore, Backup dan pemulihan PostgreSQL Safar Gold, Bukti latihan lokal (+15 more)

### Community 61 - "DeskAssignment.svelte"
Cohesion: 0.19
Nodes (14): assign(), busy, createPairing(), key, label, loaded, loading, message (+6 more)

### Community 62 - "test-kiosk-logout.mjs"
Cohesion: 0.33
Nodes (4): base, cookie, headers, newCookie

### Community 63 - "Gold Type Modal Design"
Cohesion: 0.40
Nodes (4): Add and Edit, Delete, Gold Type Modal Design, Shared Language

### Community 64 - "auth.ts"
Cohesion: 0.06
Nodes (36): ref_app, @sveltejs/kit, ref_types, authPool, isLocal, createCustomerPairing(), customerView(), decideInspectionConsent() (+28 more)

### Community 65 - "ref_node_child_process"
Cohesion: 0.24
Nodes (6): ref_node_child_process, ref_node_timers, docker(), videoMatches(), result, script

### Community 67 - "graphql"
Cohesion: 0.19
Nodes (13): graphql(), issue(), loadPage(), loadPendingInspections(), loadSessions(), openSession(), saveIntake(), saveIntent() (+5 more)

### Community 68 - "temporary-signed-notes/+server.ts"
Cohesion: 0.32
Nodes (10): getNote(), listNotes(), noteLimit, resolveNote(), saveNote(), local, actor(), GET() (+2 more)

### Community 69 - "brief-analisis-proyek.md"
Cohesion: 0.19
Nodes (8): Alur yang dituju, Cakupan analisis, Keputusan yang diperlukan, Kondisi berdasarkan dokumentasi, Prioritas yang diusulkan, Teknologi dan batasan, Tujuan dan pengguna, Persetujuan pemeriksaan perhiasan

### Community 70 - "better-auth"
Cohesion: 0.25
Nodes (6): better-auth, ref_node_process, [name, email], pool, target, pool

### Community 71 - "devDependencies"
Cohesion: 0.18
Nodes (11): devDependencies, svelte, svelte-check, @sveltejs/adapter-auto, @sveltejs/adapter-node, @sveltejs/kit, @sveltejs/vite-plugin-svelte, @types/pg (+3 more)

### Community 74 - "Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?, Source Nodes

### Community 75 - "pg"
Cohesion: 0.21
Nodes (9): pg, addInspectionNote(), InspectionInput, listInspectionNotes(), listPendingInspections(), pendingInspectionSummary(), local, getServiceStage() (+1 more)

### Community 76 - "Q: Apalagi untuk selanjutnya?"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Apalagi untuk selanjutnya?, Source Nodes

### Community 77 - "svelte"
Cohesion: 0.05
Nodes (17): src_lib_video_tokens, graphql(), loadCurrent(), loadHistory(), publish(), query(), resolvePending(), searchRecipient() (+9 more)

### Community 79 - "item-photos/+server.ts"
Cohesion: 0.38
Nodes (9): getItemPhoto(), listItemPhotos(), photoLimit, resolvePhotoRequest(), saveItemPhoto(), actor(), GET(), headers (+1 more)

### Community 80 - "Rencana implementasi Safar Gold V1"
Cohesion: 0.25
Nodes (8): Hal yang tidak boleh diasumsikan selesai, Rencana implementasi Safar Gold V1, Tahap 1 — fondasi terisolasi, Tahap 2 — antrean dan sesi, Tahap 3 — pemeriksaan dan persetujuan, Tahap 4 — harga, dokumen dan Finance, Tahap 5 — review dan kesiapan operasional, Tahap 6 — transisi dan landing page

### Community 81 - "test-kiosk-ticket-guidance.mjs"
Cohesion: 0.50
Nodes (3): base, check(), run()

### Community 82 - "Fondasi transaksi dan dokumen Safar Gold V1"
Cohesion: 0.25
Nodes (8): Aturan teknis untuk implementasi berikutnya, Bahan dan keputusan yang masih diperlukan, Dasar yang sudah diputuskan, Fondasi transaksi dan dokumen Safar Gold V1, Kriteria pengujian saat aturan tersedia, Pemisahan data dan tanggung jawab, Rancangan rinci untuk implementasi saat bahan tersedia, Verifikasi draf di browser lokal

### Community 84 - "brief-system-requirement-safar-gold-v1.md"
Cohesion: 0.33
Nodes (5): Alur layanan yang perlu dibangun, Keputusan sebelum pengembangan, Perangkat yang dicatat, Persiapan grand opening, Peta fitur inti

### Community 85 - "Layar video TV portrait"
Cohesion: 0.40
Nodes (4): Kebutuhan yang disepakati, Kriteria verifikasi, Layar video TV portrait, Rancangan tahap awal

### Community 86 - "Alur yang diminta"
Cohesion: 0.50
Nodes (4): Alur yang diminta, Buyback perhiasan, Jual beli logam mulia, Tertunda dan kelanjutan

### Community 87 - "session"
Cohesion: 0.25
Nodes (4): origin, run(), run(), session()

### Community 88 - "order-drafts.ts"
Cohesion: 0.50
Nodes (3): getDraftOrder(), listDraftItems(), reviewDraftOrder()

### Community 89 - "pelanggan/+page.svelte"
Cohesion: 0.18
Nodes (9): CustomerInspection, inspectionComparison(), inspectionValue(), watchCustomerSession(), refresh(), visibilityChanged(), ServiceStage, serviceStages (+1 more)

### Community 90 - "usulan-tiga-referensi-antrean.md"
Cohesion: 0.33
Nodes (5): Arah visual, Kios: pilihan layanan, Kios: tiket, TV antrean, Validasi dan urutan

### Community 91 - "graphql.ts"
Cohesion: 0.12
Nodes (31): adminAccess(), kioskAccess(), queueAccess(), yoga, currentInspectionConsentPublication(), listInspectionConsentDrafts(), publishInspectionConsentDraft(), saveInspectionConsentDraft() (+23 more)

### Community 93 - "test-tv-ui.mjs"
Cohesion: 0.43
Nodes (6): base, checkAudioLayout(), evaluate(), prices, run(), tickets

### Community 95 - "test-admin-ui.mjs"
Cohesion: 0.50
Nodes (3): base, browser(), run()

### Community 96 - "test-cs-stage-ui.mjs"
Cohesion: 0.50
Nodes (3): base, browser(), run()

### Community 97 - "test-login-ui.mjs"
Cohesion: 0.67
Nodes (3): base, check(), run()

### Community 98 - "test-kiosk-password-visibility.mjs"
Cohesion: 0.50
Nodes (3): base, check(), run()

### Community 99 - "number"
Cohesion: 0.22
Nodes (9): call(), changeAbsence(), changeCancellation(), discardAbsence(), discardCancellation(), number(), recall(), refresh() (+1 more)

### Community 100 - "service-session.ts"
Cohesion: 0.29
Nodes (6): findServiceSession(), getServiceIntake(), listServiceSessions(), saveServiceIntake(), saveTransactionIntent(), local

### Community 101 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, check, check:watch, dev, prepare, preview

### Community 102 - "dependencies"
Cohesion: 0.33
Nodes (6): dependencies, better-auth, dataloader, graphql, graphql-yoga, pg

## Knowledge Gaps
- **321 isolated node(s):** `public.app_settings`, `public.customers`, `public.eod_reports`, `public.user_profiles`, `queue_counters` (+316 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 446 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **35 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `admin()` connect `auth` to `Pekerjaan Selesai`, `deployment.md`, `Spec: Order Lifecycle Hardening`?**
  _High betweenness centrality (0.162) - this node is a cross-community bridge._
- **Why does `Safar Gold — sistem baru` connect `deployment.md` to `auth`?**
  _High betweenness centrality (0.102) - this node is a cross-community bridge._
- **Why does `session()` connect `session` to `test-cs-stage-ui.mjs`, `test-login-ui.mjs`, `test-kiosk-password-visibility.mjs`, `test-kiosk-ticket-guidance.mjs`, `ref_node_crypto`, `antrean/+page.svelte`, `test-kiosk-mismatch.mjs`, `test-tv-ui.mjs`, `test-kiosk-ui.mjs`, `test-admin-ui.mjs`?**
  _High betweenness centrality (0.060) - this node is a cross-community bridge._
- **What connects `public.app_settings`, `public.customers`, `public.eod_reports` to the rest of the system?**
  _321 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pekerjaan Selesai` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Should `auth` be split into smaller, more focused modules?**
  _Cohesion score 0.09634551495016612 - nodes in this community are weakly interconnected._
- **Should `DESIGN.md — Safar Gold "Atelier"` be split into smaller, more focused modules?**
  _Cohesion score 0.08695652173913043 - nodes in this community are weakly interconnected._