# Graph Report - safar-gold  (2026-12-17)

## Corpus Check
- 410 files · ~538,520 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 6, .css 3, .woff2 2)

## Summary
- 2463 nodes · 5134 edges · 183 communities (140 shown, 43 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 176 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `5e3795c9`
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
- test-daily-summary-ui.mjs
- Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa
- customer-profile.ts
- test-camera-pilot-ui.mjs
- documents.ts
- users.test.ts
- svelte
- Gold Type Modal Design
- routes/+page.svelte
- customer-pairing.ts
- reference-price-formula.ts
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
- test-review-recap-ui.mjs
- Pengalihan sesi pelayanan
- auth.ts
- test-landing-ui.mjs
- #lib/admin-workspace.css
- usulan-tiga-referensi-antrean.md
- test-transaction-detail-ui.mjs
- Pemasangan server kamera alat
- test-finance-payment-ui.mjs
- test-account-ui.mjs
- 044_customer_data_requests.sql
- []
- lib/service-stage.ts
- InspectionNotes.svelte
- test-admin-running-ui.mjs
- payments.ts
- test-tv-ui.mjs
- Deployment Safar Gold
- antrean/+page.svelte
- test-users-ui.mjs
- queue.ts
- test-session-transfer-ui.mjs
- inspection-devices.test.ts
- Safar Gold — sistem baru
- camera-pilot.ts
- ref_node_fs
- test-queue-recall-ui.mjs
- index
- test-service-review-ui.mjs
- routes/pelanggan/+page.svelte
- payments.test.ts
- deployment.md
- tampilan-harga/+page.svelte
- payment_requests
- tv/+page.svelte
- test-video-page-ui.mjs
- item_photos
- test-stock-ui.mjs
- test-customer-tablet-layout-ui.mjs
- market_price_snapshots
- waitForLoginHydration
- ref_node_child_process
- customer-inspection.ts
- customer-session-refresh.ts
- Uji coba kamera alat uji
- price-format.ts
- pembayaran/+page.svelte
- CSDesk.svelte
- SessionTransfer.svelte
- daily-summary.test.ts
- Backup dan pemulihan PostgreSQL Safar Gold
- portrait-videos/+server.ts
- Daftar periksa grand opening Safar Gold
- portrait-video.test.ts
- test-market-prices-ui.mjs
- devDependencies
- payment-gp.ts
- sale-agreements.ts
- review-format.ts
- test-consent-texts-ui.mjs
- daily-summary.ts
- inspection-consent-drafts.ts
- DeskAssignment.svelte
- test-kiosk-password-visibility.mjs
- scripts
- test-desks-page-ui.mjs
- CustomerPayout.svelte
- ref_node_crypto
- at
- test-kiosk-idle-return.mjs
- dependencies
- graphql.queue.test.ts
- better-auth
- tv-links.ts
- test-cs-cancel-ui.mjs
- graphql
- test-tv-video-ui.mjs
- portrait-video/[id]/+server.ts
- routes/+layout.svelte
- test-kiosk-logout.mjs
- landing-contact.ts
- portrait_videos
- seed-local-test-accounts.mjs
- test-admin-ui.mjs
- whatsapp_consent_events
- reference_price_formulas
- portrait-video.ts
- price_display_settings

## God Nodes (most connected - your core abstractions)
1. `yoga` - 116 edges
2. `authPool` - 58 edges
3. `vitest` - 57 edges
4. `pg` - 56 edges
5. `"user"` - 52 edges
6. `waitForLoginHydration()` - 50 edges
7. `auth` - 50 edges
8. `@sveltejs/kit` - 48 edges
9. `placedToday()` - 28 edges
10. `service_sessions` - 20 edges

## Surprising Connections (you probably didn't know these)
- `Safar Gold — sistem baru` --references--> `upgradeParameters()`  [INFERRED]
  SAFAR-STATUS.md → src/lib/reference-price-formula.ts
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

## Communities (183 total, 43 thin omitted)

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
Cohesion: 0.08
Nodes (28): intentLabels, serviceDate(), ticketNumber(), nikProblem(), attempted, busy, changed(), confirmationText() (+20 more)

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
Nodes (44): ref_app, init(), antamChange(), AntamData, antamView(), Env, ErrorType, Fetch (+36 more)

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
Cohesion: 0.11
Nodes (30): Channel, ChannelDisplay, defaultTiming, displayFromFormula(), displayProblem(), inRange(), MarketChoice, marketItems (+22 more)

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
Nodes (13): service_sessions, service_stage_events, session_transfer_events, session_transfer_events_ticket_order, inspection_consent_request_cancellations, temporary_signed_note_cancellations, temporary_signed_notes, temporary_signed_notes_session (+5 more)

### Community 38 - ""user""
Cohesion: 0.18
Nodes (11): "user", session_transfer_cancellations, portrait_video_upload_cancellations, stock_items, stock_movement_cancellations, stock_movements, stock_movements_item_history, stock_correction_cancellations (+3 more)

### Community 39 - "service_items"
Cohesion: 0.16
Nodes (13): service_items, service_items_ticket_order, inspection_notes, inspection_notes_item_order, photo_request_cancellations, device_reservations, device_reservations_open_cs, device_reservations_open_device (+5 more)

### Community 40 - "002_auth.sql"
Cohesion: 0.43
Nodes (6): "account", account_userId_idx, "session", session_userId_idx, "verification", verification_identifier_idx

### Community 41 - "service_desk_assignments"
Cohesion: 0.18
Nodes (10): service_desk_active_label, service_desk_active_ticket, service_desk_assignments, customer_pairings, inspection_consent_requests, inspection_consent_requests_session, inspection_consent_decisions, customer_confirmation_answers (+2 more)

### Community 42 - "package.json"
Cohesion: 0.11
Nodes (17): imports, #lib, name, private, type, version, dataloader, graphql (+9 more)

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

### Community 54 - "test-daily-summary-ui.mjs"
Cohesion: 0.23
Nodes (10): ref_devalue, base, body, check(), has(), read(), run(), summary (+2 more)

### Community 56 - "Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa"
Cohesion: 0.40
Nodes (4): Answer, Outcome, Q: Dashboard statistik stock dan sumber pelanggan sebaiknya ditempatkan di mana dan berisi apa, Source Nodes

### Community 58 - "customer-profile.ts"
Cohesion: 0.16
Nodes (23): maskNik(), Customer, customerDetail(), CustomerSearch, eraseCustomerIdentity(), groupVisits(), listCustomers(), maskAccount() (+15 more)

### Community 59 - "test-camera-pilot-ui.mjs"
Cohesion: 0.15
Nodes (13): accounts, as(), browser(), cs, finance, login(), origin, read() (+5 more)

### Community 60 - "documents.ts"
Cohesion: 0.07
Nodes (39): paymentMethodText(), createDocumentLink(), digest(), documentSharing(), Kind, names, openSharedDocument(), pdf (+31 more)

### Community 61 - "users.test.ts"
Cohesion: 0.13
Nodes (21): getNote(), listNotes(), noteLimit, resolveNote(), saveNote(), whatsappConsentWording, actions, actions (+13 more)

### Community 62 - "svelte"
Cohesion: 0.06
Nodes (17): src_lib_video_tokens, graphql(), load(), release(), active, ./$types, waitingBarWidth(), adminArea (+9 more)

### Community 63 - "Gold Type Modal Design"
Cohesion: 0.40
Nodes (4): Add and Edit, Delete, Gold Type Modal Design, Shared Language

### Community 65 - "customer-pairing.ts"
Cohesion: 0.13
Nodes (25): confirmationViewSql(), tabletConfirmation, local, connectTablet(), customerView(), decideInspectionConsent(), digest(), disconnectTablet() (+17 more)

### Community 66 - "reference-price-formula.ts"
Cohesion: 0.11
Nodes (41): allKeys(), amountDifference(), buybackKey(), BuybackPrice, BuybackRow, chosenEntries(), computePriceTable(), defaultOtherRows (+33 more)

### Community 67 - "Kebijakan data pelanggan (CRM)"
Cohesion: 0.33
Nodes (5): Akses, Data yang dicatat, Hak pelanggan atas datanya (UU 27/2022 tentang Pelindungan Data Pribadi), Izin dihubungi lewat WhatsApp, Kebijakan data pelanggan (CRM)

### Community 68 - "graphql"
Cohesion: 0.14
Nodes (14): choice(), release(), withoutCamera(), graphql(), refresh(), save(), completeService(), completing (+6 more)

### Community 69 - "brief-analisis-proyek.md"
Cohesion: 0.10
Nodes (17): Alur yang dituju, Cakupan analisis, Keputusan yang diperlukan, Kondisi berdasarkan dokumentasi, Prioritas yang diusulkan, Teknologi dan batasan, Tujuan dan pengguna, Alur layanan yang perlu dibangun (+9 more)

### Community 70 - "harga/+page.svelte"
Cohesion: 0.11
Nodes (13): applyShift(), fillBuyback(), finishRow(), followShift(), fromChange(), fromValue(), removeOther(), removeRow() (+5 more)

### Community 71 - "graphql.ts"
Cohesion: 0.07
Nodes (55): adminAccess(), buyingCodes, financeAccess(), kioskAccess(), paidError(), queueAccess(), sessionError(), yoga (+47 more)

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
Cohesion: 0.07
Nodes (22): ref_node_os, ref_node_zlib, accounts, as(), assignmentId, browser(), cs, folder (+14 more)

### Community 85 - "test-review-recap-ui.mjs"
Cohesion: 0.23
Nodes (9): ago(), base, body, check(), entry(), page, press(), read() (+1 more)

### Community 86 - "Pengalihan sesi pelayanan"
Cohesion: 0.40
Nodes (4): Batas implementasi, Hasil pengujian lokal, Kriteria pengujian, Pengalihan sesi pelayanan

### Community 87 - "auth.ts"
Cohesion: 0.08
Nodes (19): @sveltejs/kit, ref_types, url, requireAdmin(), event, getSession, load(), load() (+11 more)

### Community 88 - "test-landing-ui.mjs"
Cohesion: 0.22
Nodes (8): goldYesterdayId, marketIds, open(), origin, pool, publicationId, run(), value()

### Community 89 - "#lib/admin-workspace.css"
Cohesion: 0.09
Nodes (11): ./$types, erased(), key(), load(), reset(), submit(), toggleNik(), ./$types (+3 more)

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

### Community 97 - "[]"
Cohesion: 0.17
Nodes (9): [], byCs, counts, csFilter, csNames, now, ratingNames, summary (+1 more)

### Community 98 - "lib/service-stage.ts"
Cohesion: 0.16
Nodes (12): customerNow, NowContext, stageLines, PaymentMethod, paymentMethodForCustomer(), paymentMethods, displayStage, displayStages (+4 more)

### Community 99 - "InspectionNotes.svelte"
Cohesion: 0.18
Nodes (14): InspectionNote, latestInspectionNotes(), photoLimit, PreparedPhoto, preparePhoto(), signatureMatches(), steps, validPurity() (+6 more)

### Community 100 - "test-admin-running-ui.mjs"
Cohesion: 0.29
Nodes (9): browser(), graphql(), newService(), origin, ref(), run(), sessions, signIn() (+1 more)

### Community 101 - "payments.ts"
Cohesion: 0.20
Nodes (18): addEvent(), cancelPaymentConfirmation(), cashDay(), clean(), closeCashDay(), confirmPayment(), dayClosed(), financeDashboard() (+10 more)

### Community 102 - "test-tv-ui.mjs"
Cohesion: 0.31
Nodes (9): base, checkAudioLayout(), evaluate(), prices, run(), sleep(), tickets, timing (+1 more)

### Community 103 - "Deployment Safar Gold"
Cohesion: 0.29
Nodes (7): Deployment Safar Gold, GitHub, Kebutuhan VPS, Membuat admin pertama, Migrasi dan deploy, Rollback, Setelah deploy pertama

### Community 104 - "antrean/+page.svelte"
Cohesion: 0.11
Nodes (27): discoverySources, goldOwnerships, joinChoice(), maxDetailLength, other, splitChoice(), validChoice(), ABSENT_AFTER_RECALLS (+19 more)

### Community 105 - "test-users-ui.mjs"
Cohesion: 0.36
Nodes (7): click(), clickText(), errorsIn(), origin, run(), unsaved(), value()

### Community 107 - "queue.ts"
Cohesion: 0.25
Nodes (12): adminActiveServices(), announcedDesk(), local, callTicket(), local, myQueueDesk(), publicQueueAudio(), publicQueueDisplay() (+4 more)

### Community 108 - "test-session-transfer-ui.mjs"
Cohesion: 0.18
Nodes (14): answer(), base, check(), data, dayLabel, found, press(), read() (+6 more)

### Community 109 - "inspection-devices.test.ts"
Cohesion: 0.12
Nodes (26): Dampak yang harus ditangani, cameraAllowed(), cameraToken(), closeLapsed(), Device, deviceKinds, inForceSql(), listInspectionDevices() (+18 more)

### Community 111 - "Safar Gold — sistem baru"
Cohesion: 0.33
Nodes (4): Safar Gold, Safar Gold — sistem baru, change(), publishReferencePrices()

### Community 113 - "camera-pilot.ts"
Cohesion: 0.30
Nodes (9): cameraAddress, frameUrl(), gathered(), localHosts, openStream(), query(), stallWatch(), takeFrame() (+1 more)

### Community 114 - "ref_node_fs"
Cohesion: 0.10
Nodes (16): ref_node_fs, ref_node_path, ref_node_timers, docker(), videoMatches(), files, pool, target (+8 more)

### Community 115 - "test-queue-recall-ui.mjs"
Cohesion: 0.23
Nodes (11): absentTicket, base, check(), confirm(), countMutations(), desk(), read(), ref() (+3 more)

### Community 116 - "index"
Cohesion: 0.33
Nodes (5): item(), day(), index(), #each(), statusOf()

### Community 117 - "test-service-review-ui.mjs"
Cohesion: 0.13
Nodes (13): accounts, admin, as(), assignmentId, browser(), login(), origin, pool (+5 more)

### Community 118 - "routes/pelanggan/+page.svelte"
Cohesion: 0.03
Nodes (50): agreedDeal, agreementFor, allChecks, answeredConfirmation, basisOf(), Boolean(), buying, centered (+42 more)

### Community 119 - "payments.test.ts"
Cohesion: 0.10
Nodes (43): pg, local, addInspectionNote(), releaseOnRecord(), adjustStock(), createStockItem(), openDraftOrder(), isSessionPaid() (+35 more)

### Community 120 - "deployment.md"
Cohesion: 0.21
Nodes (6): Belum ditetapkan atau belum diimplementasikan, Safar Gold — akses yang tersedia saat ini, Batas analisis, Mekanisme dan akses saat ini, Usulan tahap berikutnya, Uji perangkat toko Safar Gold

### Community 121 - "tampilan-harga/+page.svelte"
Cohesion: 0.12
Nodes (17): cleanDisplay(), allOn(), channel(), chosenCount(), cycleSeconds, dirty, #each(), graphql() (+9 more)

### Community 122 - "payment_requests"
Cohesion: 0.20
Nodes (10): order_drafts, transaction_version_items, transaction_versions, invoice_counters, payment_events, payment_events_created_idx, payment_requests, payment_requests_submitted_idx (+2 more)

### Community 123 - "tv/+page.svelte"
Cohesion: 0.09
Nodes (31): PublicRow, CalledByLane, detectNewCalls(), SeenCalls, serviceDay(), markNewCalls(), refresh(), refreshPrices() (+23 more)

### Community 124 - "test-video-page-ui.mjs"
Cohesion: 0.06
Nodes (32): Buttons, Component vocabulary, DESIGN.md — Safar Gold "Atelier", Design tokens, Fonts, Layout / shell, Radius scale, Shadows (+24 more)

### Community 125 - "item_photos"
Cohesion: 0.50
Nodes (3): item_photos, item_photos_item_order, item_photos_note

### Community 126 - "test-stock-ui.mjs"
Cohesion: 0.24
Nodes (8): click(), fill(), items, mock, movements, origin, run(), value()

### Community 127 - "test-customer-tablet-layout-ui.mjs"
Cohesion: 0.22
Nodes (10): agreement, akad, base, check(), items, read(), run(), service (+2 more)

### Community 129 - "waitForLoginHydration"
Cohesion: 0.25
Nodes (8): gql(), login(), origin, parse(), ref(), runCs, runTb, waitForLoginHydration()

### Community 131 - "ref_node_child_process"
Cohesion: 0.08
Nodes (15): ref_node_child_process, base, browser(), run(), origin, result, script, base (+7 more)

### Community 132 - "customer-inspection.ts"
Cohesion: 0.27
Nodes (9): checkKinds, checkStatus, CustomerInspection, decimal(), inspectionComparison(), inspectionValue(), active, notes() (+1 more)

### Community 133 - "customer-session-refresh.ts"
Cohesion: 0.32
Nodes (6): CustomerSessionState, reconnectGrace, refreshInterval, watchCustomerSession(), refresh(), visibilityChanged()

### Community 135 - "Uji coba kamera alat uji"
Cohesion: 0.20
Nodes (9): Jaringan, Kriteria lulus, Langkah uji, Latar belakang, Memakai kamera saat pelayanan, Penempatan kamera, Perangkat untuk uji coba, Uji coba kamera alat uji (+1 more)

### Community 136 - "price-format.ts"
Cohesion: 0.25
Nodes (6): baseReadback(), gapReadback(), movementText(), shown, rupiah(), formatAmount()

### Community 137 - "pembayaran/+page.svelte"
Cohesion: 0.05
Nodes (45): act(), cancelConfirmation(), confirm(), date, detailError, detailLoading, filter(), finance (+37 more)

### Community 138 - "CSDesk.svelte"
Cohesion: 0.35
Nodes (9): call(), changeAbsence(), graphql(), load(), loadDesk(), recall(), saveDesk(), start() (+1 more)

### Community 139 - "SessionTransfer.svelte"
Cohesion: 0.08
Nodes (24): label(), busy, choices, clearResult(), date, error, loadRecipients(), moment (+16 more)

### Community 140 - "daily-summary.test.ts"
Cohesion: 0.20
Nodes (3): Event, Item, local

### Community 141 - "Backup dan pemulihan PostgreSQL Safar Gold"
Cohesion: 0.40
Nodes (5): Backup dan latihan restore, Backup dan pemulihan PostgreSQL Safar Gold, Bukti latihan lokal, Sebelum digunakan, Video dan database

### Community 142 - "portrait-videos/+server.ts"
Cohesion: 0.21
Nodes (19): addLink(), currentPublication(), deleteLayout(), deleteMedia(), imageLimit, listMedia(), locked(), mediaTypes (+11 more)

### Community 143 - "Daftar periksa grand opening Safar Gold"
Cohesion: 0.40
Nodes (5): Akun dan layanan, Bahan resmi dan aturan, Daftar periksa grand opening Safar Gold, Keputusan pemilik sistem, Perangkat toko

### Community 144 - "portrait-video.test.ts"
Cohesion: 0.20
Nodes (9): legacyVideo(), publicPlaylist(), jpeg, local, mp4, png, webp, GET() (+1 more)

### Community 145 - "test-market-prices-ui.mjs"
Cohesion: 0.25
Nodes (6): ids, origin, pool, run(), value(), defaultInputs

### Community 147 - "devDependencies"
Cohesion: 0.18
Nodes (11): devDependencies, svelte, svelte-check, @sveltejs/adapter-auto, @sveltejs/adapter-node, @sveltejs/kit, @sveltejs/vite-plugin-svelte, @types/pg (+3 more)

### Community 148 - "payment-gp.ts"
Cohesion: 0.38
Nodes (5): gpRupiah(), parseGp(), saveGp(), requestSql, checkBeforeSave()

### Community 149 - "sale-agreements.ts"
Cohesion: 0.11
Nodes (33): answerCustomerConfirmation(), ConfirmationState, ConfirmationStatus, customerConfirmationStatus(), digest(), fixFields, identityConfirmedSql(), RawConfirmation (+25 more)

### Community 150 - "review-format.ts"
Cohesion: 0.27
Nodes (8): average(), clock(), fewScores, jakartaDay(), Person, reviewTime(), storeSummary(), ./$types

### Community 151 - "test-consent-texts-ui.mjs"
Cohesion: 0.25
Nodes (6): draft(), long, mock, origin, run(), value()

### Community 152 - "daily-summary.ts"
Cohesion: 0.43
Nodes (6): dailySummary(), gpTotals(), itemGramsSql(), paidOnSql(), Side, Transaction

### Community 153 - "inspection-consent-drafts.ts"
Cohesion: 0.33
Nodes (9): ConsentKind, consentKinds, currentInspectionConsentPublication(), kindOf(), listInspectionConsentDrafts(), lockPublications(), publicationLock(), publishInspectionConsentDraft() (+1 more)

### Community 154 - "DeskAssignment.svelte"
Cohesion: 0.67
Nodes (5): place(), refresh(), release(), request(), warn

### Community 155 - "test-kiosk-password-visibility.mjs"
Cohesion: 0.50
Nodes (3): base, check(), run()

### Community 156 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, check, check:watch, dev, prepare, preview, seed:local-accounts (+1 more)

### Community 157 - "test-desks-page-ui.mjs"
Cohesion: 0.43
Nodes (5): errorsIn(), origin, run(), unsaved(), value()

### Community 158 - "CustomerPayout.svelte"
Cohesion: 0.36
Nodes (6): banks, joinBank(), otherBank, splitBank(), load(), showBank()

### Community 159 - "ref_node_crypto"
Cohesion: 0.09
Nodes (22): ref_node_crypto, vitest, auth, authPool, isLocal, local, local, issuedTickets (+14 more)

### Community 160 - "at"
Cohesion: 0.50
Nodes (4): at(), fullShortDate(), longDate(), shortDate()

### Community 161 - "test-kiosk-idle-return.mjs"
Cohesion: 0.47
Nodes (4): advance(), base, check(), run()

### Community 162 - "dependencies"
Cohesion: 0.29
Nodes (7): dependencies, better-auth, dataloader, graphql, graphql-yoga, pdf-lib, pg

### Community 163 - "graphql.queue.test.ts"
Cohesion: 0.16
Nodes (16): issuedTickets, issueTicket(), local, testDesks, getItemPhoto(), listItemPhotos(), photoLimit, resolvePhotoRequest() (+8 more)

### Community 164 - "better-auth"
Cohesion: 0.25
Nodes (6): better-auth, ref_node_process, [name, email], pool, target, pool

### Community 166 - "tv-links.ts"
Cohesion: 0.36
Nodes (7): LinkKind, linkLabels, linkSource(), linkThumbnail(), ParsedLink, parseLink(), youtubeHosts

### Community 167 - "test-cs-cancel-ui.mjs"
Cohesion: 0.43
Nodes (5): browser(), graphql(), origin, run(), value()

### Community 169 - "graphql"
Cohesion: 0.43
Nodes (7): graphql(), loadCurrent(), loadDisplay(), loadFormula(), loadHistory(), publish(), saveSettings()

### Community 171 - "test-tv-video-ui.mjs"
Cohesion: 0.60
Nodes (4): base, evaluate(), run(), unroute()

### Community 172 - "portrait-video/[id]/+server.ts"
Cohesion: 0.24
Nodes (10): ref_node_stream, directory(), filesPresent(), isOnAir(), matches(), MediaKind, mediaPath(), uploadVideo() (+2 more)

### Community 174 - "test-kiosk-logout.mjs"
Cohesion: 0.29
Nodes (5): base, cookie, headers, newCookie, input()

### Community 176 - "portrait_videos"
Cohesion: 0.18
Nodes (11): portrait_video_publication, portrait_videos, tv_playlist_items, tv_playlist_items_media, tv_playlist_publication, tv_layout_items, tv_layout_items_media, tv_layouts (+3 more)

### Community 177 - "seed-local-test-accounts.mjs"
Cohesion: 0.40
Nodes (5): accounts, file, password(), pool, cookie()

### Community 178 - "test-admin-ui.mjs"
Cohesion: 0.50
Nodes (3): base, browser(), run()

### Community 181 - "portrait-video.ts"
Cohesion: 0.13
Nodes (20): Invalid, Item, ItemInput, LayoutInput, listLayouts(), problem(), Queryable, SavedLayout (+12 more)

## Knowledge Gaps
- **746 isolated node(s):** `public.app_settings`, `public.customers`, `public.eod_reports`, `public.user_profiles`, `queue_counters` (+741 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1064 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **43 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Work-memory lessons

**Preferred sources** — corroborated by past sessions; start here.
- `fetchInternationalGoldPrice()` (2× useful, score=1.970613076) _(code changed — re-verify)_

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `pg` connect `payments.test.ts` to `test-inspection-devices-ui.mjs`, `test-market-prices-ui.mjs`, `payment-gp.ts`, `sale-agreements.ts`, `market-prices.ts`, `daily-summary.ts`, `inspection-consent-drafts.ts`, `test-sale-agreement-ui.mjs`, `lib/price-display.ts`, `ref_node_crypto`, `graphql.queue.test.ts`, `better-auth`, `package.json`, `seed-local-test-accounts.mjs`, `test-full-journey-ui.mjs`, `portrait-video.ts`, `customer-profile.ts`, `documents.ts`, `users.test.ts`, `customer-pairing.ts`, `reference-price-formula.ts`, `graphql.ts`, `test-inspection-transparency-ui.mjs`, `auth.ts`, `test-landing-ui.mjs`, `test-finance-payment-ui.mjs`, `payments.ts`, `queue.ts`, `inspection-devices.test.ts`, `ref_node_fs`, `test-service-review-ui.mjs`?**
  _High betweenness centrality (0.064) - this node is a cross-community bridge._
- **Why does `Safar Gold — sistem baru` connect `Safar Gold — sistem baru` to `CSDesk.svelte`, `queue.ts`, `inspection-devices.test.ts`, `documents.ts`, `lib/price-display.ts`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **Why does `vitest` connect `ref_node_crypto` to `customer-inspection.ts`, `customer-session-refresh.ts`, `price-format.ts`, `SessionTransfer.svelte`, `daily-summary.test.ts`, `CustomerIdentity.svelte`, `portrait-video.test.ts`, `market-prices.ts`, `review-format.ts`, `lib/price-display.ts`, `CustomerPayout.svelte`, `graphql.queue.test.ts`, `tv-links.ts`, `package.json`, `documents.ts`, `users.test.ts`, `svelte`, `customer-pairing.ts`, `reference-price-formula.ts`, `graphql.ts`, `auth.ts`, `lib/service-stage.ts`, `InspectionNotes.svelte`, `antrean/+page.svelte`, `queue.ts`, `inspection-devices.test.ts`, `camera-pilot.ts`, `payments.test.ts`, `tv/+page.svelte`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **What connects `public.app_settings`, `public.customers`, `public.eod_reports` to the rest of the system?**
  _746 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Pekerjaan Selesai` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Should `test-inspection-devices-ui.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.062388591800356503 - nodes in this community are weakly interconnected._
- **Should `ringkasan-harian/+page.svelte` be split into smaller, more focused modules?**
  _Cohesion score 0.08695652173913043 - nodes in this community are weakly interconnected._