<script lang="ts">
	import { onMount } from 'svelte';
	import QueueAudio from './QueueAudio.svelte';
	import QueueIcon from '#lib/QueueIcon.svelte';
	import { laneNames } from '../../lib/lanes';
	import { formatAmount, formatChange, marketMove } from './price-format';
	import { priceSlides, slideColumns, type TvGroups } from './price-pages';
	import { holding, nextStep, queueStep, slideAt, type CalledNow, type Hold } from './slides';
	import { priceStamp, wibDay } from './price-stamp';
	import type { PublicGroups, PublicRow } from '../../lib/reference-price-formula';
	import { detectNewCalls, serviceDay, type SeenCalls } from './call-highlight';
	import logo from '#lib/assets/safar-logo.webp';
	type Ticket = { lane: 'lm' | 'perhiasan'; number: number; status: 'waiting' | 'called'; desk?: string; recalls?: number; waiting_total?: number; in_service?: boolean };
	// Each recall is its own call on screen: the number with its recall count.
	const callKey = (ticket: Ticket) => ticket.recalls ? `${ticket.number}#${ticket.recalls}` : ticket.number;
	const HIGHLIGHT_MS = 8000;
	let tickets = $state<Ticket[]>([]);
	let fresh = $state<Record<string, boolean>>({});
	let connectionState = $state<'loading' | 'ready' | 'offline'>('loading');
	let prices = $state<{ published_at: string; entries: { name: string; unit: string; amount: string }[]; groups?: PublicGroups | null; tv_groups?: PublicGroups | null; tv_market?: PublicRow[]; tv_timing?: { queueSeconds: number; priceSeconds: number } } | null>(null);
	let priceState = $state<'loading' | 'ready' | 'offline'>('loading');
	// The screen turns between the queue slide and the price slides (queue, price 1, queue, price 2, …), each shown for
	// the time set in "Tampilan harga" (15 and 10 seconds by default). A price slide is one list of the TV's choice
	// (tv_groups; older publications use the website's groups, a hand-typed list its entries), up to twelve gold cards,
	// The market rows chosen for the TV are no slide: they sit in a band under the queue lanes, with their move. A call
	// brings the queue slide back at once and holds it until the CS opens the session (see slides.ts). Without prices
	// the queue slide stays.
	let step = $state(0);
	let hold: Hold | null = null;
	const shownGroups = (): TvGroups | null => { const list = prices?.tv_groups ?? prices?.groups; return list && (list.sell?.length || list.buyback?.length || list.jewelry?.length || list.other?.length) ? list : null; };
	// Plain functions, read on every turn, so the rotation always counts the slides on screen now.
	const currentSlides = () => (prices && priceState === 'ready' ? priceSlides(shownGroups(), prices.entries) : []);
	const timing = () => prices?.tv_timing ?? { queueSeconds: 15, priceSeconds: 10 };
	let slides = $derived(currentSlides());
	let slide = $derived(slideAt(step, slides.length));
	let priceSlide = $derived(slide.kind === 'price' ? slides[slide.index] ?? null : null);
	const clockDate = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
	const clockTime = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
	let today = $state(''), time = $state(''), todayWib = $state('');
	let stamp = $derived(prices ? priceStamp(prices.published_at, todayWib) : null);
	// The market band: the rows chosen for the TV, and when the newest of them was fetched.
	let market = $derived(priceState === 'ready' ? prices?.tv_market ?? [] : []);
	const marketTime = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
	const newestTime = (rows: PublicRow[]) => { const times = rows.map((row) => row.updated_at).filter((value): value is string => !!value).sort(); return times.length ? marketTime.format(new Date(times.at(-1)!)) : ''; };
	let marketUpdated = $derived(newestTime(market));
	let lastQueueUpdate = $state('');
	let lanes = [{ id: 'lm', name: laneNames.lm.full, prefix: laneNames.lm.prefix }, { id: 'perhiasan', name: laneNames.perhiasan.full, prefix: laneNames.perhiasan.prefix }] as const;
	const format = (prefix: string, number: number) => `${prefix}-${String(number).padStart(3, '0')}`;
	onMount(() => {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout>;
		let priceTimer: ReturnType<typeof setTimeout>;
		// A clock tells waiting customers the time and shows staff at a glance that the screen has not frozen.
		const tick = () => { const now = new Date(); today = clockDate.format(now); time = clockTime.format(now); todayWib = wibDay(now); };
		tick();
		const clock = setInterval(tick, 1000);
		// One turn a second: the slide moves on once its time is up, unless a call holds the queue slide.
		let elapsed = 0;
		const calledNow = (): CalledNow => Object.fromEntries(lanes.map((lane) => { const ticket = tickets.find((entry) => entry.lane === lane.id && entry.status === 'called'); return [lane.id, ticket ? { key: String(callKey(ticket)), inService: Boolean(ticket.in_service) } : undefined]; }));
		const turn = setInterval(() => {
			const count = currentSlides().length;
			if (holding(hold, calledNow(), Date.now())) { step = queueStep(step, count); elapsed = 0; return; }
			hold = null;
			elapsed += 1000;
			const current = slideAt(step, count), { queueSeconds, priceSeconds } = timing();
			if (elapsed >= (current.kind === 'queue' ? queueSeconds : priceSeconds) * 1000) { step = nextStep(step, count); elapsed = 0; }
		}, 1000);
		function restartRotation() { step = 0; elapsed = 0; }
		// The first successful load is the baseline, so opening the screen never flashes an old call.
		let seenCalls: SeenCalls | null = null;
		const highlightTimers: Record<string, ReturnType<typeof setTimeout>> = {};
		function markNewCalls(next: Ticket[]) {
			const called = Object.fromEntries(lanes.map((lane) => { const ticket = next.find((entry) => entry.lane === lane.id && entry.status === 'called'); return [lane.id, ticket ? callKey(ticket) : undefined]; }));
			const result = detectNewCalls(seenCalls, called, serviceDay());
			seenCalls = result.seen;
			// A call shows the queue slide at once and holds it (with any lane already held) until its session starts.
			if (result.lanes.length) {
				const kept = hold && holding(hold, calledNow(), Date.now()) ? hold.lanes : {};
				hold = { since: Date.now(), lanes: { ...kept, ...Object.fromEntries(result.lanes.map((lane) => [lane, String(called[lane])])) } };
				step = queueStep(step, currentSlides().length); elapsed = 0;
			}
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
					// A new publication or a new choice of prices starts again from the queue slide; new market values only
					// update the band on the queue slide.
					const choice = (value: typeof prices) => JSON.stringify(value ? [value.published_at, value.tv_groups ?? value.groups ?? value.entries] : null);
					const changed = choice(prices) !== choice(next) || priceState !== 'ready';
					prices = next; priceState = 'ready';
					if (changed) restartRotation();
				}
			} catch { if (!stopped) { prices = null; priceState = 'offline'; restartRotation(); } }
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
		return () => { stopped = true; clearTimeout(timer); clearTimeout(priceTimer); clearInterval(turn); clearInterval(clock); Object.values(highlightTimers).forEach(clearTimeout); };
	});
