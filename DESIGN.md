# DESIGN.md — Safar Gold "Atelier"

The login page places the kiosk's gold-bar photograph across the whole screen under a navy overlay. The 2:1 photo is enlarged to at least 128% of the screen height and shifted right so the large bar's engraving sits left of the card. The overlay stays nearly opaque across the left third, where the brand, a restrained Safar watermark and the "Sistem operasional Safar Gold" title sit, and clears quickly toward the card so the title never sits on the engraved bars and the large bar stays bright. The form lives in a warm ivory card that fills the screen height on the right with a 24px inset, 16px radius and a soft shadow, giving roughly a 64/36 split (card 440–620px). The form heading is simply "Masuk" because the brand already leads on the left; the card has no brand footer. The form is centered in the card and the help note sits at its foot in a tinted box with a user icon, so the card reads as top, middle and end. On desktop screens at least 860px tall the heading, fields and button grow (60px controls) so the form fills the card instead of floating. The primary button uses brand gold (#c89116) with navy text, and autofilled fields keep the same white surface as empty ones. On tablet, smaller or short screens, the photograph becomes a compact header with the brand and the card fills the width below it; screens up to 600px tall use tighter spacing so the form, an error and the help note fit without scrolling at 1024x600. Playfair Display and Manrope match the kiosk; the form retains its password visibility control and existing authentication states.

Use the labeled drawer at widths up to 900px or viewport heights up to 600px. Its menu scrolls independently so short screens do not clip icon tooltips or hide account actions.

The SvelteKit admin shell uses a full-height rounded midnight navy (#182332) icon rail with the Safar logo, champagne-gold (#e7c77f) active state, accessible icon names, and labels revealed on hover or keyboard focus. The warm ivory (#fffcf5) header stays sticky, shows a single breadcrumb whose current page is bold, and includes an account disclosure for the existing password and logout actions. The rail has simple rounded ends and a separated footer for logout. A small chevron identifies categories with a submenu and rotates when expanded. Hover uses a lighter navy field; active destinations use solid gold; an open category uses a thin gold outline and hides its redundant tooltip. The full-height submenu panel joins the rail without a gap: only the outside corners are rounded, forming a single shell with a fine internal divider. It uses a closely related navy, aligns its heading with the brand area, and places other rail tooltips beyond the open panel on hover or keyboard focus; the open category does not repeat its label. Full-width submenu rows use consistent outline icons; the current page has a lighter navy field and a short gold marker, distinct from hover and keyboard focus. Desktop rails have a 12px viewport inset and no maximum height. Navigation groups are Dashboard, Operasional, Pengelolaan, Media, and Administrasi; existing role permissions filter their destinations. Single-destination groups navigate directly. Pengelolaan opens a 240px navy panel (#202e3e) for Harga acuan and Stok manual; direct URLs select and expand the matching group. On tablet and smaller screens the rail becomes a labeled drawer with an expandable submenu. The dashboard fills the available workspace using the same horizontal padding as the other admin pages. Admin pages use Safar Playfair for page and section headings (page titles carry a 72px gold rule) and Safar Manrope for body text, matching the login, kiosk, and TV. The Safar Command dashboard uses a navy (#182332) report surface with a faint kiosk gold photograph (a 38 KB WebP copy, `admin-summary-texture.webp`), a date filter with a gold primary action, and four dark KPI tiles inside the band. The waiting tile turns solid gold only when customers are waiting. Service lanes emphasize waiting counts; the pending-inspection panel displays the real total with a neutral empty state or a warm attention state. Lane rows use the kiosk and TV lane colours: logam mulia on #f6e7b4 with a gold mark, perhiasan on #dbe4f5 with a sapphire (#2f4f8f) mark. Navigation to admin pages lives only in the rail; the dashboard has no duplicate shortcut list. Lane bars compare waiting counts against the highest waiting count; both bars remain empty when the maximum is zero and the visible counts remain authoritative. Reports and totals adapt to the actual dashboard content width when the submenu opens; the inspection refresh action sits in its panel heading. Keep status timestamps and distinctions between queue statuses visible; never invent metrics or imply a report is live.

The Antrean, Pengguna, Harga acuan, Stok manual, and Video TV pages use the available workspace with 20?32px horizontal padding. Their headings, warm panels, fields, focus states, and gold primary (#c89116, navy text) and ivory secondary controls follow the dashboard visual language through `admin-workspace.css`. Related controls and lists appear side by side when space permits and stack on smaller screens; tables scroll within their wrappers. Antrean keeps the selected service session and today?s queue full width; its issue buttons use the lane colours (gold for logam mulia, sapphire for perhiasan). Pagination controls appear only when there is more than one page. Every panel uses the shared `.panel-heading` (title and description on the left, its refresh action on the right, dropping below when the title would be squeezed) and the shared `.empty` state: one quiet line in a dashed ivory box, distinct from data and errors. Antrean's today-list and intake forms use the same ivory panels; the confirmation after issuing a number is tinted with its lane colour. Table links use the dark gold link colour; Pengguna's page links look like the other secondary controls. Video TV keeps its shared video tokens for the TV screen but uses the admin fonts and a bordered file field with an ivory picker button. Gold buttons hover to #d9a42e everywhere.

Dashboard administrative tasks sit under "Tindakan admin" ("Akun" for other roles) as collapsible tool cards from `dashboard-controls.css`: a navy icon tile, title and one-line description, and a Buka/Tutup cue. Cards sit three across when the dashboard is at least 900px wide and stack below that; an open card spans the full row. Every role's dashboard title uses the same Playfair heading, gold rule, and divider; roles with only the password card show it full width. Cards open themselves when a transfer or draft from an earlier attempt is still unresolved, and the password card opens from the account menu (#keamanan). Forms inside use warm panels, consistent 48px controls, gold primary buttons, clear focus and errors. Session transfer presents its search and tablet-disconnection consequence before confirmation; consent drafts and account security use the same visual language. Empty queue comparisons state explicitly when neither lane is waiting.

The CS dashboard is a work desk (`CSDesk.svelte`), not a summary. "Panggil berikutnya" shows one card per lane in the lane colours (logam mulia #f6e7b4 with a gold mark and gold call button, perhiasan #dbe4f5 with a sapphire mark and button) with the waiting count and the lowest waiting number; the button names the number it calls. After a call a navy confirmation offers "Mulai sesi" in champagne gold. "Pelayanan aktif" lists the CS's own called numbers and desk sessions as ivory rows with chips for desk, tablet (green when connected, amber when not) and stage, and a gold "Lanjutkan pelayanan" action that opens the session on Antrean. "Sesi saya" and "Pemeriksaan tertunda" sit side by side as ivory panels with quiet empty lines. Load errors hide queue numbers and show a retry; a number already called by someone else is explained in a dashed note. Lanes and panels stack below 760px of dashboard width, and call buttons go full width on phones.

The admin dashboard adds "Pelayanan berjalan" below the queue summary: the same ivory service rows as the CS desk (number and lane, CS name, chips for desk, tablet, stage and elapsed time) in a two-column grid on wide screens, six rows with a "Tampilkan semua" toggle, and a secondary "Alihkan" button that opens the transfer card prefilled. The summary's "Sesi dibuka" card notes the number of cancelled services.

The CS-only Pelanggan page (rail icon: ID card) follows the admin workspace: an ivory search panel (field type, value, gold search, "Tampilkan semua"), then one ivory panel listing customers as rows of identity (name, phone, masked NIK with a text-style Tampilkan/Sembunyikan toggle), visit count with a champagne "Pelanggan kembali" pill when there is more than one visit, and a disclosure listing visits with "Buka sesi" links. Rows stack into one column on phones. In a session, a cancelled service shows a soft red banner (time and reason) above the session, where only saving controls are disabled (reload, paging and navigation stay usable); the ticket list labels it "Pelayanan dibatalkan" with a "Lihat sesi" button and no recall, and visit lists add a dark red "Dibatalkan" word; and the cancel action is a red text link at the end of the session that opens a red-tinted panel with a reason field and a solid red confirm button. "Rekening pelanggan" is an ivory panel after the transaction type, shown when the customer sells, and kept visible with a quiet note while stored account data remains after the transaction type changes. "Profil pelanggan" carries the same pill beside its heading and an ivory "Kunjungan sebelumnya" box above the identity fields; the Data awal form follows directly after it. Name and phone carry a small amber "(wajib)" marker, and an amber "Identitas belum lengkap" pill sits beside the heading until both are saved. WhatsApp consent is an ivory bordered group of three radios (Bersedia, Tidak bersedia, Belum ditanyakan) in gold accent, with the recorded time underneath. Data awal uses selects with fixed options; choosing "Lainnya" reveals a short detail field. The Pelanggan list shows the WhatsApp answer under the phone, in green when the customer agreed. When an earlier visit has a WhatsApp answer, the consent group shows it as a quiet informational line; the current visit is still asked. Pelayanan aktif on the CS dashboard adds an amber "Identitas belum lengkap" chip to sessions without a saved name and phone, and lists services by most recent activity. The consent group quotes the standard WhatsApp question in a warm champagne block so the CS can read it aloud. Erasing a customer's identity is deliberately quiet to reach and loud to confirm: a red text link inside the visit details opens a pale red panel stating exactly what is removed, a required reason, and a solid red "Hapus identitas permanen" button beside Batal; a green confirmation line appears above the list afterwards. The Pelanggan form stays disabled with "Memuat pelanggan…" until the first list arrives, so the page never flashes a false empty state. The login button stays disabled until the page has hydrated.

The customer kiosk uses locally hosted Playfair Display for its brand and headings, and Manrope for interface text. Its navy header aligns the brand and staff control with the kiosk content and uses a restrained gold divider. The customer kiosk uses a centered serif heading, two subtle Safar-symbol watermarks on larger screens, with a smaller mark at the upper left and a larger mark at the lower right, and two equally prominent touch targets with broad areas showing the supplied gold-bar and jewelry images and gold action strips. The watermark is decorative, excluded from printing, and hidden on small screens. Choices stay side by side on tablet portrait screens and stack on narrow screens. The ticket emphasizes its number, places print recovery guidance before the actions, and explains that Selesai returns to the start. Print remains the primary action, while connection and uncertain-request states retain their existing behavior. Print styling remains independent of the screen layout.

The remaining reference below was captured from the previous React/Next.js implementation. Its component paths, Tailwind utilities, fonts, and `useEffect` guidance do not describe the current SvelteKit code and should not be treated as current implementation instructions. Preserve the Safar brand assets and verify the actual Svelte components when extending this dashboard.

## Design tokens

Defined in `src/app/globals.css` under `@theme inline`. Use utilities (e.g. `bg-surface`, `text-text-muted`), never raw hex in components unless a value does not exist yet.

| Token | Value | Role |
|---|---|---|
| `gold` | `#c89116` | Primary accent / brand |
| `gold-light` | `#f5d061` | Hover for solid-gold buttons |
| `gold-dark` | `#9b7110` | Text on gold tints / outline buttons |
| `surface` | `#f8f6f0` | Content area background (warm cream) |
| `surface-alt` | `#f2efe7` | Secondary neutral layer |
| `border` | `#e8e4d8` | Hairline borders |
| `text` | `#1a1a1a` | Primary text |
| `text-muted` | `#6b6b6b` | Secondary text / labels |
| `text-light` | `#9ca3af` | Tertiary / disabled |
| `footer` | `#111111` | Dark surfaces (footer, hero bg) |
| `footer-text` | `#a3a3a3` | Muted on dark |
| `sidebar` | `#17130f` | Dark sidebar background |

### Fonts
- `font-serif` → **Playfair Display** — page/section titles and large numeric (KPI) values only. Never for UI labels or body.
- `font-sans` → **Geist Sans** — everything else (labels, body, data, buttons).
- `font-mono` → Geist Mono — code/IDs only (e.g. widget ID).

## Radius scale

- Cards / panels / table wrappers: **`rounded-xl`** (never `rounded-2xl`).
- Inner boxes, inputs, buttons: **`rounded-lg`**.
- Badges / pills / avatars: **`rounded-full`**.
- Sharp corners are the default language; do not reintroduce large rounding.

## Shadows

- Cards: **no shadow** — rely on hairline `border-border/60`.
- Overlays (modals): `shadow-lg` (elevation is reserved for overlays).
- Never `shadow-md`/`shadow-2xl` on cards; never colored glow (`shadow-gold/*`).

## Buttons

| Kind | Classes |
|---|---|
| Primary | `rounded-lg bg-gold px-* py-* text-sm font-semibold text-[#1a1a1a] hover:bg-gold-light` |
| Outline (gold) | `rounded-lg border border-gold/40 text-gold-dark hover:bg-gold/5` |
| Neutral | `rounded-lg border border-border/60 text-text-muted hover:bg-surface` |
| Destructive | `rounded-lg bg-red-500 text-white hover:bg-red-600` |
| Focus ring (buttons) | `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/40 focus-visible:ring-offset-2` |
| Focus ring (inputs) | `focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold/30` |

- Primary actions use **solid gold + dark text** (high contrast), NOT `gold-gradient-bg` with white text.
- `gold-gradient-bg` / `gold-gradient-text` are public-site brand elements only (hero CTA, gradient headline). Do not use them inside admin UI.

## Typography conventions

- Page title: `font-serif text-2xl font-semibold` (one `<h1>` per page).
- Section title: `font-serif text-lg font-semibold`.
- Field/section label (small caps): `text-xs font-semibold uppercase tracking-wider text-text-muted`.
- Numeric data (prices, quantities, KPIs, tables): always add **`tabular-nums`**.

## Layout / shell

- **Sidebar** (`AdminSidebar.tsx`): dark `bg-sidebar`, border `border-white/10`. Brand header `h-[72px]`. Nav grouped into sections with small caps labels: *Utama*, *Transaksi*, *Inventori*, *Pengelolaan*. Active item = `bg-gold/15 text-gold-light` + `aria-current="page"`.
- **Topbar** (`(admin)/layout.tsx`): sticky `h-[72px]` (aligns with sidebar brand header), `bg-white/85 backdrop-blur-md`, border `border-border/60`. Breadcrumb `{Group} › {Title}` from `pageMeta` map. Right side = avatar (initial) + name (email local part) + role badge.
- **Content**: `main` padding `p-4 md:p-6 lg:p-8`, background `bg-surface`.

## State patterns

- **Loading**: `AdminSkeleton` (admin dashboard) or centered spinner for quick fetches. Never a spinner in the middle of content.
- **Empty**: centered muted text inside the table (`colSpan`), e.g. "Belum ada data …".
- **Error**: red banner (`rounded-lg border-red-200 bg-red-50 text-red-600`) or a full error state with a retry button.
- **Data fetch in `useEffect`**: inline `async function load()` inside the effect with a `cancelled` guard, and a `reloadKey` state for refetch after mutations. Do NOT call an external function that synchronously calls `setState` (React Compiler `react-hooks/set-state-in-effect`).

## Component vocabulary

- Modal: `rounded-xl border border-border/60 bg-white shadow-lg`, header `border-b border-border/40`, footer `border-t border-border/40 rounded-b-xl`.
- Table: wrapper `overflow-hidden rounded-xl border border-border/60 bg-white`, header row `bg-surface/50 text-xs font-semibold uppercase tracking-wider text-text-muted`, rows `divide-y divide-border/30`.
- Badge (status): `rounded-full px-2 py-0.5 text-xs font-medium` with semantic colors (emerald = ok/active, amber = warning, red = danger). Never color as the only signal — pair with text.

The queue TV shares the kiosk?s locally hosted Playfair Display and Manrope typography, navy header, and gold divider. Queue numbers and operational text use Manrope for legibility. The queue TV uses a viewport-height layout: a compact navy header holds the brand and audio control; two equal lane panels use a fixed light color per lane so customers can tell them apart at a distance: Logam mulia uses light gold (#f6e7b4) with a gold title band (#c89116, navy text), and Perhiasan uses light sapphire (#dbe4f5) with a sapphire title band (#2f4f8f, ivory text). Gold and sapphire stay distinguishable for red-green color vision deficiencies, and color is never the only signal: each band also shows the lane name, its icon and its LM or P prefix. Panel color no longer indicates call state; a lane without a call shows the clock icon and "Belum ada panggilan" instead of the number. Panels emphasize the last called number in navy and show the next waiting numbers in individual tinted boxes. The called number scales with the viewport (up to 10vw or 20vh), and panel labels are about 30px at 1080p for reading at a distance. When the last called number has an active desk, "Silakan menuju" and the desk label appear under it in a band-colored tag. When a lane's last called number changes, the panel holds an inset ring in its band color and the label changes to a band-colored "Panggilan baru" tag for eight seconds; the ring pulses three times and the number scales in, and both animations are removed under reduced motion while the ring and tag remain. Only a number the screen has not shown before that day is highlighted: the first load, a recall, and an older call that reappears after the latest one is marked absent are not. The set of shown numbers resets on a new Jakarta service day. When a desk is assigned to a number still on call, the audio repeats the number and names the desk; the desk form tells staff that the label is public and spoken. Once audio is active, the header shows only a small status and an icon button to turn it off; before activation the full labeled button stays. A warm price strip shows one published price at a time, rotating every ten seconds with a position indicator; while loading, offline or unpublished it collapses to a single line. Below 700px the LM/P tag hides and waiting boxes wrap without breaking numbers. Loading and connection errors remain visible, and stale queue and price information stays hidden when its update fails. The target is a 16:9 TV at 720p or 1080p; validate legibility, full values and overflow on the actual device.

Kiosk and queue TV use consistent inline SVG line icons alongside text for staff, queue actions, password visibility, audio and connection status. Icons are decorative to assistive technology; text and status remain available independently.
