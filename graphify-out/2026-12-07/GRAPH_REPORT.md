# Graph Report - safar-gold  (2026-12-07)

## Corpus Check
- 253 files · ~316,022 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 9 file(s) not represented in the graph (top: (none) 4, .css 2, .woff2 2)

## Summary
- 1142 nodes · 2156 edges · 115 communities (79 shown, 36 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 58 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `36541013`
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
- inspection-consent-requests.test.ts
- usulan-ikon-kios-tv.md
- app.d.ts
- Safar Gold — Spesifikasi awal perombakan V1
- Safar Gold: stack research
- json
- test-cs-customer-ui.mjs
- antrean/+page.svelte
- customer-profile.test.ts
- graphql.queue.test.ts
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
- authPool
- Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa
- session-cancellation.test.ts
- deployment.md
- routes/+layout.svelte
- InspectionNotes.svelte
- test-kiosk-logout.mjs
- Gold Type Modal Design
- DeskAssignment.svelte
- #lib/assets/safar-logo.webp
- SessionTransfer.svelte
- Kebijakan data pelanggan (CRM)
- @sveltejs/kit
- brief-analisis-proyek.md
- users.test.ts
- migrate-production.mjs
- argvinput
- deploy-production.sh
- Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?
- 046_desk_tablets.sql
- Q: Apalagi untuk selanjutnya?
- svelte
- src_app_globals
- test-cs-desk-ui.mjs
- Rencana implementasi Safar Gold V1
- admin/+layout.svelte
- Fondasi transaksi dan dokumen Safar Gold V1
- application
- brief-system-requirement-safar-gold-v1.md
- Layar video TV portrait
- Alur yang diminta
- customer-inspection.ts
- photos.test.ts
- temporary-signed-notes/+server.ts
- usulan-tiga-referensi-antrean.md
- graphql.ts
- AdminActiveServices.svelte
- ref_node_child_process
- users/+page.svelte
- Spec: Order Lifecycle Hardening
- 044_customer_data_requests.sql
- waitForLoginHydration
- inspection.ts
- test-cs-cancel-ui.mjs
- test-admin-running-ui.mjs
- reference-prices.test.ts
- test-tv-ui.mjs
- watchCustomerSession
- test-cs-stage-ui.mjs
- test-kiosk-password-visibility.mjs
- customer-payout/+server.ts
- create-first-admin.mjs
- whatsapp_consent_events
- test-login-ui.mjs
- health.test.ts
- auth.ts

## God Nodes (most connected - your core abstractions)
1. `yoga` - 79 edges
2. `authPool` - 38 edges
3. `"user"` - 36 edges
4. `vitest` - 34 edges
5. `auth` - 34 edges
6. `pg` - 32 edges
7. `@sveltejs/kit` - 30 edges
8. `graphql()` - 19 edges
9. `waitForLoginHydration()` - 18 edges
10. `session()` - 16 edges

## Surprising Connections (you probably didn't know these)
- `Testing Strategy` --references--> `admin()`  [INFERRED]
  specs/order-lifecycle-hardening.md → src/routes/api/portrait-videos/+server.ts
- `Hardening Autentikasi dan Otorisasi API` --references--> `admin()`  [INFERRED]
  tasks/todo.md → src/routes/api/portrait-videos/+server.ts
- `Safar Gold — sistem baru` --references--> `myQueueDesk()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/server/queue.ts
- `Safar Gold — sistem baru` --references--> `admin()`  [INFERRED]
  SAFAR-STATUS.md → src/routes/api/portrait-videos/+server.ts
- `run()` --indirect_call--> `session()`  [INFERRED]
  scripts/test-kiosk-print.mjs → src/lib/server/kiosk-logout.test.ts

## Import Cycles
- None detected.

## Communities (115 total, 36 thin omitted)

### Community 0 - "Pekerjaan Selesai"
Cohesion: 0.06
Nodes (32): today(), Backlog Audit Pre-Deployment, Browser, Accessibility, dan Performance, CI/CD dan Release Safety, Dashboard Analitik, Dashboard Performa CS, Definition of Done Backlog, Dependency Security (+24 more)

### Community 4 - "portrait-video.test.ts"
Cohesion: 0.22
Nodes (18): ref_node_fs, ref_node_path, ref_node_stream, currentVideo(), directory(), listVideos(), publishVideo(), resolveVideoUpload() (+10 more)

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

### Community 15 - "inspection-consent-requests.test.ts"
Cohesion: 0.21
Nodes (15): connectDeskTablet(), connectTablet(), customerView(), decideInspectionConsent(), digest(), tabletToken(), tabletState(), createInspectionConsentRequest() (+7 more)

### Community 16 - "usulan-ikon-kios-tv.md"
Cohesion: 0.50
Nodes (3): Kondisi, Usulan, Validasi

### Community 18 - "Safar Gold — Spesifikasi awal perombakan V1"
Cohesion: 0.20
Nodes (10): Aktor dan perangkat, Arsitektur yang disepakati sebagai arah awal, Keputusan terbuka sebelum implementasi yang bergantung padanya, Perilaku dan kriteria penerimaan awal, Referensi video dan arahan pengguna, Safar Gold — Spesifikasi awal perombakan V1, Sistem saat ini dan migrasi, Tahapan dan kriteria handoff (+2 more)

### Community 19 - "Safar Gold: stack research"
Cohesion: 0.40
Nodes (4): Data and operations, Decisions before committing, Recommendation, Safar Gold: stack research

### Community 23 - "test-cs-customer-ui.mjs"
Cohesion: 0.36
Nodes (7): browser(), graphql(), newSession(), openSession(), origin, run(), value()

### Community 26 - "antrean/+page.svelte"
Cohesion: 0.05
Nodes (43): ref_app, discoverySources, goldOwnerships, joinChoice(), maxDetailLength, other, splitChoice(), validChoice() (+35 more)

### Community 27 - "customer-profile.test.ts"
Cohesion: 0.08
Nodes (42): intentLabels, maskNik(), ticketNumber(), Customer, CustomerSearch, eraseCustomerIdentity(), groupVisits(), listCustomers() (+34 more)

### Community 30 - "graphql.queue.test.ts"
Cohesion: 0.09
Nodes (28): ref_node_crypto, vitest, issuedTickets, issueTicket(), local, issueTicket(), adminActiveServices(), local (+20 more)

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
Nodes (9): service_sessions, order_drafts, service_stage_events, session_transfer_events, session_transfer_events_ticket_order, inspection_consent_request_cancellations, temporary_signed_note_cancellations, temporary_signed_notes (+1 more)

### Community 38 - ""user""
Cohesion: 0.18
Nodes (12): "user", session_transfer_cancellations, portrait_video_publication, portrait_videos, portrait_video_upload_cancellations, stock_items, stock_movement_cancellations, stock_movements (+4 more)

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
Cohesion: 0.05
Nodes (41): dependencies, better-auth, dataloader, graphql, graphql-yoga, pg, devDependencies, svelte (+33 more)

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
Cohesion: 0.16
Nodes (20): call(), cancelSession(), changeAbsence(), changeCancellation(), closeSession(), discardAbsence(), discardCancellation(), graphql() (+12 more)

### Community 54 - "authPool"
Cohesion: 0.12
Nodes (11): auth, authPool, isLocal, local, issuedTickets, local, local, headers (+3 more)

### Community 56 - "Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa, Source Nodes

### Community 58 - "session-cancellation.test.ts"
Cohesion: 0.14
Nodes (17): pg, cancelServiceSession(), findServiceSession(), getServiceIntake(), listServiceSessions(), saveServiceIntake(), saveTransactionIntent(), getServiceStage() (+9 more)

### Community 59 - "deployment.md"
Cohesion: 0.07
Nodes (23): Belum ditetapkan atau belum diimplementasikan, Safar Gold — akses yang tersedia saat ini, Batas analisis, Mekanisme dan akses saat ini, Usulan tahap berikutnya, Backup dan latihan restore, Backup dan pemulihan PostgreSQL Safar Gold, Bukti latihan lokal (+15 more)

### Community 61 - "InspectionNotes.svelte"
Cohesion: 0.33
Nodes (5): InspectionNote, latestInspectionNotes(), validPurity(), refresh(), save()

### Community 62 - "test-kiosk-logout.mjs"
Cohesion: 0.33
Nodes (4): base, cookie, headers, newCookie

### Community 63 - "Gold Type Modal Design"
Cohesion: 0.40
Nodes (4): Add and Edit, Delete, Gold Type Modal Design, Shared Language

### Community 64 - "DeskAssignment.svelte"
Cohesion: 0.24
Nodes (11): atMyDesk, busy, loaded, loading, message, place(), refresh(), release() (+3 more)

### Community 66 - "SessionTransfer.svelte"
Cohesion: 0.19
Nodes (13): busy, date, email, error, lane, notice, open, query() (+5 more)

### Community 67 - "Kebijakan data pelanggan (CRM)"
Cohesion: 0.33
Nodes (5): Akses, Data yang dicatat, Hak pelanggan atas datanya (UU 27/2022 tentang Pelindungan Data Pribadi), Izin dihubungi lewat WhatsApp, Kebijakan data pelanggan (CRM)

### Community 68 - "@sveltejs/kit"
Cohesion: 0.19
Nodes (3): @sveltejs/kit, ref_types, load()

### Community 69 - "brief-analisis-proyek.md"
Cohesion: 0.19
Nodes (8): Alur yang dituju, Cakupan analisis, Keputusan yang diperlukan, Kondisi berdasarkan dokumentasi, Prioritas yang diusulkan, Teknologi dan batasan, Tujuan dan pengguna, Persetujuan pemeriksaan perhiasan

### Community 70 - "users.test.ts"
Cohesion: 0.23
Nodes (7): activeDesk(), assignDesk(), placeSessionAtMyDesk(), releaseDesk(), addServiceItem(), listServiceItems(), local

### Community 71 - "migrate-production.mjs"
Cohesion: 0.22
Nodes (7): files, pool, target, CalledByLane, detectNewCalls(), SeenCalls, serviceDay()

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
Cohesion: 0.15
Nodes (4): svelte, key, provideSessionReadonly(), waitingBarWidth()

### Community 79 - "test-cs-desk-ui.mjs"
Cohesion: 0.23
Nodes (12): adminGraphql(), browser(), cancelLeftovers(), issued, issueLm(), lmButton(), login(), origin (+4 more)

### Community 80 - "Rencana implementasi Safar Gold V1"
Cohesion: 0.25
Nodes (8): Hal yang tidak boleh diasumsikan selesai, Rencana implementasi Safar Gold V1, Tahap 1 — fondasi terisolasi, Tahap 2 — antrean dan sesi, Tahap 3 — pemeriksaan dan persetujuan, Tahap 4 — harga, dokumen dan Finance, Tahap 5 — review dan kesiapan operasional, Tahap 6 — transisi dan landing page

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

### Community 87 - "customer-inspection.ts"
Cohesion: 0.70
Nodes (3): CustomerInspection, inspectionComparison(), inspectionValue()

### Community 88 - "photos.test.ts"
Cohesion: 0.29
Nodes (10): getItemPhoto(), listItemPhotos(), photoLimit, resolvePhotoRequest(), saveItemPhoto(), local, actor(), GET() (+2 more)

### Community 89 - "temporary-signed-notes/+server.ts"
Cohesion: 0.32
Nodes (10): getNote(), listNotes(), noteLimit, resolveNote(), saveNote(), local, actor(), GET() (+2 more)

### Community 90 - "usulan-tiga-referensi-antrean.md"
Cohesion: 0.33
Nodes (5): Arah visual, Kios: pilihan layanan, Kios: tiket, TV antrean, Validasi dan urutan

### Community 91 - "graphql.ts"
Cohesion: 0.13
Nodes (30): Dampak yang harus ditangani, adminAccess(), kioskAccess(), queueAccess(), yoga, currentInspectionConsentPublication(), listInspectionConsentDrafts(), publishInspectionConsentDraft() (+22 more)

### Community 92 - "AdminActiveServices.svelte"
Cohesion: 0.17
Nodes (7): ServiceStage, serviceStages, warn, key, refresh(), save(), ./$types

### Community 93 - "ref_node_child_process"
Cohesion: 0.10
Nodes (15): ref_node_child_process, ref_node_os, ref_node_timers, docker(), videoMatches(), result, script, base (+7 more)

### Community 94 - "users/+page.svelte"
Cohesion: 0.17
Nodes (9): graphql(), loadCurrent(), loadHistory(), publish(), createDirty, freeDesks, role, string (+1 more)

### Community 95 - "Spec: Order Lifecycle Hardening"
Cohesion: 0.12
Nodes (16): Boundaries, Cancel, Code Style, Commands, Create, Edit, EOD, Objective (+8 more)

### Community 97 - "waitForLoginHydration"
Cohesion: 0.12
Nodes (14): base, browser(), run(), origin, run(), base, run(), base (+6 more)

### Community 98 - "inspection.ts"
Cohesion: 0.32
Nodes (6): addInspectionNote(), InspectionInput, listInspectionNotes(), listPendingInspections(), pendingInspectionSummary(), local

### Community 99 - "test-cs-cancel-ui.mjs"
Cohesion: 0.43
Nodes (5): browser(), graphql(), origin, run(), value()

### Community 100 - "test-admin-running-ui.mjs"
Cohesion: 0.29
Nodes (9): browser(), graphql(), newService(), origin, ref(), run(), sessions, signIn() (+1 more)

### Community 102 - "test-tv-ui.mjs"
Cohesion: 0.43
Nodes (6): base, checkAudioLayout(), evaluate(), prices, run(), tickets

### Community 103 - "watchCustomerSession"
Cohesion: 0.60
Nodes (3): watchCustomerSession(), refresh(), visibilityChanged()

### Community 104 - "test-cs-stage-ui.mjs"
Cohesion: 0.50
Nodes (3): base, browser(), run()

### Community 105 - "test-kiosk-password-visibility.mjs"
Cohesion: 0.50
Nodes (3): base, check(), run()

### Community 107 - "customer-payout/+server.ts"
Cohesion: 0.60
Nodes (4): actor(), GET(), headers, POST()

### Community 108 - "create-first-admin.mjs"
Cohesion: 0.40
Nodes (4): ref_node_process, [name, email], pool, target

### Community 111 - "test-login-ui.mjs"
Cohesion: 0.67
Nodes (3): base, check(), run()

### Community 114 - "auth.ts"
Cohesion: 0.15
Nodes (10): better-auth, url, pool, event, getSession, load(), actions, adminAuth() (+2 more)

## Knowledge Gaps
- **377 isolated node(s):** `public.app_settings`, `public.customers`, `public.eod_reports`, `public.user_profiles`, `queue_counters` (+372 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 512 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **36 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Safar Gold — sistem baru` connect `deployment.md` to `portrait-video.test.ts`, `graphql.queue.test.ts`?**
  _High betweenness centrality (0.103) - this node is a cross-community bridge._
- **Why does `myQueueDesk()` connect `graphql.queue.test.ts` to `graphql.ts`, `deployment.md`, `session-cancellation.test.ts`?**
  _High betweenness centrality (0.082) - this node is a cross-community bridge._
- **Why does `admin()` connect `portrait-video.test.ts` to `Pekerjaan Selesai`, `deployment.md`, `Spec: Order Lifecycle Hardening`?**
  _High betweenness centrality (0.071) - this node is a cross-community bridge._
- **What connects `public.app_settings`, `public.customers`, `public.eod_reports` to the rest of the system?**
  _377 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pekerjaan Selesai` be split into smaller, more focused modules?**
  _Cohesion score 0.06060606060606061 - nodes in this community are weakly interconnected._
- **Should `DESIGN.md — Safar Gold "Atelier"` be split into smaller, more focused modules?**
  _Cohesion score 0.08695652173913043 - nodes in this community are weakly interconnected._
- **Should `queue_tickets` be split into smaller, more focused modules?**
  _Cohesion score 0.11764705882352941 - nodes in this community are weakly interconnected._