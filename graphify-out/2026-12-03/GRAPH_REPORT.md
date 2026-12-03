# Graph Report - safar-gold  (2026-12-03)

## Corpus Check
- 188 files · ~101,519 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 4, .example 1)

## Summary
- 835 nodes · 1476 edges · 91 communities (55 shown, 36 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 18 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `7db79d95`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Pekerjaan Selesai
- openpyxl
- ref_fs
- os
- inspection-consent-requests.test.ts
- ref_node_url
- ref_path
- ref_server_only
- sys
- DESIGN.md — Safar Gold "Atelier"
- urllib_request
- Product
- queue_tickets
- sv
- pelanggan/+page.svelte
- photos.test.ts
- app.d.ts
- Safar Gold — Spesifikasi awal perombakan V1
- Safar Gold: stack research
- json
- test-production-compose.mjs
- antrean/+page.svelte
- number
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
- portrait_video_publication
- Q: Scraping tool apa untuk fallback XAU XAG dan XPD?
- Spec: Dashboard Performa CS
- Migrasi v17 — Proteksi Data Operasional dan Pelanggan
- Analytics Chart Visual System
- Q: Task todo.md mana yang penting dikerjakan lebih dahulu tanpa overengineering?
- Stock Correction
- authPool
- portrait-video.test.ts
- graphql
- Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa
- auth.ts
- deployment.md
- +layout.svelte
- DeskAssignment.svelte
- SessionTransfer.svelte
- Gold Type Modal Design
- users.test.ts
- InspectionNotes.svelte
- admin
- auth
- Deployment Safar Gold
- Pengalihan sesi pelayanan
- create-first-admin.mjs
- svelte
- argvinput
- deploy-production.sh
- Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?
- reference-prices.test.ts
- Q: Apalagi untuk selanjutnya?
- Backup dan pemulihan PostgreSQL Safar Gold
- src_app_globals
- Required Behavior
- #lib/assets/safar-logo.webp
- admin/+layout.svelte
- application
- harga/+page.svelte
- customer-inspection.ts
- watchCustomerSession
- tv/+page.svelte
- users/+page.svelte
- graphql.ts

## God Nodes (most connected - your core abstractions)
1. `yoga` - 72 edges
2. `"user"` - 30 edges
3. `authPool` - 27 edges
4. `pg` - 26 edges
5. `@sveltejs/kit` - 24 edges
6. `vitest` - 23 edges
7. `auth` - 23 edges
8. `graphql()` - 16 edges
9. `service_sessions` - 12 edges
10. `Spec: Order Lifecycle Hardening` - 12 edges

## Surprising Connections (you probably didn't know these)
- `Safar Gold — sistem baru` --references--> `admin()`  [INFERRED]
  SAFAR-STATUS.md → src/routes/api/portrait-videos/+server.ts
- `Testing Strategy` --references--> `admin()`  [INFERRED]
  specs/order-lifecycle-hardening.md → src/routes/api/portrait-videos/+server.ts
- `Hardening Autentikasi dan Otorisasi API` --references--> `admin()`  [INFERRED]
  tasks/todo.md → src/routes/api/portrait-videos/+server.ts
- `Dampak yang harus ditangani` --references--> `openDraftOrder()`  [INFERRED]
  specs/session-transfer.md → src/lib/server/order-drafts.ts
- `Dampak yang harus ditangani` --references--> `openServiceSession()`  [INFERRED]
  specs/session-transfer.md → src/lib/server/service-session.ts

## Import Cycles
- None detected.

## Communities (91 total, 36 thin omitted)

### Community 0 - "Pekerjaan Selesai"
Cohesion: 0.08
Nodes (25): Backlog Audit Pre-Deployment, Browser, Accessibility, dan Performance, CI/CD dan Release Safety, Dashboard Analitik, Dashboard Performa CS, Definition of Done Backlog, Error Handling dan Observability, Fondasi dan Lifecycle Data (+17 more)

### Community 4 - "inspection-consent-requests.test.ts"
Cohesion: 0.23
Nodes (14): createCustomerPairing(), customerView(), decideInspectionConsent(), digest(), disconnectCustomerDevice(), pairCustomerDevice(), createInspectionConsentRequest(), inspectionConsentContext() (+6 more)

### Community 9 - "DESIGN.md — Safar Gold "Atelier""
Cohesion: 0.18
Nodes (10): Buttons, Component vocabulary, DESIGN.md — Safar Gold "Atelier", Design tokens, Fonts, Layout / shell, Radius scale, Shadows (+2 more)

### Community 11 - "Product"
Cohesion: 0.22
Nodes (8): Brand Commitments, Capabilities and Constraints, Evidence on Hand, Operating Context, Platform, Product, Product Purpose, Users

### Community 13 - "queue_tickets"
Cohesion: 0.15
Nodes (8): queue_counters, queue_tickets, queue_call_events, queue_recall_events, queue_recall_events_ticket_time, queue_absence_events, queue_cancellation_events, queue_audio_events

### Community 14 - "sv"
Cohesion: 0.33
Nodes (5): Adding features, Building, Creating a project, Developing, sv

### Community 15 - "pelanggan/+page.svelte"
Cohesion: 0.33
Nodes (3): ServiceStage, serviceStages, ./$types

### Community 16 - "photos.test.ts"
Cohesion: 0.29
Nodes (10): getItemPhoto(), listItemPhotos(), photoLimit, resolvePhotoRequest(), saveItemPhoto(), local, actor(), GET() (+2 more)

### Community 18 - "Safar Gold — Spesifikasi awal perombakan V1"
Cohesion: 0.05
Nodes (40): Alur layanan yang perlu dibangun, Keputusan sebelum pengembangan, Perangkat yang dicatat, Persiapan grand opening, Peta fitur inti, Persetujuan pemeriksaan perhiasan, Kebutuhan yang disepakati, Kriteria verifikasi (+32 more)

### Community 19 - "Safar Gold: stack research"
Cohesion: 0.40
Nodes (4): Data and operations, Decisions before committing, Recommendation, Safar Gold: stack research

### Community 23 - "test-production-compose.mjs"
Cohesion: 0.10
Nodes (15): ref_node_child_process, ref_node_os, ref_node_timers, docker(), videoMatches(), base, browser(), run() (+7 more)

### Community 26 - "antrean/+page.svelte"
Cohesion: 0.06
Nodes (25): { data }, identityDirty, inspectionsError, inspectionsLoading, intakeBusy, intakeError, intakeMessage, intent (+17 more)

### Community 27 - "number"
Cohesion: 0.22
Nodes (9): call(), changeAbsence(), changeCancellation(), discardAbsence(), discardCancellation(), number(), recall(), refresh() (+1 more)

### Community 30 - "Spec: Order Lifecycle Hardening"
Cohesion: 0.18
Nodes (10): Boundaries, Code Style, Commands, Objective, Open Questions Requiring Approval, Out of Scope, Project Structure, Spec: Order Lifecycle Hardening (+2 more)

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
Cohesion: 0.27
Nodes (9): "user", session_transfer_cancellations, portrait_video_upload_cancellations, stock_items, stock_movement_cancellations, stock_movements, stock_movements_item_history, stock_correction_cancellations (+1 more)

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
Nodes (40): dependencies, better-auth, dataloader, graphql, graphql-yoga, pg, devDependencies, svelte (+32 more)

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

### Community 53 - "authPool"
Cohesion: 0.10
Nodes (16): ref_node_crypto, vitest, files, pool, target, authPool, isLocal, local (+8 more)

### Community 54 - "portrait-video.test.ts"
Cohesion: 0.23
Nodes (17): ref_node_fs, ref_node_path, ref_node_stream, currentVideo(), directory(), listVideos(), publishVideo(), resolveVideoUpload() (+9 more)

### Community 55 - "graphql"
Cohesion: 0.24
Nodes (10): graphql(), issue(), loadPage(), loadPendingInspections(), loadSessions(), openSession(), saveIntake(), saveIntent() (+2 more)

### Community 56 - "Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa, Source Nodes

### Community 58 - "auth.ts"
Cohesion: 0.12
Nodes (11): @sveltejs/kit, ref_types, event, getSession, load(), load(), headers, headers (+3 more)

### Community 59 - "deployment.md"
Cohesion: 0.25
Nodes (3): Uji perangkat toko Safar Gold, Safar Gold, Safar Gold — sistem baru

### Community 61 - "DeskAssignment.svelte"
Cohesion: 0.19
Nodes (14): assign(), busy, createPairing(), key, label, loaded, loading, message (+6 more)

### Community 62 - "SessionTransfer.svelte"
Cohesion: 0.17
Nodes (12): busy, date, email, error, lane, notice, query(), resolvePending() (+4 more)

### Community 63 - "Gold Type Modal Design"
Cohesion: 0.40
Nodes (4): Add and Edit, Delete, Gold Type Modal Design, Shared Language

### Community 64 - "users.test.ts"
Cohesion: 0.14
Nodes (18): getNote(), listNotes(), noteLimit, resolveNote(), saveNote(), actions, adminAuth(), load() (+10 more)

### Community 65 - "InspectionNotes.svelte"
Cohesion: 0.43
Nodes (4): InspectionNote, latestInspectionNotes(), refresh(), save()

### Community 66 - "admin"
Cohesion: 0.25
Nodes (8): Testing Strategy, admin(), Dependency Security, Hardening Autentikasi dan Otorisasi API, Migrasi v17 dan Row Level Security, P0 — Wajib Sebelum Deployment, Sinkronisasi Akses Admin dan CS, Tests dan Quality Gate Repository

### Community 67 - "auth"
Cohesion: 0.33
Nodes (4): ref_app, better-auth, url, auth

### Community 68 - "Deployment Safar Gold"
Cohesion: 0.33
Nodes (6): Deployment Safar Gold, GitHub, Kebutuhan VPS, Membuat admin pertama, Migrasi dan deploy, Rollback

### Community 69 - "Pengalihan sesi pelayanan"
Cohesion: 0.25
Nodes (6): Belum ditetapkan atau belum diimplementasikan, Safar Gold — akses yang tersedia saat ini, Batas implementasi, Hasil pengujian lokal, Kriteria pengujian, Pengalihan sesi pelayanan

### Community 70 - "create-first-admin.mjs"
Cohesion: 0.40
Nodes (4): ref_node_process, [name, email], pool, target

### Community 74 - "Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?, Source Nodes

### Community 76 - "Q: Apalagi untuk selanjutnya?"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Apalagi untuk selanjutnya?, Source Nodes

### Community 77 - "Backup dan pemulihan PostgreSQL Safar Gold"
Cohesion: 0.40
Nodes (5): Backup dan latihan restore, Backup dan pemulihan PostgreSQL Safar Gold, Bukti latihan lokal, Sebelum digunakan, Video dan database

### Community 79 - "Required Behavior"
Cohesion: 0.40
Nodes (5): Cancel, Create, Edit, EOD, Required Behavior

### Community 84 - "harga/+page.svelte"
Cohesion: 0.67
Nodes (4): graphql(), loadCurrent(), loadHistory(), publish()

### Community 85 - "customer-inspection.ts"
Cohesion: 0.70
Nodes (3): CustomerInspection, inspectionComparison(), inspectionValue()

### Community 86 - "watchCustomerSession"
Cohesion: 0.60
Nodes (3): watchCustomerSession(), refresh(), visibilityChanged()

### Community 91 - "graphql.ts"
Cohesion: 0.06
Nodes (65): pg, Dampak yang harus ditangani, validPurity(), adminAccess(), kioskAccess(), local, queueAccess(), yoga (+57 more)

## Knowledge Gaps
- **281 isolated node(s):** `public.app_settings`, `public.customers`, `public.eod_reports`, `public.user_profiles`, `queue_counters` (+276 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 390 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **36 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `admin()` connect `admin` to `deployment.md`, `portrait-video.test.ts`?**
  _High betweenness centrality (0.132) - this node is a cross-community bridge._
- **Why does `svelte` connect `svelte` to `InspectionNotes.svelte`, `package.json`, `antrean/+page.svelte`, `DeskAssignment.svelte`, `SessionTransfer.svelte`?**
  _High betweenness centrality (0.079) - this node is a cross-community bridge._
- **Why does `Safar Gold — sistem baru` connect `deployment.md` to `admin`?**
  _High betweenness centrality (0.063) - this node is a cross-community bridge._
- **What connects `public.app_settings`, `public.customers`, `public.eod_reports` to the rest of the system?**
  _281 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pekerjaan Selesai` be split into smaller, more focused modules?**
  _Cohesion score 0.07692307692307693 - nodes in this community are weakly interconnected._
- **Should `Safar Gold — Spesifikasi awal perombakan V1` be split into smaller, more focused modules?**
  _Cohesion score 0.04541062801932367 - nodes in this community are weakly interconnected._
- **Should `test-production-compose.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.10276679841897234 - nodes in this community are weakly interconnected._