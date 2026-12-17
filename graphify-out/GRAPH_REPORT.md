# Graph Report - safar-gold  (2026-12-17)

## Corpus Check
- 425 files · ~553,907 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 6, .css 3, .woff2 2)

## Summary
- 2542 nodes · 5380 edges · 182 communities (142 shown, 40 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 188 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `fd012319`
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
- ringkasan-harian/+page.svelte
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
- session-readonly.ts
- test-sale-agreement-ui.mjs
- lib/price-display.ts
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
- test-review-recap-ui.mjs
- Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa
- customer-profile.ts
- waitForLoginHydration
- documents.ts
- temporary-signed-notes/+server.ts
- tv/video/+page.svelte
- Gold Type Modal Design
- routes/+page.svelte
- svelte
- camera-pilot.ts
- Kebijakan data pelanggan (CRM)
- graphql
- brief-analisis-proyek.md
- harga/+page.svelte
- graphql.ts
- argvinput
- deploy-production.sh
- Q: Apakah dashboard CS dan admin sudah saling sinkron untuk seluruh fitur?
- 046_desk_tablets.sql
- Q: Apalagi untuk selanjutnya?
- test-queue-list-ui.mjs
- src_app_globals
- test-cs-desk-ui.mjs
- Rencana implementasi Safar Gold V1
- Spec: Order Lifecycle Hardening
- Fondasi transaksi dan dokumen Safar Gold V1
- application
- test-inspection-transparency-ui.mjs
- []
- Pengalihan sesi pelayanan
- ref_types
- test-landing-ui.mjs
- #lib/admin-workspace.css
- usulan-tiga-referensi-antrean.md
- test-transaction-detail-ui.mjs
- Pemasangan server kamera alat
- test-finance-payment-ui.mjs
- test-account-ui.mjs
- 044_customer_data_requests.sql
- users.test.ts
- lib/service-stage.ts
- InspectionNotes.svelte
- test-admin-running-ui.mjs
- payments.test.ts
- test-tv-ui.mjs
- Deployment Safar Gold
- antrean/+page.svelte
- test-users-ui.mjs
- reference-price-formula.ts
- test-session-transfer-ui.mjs
- inspection-devices.test.ts
- review-format.ts
- auth.ts
- ref_node_child_process
- test-queue-recall-ui.mjs
- processing-client.ts
- test-service-review-ui.mjs
- routes/pelanggan/+page.svelte
- pg
- deployment.md
- admin/pelanggan/+page.svelte
- payment_requests
- tv/+page.svelte
- DESIGN.md — Safar Gold "Atelier"
- processing-handovers.ts
- test-stock-ui.mjs
- test-customer-tablet-layout-ui.mjs
- market_price_snapshots
- reference-prices.ts
- test-customer-confirmation-ui.mjs
- customer-inspection.ts
- customer-session-refresh.ts
- Uji coba kamera alat uji
- ref_node_crypto
- pembayaran/+page.svelte
- CSDesk.svelte
- SessionTransfer.svelte
- customer-confirmations.test.ts
- Backup dan pemulihan PostgreSQL Safar Gold
- test-market-prices-ui.mjs
- Daftar periksa grand opening Safar Gold
- chosenEntries
- ServiceStage.svelte
- DeviceStatus.svelte
- Writer
- graphql.queue.test.ts
- Layar video TV portrait
- test-consent-texts-ui.mjs
- +layout.server.ts
- sale-agreements.ts
- DeskAssignment.svelte
- test-cs-stage-ui.mjs
- test-video-page-ui.mjs
- test-desks-page-ui.mjs
- document-links.ts
- 071_processing_handovers.sql
- service-reviews.test.ts
- test-kiosk-idle-return.mjs
- signature.ts
- item-photos/+server.ts
- create-first-admin.mjs
- processing.ts
- test-cs-cancel-ui.mjs
- daily-summary.test.ts
- device_reservations
- payment-gp.ts
- daily-summary.ts
- test-kiosk-password-visibility.mjs
- test-tv-video-ui.mjs
- portrait_videos
- seed-local-test-accounts.mjs
- at
- reference_price_formulas
- portrait-video.ts
- price_display_settings

## God Nodes (most connected - your core abstractions)
1. `yoga` - 125 edges
2. `authPool` - 60 edges
3. `vitest` - 59 edges
4. `pg` - 57 edges
5. `"user"` - 54 edges
6. `@sveltejs/kit` - 52 edges
7. `auth` - 52 edges
8. `waitForLoginHydration()` - 50 edges
9. `placedToday()` - 28 edges
10. `service_sessions` - 20 edges

## Surprising Connections (you probably didn't know these)
- `DESIGN.md — Safar Gold "Atelier"` --references--> `dialog()`  [INFERRED]
  DESIGN.md → scripts/test-video-page-ui.mjs
- `Safar Gold — sistem baru` --references--> `change()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/server/auth.test.ts
- `Safar Gold — sistem baru` --references--> `publicMarketPrices()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/server/market-prices.ts
- `Dampak yang harus ditangani` --references--> `openDraftOrder()`  [INFERRED]
  specs/session-transfer.md → src/lib/server/order-drafts.ts
- `Safar Gold — sistem baru` --references--> `myQueueDesk()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/server/queue.ts

## Import Cycles
- 3-file cycle: `src/lib/server/customer-confirmations.ts -> src/lib/server/service-stage.ts -> src/lib/server/sale-agreements.ts -> src/lib/server/customer-confirmations.ts`
- 3-file cycle: `src/lib/server/sale-agreements.ts -> src/lib/server/transaction-versions.ts -> src/lib/server/service-stage.ts -> src/lib/server/sale-agreements.ts`

## Communities (182 total, 40 thin omitted)

### Community 0 - "Pekerjaan Selesai"
Cohesion: 0.06
Nodes (31): Backlog Audit Pre-Deployment, Browser, Accessibility, dan Performance, CI/CD dan Release Safety, Dashboard Analitik, Dashboard Performa CS, Definition of Done Backlog, Dependency Security, Error Handling dan Observability (+23 more)

### Community 4 - "test-inspection-devices-ui.mjs"
Cohesion: 0.06
Nodes (26): accounts, admin, as(), asked, assignmentId, browser(), cameraPort, cs (+18 more)

### Community 9 - "ringkasan-harian/+page.svelte"
Cohesion: 0.09
Nodes (13): attemptId, change, dirty, gpInvalid, gpValue, isToday, noteValue, nothing (+5 more)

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
Cohesion: 0.07
Nodes (34): banks, joinBank(), otherBank, splitBank(), intentLabels, ticketNumber(), nikProblem(), whatsappConsentWording (+26 more)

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
Nodes (43): init(), antamChange(), AntamData, antamView(), Env, ErrorType, Fetch, fetchAntam() (+35 more)

### Community 23 - "test-cs-customer-ui.mjs"
Cohesion: 0.36
Nodes (7): browser(), graphql(), newSession(), openSession(), origin, run(), value()

### Community 26 - "session-readonly.ts"
Cohesion: 0.17
Nodes (5): svelte, completedKey, key, provideSessionCompleted(), provideSessionReadonly()

### Community 27 - "test-sale-agreement-ui.mjs"
Cohesion: 0.15
Nodes (21): accounts, admin, as(), browser(), confirmIdentity(), cs, csAgreement(), graphql() (+13 more)

### Community 30 - "lib/price-display.ts"
Cohesion: 0.12
Nodes (26): Safar Gold — sistem baru, Channel, ChannelChanges, ChannelDisplay, cleanDisplay(), defaultTiming, displayChanges(), displayFromFormula() (+18 more)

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
Cohesion: 0.11
Nodes (15): service_sessions, service_stage_events, session_transfer_events, session_transfer_events_ticket_order, inspection_consent_request_cancellations, temporary_signed_note_cancellations, temporary_signed_notes, temporary_signed_notes_session (+7 more)

### Community 38 - ""user""
Cohesion: 0.18
Nodes (11): "user", session_transfer_cancellations, portrait_video_upload_cancellations, stock_items, stock_movement_cancellations, stock_movements, stock_movements_item_history, stock_correction_cancellations (+3 more)

### Community 39 - "service_items"
Cohesion: 0.15
Nodes (10): service_items, service_items_ticket_order, inspection_notes, inspection_notes_item_order, item_photos, item_photos_item_order, photo_request_cancellations, item_photos_note (+2 more)

### Community 40 - "002_auth.sql"
Cohesion: 0.43
Nodes (6): "account", account_userId_idx, "session", session_userId_idx, "verification", verification_identifier_idx

### Community 41 - "service_desk_assignments"
Cohesion: 0.18
Nodes (10): service_desk_active_label, service_desk_active_ticket, service_desk_assignments, customer_pairings, inspection_consent_requests, inspection_consent_requests_session, inspection_consent_decisions, customer_confirmation_answers (+2 more)

### Community 42 - "package.json"
Cohesion: 0.04
Nodes (44): dependencies, better-auth, dataloader, graphql, graphql-yoga, pdf-lib, pg, devDependencies (+36 more)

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

### Community 54 - "test-review-recap-ui.mjs"
Cohesion: 0.11
Nodes (19): ref_devalue, base, body, check(), has(), read(), run(), summary (+11 more)

### Community 56 - "Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa, Source Nodes

### Community 58 - "customer-profile.ts"
Cohesion: 0.14
Nodes (28): maskNik(), Customer, customerDetail(), CustomerSearch, eraseCustomerIdentity(), groupVisits(), listCustomers(), maskAccount() (+20 more)

### Community 59 - "waitForLoginHydration"
Cohesion: 0.06
Nodes (26): base, browser(), run(), accounts, as(), browser(), cs, finance (+18 more)

### Community 60 - "documents.ts"
Cohesion: 0.14
Nodes (26): paymentMethodText(), agreementPdf(), basis(), decimal(), grams(), handoverPdf(), Inspection, invoicePdf() (+18 more)

### Community 61 - "temporary-signed-notes/+server.ts"
Cohesion: 0.32
Nodes (10): getNote(), listNotes(), noteLimit, resolveNote(), saveNote(), local, actor(), GET() (+2 more)

### Community 62 - "tv/video/+page.svelte"
Cohesion: 0.12
Nodes (12): src_lib_video_tokens, adminArea, message, showDashboard, staffArea, staffPrefixes, index(), empty (+4 more)

### Community 63 - "Gold Type Modal Design"
Cohesion: 0.40
Nodes (4): Add and Edit, Delete, Gold Type Modal Design, Shared Language

### Community 64 - "routes/+page.svelte"
Cohesion: 0.08
Nodes (4): landingContact, src_routes_landing, onScroll(), ./$types

### Community 65 - "svelte"
Cohesion: 0.09
Nodes (6): item(), day(), active, load(), ./$types, waitingBarWidth()

### Community 66 - "camera-pilot.ts"
Cohesion: 0.30
Nodes (9): cameraAddress, frameUrl(), gathered(), localHosts, openStream(), query(), stallWatch(), takeFrame() (+1 more)

### Community 67 - "Kebijakan data pelanggan (CRM)"
Cohesion: 0.33
Nodes (5): Akses, Data yang dicatat, Hak pelanggan atas datanya (UU 27/2022 tentang Pelindungan Data Pribadi), Izin dihubungi lewat WhatsApp, Kebijakan data pelanggan (CRM)

### Community 68 - "graphql"
Cohesion: 0.18
Nodes (11): release(), withoutCamera(), graphql(), completeService(), completing, refresh(), save(), sendAgreement() (+3 more)

### Community 69 - "brief-analisis-proyek.md"
Cohesion: 0.13
Nodes (13): Alur yang dituju, Cakupan analisis, Keputusan yang diperlukan, Kondisi berdasarkan dokumentasi, Prioritas yang diusulkan, Teknologi dan batasan, Tujuan dan pengguna, Alur layanan yang perlu dibangun (+5 more)

### Community 70 - "harga/+page.svelte"
Cohesion: 0.11
Nodes (19): applyShift(), baseReadback(), fillBuyback(), finishRow(), followShift(), fromChange(), fromValue(), graphql() (+11 more)

### Community 71 - "graphql.ts"
Cohesion: 0.09
Nodes (46): adminAccess(), buyingCodes, financeAccess(), kioskAccess(), paidError(), processing(), processingCodes, queueAccess() (+38 more)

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

### Community 77 - "test-queue-list-ui.mjs"
Cohesion: 0.22
Nodes (12): answer, base, check(), press(), read(), ref(), row(), rowText() (+4 more)

### Community 79 - "test-cs-desk-ui.mjs"
Cohesion: 0.20
Nodes (14): adminGraphql(), browser(), cancelLeftovers(), issued, issueLm(), lmButton(), login(), origin (+6 more)

### Community 80 - "Rencana implementasi Safar Gold V1"
Cohesion: 0.25
Nodes (8): Hal yang tidak boleh diasumsikan selesai, Rencana implementasi Safar Gold V1, Tahap 1 — fondasi terisolasi, Tahap 2 — antrean dan sesi, Tahap 3 — pemeriksaan dan persetujuan, Tahap 4 — harga, dokumen dan Finance, Tahap 5 — review dan kesiapan operasional, Tahap 6 — transisi dan landing page

### Community 81 - "Spec: Order Lifecycle Hardening"
Cohesion: 0.12
Nodes (16): Boundaries, Cancel, Code Style, Commands, Create, Edit, EOD, Objective (+8 more)

### Community 82 - "Fondasi transaksi dan dokumen Safar Gold V1"
Cohesion: 0.25
Nodes (8): Aturan teknis untuk implementasi berikutnya, Bahan dan keputusan yang masih diperlukan, Dasar yang sudah diputuskan, Fondasi transaksi dan dokumen Safar Gold V1, Kriteria pengujian saat aturan tersedia, Pemisahan data dan tanggung jawab, Rancangan rinci untuk implementasi saat bahan tersedia, Verifikasi draf di browser lokal

### Community 84 - "test-inspection-transparency-ui.mjs"
Cohesion: 0.09
Nodes (19): ref_node_zlib, accounts, as(), assignmentId, browser(), cs, folder, image (+11 more)

### Community 85 - "[]"
Cohesion: 0.17
Nodes (9): [], byCs, counts, csFilter, csNames, now, ratingNames, summary (+1 more)

### Community 86 - "Pengalihan sesi pelayanan"
Cohesion: 0.40
Nodes (4): Batas implementasi, Hasil pengujian lokal, Kriteria pengujian, Pengalihan sesi pelayanan

### Community 87 - "ref_types"
Cohesion: 0.09
Nodes (4): @sveltejs/kit, ref_types, GET(), load()

### Community 88 - "test-landing-ui.mjs"
Cohesion: 0.22
Nodes (8): goldYesterdayId, marketIds, open(), origin, pool, publicationId, run(), value()

### Community 89 - "#lib/admin-workspace.css"
Cohesion: 0.08
Nodes (9): draft(), problem(), ./$types, key(), useSaved(), ./$types, checkSession(), finish() (+1 more)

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
Cohesion: 0.13
Nodes (19): accounts, admin, agreement, as(), base, browser(), call(), click() (+11 more)

### Community 95 - "test-account-ui.mjs"
Cohesion: 0.43
Nodes (5): origin, run(), state(), submit(), value()

### Community 97 - "users.test.ts"
Cohesion: 0.12
Nodes (14): issuedTickets, issueTicket(), local, cancelWaitingTestTickets(), removeTestDesks(), local, actions, actions (+6 more)

### Community 98 - "lib/service-stage.ts"
Cohesion: 0.16
Nodes (12): customerNow, NowContext, stageLines, PaymentMethod, paymentMethodForCustomer(), paymentMethods, displayStage, displayStages (+4 more)

### Community 99 - "InspectionNotes.svelte"
Cohesion: 0.18
Nodes (14): InspectionNote, latestInspectionNotes(), photoLimit, PreparedPhoto, preparePhoto(), signatureMatches(), steps, validPurity() (+6 more)

### Community 100 - "test-admin-running-ui.mjs"
Cohesion: 0.29
Nodes (9): browser(), graphql(), newService(), origin, ref(), run(), sessions, signIn() (+1 more)

### Community 101 - "payments.test.ts"
Cohesion: 0.10
Nodes (32): documentSharing(), ConsentKind, consentKinds, currentInspectionConsentPublication(), kindOf(), listInspectionConsentDrafts(), lockPublications(), publicationLock() (+24 more)

### Community 102 - "test-tv-ui.mjs"
Cohesion: 0.31
Nodes (9): base, checkAudioLayout(), evaluate(), prices, run(), sleep(), tickets, timing (+1 more)

### Community 103 - "Deployment Safar Gold"
Cohesion: 0.29
Nodes (7): Deployment Safar Gold, GitHub, Kebutuhan VPS, Membuat admin pertama, Migrasi dan deploy, Rollback, Setelah deploy pertama

### Community 104 - "antrean/+page.svelte"
Cohesion: 0.10
Nodes (28): ref_app, discoverySources, goldOwnerships, joinChoice(), maxDetailLength, other, splitChoice(), validChoice() (+20 more)

### Community 105 - "test-users-ui.mjs"
Cohesion: 0.36
Nodes (7): click(), clickText(), errorsIn(), origin, run(), unsaved(), value()

### Community 107 - "reference-price-formula.ts"
Cohesion: 0.14
Nodes (23): allKeys(), amountDifference(), BuybackPrice, BuybackRow, computePriceTable(), defaultOtherRows, FormulaParameters, hundredths() (+15 more)

### Community 108 - "test-session-transfer-ui.mjs"
Cohesion: 0.18
Nodes (14): answer(), base, check(), data, dayLabel, found, press(), read() (+6 more)

### Community 109 - "inspection-devices.test.ts"
Cohesion: 0.10
Nodes (34): Dampak yang harus ditangani, issueTicket(), adminReleaseInspectionDevice(), cameraAllowed(), cameraToken(), closeLapsed(), Device, deviceKinds (+26 more)

### Community 111 - "review-format.ts"
Cohesion: 0.27
Nodes (8): average(), clock(), fewScores, jakartaDay(), Person, reviewTime(), storeSummary(), ./$types

### Community 113 - "auth.ts"
Cohesion: 0.14
Nodes (15): better-auth, url, pool, requireAdmin(), load(), load(), load(), load() (+7 more)

### Community 114 - "ref_node_child_process"
Cohesion: 0.08
Nodes (22): ref_node_child_process, ref_node_fs, ref_node_os, ref_node_path, ref_node_timers, docker(), videoMatches(), files (+14 more)

### Community 115 - "test-queue-recall-ui.mjs"
Cohesion: 0.23
Nodes (11): absentTicket, base, check(), confirm(), countMutations(), desk(), read(), ref() (+3 more)

### Community 116 - "processing-client.ts"
Cohesion: 0.12
Nodes (21): karatLabel(), weight(), gapReadback(), day(), grams(), grams2(), graphql(), purity() (+13 more)

### Community 117 - "test-service-review-ui.mjs"
Cohesion: 0.13
Nodes (13): accounts, admin, as(), assignmentId, browser(), login(), origin, pool (+5 more)

### Community 118 - "routes/pelanggan/+page.svelte"
Cohesion: 0.03
Nodes (50): agreedDeal, agreementFor, allChecks, answeredConfirmation, basisOf(), Boolean(), buying, centered (+42 more)

### Community 119 - "pg"
Cohesion: 0.10
Nodes (41): pg, local, addInspectionNote(), InspectionInput, listInspectionNotes(), listPendingInspections(), pendingInspectionSummary(), adjustStock() (+33 more)

### Community 120 - "deployment.md"
Cohesion: 0.17
Nodes (7): Belum ditetapkan atau belum diimplementasikan, Safar Gold — akses yang tersedia saat ini, Batas analisis, Mekanisme dan akses saat ini, Usulan tahap berikutnya, Uji perangkat toko Safar Gold, Safar Gold

### Community 121 - "admin/pelanggan/+page.svelte"
Cohesion: 0.39
Nodes (6): erased(), load(), reset(), submit(), toggleNik(), index()

### Community 122 - "payment_requests"
Cohesion: 0.20
Nodes (10): order_drafts, transaction_version_items, transaction_versions, invoice_counters, payment_events, payment_events_created_idx, payment_requests, payment_requests_submitted_idx (+2 more)

### Community 123 - "tv/+page.svelte"
Cohesion: 0.09
Nodes (31): PublicRow, CalledByLane, detectNewCalls(), SeenCalls, serviceDay(), markNewCalls(), refresh(), refreshPrices() (+23 more)

### Community 124 - "DESIGN.md — Safar Gold "Atelier""
Cohesion: 0.08
Nodes (21): Buttons, Component vocabulary, DESIGN.md — Safar Gold "Atelier", Design tokens, Fonts, Layout / shell, Radius scale, Shadows (+13 more)

### Community 125 - "processing-handovers.ts"
Cohesion: 0.17
Nodes (21): cancelProcessingHandover(), clean(), createProcessingHandover(), fixStockIntake(), getProcessingHandover(), handedOverSql(), HandoverInput, inStore() (+13 more)

### Community 126 - "test-stock-ui.mjs"
Cohesion: 0.24
Nodes (8): click(), fill(), items, mock, movements, origin, run(), value()

### Community 127 - "test-customer-tablet-layout-ui.mjs"
Cohesion: 0.22
Nodes (10): agreement, akad, base, check(), items, read(), run(), service (+2 more)

### Community 129 - "reference-prices.ts"
Cohesion: 0.24
Nodes (14): marketRows(), shownMarket(), FormulaInputs, PriceTable, publicEntries(), publicMarketPrices(), currentPriceDisplay(), cleanParameters() (+6 more)

### Community 131 - "test-customer-confirmation-ui.mjs"
Cohesion: 0.27
Nodes (7): gql(), login(), origin, parse(), ref(), runCs, runTb

### Community 132 - "customer-inspection.ts"
Cohesion: 0.22
Nodes (11): checkKinds, checkStatus, CustomerInspection, decimal(), inspectionComparison(), inspectionValue(), active, #each() (+3 more)

### Community 133 - "customer-session-refresh.ts"
Cohesion: 0.32
Nodes (6): CustomerSessionState, reconnectGrace, refreshInterval, watchCustomerSession(), refresh(), visibilityChanged()

### Community 135 - "Uji coba kamera alat uji"
Cohesion: 0.20
Nodes (9): Jaringan, Kriteria lulus, Langkah uji, Latar belakang, Memakai kamera saat pelayanan, Penempatan kamera, Perangkat untuk uji coba, Uji coba kamera alat uji (+1 more)

### Community 136 - "ref_node_crypto"
Cohesion: 0.08
Nodes (19): ref_node_crypto, ref_node_stream, vitest, auth, authPool, isLocal, local, local (+11 more)

### Community 137 - "pembayaran/+page.svelte"
Cohesion: 0.05
Nodes (45): act(), cancelConfirmation(), confirm(), date, detailError, detailLoading, filter(), finance (+37 more)

### Community 138 - "CSDesk.svelte"
Cohesion: 0.35
Nodes (9): call(), changeAbsence(), graphql(), load(), loadDesk(), recall(), saveDesk(), start() (+1 more)

### Community 139 - "SessionTransfer.svelte"
Cohesion: 0.11
Nodes (23): serviceDate(), label(), busy, choices, clearResult(), date, error, loadRecipients() (+15 more)

### Community 140 - "customer-confirmations.test.ts"
Cohesion: 0.23
Nodes (12): customerConfirmationStatus(), requestCustomerConfirmation(), local, actor(), GET(), headers, POST(), reasons (+4 more)

### Community 141 - "Backup dan pemulihan PostgreSQL Safar Gold"
Cohesion: 0.40
Nodes (5): Backup dan latihan restore, Backup dan pemulihan PostgreSQL Safar Gold, Bukti latihan lokal, Sebelum digunakan, Video dan database

### Community 142 - "test-market-prices-ui.mjs"
Cohesion: 0.16
Nodes (8): ids, origin, pool, run(), value(), defaultInputs, defaultParameters, local

### Community 143 - "Daftar periksa grand opening Safar Gold"
Cohesion: 0.40
Nodes (5): Akun dan layanan, Bahan resmi dan aturan, Daftar periksa grand opening Safar Gold, Keputusan pemilik sistem, Perangkat toko

### Community 144 - "chosenEntries"
Cohesion: 0.25
Nodes (14): buybackKey(), chosenEntries(), defaultTv(), lmName(), otherKey(), priceName(), publicGroups, sellKey() (+6 more)

### Community 145 - "ServiceStage.svelte"
Cohesion: 0.50
Nodes (3): choice(), refresh(), save()

### Community 147 - "DeviceStatus.svelte"
Cohesion: 0.70
Nodes (3): graphql(), load(), release()

### Community 149 - "graphql.queue.test.ts"
Cohesion: 0.09
Nodes (38): answerCustomerConfirmation(), ConfirmationState, ConfirmationStatus, confirmationViewSql(), digest(), fixFields, RawConfirmation, tabletConfirmation (+30 more)

### Community 150 - "Layar video TV portrait"
Cohesion: 0.40
Nodes (4): Kebutuhan yang disepakati, Kriteria verifikasi, Layar video TV portrait, Rancangan tahap awal

### Community 151 - "test-consent-texts-ui.mjs"
Cohesion: 0.29
Nodes (5): long, mock, origin, run(), value()

### Community 152 - "+layout.server.ts"
Cohesion: 0.50
Nodes (3): event, getSession, load()

### Community 153 - "sale-agreements.ts"
Cohesion: 0.21
Nodes (20): identityConfirmedSql(), isSessionPaid(), submitPayment(), agreedSql(), createSaleAgreementRequest(), decideSaleAgreement(), digest(), latestText() (+12 more)

### Community 154 - "DeskAssignment.svelte"
Cohesion: 0.67
Nodes (5): place(), refresh(), release(), request(), warn

### Community 155 - "test-cs-stage-ui.mjs"
Cohesion: 0.50
Nodes (3): base, browser(), run()

### Community 156 - "test-video-page-ui.mjs"
Cohesion: 0.23
Nodes (11): clickLabel(), clickText(), dialog(), folder, image, mock, origin, run() (+3 more)

### Community 157 - "test-desks-page-ui.mjs"
Cohesion: 0.43
Nodes (5): errorsIn(), origin, run(), unsaved(), value()

### Community 158 - "document-links.ts"
Cohesion: 0.23
Nodes (11): createDocumentLink(), digest(), Kind, names, openSharedDocument(), pdf, shareLinkHours, whatsappTarget() (+3 more)

### Community 159 - "071_processing_handovers.sql"
Cohesion: 0.29
Nodes (10): processing_handover_cancellations, processing_handover_counters, processing_handover_items, processing_handover_items_item, processing_handover_results, processing_handovers, processing_handovers_created, stock_intake_fixes (+2 more)

### Community 160 - "service-reviews.test.ts"
Cohesion: 0.27
Nodes (8): digest(), reviewMinutes, serviceReviewPrompt(), serviceReviewRecap(), submitServiceReview(), local, thanksMinutes, actions

### Community 161 - "test-kiosk-idle-return.mjs"
Cohesion: 0.47
Nodes (4): advance(), base, check(), run()

### Community 162 - "signature.ts"
Cohesion: 0.22
Nodes (7): Signature, signatureHeight, signatureLength(), signaturePath(), signatureWidth, strokeLength(), line

### Community 163 - "item-photos/+server.ts"
Cohesion: 0.38
Nodes (9): getItemPhoto(), listItemPhotos(), photoLimit, resolvePhotoRequest(), saveItemPhoto(), actor(), GET(), headers (+1 more)

### Community 164 - "create-first-admin.mjs"
Cohesion: 0.40
Nodes (4): ref_node_process, [name, email], pool, target

### Community 166 - "processing.ts"
Cohesion: 0.56
Nodes (8): estimateGrams(), pow10(), readDecimal(), scaled(), subtractDecimals(), sumDecimals(), text(), handoverTotals()

### Community 167 - "test-cs-cancel-ui.mjs"
Cohesion: 0.43
Nodes (5): browser(), graphql(), origin, run(), value()

### Community 169 - "daily-summary.test.ts"
Cohesion: 0.20
Nodes (3): Event, Item, local

### Community 171 - "device_reservations"
Cohesion: 0.52
Nodes (6): device_reservations, device_reservations_open_cs, device_reservations_open_device, device_reservations_ticket, inspection_devices, inspection_devices_label

### Community 172 - "payment-gp.ts"
Cohesion: 0.38
Nodes (5): gpRupiah(), parseGp(), saveGp(), requestSql, checkBeforeSave()

### Community 173 - "daily-summary.ts"
Cohesion: 0.43
Nodes (6): dailySummary(), gpTotals(), itemGramsSql(), paidOnSql(), Side, Transaction

### Community 174 - "test-kiosk-password-visibility.mjs"
Cohesion: 0.50
Nodes (3): base, check(), run()

### Community 175 - "test-tv-video-ui.mjs"
Cohesion: 0.60
Nodes (4): base, evaluate(), run(), unroute()

### Community 176 - "portrait_videos"
Cohesion: 0.18
Nodes (11): portrait_video_publication, portrait_videos, tv_playlist_items, tv_playlist_items_media, tv_playlist_publication, tv_layout_items, tv_layout_items_media, tv_layouts (+3 more)

### Community 177 - "seed-local-test-accounts.mjs"
Cohesion: 0.20
Nodes (5): accounts, file, password(), pool, cookie()

### Community 178 - "at"
Cohesion: 0.50
Nodes (4): at(), fullShortDate(), longDate(), shortDate()

### Community 181 - "portrait-video.ts"
Cohesion: 0.06
Nodes (69): base, cookie, headers, newCookie, addLink(), currentPublication(), deleteLayout(), deleteMedia() (+61 more)

## Knowledge Gaps
- **751 isolated node(s):** `public.app_settings`, `public.customers`, `public.eod_reports`, `public.user_profiles`, `queue_counters` (+746 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1073 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **40 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `pg` connect `pg` to `reference-prices.ts`, `test-inspection-devices-ui.mjs`, `ref_node_crypto`, `test-market-prices-ui.mjs`, `graphql.queue.test.ts`, `market-prices.ts`, `sale-agreements.ts`, `test-sale-agreement-ui.mjs`, `document-links.ts`, `lib/price-display.ts`, `service-reviews.test.ts`, `item-photos/+server.ts`, `create-first-admin.mjs`, `package.json`, `payment-gp.ts`, `daily-summary.ts`, `seed-local-test-accounts.mjs`, `test-full-journey-ui.mjs`, `portrait-video.ts`, `customer-profile.ts`, `documents.ts`, `temporary-signed-notes/+server.ts`, `graphql.ts`, `test-inspection-transparency-ui.mjs`, `test-landing-ui.mjs`, `test-finance-payment-ui.mjs`, `users.test.ts`, `payments.test.ts`, `inspection-devices.test.ts`, `auth.ts`, `ref_node_child_process`, `test-service-review-ui.mjs`, `processing-handovers.ts`?**
  _High betweenness centrality (0.092) - this node is a cross-community bridge._
- **Why does `vitest` connect `ref_node_crypto` to `customer-inspection.ts`, `customer-session-refresh.ts`, `customer-confirmations.test.ts`, `test-market-prices-ui.mjs`, `CustomerIdentity.svelte`, `graphql.queue.test.ts`, `market-prices.ts`, `+layout.server.ts`, `lib/price-display.ts`, `service-reviews.test.ts`, `signature.ts`, `processing.ts`, `daily-summary.test.ts`, `package.json`, `portrait-video.ts`, `customer-profile.ts`, `temporary-signed-notes/+server.ts`, `svelte`, `camera-pilot.ts`, `graphql.ts`, `users.test.ts`, `lib/service-stage.ts`, `InspectionNotes.svelte`, `payments.test.ts`, `antrean/+page.svelte`, `reference-price-formula.ts`, `inspection-devices.test.ts`, `review-format.ts`, `processing-client.ts`, `pg`, `tv/+page.svelte`, `processing-handovers.ts`?**
  _High betweenness centrality (0.073) - this node is a cross-community bridge._
- **Why does `Safar Gold — sistem baru` connect `lib/price-display.ts` to `reference-prices.ts`, `graphql.ts`, `CSDesk.svelte`, `inspection-devices.test.ts`, `Writer`, `deployment.md`?**
  _High betweenness centrality (0.054) - this node is a cross-community bridge._
- **What connects `public.app_settings`, `public.customers`, `public.eod_reports` to the rest of the system?**
  _751 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pekerjaan Selesai` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Should `test-inspection-devices-ui.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.062388591800356503 - nodes in this community are weakly interconnected._
- **Should `ringkasan-harian/+page.svelte` be split into smaller, more focused modules?**
  _Cohesion score 0.08695652173913043 - nodes in this community are weakly interconnected._