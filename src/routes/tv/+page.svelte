<script lang="ts">
	import { onMount } from 'svelte';
	import QueueAudio from './QueueAudio.svelte';
	import QueueIcon from '#lib/QueueIcon.svelte';
	import { nextPriceIndex } from './price-rotation';
	import { formatAmount } from './price-format';
	import { groupPages, priceGroups, type TvGroups } from './price-pages';
	import { priceStamp, wibDay } from './price-stamp';
	import type { PublicGroups, PublicRow } from '../../lib/reference-price-formula';
	import { detectNewCalls, serviceDay, type SeenCalls } from './call-highlight';
	import logo from '#lib/assets/safar-logo.webp';
	type Ticket = { lane: 'lm' | 'perhiasan'; number: number; status: 'waiting' | 'called'; desk?: string; recalls?: number; waiting_total?: number };
	// Each recall is its own call on screen: the number with its recall count.
	const callKey = (ticket: Ticket) => ticket.recalls ? `${ticket.number}#${ticket.recalls}` : ticket.number;
	const HIGHLIGHT_MS = 8000;
	let tickets = $state<Ticket[]>([]);
	let fresh = $state<Record<string, boolean>>({});
	let connectionState = $state<'loading' | 'ready' | 'offline'>('loading');
	let prices = $state<{ published_at: string; entries: { name: string; unit: string; amount: string }[]; groups?: PublicGroups | null; tv_groups?: PublicGroups | null; tv_market?: PublicRow[] } | null>(null);
	let priceState = $state<'loading' | 'ready' | 'offline'>('loading');
	// The TV has its own choice of prices (tv_groups, set in "Atur tampilan"); older publications use the website's groups.
	// A list published from the formula shows as the daily sheet's three lists side by side: logam mulia sell per piece
	// by weight, logam mulia buyback per gram, jewelry buyback per gram; short 720p/768p screens show one list at a time.
	// A list typed by hand keeps the cards: up to six at once (four on short screens). Anything longer turns over page by
	// page every ten seconds.
	let short = $state(false);
	let pageSize = $derived(short ? 4 : 6);
	let priceIndex = $state(0);
	// The market rows chosen for the TV in "Tampilan harga" (none by default) follow as a fourth list, or as cards after
	// a hand-typed list.
	const shownGroups = (): TvGroups | null => { const list = prices?.tv_groups ?? prices?.groups; return list && (list.sell?.length || list.buyback?.length || list.jewelry?.length) ? { ...list, market: prices?.tv_market ?? [] } : null; };
	const shownEntries = () => (prices ? [...prices.entries, ...(prices.tv_market ?? []).map((row) => ({ name: row.label, unit: 'gram', amount: row.amount }))] : []);
	// Read when the rotation starts and on every turn, so it always counts the pages of the list on screen now.
	const countPages = () => { const current = shownGroups(); return current ? groupPages(current, short).length : prices ? Math.ceil(shownEntries().length / (short ? 4 : 6)) : 0; };
	let groups = $derived(shownGroups());
	let groupedPages = $derived(groups ? groupPages(groups, short) : null);
	let pageCount = $derived(countPages());
	let currentPage = $derived(priceIndex % Math.max(pageCount, 1));
	let pricePage = $derived(prices && !groupedPages ? shownEntries().slice(currentPage * pageSize, currentPage * pageSize + pageSize) : []);
	let groupPage = $derived(groupedPages?.[currentPage] ?? null);
	let hasPrices = $derived(Boolean(groupPage || pricePage.length));
	// Every amount on a page shares one size, scaled so the longest amount on that page fits on one line.
	let amountLength = $derived(Math.max(0, ...pricePage.map((entry) => formatAmount(entry.amount).length)));
	const clockDate = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
	const clockTime = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
	let today = $state(''), time = $state(''), todayWib = $state('');
	let stamp = $derived(prices ? priceStamp(prices.published_at, todayWib) : null);
	let lastQueueUpdate = $state('');
	let lanes = [{ id: 'lm', name: 'Logam mulia', prefix: 'LM' }, { id: 'perhiasan', name: 'Perhiasan', prefix: 'P' }] as const;
	const format = (prefix: string, number: number) => `${prefix}-${String(number).padStart(3, '0')}`;
	onMount(() => {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout>;
		let priceTimer: ReturnType<typeof setTimeout>;
		let rotation: ReturnType<typeof setInterval>;
		// A clock tells waiting customers the time and shows staff at a glance that the screen has not frozen.
		const tick = () => { const now = new Date(); today = clockDate.format(now); time = clockTime.format(now); todayWib = wibDay(now); };
		tick();
		const clock = setInterval(tick, 1000);
		function restartRotation() {
			clearInterval(rotation); priceIndex = 0;
			if (countPages() > 1) rotation = setInterval(() => { priceIndex = nextPriceIndex(priceIndex, countPages()); }, 10000);
		}
		const shortQuery = globalThis.matchMedia?.('(max-height: 800px)');
		const fitPage = () => { const next = Boolean(shortQuery?.matches); if (next !== short) { short = next; restartRotation(); } };
		fitPage();
		shortQuery?.addEventListener('change', fitPage);
		// The first successful load is the baseline, so opening the screen never flashes an old call.
		let seenCalls: SeenCalls | null = null;
		const highlightTimers: Record<string, ReturnType<typeof setTimeout>> = {};
		function markNewCalls(next: Ticket[]) {
			const called = Object.fromEntries(lanes.map((lane) => { const ticket = next.find((entry) => entry.lane === lane.id && entry.status === 'called'); return [lane.id, ticket ? callKey(ticket) : undefined]; }));
			const result = detectNewCalls(seenCalls, called, serviceDay());
			seenCalls = result.seen;
			for (const lane of result.lanes) {
				clearTimeout(highlightTimers[lane]);
				fresh = { ...fresh, [lane]: true };
				highlightTimers[lane] = setTimeout(() => { fresh = { ...fresh, [lane]: false }; }, HIGHLIGHT_MS);
			}
		}
		async function refreshPrices() {
			try {
				const response = await fetch('/api/reference-prices', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
				if (!response.ok) throw new Error('Unavailable');
				const next = await response.json();
				if (!stopped) {
					// A new publication or a new choice of prices starts again at the first page.
					const choice = (value: typeof prices) => JSON.stringify(value ? [value.published_at, value.tv_groups ?? value.groups ?? value.entries, value.tv_market ?? []] : null);
					const changed = choice(prices) !== choice(next) || priceState !== 'ready';
					prices = next; priceState = 'ready';
					if (changed) restartRotation();
				}
			} catch { if (!stopped) { clearInterval(rotation); prices = null; priceState = 'offline'; } }
			if (!stopped) priceTimer = setTimeout(refreshPrices, 5000);
		}
		async function refresh() {
			try {
				const response = await fetch('/api/queue-display', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
				if (!response.ok) throw new Error('Unavailable');
				const next: Ticket[] = await response.json();
				if (!stopped) { markNewCalls(next); tickets = next; connectionState = 'ready'; lastQueueUpdate = clockTime.format(new Date()); }
			} catch { if (!stopped) connectionState = 'offline'; }
			if (!stopped) timer = setTimeout(refresh, 5000);
		}
		void refresh();
		void refreshPrices();
		return () => { stopped = true; clearTimeout(timer); clearTimeout(priceTimer); clearInterval(rotation); clearInterval(clock); shortQuery?.removeEventListener('change', fitPage); Object.values(highlightTimers).forEach(clearTimeout); };
	});
</script>

<svelte:head><title>TV antrean | Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<header>
		<div class="brand"><img src={logo} alt="" /><strong>Safar Gold</strong><span class="divider" aria-hidden="true"></span><span>Informasi antrean</span></div>
		<div class="header-side">
			{#if time}<p class="clock"><span class="clock-date">{today}</span><strong>{time} WIB</strong></p>{/if}
			<QueueAudio />
		</div>
	</header>
	<div class="content">
		{#if connectionState === 'loading'}
			<p class="notice" role="status">Memuat antrean...</p>
		{:else if connectionState === 'offline'}
			<div class="notice" role="alert"><QueueIcon name="wifi-off" /><p><strong>Antrean belum dapat diperbarui.</strong> Periksa koneksi; layar akan mencoba kembali.</p>{#if lastQueueUpdate}<p class="notice-time">Terakhir diperbarui pukul {lastQueueUpdate} WIB</p>{/if}</div>
		{:else}
			<div class="lanes" aria-label="Nomor antrean">
				{#each lanes as lane}
					{@const called = tickets.find((ticket) => ticket.lane === lane.id && ticket.status === 'called')}
					{@const waiting = tickets.filter((ticket) => ticket.lane === lane.id && ticket.status === 'waiting')}
					{@const waitingTotal = Math.max(waiting.length, waiting[0]?.waiting_total ?? 0)}
					<section class="lane lane-{lane.id}" class:fresh={!!called && fresh[lane.id]} aria-label={lane.name}>
						<h1><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{#if lane.id === 'lm'}<path d="M7.5 11 9 6h6l1.5 5Zm-5 7L4 13h6l1.5 5Zm10 0 1.5-5h6l1.5 5Z" />{:else}<circle cx="12" cy="15" r="6" /><path d="M9 5.5 10.5 3h3L15 5.5 12 9Z" />{/if}</svg>{lane.name}<span class="prefix" aria-hidden="true">{lane.prefix}</span></h1>
						<div class="call">{#if called}<p class="label">{fresh[lane.id] ? (called.recalls ? 'Panggilan ulang' : 'Panggilan baru') : 'Panggilan terakhir'}</p>{#key callKey(called)}<p class="number">{format(lane.prefix, called.number)}</p>{/key}{#if called.desk}<p class="desk" style:--desk-len={called.desk.length}><span>Silakan menuju</span> <strong>{called.desk}</strong></p>{/if}{:else}<p class="number empty"><QueueIcon name="clock" /> <span>Belum ada panggilan</span></p><p class="hint">Silakan ambil nomor di kiosk</p>{/if}</div>
						<div class="next"><div class="next-heading"><p class="label">Nomor berikutnya</p>{#if waitingTotal}<p class="count">{waitingTotal} orang menunggu</p>{/if}</div><div class="waiting">{#if waiting.length}{#each waiting as ticket, index}<span class:first={index === 0}>{format(lane.prefix, ticket.number)}</span>{/each}{:else}<span class="no-waiting">Belum ada antrean</span>{/if}</div></div>
					</section>
				{/each}
			</div>
		{/if}
		<section class="prices" class:compact={priceState !== 'ready' || !hasPrices} aria-label="Harga acuan">
			<div class="price-heading"><h2>Harga acuan</h2>
				{#if prices && priceState === 'ready' && hasPrices && stamp}<p><span class:stale={stamp.stale}>{stamp.text}</span>{#if pageCount > 1}<span class="price-count">Halaman {priceIndex % pageCount + 1} dari {pageCount}</span>{/if}</p>{/if}
			</div>
			{#if priceState === 'loading'}<p class="price-message">Memuat harga...</p>
			{:else if priceState === 'offline'}<p class="price-message" role="alert"><QueueIcon name="wifi-off" /> Harga belum dapat diperbarui. Periksa koneksi.</p>
			{:else if !prices || !hasPrices}<p class="price-message">Harga acuan belum dipublikasikan.</p>
			{:else if groupPage}
				{@const columns = groupPage.length === 1 ? 4 : 1}
				<div class="price-groups" style:--groups={groupPage.length}>
					{#each groupPage as group (group.key)}
						{@const info = priceGroups.find((item) => item.key === group.key)!}
						<section class="price-group group-{group.key}" aria-label={`${info.title} ${info.unit}`}>
							<h3>{info.title} <span>{info.unit}</span></h3>
							<ul class="group-list" style:--rows={Math.ceil(group.rows.length / columns)} style:--list-columns={columns}>
								{#each group.rows as row, index (`${priceIndex}-${index}`)}<li><span class="row-label">{row.label}</span><span class="group-amount"><span class="price-currency">Rp</span> {formatAmount(row.amount)}</span></li>{/each}
							</ul>
						</section>
					{/each}
				</div>
			{:else}
				<ul class="price-board" style:--columns={pricePage.length} style:--amount-len={amountLength}>
					{#each pricePage as entry, index (`${priceIndex}-${index}`)}<li class="price-entry"><span class="price-name">{entry.name}</span><strong class="price-amount"><span class="price-currency">Rp</span> {formatAmount(entry.amount)}</strong><span class="price-unit">per {entry.unit}</span></li>{/each}
				</ul>
			{/if}
		</section>
	</div>
</main>

<style>
	@font-face { font-family: 'Safar Playfair'; src: url('../../lib/assets/fonts/playfair-display-latin.woff2') format('woff2'); font-style: normal; font-weight: 600 700; font-display: swap; }
	@font-face { font-family: 'Safar Manrope'; src: url('../../lib/assets/fonts/manrope-latin.woff2') format('woff2'); font-style: normal; font-weight: 400 700; font-display: swap; }
	:global(*) { box-sizing: border-box; }
	:global(body) { margin: 0; background: #152534; font-family: 'Safar Manrope', system-ui, sans-serif; }
	main { height: 100dvh; display: grid; grid-template-rows: auto minmax(0, 1fr); overflow: hidden; background: #f8f6f0; color: #202b3a; }
	main ::selection { background: #c89116; color: #182332; }
	header { min-height: 66px; display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 10px clamp(20px, 3vw, 48px); border-bottom: 1px solid #a78a4d; background: #152534; color: #fff9ef; }
	.brand { display: flex; align-items: center; gap: 14px; min-width: 0; font-size: clamp(1.1rem, 1.8vw, 1.8rem); }
	.brand strong { font-family: 'Safar Playfair', Georgia, serif; font-weight: 700; white-space: nowrap; }
	.brand img { width: clamp(34px, 3vw, 48px); height: clamp(34px, 3vw, 48px); object-fit: contain; }
	.brand span:not(.divider) { color: #e5d7bf; }
	.divider { height: 28px; width: 1px; background: #768293; }
	.header-side { min-width: 0; display: flex; align-items: center; gap: clamp(16px, 2vw, 32px); }
	.clock { display: flex; align-items: baseline; gap: 12px; margin: 0; color: #e5d7bf; font-size: clamp(1rem, 1.25vw, 1.45rem); font-variant-numeric: tabular-nums; white-space: nowrap; }
	.clock strong { color: #fff9ef; font-size: 1.25em; font-weight: 700; }
	.content { min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr) auto; gap: clamp(10px, 1.5vh, 18px); padding: clamp(12px, 2vh, 24px) clamp(20px, 3vw, 48px); }
	.lanes { min-height: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: clamp(10px, 1.5vw, 20px); }
	.lane { --pad: clamp(16px, 2.4vw, 32px); min-width: 0; min-height: 0; display: flex; flex-direction: column; overflow: hidden; border: 1px solid var(--lane-line); border-radius: 14px; background: var(--lane-bg); color: #182332; }
	/* Light lanes on the warm ivory page: each lane keeps its color (gold or sapphire) in the band, body and chips; text stays navy. */
	.lane-lm { --lane-bg: #f6e7b4; --lane-band: #c89116; --lane-band-text: #182332; --lane-line: #c9a24b; --lane-muted: #5b4a1d; --lane-chip: #fbf1cf; --lane-accent: #7a5a10; }
	.lane-perhiasan { --lane-bg: #dbe4f5; --lane-band: #2f4f8f; --lane-band-text: #fff9ef; --lane-line: #7f97c6; --lane-muted: #2c3f66; --lane-chip: #ebf0fa; --lane-accent: #2f4f8f; }
	.lane h1 { display: flex; align-items: center; gap: 12px; margin: 0; padding: clamp(10px, 1.4vw, 20px) var(--pad); background: var(--lane-band); color: var(--lane-band-text); font-family: 'Safar Playfair', Georgia, serif; font-size: clamp(1.4rem, 2.8vw, 3rem); } .lane h1 svg { flex: none; width: clamp(40px, 4vw, 68px); height: clamp(40px, 4vw, 68px); }
	.prefix { margin-left: auto; padding: .15em .5em; border-radius: 6px; background: var(--lane-band-text); color: var(--lane-band); font-family: 'Safar Manrope', system-ui, sans-serif; font-size: .55em; font-weight: 700; line-height: 1.2; }
	/* The call area is a size container: the number, label and desk scale to the room left in the lane, so a long desk
	   name or a short 720p screen never pushes them over the "Nomor berikutnya" line. */
	.call { container-type: size; flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 0 var(--pad); text-align: center; }
	.label { margin: 0 0 8px; color: var(--lane-muted); font-size: clamp(1.1rem, 1.6vw, 2rem); }
	.call .label { margin-bottom: min(8px, 1.5cqh); font-size: max(1rem, min(clamp(1.1rem, 1.6vw, 2rem), 7cqh)); }
	.number { margin: 0; color: #182332; font-size: clamp(2.6rem, min(22cqi, 40cqh), 12rem); line-height: 1.08; font-weight: 750; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
	.number.empty { display: flex; flex-direction: column; align-items: center; gap: clamp(8px, 1.5vh, 16px); color: #182332; font-size: clamp(1.2rem, 2.1vw, 2.4rem); font-weight: 650; } .number.empty :global(svg) { width: clamp(56px, 6vw, 100px); height: clamp(56px, 6vw, 100px); color: var(--lane-accent); }
	.hint { margin: min(14px, 2.5cqh) 0 0; color: var(--lane-muted); font-size: max(1rem, min(clamp(1rem, 1.6vw, 1.9rem), 7cqh)); }
	.desk { max-width: 100%; display: flex; flex-direction: column; align-items: center; gap: min(6px, 1cqh); margin: min(20px, 3cqh) 0 0; color: var(--lane-muted); font-size: max(1.05rem, min(clamp(1.2rem, 2.2vw, 2.6rem), 8cqh)); font-weight: 600; line-height: 1.3; }
	/* The desk name keeps one line; its size shrinks with its length (up to 40 characters) to fit the panel. */
	.desk strong { max-width: 100%; overflow: hidden; padding: .05em .45em; border-radius: 8px; background: var(--lane-band); color: var(--lane-band-text); font-size: max(1rem, min(clamp(1.2rem, 2.2vw, 2.6rem), 9cqh, calc(92cqi / (var(--desk-len, 10) * .6 + 1)))); font-weight: 750; white-space: nowrap; text-overflow: ellipsis; }
	/* A new call holds a ring in the lane's band color and a "Panggilan baru" label for a few seconds; motion only reinforces it. */
	.lane.fresh { box-shadow: inset 0 0 0 6px var(--lane-band); animation: call-ring 1s cubic-bezier(.16, 1, .3, 1) 3; }
	.fresh .call .label { padding: .15em .7em; border-radius: 999px; background: var(--lane-band); color: var(--lane-band-text); font-weight: 700; }
	.fresh .number { animation: number-in .7s cubic-bezier(.16, 1, .3, 1); }
	@keyframes call-ring { from { box-shadow: inset 0 0 0 18px var(--lane-band); } to { box-shadow: inset 0 0 0 6px var(--lane-band); } }
	@keyframes number-in { from { transform: scale(.9); opacity: .35; } to { transform: none; opacity: 1; } }
	@media (prefers-reduced-motion: reduce) { .lane.fresh, .fresh .number { animation: none; } }
	.next { margin: 0 var(--pad); padding: clamp(10px, 2vh, 20px) 0 var(--pad); border-top: 1px solid var(--lane-line); }
	.next-heading { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 16px; margin-bottom: 8px; } .next-heading .label { margin: 0; }
	.count { margin: 0; color: var(--lane-accent); font-size: clamp(1rem, 1.5vw, 1.8rem); font-weight: 700; font-variant-numeric: tabular-nums; }
	.waiting { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: clamp(6px, .6vw, 10px); margin: 0; font-size: clamp(.95rem, 1.75vw, 1.9rem); line-height: 1.2; font-weight: 650; font-variant-numeric: tabular-nums; } .waiting span { min-width: 0; padding: clamp(8px, 1.2vh, 14px) 3px; border: 1px solid var(--lane-line); border-radius: 8px; background: var(--lane-chip); color: #182332; text-align: center; overflow-wrap: anywhere; } .waiting .first { border: 2px solid var(--lane-band); color: var(--lane-accent); font-weight: 750; } .waiting .no-waiting { grid-column: 1 / -1; border: 0; background: none; padding-left: 0; color: var(--lane-muted); text-align: left; font-weight: 400; }
	/* Without a fresh queue the lanes stay hidden (no stale numbers); a calm centered panel says why and since when. */
	.notice { align-self: center; justify-self: center; max-width: min(100%, 960px); display: grid; justify-items: center; gap: clamp(8px, 1.5vh, 16px); padding: clamp(24px, 4vw, 56px); border: 1px solid #ded6c8; border-radius: 14px; background: #fffcf6; color: #202b3a; font-size: clamp(1.25rem, 2vw, 2rem); text-align: center; }
	.notice p { margin: 0; line-height: 1.35; } .notice strong { color: #8e1e1e; }
	.notice :global(svg) { width: clamp(48px, 5vw, 84px); height: clamp(48px, 5vw, 84px); color: #8e1e1e; }
	.notice .notice-time { color: #5c6470; font-size: .75em; font-variant-numeric: tabular-nums; }
	/* The price board: a navy band under the lanes with one card per price, read from across the room. */
	.prices { container-type: inline-size; min-width: 0; display: grid; gap: clamp(8px, 1.2vh, 14px); padding: clamp(10px, 1.6vh, 20px) clamp(14px, 2vw, 28px); border: 1px solid #a78a4d; border-radius: 14px; background: #152534; color: #fff9ef; }
	.prices.compact { grid-template-columns: minmax(150px, 24%) minmax(0, 1fr); align-items: center; gap: 20px; padding-block: clamp(8px, .8vw, 12px); border-color: #ded6c8; background: #fffcf6; color: #202b3a; }
	.price-heading { min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 20px; }
	.price-heading h2 { margin: 0; font-family: 'Safar Playfair', Georgia, serif; font-size: clamp(1.15rem, 1.8vw, 1.9rem); }
	.price-heading p { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 0; color: #c9d1db; font-size: clamp(.9rem, 1.05vw, 1.25rem); }
	/* Prices of an earlier day stay readable but are marked in the notice amber. */
	.price-heading .stale { color: #f2c48a; font-weight: 700; }
	.price-count { color: #f0d79c; font-variant-numeric: tabular-nums; white-space: nowrap; }
	.price-message { margin: 0; color: #5c6470; font-size: clamp(1rem, 1.4vw, 1.4rem); }
	.price-board { min-width: 0; display: grid; grid-template-columns: repeat(var(--columns), minmax(0, 1fr)); grid-auto-rows: auto; gap: clamp(8px, 1vw, 14px); margin: 0; padding: 0; list-style: none; }
	/* Cards share the board's rows (subgrid): a two-line name lowers every amount on the page together, so they line up. */
	.price-entry { min-width: 0; display: grid; grid-row: span 3; grid-template-rows: subgrid; align-content: start; gap: 4px; padding: clamp(8px, 1.4vh, 16px) clamp(10px, 1.2vw, 18px); border: 1px solid #3d5266; border-radius: 10px; background: #1f3346; }
	.price-name { display: -webkit-box; overflow: hidden; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; color: #e5d7bf; font-size: clamp(.85rem, 1.2vw, 1.35rem); font-weight: 600; line-height: 1.25; overflow-wrap: anywhere; }
	/* The amount is the largest text on the card; every card on a page shares the size the longest amount allows
	   (a card's text width is about 86% of the board width divided by the number of cards). */
	.price-amount { display: -webkit-box; overflow: hidden; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; color: #f0d79c; font-size: clamp(1rem, min(calc(100cqi / var(--columns, 6) * .86 / (var(--amount-len, 12) * .62 + 1.5)), 4.6vh), 2.6rem); font-weight: 750; line-height: 1.15; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
	.price-currency { color: #e5d7bf; font-size: .6em; font-weight: 650; }
	.price-unit { overflow: hidden; color: #c3cbd5; font-size: clamp(.85rem, 1.05vw, 1.2rem); white-space: nowrap; text-overflow: ellipsis; }
	/* Formula prices: the daily sheet's lists side by side, each topped by a strip in its colour (gold for logam mulia,
	   sapphire for jewelry), label left and amount right on ruled rows. */
	.price-groups { min-width: 0; display: grid; grid-template-columns: repeat(var(--groups), minmax(0, 1fr)); gap: clamp(10px, 1.5vw, 20px); }
	.price-group { min-width: 0; display: grid; align-content: start; gap: clamp(4px, .6vh, 8px); padding: clamp(8px, 1.1vh, 14px) clamp(12px, 1.4vw, 20px); border: 1px solid #3d5266; border-radius: 10px; background-color: #1f3346; background-image: linear-gradient(var(--group-band), var(--group-band)); background-size: 100% 4px; background-repeat: no-repeat; }
	.group-sell, .group-buyback { --group-band: #c89116; --group-accent: #f0d79c; }
	.group-jewelry { --group-band: #3a5ea6; --group-accent: #a9c0f0; }
	.group-market { --group-band: #8a99ab; --group-accent: #d5dde6; }
	.price-group h3 { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 12px; margin: 0; color: #fff9ef; font-family: 'Safar Playfair', Georgia, serif; font-size: clamp(1.05rem, 1.4vw, 1.6rem); }
	.price-group h3 span { color: var(--group-accent); font-family: 'Safar Manrope', system-ui, sans-serif; font-size: .7em; font-weight: 600; }
	.group-list { display: grid; grid-template-columns: repeat(var(--list-columns), minmax(0, 1fr)); grid-template-rows: repeat(var(--rows), auto); grid-auto-flow: column; column-gap: clamp(16px, 2.4vw, 40px); margin: 0; padding: 0; list-style: none; font-variant-numeric: tabular-nums; }
	.group-list li { min-width: 0; display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: clamp(2px, .5vh, 6px) 0; border-bottom: 1px solid #304559; }
	.row-label { min-width: 0; overflow: hidden; color: #e5d7bf; font-size: clamp(.95rem, 1.2vw, 1.4rem); font-weight: 600; white-space: nowrap; text-overflow: ellipsis; }
	.group-amount { flex: none; color: #f0d79c; font-size: clamp(1.05rem, min(1.6vw, 3.3vh), 1.9rem); font-weight: 750; line-height: 1.15; white-space: nowrap; }
	/* Short 720p/768p screens keep the queue numbers large: one list at a time, in tighter rows. */
	@media (max-height: 800px) { .prices { gap: 6px; padding-block: 8px; } .price-group { gap: 2px; padding-block: 6px 4px; background-size: 100% 3px; } .group-list li { padding-block: 1px; } .group-amount { font-size: clamp(1rem, 3.3vh, 1.6rem); } .row-label { font-size: clamp(.9rem, 2.6vh, 1.25rem); } }
	@media (max-width: 1100px) { .clock-date { display: none; } }
	@media (max-width: 700px) { header { gap: 8px; padding-inline: 12px; } .clock { display: none; } .brand span:not(.divider), .divider { display: none; } .content { padding-inline: 12px; } .lane { --pad: 12px; } .prefix { display: none; } .number { font-size: 9vw; white-space: nowrap; overflow-wrap: normal; } .waiting { grid-template-columns: repeat(auto-fill, minmax(4.6em, 1fr)); font-size: .85rem; } .waiting span { white-space: nowrap; overflow-wrap: normal; } .prices.compact { grid-template-columns: minmax(0, 1fr); gap: 6px; } .price-board { grid-template-columns: repeat(2, minmax(0, 1fr)); } .price-groups { grid-template-columns: minmax(0, 1fr); } .group-list { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: none; grid-auto-flow: row; } }
</style>
