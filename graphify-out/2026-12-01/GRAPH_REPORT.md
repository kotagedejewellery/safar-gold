# Graph Report - safar-gold  (2026-12-01)

## Corpus Check
- 146 files · ~73,830 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 4, .example 1)

## Summary
- 602 nodes · 1002 edges · 62 communities (35 shown, 27 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 7 edges (avg confidence: 0.92)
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
- customer-inspection.ts
- auth.ts
- app.d.ts
- Safar Gold — Spesifikasi awal perombakan V1
- Safar Gold: stack research
- json
- svelte
- [id]/+page.svelte
- users/+page.svelte
- item-photos/+server.ts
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
- inspection_notes
- supabase-migration.sql
- reference_price_publications
- Q: Scraping tool apa untuk fallback XAU XAG dan XPD?
- Spec: Dashboard Performa CS
- Migrasi v17 — Proteksi Data Operasional dan Pelanggan
- Analytics Chart Visual System
- Q: Task todo.md mana yang penting dikerjakan lebih dahulu tanpa overengineering?
- Stock Correction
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
1. `yoga` - 50 edges
2. `@sveltejs/kit` - 20 edges
3. `pg` - 20 edges
4. `"user"` - 19 edges
5. `authPool` - 19 edges
6. `vitest` - 18 edges
7. `auth` - 16 edges
8. `Spec: Order Lifecycle Hardening` - 12 edges
9. `Pekerjaan Selesai` - 12 edges
10. `Safar Gold — Spesifikasi awal perombakan V1` - 11 edges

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

## Communities (62 total, 27 thin omitted)

### Community 0 - "Pekerjaan Selesai"
Cohesion: 0.06
Nodes (31): Backlog Audit Pre-Deployment, Browser, Accessibility, dan Performance, CI/CD dan Release Safety, Dashboard Analitik, Dashboard Performa CS, Definition of Done Backlog, Dependency Security, Error Handling dan Observability (+23 more)

### Community 4 - "portrait-video.test.ts"
Cohesion: 0.24
Nodes (17): ref_node_fs, ref_node_path, ref_node_stream, currentVideo(), directory(), listVideos(), publishVideo(), resolveVideoUpload() (+9 more)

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
Cohesion: 0.18
Nodes (9): CustomerInspection, inspectionComparison(), inspectionValue(), watchCustomerSession(), refresh(), visibilityChanged(), ServiceStage, serviceStages (+1 more)

### Community 16 - "auth.ts"
Cohesion: 0.07
Nodes (32): ref_app, better-auth, ref_node_crypto, @sveltejs/kit, ref_types, vitest, url, auth (+24 more)

### Community 18 - "Safar Gold — Spesifikasi awal perombakan V1"
Cohesion: 0.06
Nodes (31): Alur layanan yang perlu dibangun, Keputusan sebelum pengembangan, Perangkat yang dicatat, Persiapan grand opening, Peta fitur inti, Kebutuhan yang disepakati, Kriteria verifikasi, Layar video TV portrait (+23 more)

### Community 19 - "Safar Gold: stack research"
Cohesion: 0.40
Nodes (4): Data and operations, Decisions before committing, Recommendation, Safar Gold: stack research

### Community 23 - "svelte"
Cohesion: 0.08
Nodes (10): InspectionNote, latestInspectionNotes(), src_lib_video_tokens, graphql(), loadCurrent(), loadHistory(), publish(), ./$types (+2 more)

### Community 28 - "item-photos/+server.ts"
Cohesion: 0.38
Nodes (9): getItemPhoto(), listItemPhotos(), photoLimit, resolvePhotoRequest(), saveItemPhoto(), actor(), GET(), headers (+1 more)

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
Cohesion: 0.25
Nodes (5): service_sessions, order_drafts, service_stage_events, session_transfer_events, session_transfer_events_ticket_order

### Community 38 - ""user""
Cohesion: 0.32
Nodes (5): "user", session_transfer_cancellations, portrait_video_publication, portrait_videos, portrait_video_upload_cancellations

### Community 39 - "service_items"
Cohesion: 0.32
Nodes (5): service_items, service_items_ticket_order, item_photos, item_photos_item_order, photo_request_cancellations

### Community 40 - "002_auth.sql"
Cohesion: 0.43
Nodes (6): "account", account_userId_idx, "session", session_userId_idx, "verification", verification_identifier_idx

### Community 41 - "service_desk_assignments"
Cohesion: 0.47
Nodes (4): service_desk_active_label, service_desk_active_ticket, service_desk_assignments, customer_pairings

### Community 42 - "package.json"
Cohesion: 0.05
Nodes (41): dependencies, better-auth, dataloader, graphql, graphql-yoga, pg, devDependencies, svelte (+33 more)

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

### Community 56 - "Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa, Source Nodes

### Community 63 - "Gold Type Modal Design"
Cohesion: 0.40
Nodes (4): Add and Edit, Delete, Gold Type Modal Design, Shared Language

### Community 69 - "deployment.md"
Cohesion: 0.08
Nodes (18): Belum ditetapkan atau belum diimplementasikan, Safar Gold — akses yang tersedia saat ini, Backup dan latihan restore, Backup dan pemulihan PostgreSQL Safar Gold, Bukti latihan lokal, Sebelum digunakan, Deployment Safar Gold, GitHub (+10 more)

### Community 74 - "Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?, Source Nodes

### Community 76 - "Q: Apalagi untuk selanjutnya?"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Apalagi untuk selanjutnya?, Source Nodes

### Community 91 - "graphql.ts"
Cohesion: 0.08
Nodes (46): pg, Dampak yang harus ditangani, validPurity(), createCustomerPairing(), adminAccess(), kioskAccess(), queueAccess(), yoga (+38 more)

## Knowledge Gaps
- **199 isolated node(s):** `public.app_settings`, `public.customers`, `public.eod_reports`, `public.user_profiles`, `queue_counters` (+194 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 285 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **27 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `admin()` connect `portrait-video.test.ts` to `Pekerjaan Selesai`, `deployment.md`, `Spec: Order Lifecycle Hardening`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **Why does `Hardening Autentikasi dan Otorisasi API` connect `Pekerjaan Selesai` to `portrait-video.test.ts`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._
- **What connects `public.app_settings`, `public.customers`, `public.eod_reports` to the rest of the system?**
  _199 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pekerjaan Selesai` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Should `auth.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0684811237928007 - nodes in this community are weakly interconnected._
- **Should `Safar Gold — Spesifikasi awal perombakan V1` be split into smaller, more focused modules?**
  _Cohesion score 0.05714285714285714 - nodes in this community are weakly interconnected._
- **Should `svelte` be split into smaller, more focused modules?**
  _Cohesion score 0.07692307692307693 - nodes in this community are weakly interconnected._