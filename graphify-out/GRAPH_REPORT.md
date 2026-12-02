# Graph Report - safar-gold  (2026-12-02)

## Corpus Check
- 178 files · ~96,430 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 4, .example 1)

## Summary
- 718 nodes · 1283 edges · 67 communities (38 shown, 29 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 8 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `fafb30a1`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Pekerjaan Selesai
- openpyxl
- ref_fs
- os
- users.test.ts
- ref_node_url
- ref_path
- ref_server_only
- sys
- DESIGN.md — Safar Gold "Atelier"
- urllib_request
- Product
- queue_tickets
- sv
- customer-inspection.ts
- photos.test.ts
- app.d.ts
- Safar Gold — Spesifikasi awal perombakan V1
- Safar Gold: stack research
- json
- svelte
- [id]/+page.svelte
- users/+page.svelte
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
- backup-restore-drill.mjs
- auth.ts
- temporary-signed-notes/+server.ts
- Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa
- +layout.svelte
- Gold Type Modal Design
- deployment.md
- argvinput
- Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?
- Q: Apalagi untuk selanjutnya?
- src_app_globals
- application
- graphql.ts

## God Nodes (most connected - your core abstractions)
1. `yoga` - 72 edges
2. `"user"` - 30 edges
3. `authPool` - 26 edges
4. `@sveltejs/kit` - 24 edges
5. `pg` - 24 edges
6. `auth` - 23 edges
7. `vitest` - 22 edges
8. `service_sessions` - 12 edges
9. `Spec: Order Lifecycle Hardening` - 12 edges
10. `Pekerjaan Selesai` - 12 edges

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

## Communities (67 total, 29 thin omitted)

### Community 0 - "Pekerjaan Selesai"
Cohesion: 0.06
Nodes (31): Backlog Audit Pre-Deployment, Browser, Accessibility, dan Performance, CI/CD dan Release Safety, Dashboard Analitik, Dashboard Performa CS, Definition of Done Backlog, Dependency Security, Error Handling dan Observability (+23 more)

### Community 4 - "users.test.ts"
Cohesion: 0.12
Nodes (24): createCustomerPairing(), customerView(), decideInspectionConsent(), digest(), disconnectCustomerDevice(), pairCustomerDevice(), createInspectionConsentRequest(), inspectionConsentContext() (+16 more)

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

### Community 15 - "customer-inspection.ts"
Cohesion: 0.24
Nodes (7): CustomerInspection, inspectionComparison(), inspectionValue(), watchCustomerSession(), refresh(), visibilityChanged(), ./$types

### Community 16 - "photos.test.ts"
Cohesion: 0.29
Nodes (10): getItemPhoto(), listItemPhotos(), photoLimit, resolvePhotoRequest(), saveItemPhoto(), local, actor(), GET() (+2 more)

### Community 18 - "Safar Gold — Spesifikasi awal perombakan V1"
Cohesion: 0.05
Nodes (40): Alur layanan yang perlu dibangun, Keputusan sebelum pengembangan, Perangkat yang dicatat, Persiapan grand opening, Peta fitur inti, Persetujuan pemeriksaan perhiasan, Kebutuhan yang disepakati, Kriteria verifikasi (+32 more)

### Community 19 - "Safar Gold: stack research"
Cohesion: 0.40
Nodes (4): Data and operations, Decisions before committing, Recommendation, Safar Gold: stack research

### Community 23 - "svelte"
Cohesion: 0.06
Nodes (13): InspectionNote, latestInspectionNotes(), validPurity(), ServiceStage, serviceStages, src_lib_video_tokens, graphql(), loadCurrent() (+5 more)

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
Nodes (41): dependencies, better-auth, dataloader, graphql, graphql-yoga, pg, devDependencies, svelte (+33 more)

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

### Community 53 - "backup-restore-drill.mjs"
Cohesion: 0.50
Nodes (4): ref_node_child_process, ref_node_timers, docker(), videoMatches()

### Community 54 - "auth.ts"
Cohesion: 0.06
Nodes (44): ref_app, better-auth, ref_node_fs, ref_node_path, ref_node_stream, @sveltejs/kit, ref_types, vitest (+36 more)

### Community 55 - "temporary-signed-notes/+server.ts"
Cohesion: 0.32
Nodes (10): getNote(), listNotes(), noteLimit, resolveNote(), saveNote(), local, actor(), GET() (+2 more)

### Community 56 - "Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa, Source Nodes

### Community 63 - "Gold Type Modal Design"
Cohesion: 0.40
Nodes (4): Add and Edit, Delete, Gold Type Modal Design, Shared Language

### Community 69 - "deployment.md"
Cohesion: 0.08
Nodes (19): Belum ditetapkan atau belum diimplementasikan, Safar Gold — akses yang tersedia saat ini, Backup dan latihan restore, Backup dan pemulihan PostgreSQL Safar Gold, Bukti latihan lokal, Sebelum digunakan, Video dan database, Deployment Safar Gold (+11 more)

### Community 74 - "Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?, Source Nodes

### Community 76 - "Q: Apalagi untuk selanjutnya?"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Apalagi untuk selanjutnya?, Source Nodes

### Community 91 - "graphql.ts"
Cohesion: 0.06
Nodes (64): ref_node_crypto, pg, Dampak yang harus ditangani, adminAccess(), kioskAccess(), local, queueAccess(), yoga (+56 more)

## Knowledge Gaps
- **224 isolated node(s):** `public.app_settings`, `public.customers`, `public.eod_reports`, `public.user_profiles`, `queue_counters` (+219 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 323 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **29 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `admin()` connect `auth.ts` to `Pekerjaan Selesai`, `deployment.md`, `Spec: Order Lifecycle Hardening`?**
  _High betweenness centrality (0.120) - this node is a cross-community bridge._
- **Why does `Dampak yang harus ditangani` connect `graphql.ts` to `deployment.md`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **Why does `Pengalihan sesi pelayanan` connect `deployment.md` to `graphql.ts`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **What connects `public.app_settings`, `public.customers`, `public.eod_reports` to the rest of the system?**
  _224 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pekerjaan Selesai` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Should `users.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11742424242424243 - nodes in this community are weakly interconnected._
- **Should `Safar Gold — Spesifikasi awal perombakan V1` be split into smaller, more focused modules?**
  _Cohesion score 0.04541062801932367 - nodes in this community are weakly interconnected._