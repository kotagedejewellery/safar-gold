# Graph Report - safar-gold  (2026-11-30)

## Corpus Check
- 98 files · ~51,208 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 4, .example 1)

## Summary
- 465 nodes · 653 edges · 54 communities (29 shown, 25 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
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
- ref_node_path
- ref_node_url
- ref_path
- ref_server_only
- sys
- DESIGN.md — Safar Gold "Atelier"
- urllib_request
- Product
- "user"
- sv
- $app/navigation
- auth.ts
- app.d.ts
- Safar Gold — Spesifikasi awal perombakan V1
- Safar Gold: stack research
- json
- svelte
- [id]/+page.svelte
- users/+page.svelte
- item-photos/+server.ts
- customer-pairing.ts
- Spec: Order Lifecycle Hardening
- Stock Modal Design
- plan.md
- Q: Analisa CodeGraph dan Graphify untuk project ini dan propose kesimpulannya
- Q: Apakah lifecycle order create edit cancel konsisten?
- package.json
- supabase-migration.sql
- Q: Scraping tool apa untuk fallback XAU XAG dan XPD?
- Spec: Dashboard Performa CS
- Migrasi v17 — Proteksi Data Operasional dan Pelanggan
- Analytics Chart Visual System
- Q: Task todo.md mana yang penting dikerjakan lebih dahulu tanpa overengineering?
- Stock Correction
- Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa
- +layout.svelte
- Gold Type Modal Design
- Deployment Safar Gold
- argvinput
- Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?
- Q: Apalagi untuk selanjutnya?
- src_app_globals
- application
- graphql.ts

## God Nodes (most connected - your core abstractions)
1. `yoga` - 27 edges
2. `@sveltejs/kit` - 13 edges
3. `Spec: Order Lifecycle Hardening` - 12 edges
4. `Pekerjaan Selesai` - 12 edges
5. `"user"` - 11 edges
6. `Safar Gold — Spesifikasi awal perombakan V1` - 11 edges
7. `vitest` - 10 edges
8. `pg` - 10 edges
9. `Spec: Dashboard Performa CS` - 10 edges
10. `auth` - 9 edges

## Surprising Connections (you probably didn't know these)
- `queue_call_events` --references--> `queue_tickets`  [EXTRACTED]
  migrations/003_queue_calls.sql → migrations/001_queue.sql
- `yoga` --calls--> `createCustomerPairing()`  [EXTRACTED]
  src/lib/server/graphql.ts → src/lib/server/customer-pairing.ts
- `GET()` --calls--> `customerView()`  [EXTRACTED]
  src/routes/pelanggan/state/+server.ts → src/lib/server/customer-pairing.ts
- `service_sessions` --references--> `queue_tickets`  [EXTRACTED]
  migrations/004_service_sessions.sql → migrations/001_queue.sql
- `queue_recall_events` --references--> `queue_tickets`  [EXTRACTED]
  migrations/011_queue_recalls.sql → migrations/001_queue.sql

## Import Cycles
- None detected.

## Communities (54 total, 25 thin omitted)

### Community 0 - "Pekerjaan Selesai"
Cohesion: 0.06
Nodes (31): Backlog Audit Pre-Deployment, Browser, Accessibility, dan Performance, CI/CD dan Release Safety, Dashboard Analitik, Dashboard Performa CS, Definition of Done Backlog, Dependency Security, Error Handling dan Observability (+23 more)

### Community 9 - "DESIGN.md — Safar Gold "Atelier""
Cohesion: 0.18
Nodes (10): Buttons, Component vocabulary, DESIGN.md — Safar Gold "Atelier", Design tokens, Fonts, Layout / shell, Radius scale, Shadows (+2 more)

### Community 11 - "Product"
Cohesion: 0.22
Nodes (8): Brand Commitments, Capabilities and Constraints, Evidence on Hand, Operating Context, Platform, Product, Product Purpose, Users

### Community 13 - ""user""
Cohesion: 0.08
Nodes (26): queue_counters, queue_tickets, "account", account_userId_idx, "session", session_userId_idx, "user", "verification" (+18 more)

### Community 14 - "sv"
Cohesion: 0.33
Nodes (5): Adding features, Building, Creating a project, Developing, sv

### Community 16 - "auth.ts"
Cohesion: 0.09
Nodes (21): ref_app, better-auth, ref_node_fs, @sveltejs/adapter-node, @sveltejs/kit, ref_types, vite, url (+13 more)

### Community 18 - "Safar Gold — Spesifikasi awal perombakan V1"
Cohesion: 0.07
Nodes (27): Alur layanan yang perlu dibangun, Keputusan sebelum pengembangan, Perangkat yang dicatat, Persiapan grand opening, Peta fitur inti, Hal yang tidak boleh diasumsikan selesai, Rencana implementasi Safar Gold V1, Tahap 1 — fondasi terisolasi (+19 more)

### Community 19 - "Safar Gold: stack research"
Cohesion: 0.40
Nodes (4): Data and operations, Decisions before committing, Recommendation, Safar Gold: stack research

### Community 23 - "svelte"
Cohesion: 0.17
Nodes (3): InspectionNote, latestInspectionNotes(), ./$types

### Community 28 - "item-photos/+server.ts"
Cohesion: 0.38
Nodes (9): getItemPhoto(), listItemPhotos(), photoLimit, resolvePhotoRequest(), saveItemPhoto(), actor(), GET(), headers (+1 more)

### Community 29 - "customer-pairing.ts"
Cohesion: 0.36
Nodes (8): createCustomerPairing(), customerView(), digest(), disconnectCustomerDevice(), pairCustomerDevice(), actions, load(), GET()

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

### Community 42 - "package.json"
Cohesion: 0.05
Nodes (39): dependencies, better-auth, dataloader, graphql, graphql-yoga, pg, devDependencies, svelte (+31 more)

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

### Community 69 - "Deployment Safar Gold"
Cohesion: 0.20
Nodes (7): Deployment Safar Gold, GitHub, Kebutuhan VPS, Migrasi dan deploy, Rollback, Safar Gold, Safar Gold — sistem baru

### Community 74 - "Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?, Source Nodes

### Community 76 - "Q: Apalagi untuk selanjutnya?"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Apalagi untuk selanjutnya?, Source Nodes

### Community 91 - "graphql.ts"
Cohesion: 0.12
Nodes (28): ref_node_crypto, pg, vitest, validPurity(), kioskAccess(), queueAccess(), yoga, addInspectionNote() (+20 more)

## Knowledge Gaps
- **188 isolated node(s):** `public.app_settings`, `public.customers`, `public.eod_reports`, `public.user_profiles`, `queue_counters` (+183 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 261 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **25 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `graphql.ts` to `auth.ts`, `package.json`, `svelte`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **Why does `pg` connect `graphql.ts` to `auth.ts`, `package.json`, `item-photos/+server.ts`, `customer-pairing.ts`?**
  _High betweenness centrality (0.014) - this node is a cross-community bridge._
- **What connects `public.app_settings`, `public.customers`, `public.eod_reports` to the rest of the system?**
  _188 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pekerjaan Selesai` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Should `"user"` be split into smaller, more focused modules?**
  _Cohesion score 0.07557354925775979 - nodes in this community are weakly interconnected._
- **Should `auth.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09024390243902439 - nodes in this community are weakly interconnected._
- **Should `Safar Gold — Spesifikasi awal perombakan V1` be split into smaller, more focused modules?**
  _Cohesion score 0.06666666666666667 - nodes in this community are weakly interconnected._