</script>

<svelte:head><title>TV antrean | Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main class="tv-page">
	<header>
		<div class="brand"><img src={logo} alt="" /><strong>Safar Gold</strong><span class="divider" aria-hidden="true"></span><span>Informasi antrean</span></div>
		<div class="header-side">
			{#if time}<p class="clock"><span class="clock-date">{today}</span><strong>{time} WIB</strong></p>{/if}
			<QueueAudio />
		</div>
	</header>
	<div class="content" class:price-content={!!priceSlide} class:with-market={!priceSlide && connectionState === 'ready' && market.length > 0}>
		{#if priceSlide}
			{@const cards = priceSlide.rows}
			{#key step}
				<section class="price-slide" aria-label={priceSlide.title}>
					<div class="slide-head">
						<div class="slide-title"><p>Pricelist Safar Gold</p><h2>{priceSlide.title}{#if priceSlide.pages > 1}<span class="slide-part">{' '}{priceSlide.page + 1}/{priceSlide.pages}</span>{/if}</h2></div>
						{#if stamp}<p class="update" class:stale={stamp.stale}><span class="update-tag">Update</span><span class="update-text">{stamp.text}</span></p>{/if}
					</div>
					<ul class="cards" style:--cols={slideColumns(cards.length)} style:--rows={Math.ceil(cards.length / slideColumns(cards.length))}>
						{#each cards as card, index (index)}
							{@const move = formatChange(card.change)}
							<li class="card"><span class="card-tab">{card.label}</span><span class="card-value"><span class="card-currency">Rp</span> {formatAmount(card.amount)}</span><span class="card-unit">per {card.unit}{#if move}<span class="card-change {move.trend}"><svg viewBox="0 0 24 24" aria-hidden="true">{#if move.trend === 'up'}<path d="M4 16l5-5 4 4 7-7" /><path d="M14 8h6v6" />{:else}<path d="M4 8l5 5 4-4 7 7" /><path d="M14 16h6v-6" />{/if}</svg>{move.text}</span>{/if}</span></li>
						{/each}
					</ul>
					<div class="slide-foot">
						<p class="queue-strip">
							{#if connectionState !== 'ready'}Antrean sedang diperbarui
							{:else}
								{#each lanes as lane, index (lane.id)}
									{@const called = tickets.find((ticket) => ticket.lane === lane.id && ticket.status === 'called')}
									{#if index}<span class="strip-dot" aria-hidden="true">·</span>{/if}<span><span class="strip-lane">{lane.name}</span> {#if called}<strong>{format(lane.prefix, called.number)}</strong>{#if called.desk}{' '}ke {called.desk}{/if}{:else}belum ada panggilan{/if}</span>
								{/each}
							{/if}
						</p>
						<p class="disclaimer">*Harga tidak mengikat (berubah sewaktu-waktu){#if cards.some((card) => formatChange(card.change))}. Naik dan turun dibandingkan terbitan sebelumnya.{/if}</p>
					</div>
				</section>
			{/key}
		{:else if connectionState === 'loading'}
			<p class="notice" role="status">Memuat antrean...</p>
		{:else if connectionState === 'offline'}
			<div class="notice" role="alert"><QueueIcon name="wifi-off" /><p><strong>Antrean belum dapat diperbarui.</strong> Periksa koneksi; layar akan mencoba kembali.</p>{#if lastQueueUpdate}<p class="notice-time">Terakhir diperbarui pukul {lastQueueUpdate} WIB</p>{/if}</div>
		{:else}
			<div class="lanes" aria-label="Nomor antrean">
				{#each lanes as lane}
					{@const calls = tickets.filter((ticket) => ticket.lane === lane.id && ticket.status === 'called')}
					{@const called = calls[0]}
					{@const onTheWay = calls.slice(1).filter((ticket) => !ticket.in_service)}
					{@const waiting = tickets.filter((ticket) => ticket.lane === lane.id && ticket.status === 'waiting')}
					{@const waitingTotal = Math.max(waiting.length, waiting[0]?.waiting_total ?? 0)}
					<section class="lane lane-{lane.id}" class:fresh={!!called && fresh[lane.id]} aria-label={lane.name}>
						<h1><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{#if lane.id === 'lm'}<path d="M7.5 11 9 6h6l1.5 5Zm-5 7L4 13h6l1.5 5Zm10 0 1.5-5h6l1.5 5Z" />{:else}<circle cx="12" cy="15" r="6" /><path d="M9 5.5 10.5 3h3L15 5.5 12 9Z" />{/if}</svg>{lane.name}<span class="prefix" aria-hidden="true">{lane.prefix}</span></h1>
						<div class="call">{#if called}<p class="label">{fresh[lane.id] ? (called.recalls ? 'Panggilan ulang' : 'Panggilan baru') : 'Panggilan terakhir'}</p>{#key callKey(called)}<p class="number">{format(lane.prefix, called.number)}</p>{/key}{#if called.desk}<p class="desk" style:--desk-len={called.desk.length}><span>Silakan menuju</span> <strong>{called.desk}</strong></p>{/if}{:else}<p class="number empty"><QueueIcon name="clock" /> <span>Belum ada panggilan</span></p><p class="hint">Silakan ambil nomor di kiosk</p>{/if}</div>
						{#if onTheWay.length}<div class="also"><p class="label">Juga dipanggil</p><ul>{#each onTheWay as ticket (ticket.number)}<li><strong>{format(lane.prefix, ticket.number)}</strong>{#if ticket.desk}<span>{ticket.desk}</span>{/if}</li>{/each}</ul></div>{/if}
						<div class="next"><div class="next-heading"><p class="label">Nomor berikutnya</p>{#if waitingTotal}<p class="count">{waitingTotal} orang menunggu</p>{/if}</div><div class="waiting">{#if waiting.length}{#each waiting as ticket, index}<span class:first={index === 0}>{format(lane.prefix, ticket.number)}</span>{/each}{:else}<span class="no-waiting">Belum ada antrean</span>{/if}</div></div>
					</section>
				{/each}
			</div>
			{#if market.length}
				<section class="market" aria-label="Harga pasar">
					<div class="market-head"><h2>Harga pasar</h2><p>per gram{#if marketUpdated}{' · '}diperbarui {marketUpdated} WIB{/if}</p><p class="market-note">Data pasar, bukan harga Safar Gold</p></div>
					<ul class="market-rows" style:--market-cols={market.length}>
						{#each market as row (row.label)}
							{@const move = marketMove(row.amount, row.change)}
							<li><span class="market-label">{row.label}</span><span class="market-value"><span class="card-currency">Rp</span> {formatAmount(row.amount)}</span>{#if move}<span class="market-move {move.trend}">{#if move.trend !== 'flat'}<svg viewBox="0 0 24 24" aria-hidden="true">{#if move.trend === 'up'}<path d="M12 5l7 10H5z" />{:else}<path d="M12 19 5 9h14z" />{/if}</svg><span class="visually-hidden">{move.trend === 'up' ? 'Naik' : 'Turun'}</span>{move.amount}{#if move.percent}{` (${move.percent})`}{/if}{:else}<span aria-hidden="true">–</span> Tetap{/if}</span>{/if}</li>
						{/each}
					</ul>
				</section>
			{/if}
		{/if}
	</div>
</main>

<style>
	@font-face { font-family: 'Safar Playfair'; src: url('../../lib/assets/fonts/playfair-display-latin.woff2') format('woff2'); font-style: normal; font-weight: 600 700; font-display: swap; }
	@font-face { font-family: 'Safar Manrope'; src: url('../../lib/assets/fonts/manrope-latin.woff2') format('woff2'); font-style: normal; font-weight: 400 700; font-display: swap; }
	:global(*) { box-sizing: border-box; }
	/* Tied to this page being on screen: after a client-side move its stylesheet stays, and must not colour the next page. */
	:global(body:has(.tv-page)) { margin: 0; background: #152534; font-family: 'Safar Manrope', system-ui, sans-serif; }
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
	.content { min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); gap: clamp(10px, 1.5vh, 18px); padding: clamp(12px, 2vh, 24px) clamp(20px, 3vw, 48px); }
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
	/* Earlier calls whose customer is still on the way, one chip each with the desk, so a quick second call at another
	   desk never takes the first number off the screen. */
	.also { margin: 0 var(--pad); padding: clamp(8px, 1.4vh, 14px) 0; border-top: 1px solid var(--lane-line); }
	.also .label { margin-bottom: 6px; font-size: clamp(1rem, 1.4vw, 1.7rem); }
	.also ul { display: flex; flex-wrap: wrap; gap: clamp(6px, .6vw, 10px); margin: 0; padding: 0; list-style: none; }
	.also li { display: inline-flex; align-items: baseline; gap: .5em; padding: .3em .7em; border: 2px solid var(--lane-band); border-radius: 8px; background: var(--lane-chip); color: #182332; font-size: clamp(1rem, 1.7vw, 2rem); font-variant-numeric: tabular-nums; }
	.also li strong { font-weight: 750; }
	.also li span { color: var(--lane-muted); font-size: .8em; font-weight: 650; }
	.next { margin: 0 var(--pad); padding: clamp(10px, 2vh, 20px) 0 var(--pad); border-top: 1px solid var(--lane-line); }
	.next-heading { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 16px; margin-bottom: 8px; } .next-heading .label { margin: 0; }
	.count { margin: 0; color: var(--lane-accent); font-size: clamp(1rem, 1.5vw, 1.8rem); font-weight: 700; font-variant-numeric: tabular-nums; }
	.waiting { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: clamp(6px, .6vw, 10px); margin: 0; font-size: clamp(.95rem, 1.75vw, 1.9rem); line-height: 1.2; font-weight: 650; font-variant-numeric: tabular-nums; } .waiting span { min-width: 0; padding: clamp(8px, 1.2vh, 14px) 3px; border: 1px solid var(--lane-line); border-radius: 8px; background: var(--lane-chip); color: #182332; text-align: center; overflow-wrap: anywhere; } .waiting .first { border: 2px solid var(--lane-band); color: var(--lane-accent); font-weight: 750; } .waiting .no-waiting { grid-column: 1 / -1; border: 0; background: none; padding-left: 0; color: var(--lane-muted); text-align: left; font-weight: 400; }
	/* Without a fresh queue the lanes stay hidden (no stale numbers); a calm centered panel says why and since when. */
	.notice { align-self: center; justify-self: center; max-width: min(100%, 960px); display: grid; justify-items: center; gap: clamp(8px, 1.5vh, 16px); padding: clamp(24px, 4vw, 56px); border: 1px solid #ded6c8; border-radius: 14px; background: #fffcf6; color: #202b3a; font-size: clamp(1.25rem, 2vw, 2rem); text-align: center; }
	.notice p { margin: 0; line-height: 1.35; } .notice strong { color: #8e1e1e; }
	.notice :global(svg) { width: clamp(48px, 5vw, 84px); height: clamp(48px, 5vw, 84px); color: #8e1e1e; }
	.notice .notice-time { color: #5c6470; font-size: .75em; font-variant-numeric: tabular-nums; }
	/* Price slides, in the daily pricelist's look: near-black with a soft light from above, a gold title, a red "Update"
	   tag with the publication date, and gold cards with a brown tab over a white price box. */
	.content.price-content { grid-template-rows: minmax(0, 1fr); padding: 0; }
	.price-slide { min-height: 0; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; gap: clamp(10px, 2vh, 24px); padding: clamp(14px, 3vh, 36px) clamp(24px, 4vw, 72px) clamp(10px, 2vh, 20px); background: radial-gradient(ellipse 80% 70% at 50% 0%, #4a4740 0%, #22211e 45%, #0d0d0c 100%); color: #f6ecd2; animation: slide-in .5s cubic-bezier(.16, 1, .3, 1); }
	@keyframes slide-in { from { opacity: 0; } to { opacity: 1; } }
	@media (prefers-reduced-motion: reduce) { .price-slide { animation: none; } }
	.slide-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 12px 32px; }
	.slide-title p { margin: 0; color: #d8b45f; font-size: clamp(.95rem, 2vh, 1.4rem); font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
	.slide-title h2 { margin: 0; color: #f0d48f; font-family: 'Safar Playfair', Georgia, serif; font-size: clamp(1.8rem, 6.4vh, 4.4rem); line-height: 1.05; }
	.slide-part { color: #b89a5a; font-size: .5em; font-family: 'Safar Manrope', system-ui, sans-serif; font-weight: 600; }
	.update { display: flex; overflow: hidden; margin: 0; border-radius: 12px; background: #fff; font-size: clamp(.95rem, 2.2vh, 1.5rem); }
	.update-tag { padding: .45em .9em; background: #d7262f; color: #fff; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; }
	.update-text { padding: .45em .9em; color: #1a1a1a; font-weight: 650; font-variant-numeric: tabular-nums; }
	.update.stale .update-text { color: #8a4b00; font-weight: 750; }
	.slide-note { flex-basis: 100%; margin: 0; color: #cfc6b2; font-size: clamp(.95rem, 2vh, 1.4rem); }
	.cards { min-height: 0; display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); grid-template-rows: repeat(var(--rows), minmax(0, 1fr)); gap: clamp(12px, 2.6vh, 30px) clamp(14px, 1.8vw, 32px); margin: 0; padding: clamp(10px, 1.6vh, 18px) 0 0; list-style: none; }
	.card { position: relative; container-type: inline-size; align-self: center; min-width: 0; min-height: 0; max-height: 26vh; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; align-items: center; gap: clamp(4px, 1vh, 10px); padding: clamp(28px, 4.8vh, 52px) clamp(12px, 1.4vw, 24px) clamp(10px, 1.6vh, 18px); border-radius: 16px; background: linear-gradient(150deg, #f6e4ad 0%, #d7b46a 45%, #a9792c 100%); color: #1a1a1a; }
	.card-tab { position: absolute; top: clamp(-10px, -1.4vh, -6px); left: 50%; max-width: 86%; overflow: hidden; padding: .3em 1em; border-radius: 10px; background: #7a5418; color: #fff6df; font-size: clamp(1rem, 2.6vh, 1.75rem); font-weight: 750; white-space: nowrap; text-overflow: ellipsis; transform: translateX(-50%); }
	.card-value { min-width: 0; overflow: hidden; padding: .3em .5em; border-radius: 12px; background: #fff; color: #141414; font-size: min(clamp(1.3rem, min(5vh, 2.6vw), 3.2rem), 10.5cqi); font-weight: 800; line-height: 1.1; text-align: center; white-space: nowrap; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
	/* The amount also follows the card's width, so "Rp 241.000.000" fits a four-column slide. */
	.card-currency { color: #6b5a33; font-size: .55em; font-weight: 700; }
	.card-unit { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: .2em .5em; color: #3d2c0b; font-size: clamp(.85rem, 1.9vh, 1.25rem); font-weight: 650; text-align: center; }
	/* The change sits on the unit line as a light pill, so the gold gradient never lowers its contrast. */
	.card-change { display: inline-flex; align-items: center; gap: .25em; padding: .1em .5em; border-radius: 999px; background: #fff6df; font-weight: 750; white-space: nowrap; font-variant-numeric: tabular-nums; }
	.card-change svg { width: 1.1em; height: 1.1em; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
	.card-change.up { color: #1d6b40; }
	.card-change.down { color: #b3261e; }
	.slide-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 24px; padding-top: clamp(8px, 1.4vh, 14px); border-top: 1px solid #5a4a28; }
	.queue-strip { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; margin: 0; color: #e9dfc6; font-size: clamp(1rem, 2.6vh, 1.75rem); }
	.queue-strip strong { color: #f0d48f; font-weight: 800; font-variant-numeric: tabular-nums; }
	.strip-lane { color: #b8ab8d; }
	.strip-dot { color: #7c6a44; }
	.disclaimer { margin: 0; color: #a89f8a; font-size: clamp(.8rem, 1.7vh, 1.1rem); }
	/* The market band under the lanes: navy like the header, one tile a market price with its move in a light pill
	   (green up, red down, grey unchanged), the word and the arrow carrying the direction besides the colour. */
	.content.with-market { grid-template-rows: minmax(0, 1fr) auto; }
	.market { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: clamp(12px, 2vw, 32px); padding: clamp(10px, 1.6vh, 18px) clamp(16px, 2vw, 28px); border-radius: 14px; background: #152534; color: #fff9ef; }
	.market-head h2 { margin: 0; color: #e7c77f; font-family: 'Safar Playfair', Georgia, serif; font-size: clamp(1.2rem, 2vw, 2.2rem); line-height: 1.1; }
	.market-head p { margin: 4px 0 0; color: #d6cdbb; font-size: clamp(.85rem, 1.1vw, 1.25rem); font-variant-numeric: tabular-nums; }
	.market-head .market-note { color: #aeb6c1; }
	.market-rows { display: grid; grid-template-columns: repeat(var(--market-cols), minmax(0, 1fr)); gap: clamp(8px, 1vw, 16px); margin: 0; padding: 0; list-style: none; }
	.market-rows li { min-width: 0; display: grid; gap: 4px; padding: clamp(8px, 1.2vh, 14px) clamp(10px, 1.2vw, 18px); border: 1px solid #354255; border-radius: 10px; background: #1d3044; }
	.market-label { color: #d6cdbb; font-size: clamp(.9rem, 1.2vw, 1.35rem); font-weight: 650; }
	.market-value { overflow: hidden; color: #fff9ef; font-size: clamp(1.3rem, 2.3vw, 2.6rem); font-weight: 800; line-height: 1.1; white-space: nowrap; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
	.market-value .card-currency { color: #e7c77f; }
	.market-move { justify-self: start; display: inline-flex; align-items: center; gap: .3em; padding: .15em .6em; border-radius: 999px; background: #eef0f3; color: #45505e; font-size: clamp(.85rem, 1.15vw, 1.3rem); font-weight: 750; white-space: nowrap; font-variant-numeric: tabular-nums; }
	.market-move svg { width: .9em; height: .9em; fill: currentColor; }
	.market-move.up { background: #e3f3e9; color: #1d6b40; }
	.market-move.down { background: #fbe7e5; color: #b3261e; }
	.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	@media (max-width: 1100px) { .clock-date { display: none; } }
	@media (max-width: 700px) { header { gap: 8px; padding-inline: 12px; } .clock { display: none; } .brand span:not(.divider), .divider { display: none; } .content { padding-inline: 12px; } .lane { --pad: 12px; } .prefix { display: none; } .number { font-size: 9vw; white-space: nowrap; overflow-wrap: normal; } .waiting { grid-template-columns: repeat(auto-fill, minmax(4.6em, 1fr)); font-size: .85rem; } .waiting span { white-space: nowrap; overflow-wrap: normal; } .cards { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: none; } .card { max-height: none; } .market { grid-template-columns: 1fr; } .market-rows { grid-template-columns: 1fr; } }
</style>
