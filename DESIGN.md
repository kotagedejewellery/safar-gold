# DESIGN.md — Safar Gold "Atelier"

The login page uses a 45/55 split on desktop: a navy brand panel with a restrained Safar watermark and the kiosk's gold-bar image, and a warm ivory form area. On tablet, smaller or short screens, the brand panel becomes a compact header above the single-column form. Playfair Display and Manrope match the kiosk; the form retains its password visibility control and existing authentication states.

Use the labeled drawer at widths up to 900px or viewport heights up to 600px. Its menu scrolls independently so short screens do not clip icon tooltips or hide account actions.

The SvelteKit admin shell uses a full-height rounded midnight navy (#182332) icon rail with the Safar logo, champagne-gold (#e7c77f) active state, accessible icon names, and labels revealed on hover or keyboard focus. The warm ivory (#fffcf5) header stays sticky, shows the current page above its breadcrumb, and includes an account disclosure for the existing password and logout actions. The rail has simple rounded ends and a separated footer for logout. A small chevron identifies categories with a submenu and rotates when expanded. Hover uses a lighter navy field; active destinations use solid gold; an open category uses a thin gold outline and hides its redundant tooltip. The full-height submenu panel joins the rail without a gap: only the outside corners are rounded, forming a single shell with a fine internal divider. It uses a closely related navy, aligns its heading with the brand area, and places other rail tooltips beyond the open panel on hover or keyboard focus; the open category does not repeat its label. Full-width submenu rows use consistent outline icons; the current page has a lighter navy field and a short gold marker, distinct from hover and keyboard focus. Desktop rails have a 12px viewport inset and no maximum height. Navigation groups are Dashboard, Operasional, Pengelolaan, Media, and Administrasi; existing role permissions filter their destinations. Single-destination groups navigate directly. Pengelolaan opens a 240px navy panel (#202e3e) for Harga acuan and Stok manual; direct URLs select and expand the matching group. On tablet and smaller screens the rail becomes a labeled drawer with an expandable submenu. The dashboard fills the available workspace using the same horizontal padding as the other admin pages. The Safar Command dashboard uses an ink navigation rail and a navy report surface with a date filter and warm four-part totals strip. The waiting total receives a warm highlight only when customers are waiting. Service lanes emphasize waiting counts; the pending-inspection panel displays the real total with a neutral empty state or a warm attention state. Administrative links sit in a compact divided navigation surface. Lane bars compare waiting counts against the highest waiting count; both bars remain empty when the maximum is zero and the visible counts remain authoritative. Reports and totals adapt to the actual dashboard content width when the submenu opens; the inspection refresh action sits in its panel heading. Keep status timestamps and distinctions between queue statuses visible; never invent metrics or imply a report is live.

The Antrean, Pengguna, Harga acuan, Stok manual, and Video TV pages use the available workspace with 20?32px horizontal padding. Their headings, warm panels, fields, focus states, and navy primary and ivory secondary controls follow the dashboard visual language through `admin-workspace.css`. Related controls and lists appear side by side when space permits and stack on smaller screens; tables scroll within their wrappers. Antrean keeps the selected service session and today?s queue full width.

Dashboard administrative tasks use the shared `dashboard-controls.css` treatment: warm panels, readable ink headings, consistent 48px controls, clear focus and errors. Session transfer presents its search and tablet-disconnection consequence before confirmation; consent drafts and account security use the same visual language. Empty queue comparisons state explicitly when neither lane is waiting.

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

The queue TV shares the kiosk?s locally hosted Playfair Display and Manrope typography, navy header, and gold divider. Queue numbers and operational text use Manrope for legibility. The queue TV uses a viewport-height layout: a compact navy header holds the brand and audio control; two equal lane panels use ivory for a lane without a call and navy for a lane with a last call, emphasizing the last called number and show the next waiting numbers in individual outlined boxes; a warm price strip shows one published price at a time, rotating every ten seconds with a position indicator. Loading and connection errors remain visible, and stale queue and price information stays hidden when its update fails. The target is a 16:9 TV at 720p or 1080p; validate legibility, full values and overflow on the actual device.

Kiosk and queue TV use consistent inline SVG line icons alongside text for staff, queue actions, password visibility, audio and connection status. Icons are decorative to assistive technology; text and status remain available independently.
