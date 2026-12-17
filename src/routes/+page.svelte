<script lang="ts">
	import './landing.css';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { landingContact as contact } from '../lib/landing-contact';
	import type { PublicGroups, PublicRow } from '../lib/reference-price-formula';
	import logo from '#lib/assets/safar-logo.webp';
	import playfairFont from '#lib/assets/fonts/playfair-display-latin.woff2';
	import manropeFont from '#lib/assets/fonts/manrope-latin.woff2';
	import emasBatangan from '#lib/assets/landing/emas-batangan.webp';
	import perhiasan from '#lib/assets/landing/perhiasan.webp';
	import interior from '#lib/assets/landing/toko-interior.webp';
	import etalase from '#lib/assets/landing/toko-etalase.webp';
	import xrf from '#lib/assets/landing/alat-xrf.webp';
	import timbanganAir from '#lib/assets/landing/alat-timbangan-air.webp';
	import penghitungUang from '#lib/assets/landing/mesin-penghitung-uang.webp';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const CARD_LIMIT = 4;
	const description = 'Safar Gold melayani jual beli logam mulia dan perhiasan. Barang diperiksa di depan Anda dan hasil pemeriksaannya tampil di tablet meja Anda.';
	const hasVisit = contact.address.length > 0;
	const whatsappUrl = contact.whatsapp ? `https://wa.me/${contact.whatsapp}` : null;
	const year = new Date().getFullYear();
	const origin = page.url.origin;
	const storeImage = new URL(interior, origin).href;
	const shareImage = new URL(emasBatangan, origin).href;
	const structuredData = JSON.stringify({
		'@context': 'https://schema.org',
		'@type': 'JewelryStore',
		name: 'Safar Gold',
		url: `${origin}/`,
		image: storeImage,
		description,
		...(contact.schemaTelephone ? { telephone: contact.schemaTelephone } : {}),
		...(contact.schemaAddress ? { address: { '@type': 'PostalAddress', ...contact.schemaAddress, addressCountry: 'ID' } } : {}),
		...(contact.schemaHours.length ? { openingHours: contact.schemaHours } : {}),
		...(contact.mapsUrl ? { hasMap: contact.mapsUrl } : {}),
		...(contact.instagram ? { sameAs: [`https://www.instagram.com/${contact.instagram}/`] } : {})
	}).replace(/</g, '\\u003c');
	const wibDay = (value: string | Date) => new Date(value).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
	// The prices from the server, replaced in place when a newer list is published (or the shown prices change) while the
	// page stays open; checked every minute while the tab is visible and at once when it becomes visible again.
	let livePrices = $state<typeof data.prices | undefined>(undefined);
	let prices = $derived(livePrices === undefined ? data.prices : livePrices);
	onMount(() => {
		let timer: ReturnType<typeof setInterval>;
		async function check() {
			if (document.visibilityState !== 'visible') return;
			try {
				const response = await fetch('/api/reference-prices', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
				if (response.ok) livePrices = await response.json();
			} catch { /* Keep the prices on screen; the next check tries again. */ }
		}
		timer = setInterval(check, 60000);
		document.addEventListener('visibilitychange', check);
		return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check); };
	});
	let priceTitle = $derived(prices && wibDay(prices.published_at) === wibDay(new Date()) ? 'Harga acuan hari ini' : 'Harga acuan terbaru');
	let entries = $derived(prices?.entries ?? []);
	// A list published from the formula shows as the daily sheet's lists: logam mulia sell per piece by weight, logam
	// mulia buyback per gram, jewelry buyback per gram and the other prices (palladium, perak, XRF) each in its own unit;
	// one at a time behind tabs in the hero card and on the pricelist board of "Harga hari ini". A list typed by hand
	// keeps the plain list.
	const groupInfo = [
		{ id: 'sell', tab: 'Jual LM', board: 'Jual LM', title: 'Jual logam mulia', head: 'Berat', column: 'Harga', caption: 'Rupiah per keping', unit: 'keping' },
		{ id: 'buyback', tab: 'Buyback LM', board: 'Buyback LM', title: 'Buyback logam mulia', head: 'Jenis', column: 'Buyback', caption: 'Rupiah per gram', unit: 'gram' },
		{ id: 'jewelry', tab: 'Perhiasan', board: 'Buyback perhiasan', title: 'Buyback perhiasan', head: 'Kadar', column: 'Buyback', caption: 'Rupiah per gram', unit: 'gram' },
		{ id: 'other', tab: 'Lainnya', board: 'Lainnya', title: 'Buyback & jasa lainnya', head: 'Nama', column: 'Harga', caption: 'Rupiah, per satuan tiap baris', unit: 'gram' }
	] as const;
	type GroupId = (typeof groupInfo)[number]['id'];
	const rowsOf = (list: PublicGroups, id: GroupId) => list[id] ?? [];
	let groups = $derived<PublicGroups | null>(prices?.groups && groupInfo.some((group) => rowsOf(prices!.groups!, group.id).length) ? prices.groups : null);
	let shownGroups = $derived(groups ? groupInfo.filter((group) => rowsOf(groups!, group.id).length) : []);
	let tabbed = $derived(shownGroups.length > 1);
	let chosenTab = $state<GroupId>('sell');
	let priceTab = $derived(shownGroups.some((group) => group.id === chosenTab) ? chosenTab : (shownGroups[0]?.id ?? 'sell'));
	let chosenBoard = $state<GroupId>('sell');
	let boardTab = $derived(shownGroups.some((group) => group.id === chosenBoard) ? chosenBoard : (shownGroups[0]?.id ?? 'sell'));
	let table = $derived(prices?.table ?? null);
	let showBoard = $derived(Boolean(groups) || Boolean(table) || entries.length > CARD_LIMIT);
	let boardTitle = $derived(prices && wibDay(prices.published_at) === wibDay(new Date()) ? 'Harga hari ini' : 'Harga terbaru');
	// Arrow keys, Home and End move between the tabs, as in any tab list; the card and the board each have their own.
	function tabKey(event: KeyboardEvent, place: 'harga' | 'papan') {
		const ids = shownGroups.map((group) => group.id), at = ids.indexOf(place === 'harga' ? priceTab : boardTab);
		const next = event.key === 'ArrowRight' ? ids[(at + 1) % ids.length] : event.key === 'ArrowLeft' ? ids[(at - 1 + ids.length) % ids.length] : event.key === 'Home' ? ids[0] : event.key === 'End' ? ids[ids.length - 1] : null;
		if (!next) return;
		event.preventDefault();
		if (place === 'harga') chosenTab = next; else chosenBoard = next;
		document.getElementById(`${place}-tab-${next}`)?.focus();
	}
	const dayLabel = (value: string) => new Date(value).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric' });

	// The calculator works from every price of the publication (`table`), whatever the website lists: buying logam mulia
	// by the piece, selling logam mulia or jewelry by the gram, and the other prices in their own unit. Amounts are
	// counted in thousandths so a half-rupiah price and a weight such as 2,375 gram stay exact; the total is an estimate
	// rounded to the rupiah.
	type CalcMode = 'beli' | 'jual' | 'perhiasan' | 'lainnya';
	type CalcOption = { key: string; label: string; amount: string; unit: string };
	const calcInfo: { id: CalcMode; tab: string; pick: string; result: string }[] = [
		{ id: 'beli', tab: 'Beli LM', pick: 'Berat logam mulia', result: 'Perkiraan yang Anda bayar' },
		{ id: 'jual', tab: 'Jual LM', pick: 'Jenis logam mulia', result: 'Perkiraan yang Anda terima' },
		{ id: 'perhiasan', tab: 'Jual perhiasan', pick: 'Kadar perhiasan', result: 'Perkiraan yang Anda terima' },
		{ id: 'lainnya', tab: 'Lainnya', pick: 'Barang atau jasa', result: 'Perkiraan nilai' }
	];
	const weightName = (weight: string) => `${weight.replace('.', ',')} gr`;
	let calcOptions = $derived<Record<CalcMode, CalcOption[]>>({
		beli: (table?.sell ?? []).map((row) => ({ key: row.weight, label: `Logam mulia ${weightName(row.weight)}`, amount: row.amount, unit: 'keping' })),
		jual: (table?.buyback ?? []).map((row) => ({ key: row.id, label: row.label, amount: row.perGram, unit: 'gram' })),
		perhiasan: (table?.jewelry ?? []).map((row) => ({ key: row.key, label: row.label.includes(row.purity) ? row.label : `${row.label} (${row.purity})`, amount: row.amount, unit: 'gram' })),
		lainnya: (table?.other ?? []).map((row) => ({ key: row.id, label: row.label, amount: row.amount, unit: row.unit }))
	});
	let calcModes = $derived(calcInfo.filter((mode) => calcOptions[mode.id].length));
	let chosenMode = $state<CalcMode>('beli');
	let calcMode = $derived(calcModes.some((mode) => mode.id === chosenMode) ? chosenMode : (calcModes[0]?.id ?? 'beli'));
	let picked = $state<Record<CalcMode, string>>({ beli: '', jual: '', perhiasan: '', lainnya: '' });
	let amounts = $state<Record<CalcMode, string>>({ beli: '1', jual: '', perhiasan: '', lainnya: '1' });
	let calcOption = $derived(calcOptions[calcMode].find((option) => option.key === picked[calcMode]) ?? calcOptions[calcMode][0] ?? null);
	// Pieces and tests are whole numbers; grams take up to three decimals, typed with a comma or a dot.
	let wholeUnit = $derived(calcOption ? calcOption.unit !== 'gram' : false);
	const thousandths = (value: string) => { const [whole, fraction = ''] = value.split('.'); return BigInt(whole) * 1000n + BigInt((fraction + '000').slice(0, 3)); };
	let calcQuantity = $derived.by(() => {
		const typed = amounts[calcMode].trim().replace(',', '.');
		if (!typed) return { value: null, problem: '' };
		if (!(wholeUnit ? /^\d{1,5}$/ : /^\d{1,5}(\.\d{1,3})?$/).test(typed) || thousandths(typed) === 0n) {
			return { value: null, problem: wholeUnit ? `Isi jumlah ${calcOption?.unit ?? ''} dengan angka bulat, misalnya 2.` : 'Isi berat dalam gram, misalnya 2,5.' };
		}
		return { value: thousandths(typed), problem: '' };
	});
	let calcTotal = $derived(calcOption && calcQuantity.value !== null ? ((thousandths(calcOption.amount) * calcQuantity.value + 500_000n) / 1_000_000n).toString() : null);
	const quantityText = (value: bigint) => { const whole = value / 1000n, fraction = (value % 1000n).toString().padStart(3, '0').replace(/0+$/, ''); return `${whole.toLocaleString('id-ID')}${fraction ? `,${fraction}` : ''}`; };
	let market = $derived(data.market);
	let hasMarket = $derived(Boolean(market.gold || market.antam));
	// The oldest fetch among the market rows shown: the card's one update line is never newer than any of its prices,
	// and "hari ini" holds only when every row was fetched today.
	let marketTime = $derived([market.gold?.fetched_at, market.antam?.fetched_at].filter((value): value is string => Boolean(value)).sort().at(0) ?? null);
	let cardTitle = $derived(entries.length || !marketTime ? priceTitle : wibDay(marketTime) === wibDay(new Date()) ? 'Harga emas hari ini' : 'Harga emas terbaru');

	function rupiah(amount: string) {
		const [whole, fraction] = amount.split('.');
		return `Rp ${BigInt(whole).toLocaleString('id-ID')}${fraction ? `,${fraction}` : ''}`;
	}
	// Table amounts carry no "Rp": the caption names the currency once.
	const digits = (amount: string) => rupiah(amount).slice(3);
	function published(value: string) {
		const date = new Date(value);
		const day = date.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
		const time = date.toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
		return `${day}, pukul ${time} WIB`;
	}
	function shortTime(value: string) {
		const date = new Date(value);
		const day = date.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long' });
		const time = date.toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
		return `${day}, ${time} WIB`;
	}
	// A market price's change, shown under its unit with an arrow: Antam's own change from its page, or the world
	// price against the previous day. No change data, no line.
	function priceChange(change: string | null | undefined) {
		if (change == null || !/^-?\d+$/.test(change)) return null;
		const value = BigInt(change);
		if (value === 0n) return { trend: 'flat', text: 'tetap' } as const;
		return { trend: value > 0n ? 'up' : 'down', text: `${value > 0n ? 'naik' : 'turun'} Rp ${(value > 0n ? value : -value).toLocaleString('id-ID')}` } as const;
	}

	const measures = [
		{ icon: 'magnet', name: 'Cek magnet', body: 'Logam yang tertarik magnet bukan emas.' },
		{ icon: 'scale', name: 'Berat', body: 'Ditimbang dalam gram dan dicatat apa adanya, tanpa pembulatan.' },
		{ icon: 'water', name: 'Timbangan air', body: 'Berat di udara dan di dalam air untuk memperkirakan kadar.' },
		{ icon: 'xrf', name: 'XRF', body: 'Membaca kandungan logam pada permukaan tanpa merusak barang.' }
	] as const;
	const navSections = [
		{ id: 'harga', label: 'Harga', extra: false },
		{ id: 'layanan', label: 'Layanan', extra: true },
		{ id: 'pemeriksaan', label: 'Pemeriksaan', extra: true },
		...(hasVisit ? [{ id: 'lokasi', label: 'Lokasi', extra: false }] : [])
	];
	const instagramUrl = contact.instagram ? `https://instagram.com/${contact.instagram}` : null;
	const telUrl = contact.phone ? `tel:${contact.phone.replace(/\D/g, '')}` : null;

	// Progressive enhancement: without JavaScript the header scrolls with the page, every section is visible
	// and the phone action bar stays hidden.
	let enhanced = $state(false);
	let scrolled = $state(false);
	let pastHero = $state(false);
	let reachedLocation = $state(false);
	let active = $state('');
	let heroActions: HTMLElement | undefined = $state();
	let showBar = $derived(pastHero && !reachedLocation);
	// The floating "Kembali ke atas" appears once the reader is well past the first screen.
	let pastFold = $state(false);
	let menu: HTMLDialogElement | undefined = $state();
	let menuOpen = $state(false);
	// Today's weekday in WIB (0 = Minggu), set in the browser only so server and client markup agree.
	let today: number | null = $state(null);

	function openMenu() {
		menu?.showModal();
		menuOpen = true;
	}
	const closeMenu = () => menu?.close();

	$effect(() => {
		const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', weekday: 'short' }).format(new Date());
		today = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(weekday);
		// Positions are read on every scroll rather than observed: a jump (End key, an anchor, a fast fling) can carry
		// the hero actions or the location section past the viewport without ever intersecting it.
		const location = document.getElementById('lokasi');
		const onScroll = () => {
			scrolled = window.scrollY > 8;
			pastHero = heroActions ? heroActions.getBoundingClientRect().bottom < 0 : false;
			reachedLocation = location ? location.getBoundingClientRect().top < window.innerHeight : false;
			pastFold = window.scrollY > window.innerHeight * 1.5;
		};
		onScroll();
		window.addEventListener('scroll', onScroll, { passive: true });
		window.addEventListener('resize', onScroll, { passive: true });

		// The section crossing a band just below the header is the one being read.
		const visible = new Set<string>();
		const spy = new IntersectionObserver((entries) => {
			for (const entry of entries) entry.isIntersecting ? visible.add(entry.target.id) : visible.delete(entry.target.id);
			active = navSections.find((section) => visible.has(section.id))?.id ?? '';
		}, { rootMargin: '-30% 0px -60% 0px' });
		for (const { id } of navSections) { const section = document.getElementById(id); if (section) spy.observe(section); }

		// Sections already on screen stay put; the rest rise once when they first come into view.
		const reveal = new IntersectionObserver((entries) => {
			for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('is-visible'); reveal.unobserve(entry.target); }
		}, { rootMargin: '0px 0px -8% 0px' });
		for (const element of document.querySelectorAll('.landing .reveal')) {
			if (element.getBoundingClientRect().top < window.innerHeight) element.classList.add('is-visible');
			else reveal.observe(element);
		}
		// The phone menu is a modal; once the full header nav returns it would keep the page locked behind it.
		const wide = window.matchMedia('(min-width: 1101px)');
		const onWide = (event: MediaQueryListEvent) => { if (event.matches) closeMenu(); };
		wide.addEventListener('change', onWide);
		enhanced = true;

		return () => {
			wide.removeEventListener('change', onWide);
			window.removeEventListener('scroll', onScroll);
			window.removeEventListener('resize', onScroll);
			for (const observer of [spy, reveal]) observer.disconnect();
		};
	});
</script>

<svelte:head>
	<title>Safar Gold · Jual beli logam mulia dan perhiasan</title>
	<meta name="description" content={description} />
	<meta property="og:type" content="website" />
	<meta property="og:title" content="Safar Gold" />
	<meta property="og:description" content={description} />
	<meta property="og:url" content={`${origin}/`} />
	<meta property="og:image" content={shareImage} />
	<meta property="og:image:width" content="1600" />
	<meta property="og:image:height" content="800" />
	<meta property="og:image:alt" content="Emas batangan logam mulia di Safar Gold" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta property="og:locale" content="id_ID" />
	<link rel="canonical" href={`${origin}/`} />
	<link rel="preload" as="font" type="font/woff2" href={playfairFont} crossorigin="anonymous" />
	<link rel="preload" as="font" type="font/woff2" href={manropeFont} crossorigin="anonymous" />
	<link rel="preload" as="image" href={emasBatangan} fetchpriority="high" />
	{@html `<script type="application/ld+json">${structuredData}</` + `script>`}
	<meta name="theme-color" content="#182332" />
</svelte:head>

{#snippet trend(change: string | null | undefined, basis: string)}
	{@const shown = priceChange(change)}
	{#if shown}<span class="price-change {shown.trend}">{@render icon(`trend-${shown.trend}`)}<span class="num">{shown.text}{basis}</span></span>{/if}
{/snippet}

{#snippet groupTable(group: (typeof groupInfo)[number], rows: PublicRow[])}
	<table class="price-table">
		<caption>{group.caption}</caption>
		<thead><tr><th scope="col">{group.head}</th><th scope="col">{group.column}</th></tr></thead>
		<tbody>
			{#each rows as row, index (index)}<tr><th scope="row">{row.label}{#if group.id === 'other' && row.unit}<span class="row-unit">per {row.unit}</span>{/if}</th><td class="num">{digits(row.amount)}</td></tr>{/each}
		</tbody>
	</table>
{/snippet}

{#snippet icon(name: string)}
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
		{#if name === 'magnet'}<path d="M6 3h4v8a2 2 0 0 0 4 0V3h4v8a6 6 0 0 1-12 0V3Z" /><path d="M6 7h4M14 7h4" />
		{:else if name === 'scale'}<path d="M12 4v16M7 20h10M5 8h14" /><path d="m5 8-3 6a3 3 0 0 0 6 0L5 8ZM19 8l-3 6a3 3 0 0 0 6 0l-3-6Z" />
		{:else if name === 'water'}<path d="M12 3.5s6 6.4 6 10.5a6 6 0 0 1-12 0c0-4.1 6-10.5 6-10.5Z" /><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5" />
		{:else if name === 'xrf'}<path d="M4 13h16v7H4zM8 13V9h8v4M8 16.5h3" /><path d="M12 3v3M7 4.5l1.5 2.2M17 4.5l-1.5 2.2" />
		{:else if name === 'whatsapp'}<path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z" /><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 1a4 4 0 0 1-2-2l1-1-1-2z" />
		{:else if name === 'tablet'}<rect x="4" y="3" width="16" height="18" rx="2.5" /><path d="M10.5 17.5h3M8 7.5h8M8 10.5h5" />
		{:else if name === 'clock'}<circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" />
		{:else if name === 'menu'}<path d="M4 7h16M4 12h16M4 17h16" />
		{:else if name === 'close'}<path d="M6 6l12 12M18 6 6 18" />
		{:else if name === 'phone'}<path d="M5.5 4h3.2l1.6 4.2-2.1 1.3a10.5 10.5 0 0 0 6.3 6.3l1.3-2.1 4.2 1.6v3.2a1.8 1.8 0 0 1-1.9 1.8A15.5 15.5 0 0 1 3.7 5.9 1.8 1.8 0 0 1 5.5 4Z" />
		{:else if name === 'instagram'}<rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M17.2 6.8h.01" />
		{:else if name === 'arrow-up'}<path d="M12 19V5M6 11l6-6 6 6" />
		{:else if name === 'trend-up'}<path d="M4 16l5-5 4 4 7-7" /><path d="M14 8h6v6" />
		{:else if name === 'trend-down'}<path d="M4 8l5 5 4-4 7 7" /><path d="M14 16h6v-6" />
		{:else if name === 'trend-flat'}<path d="M4 12h16" /><path d="M16 8l4 4-4 4" />
		{:else if name === 'pin'}<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" />{/if}
	</svg>
{/snippet}

<div class="landing" id="top" data-js={enhanced || undefined}>
	<a class="skip-link" href="#konten">Lewati ke konten</a>
	<header class="site-header" data-scrolled={scrolled || undefined}>
		<div class="header-bar">
			<div class="container">
				<a class="brand" href="/" aria-label="Safar Gold, beranda"><img src={logo} alt="" width="38" height="42" /><span class="brand-name">Safar Gold</span></a>
				<nav class="header-nav" aria-label="Bagian halaman">
					{#each navSections as section (section.id)}
						<a class:nav-extra={section.extra} href={`#${section.id}`} aria-current={scrolled && active === section.id ? 'location' : undefined}>{section.label}</a>
					{/each}
				</nav>
				<div class="header-actions">
					{#if whatsappUrl}<a class="button ghost header-cta" href={whatsappUrl} target="_blank" rel="noopener">{@render icon('whatsapp')}Chat WhatsApp</a>{/if}
					<button class="menu-button" type="button" aria-haspopup="dialog" aria-controls="menu" aria-expanded={menuOpen} onclick={openMenu}>{@render icon('menu')}Menu</button>
				</div>
			</div>
		</div>
	</header>

	<dialog id="menu" class="menu-sheet" aria-label="Menu" bind:this={menu} onclose={() => (menuOpen = false)}>
		<div class="menu-inner">
			<div class="menu-top">
				<span class="brand"><img src={logo} alt="" width="34" height="37" /><span class="brand-name">Safar Gold</span></span>
				<button class="menu-close" type="button" aria-label="Tutup menu" onclick={closeMenu}>{@render icon('close')}</button>
			</div>
			<nav class="menu-nav" aria-label="Menu navigasi">
				{#each navSections as section (section.id)}<a href={`#${section.id}`} onclick={closeMenu}>{section.label}</a>{/each}
			</nav>
		</div>
	</dialog>

	<main id="konten" tabindex="-1">
	<section class="hero" aria-labelledby="hero-title">
		<img class="hero-media" src={emasBatangan} alt="" width="1600" height="800" fetchpriority="high" />
		<div class="container hero-grid">
			<div class="hero-copy">
				<h1 id="hero-title">Jual beli emas, <br class="hero-break" />diperiksa <span class="nowrap">di depan Anda.</span></h1>
				<span class="rule" aria-hidden="true"></span>
				<p class="lead">Logam mulia dan perhiasan di Banguntapan, Bantul. Hasil timbangan dan uji kadarnya tampil di tablet meja Anda, sebelum Anda memutuskan.</p>
				<!-- WhatsApp sits in the header; only phones, where the header has no room for it, get it here too. -->
				<div class="actions" bind:this={heroActions}>
					{#if contact.mapsUrl}<a class="button primary" href={contact.mapsUrl} target="_blank" rel="noopener">{@render icon('pin')}Petunjuk arah</a>{/if}
					{#if whatsappUrl}<a class="button ghost phone-only" href={whatsappUrl} target="_blank" rel="noopener">{@render icon('whatsapp')}Chat WhatsApp</a>{/if}
				</div>
			</div>

			<aside id="harga" class="price-card" aria-labelledby="harga-title">
				<h2 id="harga-title">{cardTitle}</h2>
				{#if groups}
					{#if tabbed}
						<div class="price-tabs" role="tablist" aria-label="Kelompok harga">
							{#each shownGroups as group (group.id)}
								<button type="button" role="tab" id="harga-tab-{group.id}" aria-controls="harga-panel-{group.id}" aria-selected={priceTab === group.id} tabindex={priceTab === group.id ? 0 : -1} onclick={() => (chosenTab = group.id)} onkeydown={(event) => tabKey(event, 'harga')}>{group.tab}</button>
							{/each}
						</div>
					{/if}
					<div class="price-panels">
						{#each shownGroups as group (group.id)}
							<div class="price-panel" id="harga-panel-{group.id}" role={tabbed ? 'tabpanel' : undefined} aria-labelledby={tabbed ? `harga-tab-${group.id}` : undefined} aria-label={tabbed ? undefined : group.title} hidden={priceTab !== group.id}>
								<h3 class="panel-title">{group.title}</h3>
								{@render groupTable(group, rowsOf(groups, group.id))}
							</div>
						{/each}
					</div>
					{#if prices}<p class="stamp">Diterbitkan {published(prices.published_at)}</p>{/if}
					<a class="more" href="#daftar-harga">Lihat papan harga dan kalkulator</a>
				{:else if entries.length}
					<ul class="price-list">
						{#each entries.slice(0, CARD_LIMIT) as entry, index (index)}
							<li><span class="price-name">{entry.name}</span><span class="price-value"><strong class="num">{rupiah(entry.amount)}</strong><span class="price-unit">per {entry.unit}</span></span></li>
						{/each}
					</ul>
					{#if prices}<p class="stamp">Diterbitkan {published(prices.published_at)}</p>{/if}
					{#if entries.length > CARD_LIMIT}<a class="more" href="#daftar-harga">Lihat semua {entries.length} harga</a>{/if}
				{:else if !hasMarket}
					<p class="price-empty">{data.pricesAvailable || livePrices !== undefined ? 'Harga hari ini belum diterbitkan. Silakan tanyakan langsung kepada petugas kami.' : 'Harga tidak dapat dimuat saat ini. Silakan muat ulang halaman beberapa saat lagi.'}</p>
				{/if}
				{#if hasMarket}
					<section class="market" class:after-prices={entries.length > 0} class:after-groups={Boolean(groups)} aria-label="Harga pasar">
						{#if entries.length}<h3>Harga pasar</h3>{/if}
						<ul class="price-list">
							{#if market.gold}
								<li><span class="price-name">Emas dunia</span><span class="price-value"><strong class="num">{rupiah(market.gold.idr_per_gram)}</strong><span class="price-unit">per gram</span>{@render trend(market.gold.change_idr_per_gram, ' dari kemarin')}</span></li>
							{/if}
							{#if market.antam}
								{#if market.antam.idr_per_gram}
									<li><span class="price-name">Emas Antam</span><span class="price-value"><strong class="num">{rupiah(market.antam.idr_per_gram)}</strong><span class="price-unit">per gram</span>{@render trend(market.antam.change_idr_per_gram, '')}</span></li>
								{/if}
								{#if market.antam.buyback_idr_per_gram}
									<li><span class="price-name">Buyback Antam</span><span class="price-value"><strong class="num">{rupiah(market.antam.buyback_idr_per_gram)}</strong><span class="price-unit">per gram</span>{@render trend(market.antam.buyback_change_idr_per_gram, '')}</span></li>
								{/if}
							{/if}
						</ul>
						{#if marketTime}<p class="stamp">Diperbarui {shortTime(marketTime)}</p>{/if}
					</section>
				{/if}
			</aside>
		</div>
	</section>

		{#if showBoard}
			<!-- The daily pricelist as the store posts it: one list at a time on a dark board of gold cards, beside a calculator
			     that works from every price of the publication. -->
			<section id="daftar-harga" class="board" aria-labelledby="daftar-harga-title">
				<div class="container reveal">
					<div class="section-head">
						<h2 id="daftar-harga-title">{boardTitle}</h2>
						<span class="rule" aria-hidden="true"></span>
						{#if prices}<p class="section-lead">Harga acuan Safar Gold, diterbitkan {published(prices.published_at)}.</p>{/if}
					</div>
					<div class="board-layout" class:with-calc={calcModes.length > 0}>
						{#if groups}
							<div class="pricelist">
								{#if shownGroups.length > 1}
									<div class="board-tabs" role="tablist" aria-label="Daftar harga">
										{#each shownGroups as group (group.id)}
											<button type="button" role="tab" id="papan-tab-{group.id}" aria-controls="papan-{group.id}" aria-selected={boardTab === group.id} tabindex={boardTab === group.id ? 0 : -1} onclick={() => (chosenBoard = group.id)} onkeydown={(event) => tabKey(event, 'papan')}>{group.board}</button>
										{/each}
									</div>
								{/if}
								{#each shownGroups as group (group.id)}
									<div class="poster {group.id}" id="papan-{group.id}" role={shownGroups.length > 1 ? 'tabpanel' : undefined} aria-labelledby={shownGroups.length > 1 ? `papan-tab-${group.id}` : undefined} aria-label={shownGroups.length > 1 ? undefined : group.title} hidden={boardTab !== group.id}>
										<div class="poster-head">
											<span class="poster-brand"><img src={logo} alt="" width="28" height="30" />Safar Gold</span>
											<h3>{group.title}</h3>
											{#if prices}<p class="update"><span>Update</span><time datetime={prices.published_at}>{dayLabel(prices.published_at)}</time></p>{/if}
										</div>
										<ul class="gold-cards">
											{#each rowsOf(groups, group.id) as row, index (index)}
												<li class="gold-card"><span class="gold-tab">{row.label}</span><span class="gold-value"><strong class="num">{rupiah(row.amount)}</strong><span>per {row.unit ?? group.unit}</span></span></li>
											{/each}
										</ul>
										<p class="poster-note">*Harga tidak mengikat (berubah sewaktu-waktu)</p>
									</div>
								{/each}
							</div>
						{:else}
							<ul class="board-list">
								{#each entries as entry, index (index)}
									<li><span class="price-name">{entry.name}</span><span class="price-value"><strong class="num">{rupiah(entry.amount)}</strong> per {entry.unit}</span></li>
								{/each}
							</ul>
						{/if}
						{#if calcModes.length}
							<aside class="calc" aria-labelledby="kalkulator-title">
								<h3 id="kalkulator-title">Kalkulator perkiraan</h3>
								<p class="calc-lead">Dihitung dari semua harga acuan terbitan ini.</p>
								{#if calcModes.length > 1}
									<fieldset class="calc-modes">
										<legend class="visually-hidden">Jenis perhitungan</legend>
										{#each calcModes as mode (mode.id)}
											<label class:chosen={calcMode === mode.id}><input type="radio" name="calc-mode" value={mode.id} checked={calcMode === mode.id} onchange={() => (chosenMode = mode.id)} />{mode.tab}</label>
										{/each}
									</fieldset>
								{/if}
								{#if calcOption}
									{@const info = calcInfo.find((mode) => mode.id === calcMode)!}
									<div class="calc-fields">
										<label class="calc-field">
											<span>{info.pick}</span>
											<select value={calcOption.key} onchange={(event) => (picked[calcMode] = event.currentTarget.value)}>
												{#each calcOptions[calcMode] as option (option.key)}<option value={option.key}>{option.label}</option>{/each}
											</select>
										</label>
										<label class="calc-field">
											<span>{wholeUnit ? `Jumlah (${calcOption.unit})` : 'Berat (gram)'}</span>
											<input inputmode={wholeUnit ? 'numeric' : 'decimal'} autocomplete="off" maxlength="9" placeholder={wholeUnit ? '1' : 'Contoh: 2,5'} value={amounts[calcMode]} aria-invalid={Boolean(calcQuantity.problem)} aria-describedby="kalkulator-hasil" oninput={(event) => (amounts[calcMode] = event.currentTarget.value)} />
										</label>
									</div>
									<div class="calc-result" id="kalkulator-hasil" aria-live="polite">
										{#if calcQuantity.problem}<p class="calc-problem">{calcQuantity.problem}</p>
										{:else if calcTotal !== null && calcQuantity.value !== null}
											<p class="calc-label">{info.result}</p>
											<p class="calc-total num">{rupiah(calcTotal)}</p>
											<p class="calc-basis num">{quantityText(calcQuantity.value)} {calcOption.unit} × {rupiah(calcOption.amount)}</p>
										{:else}<p class="calc-label">{wholeUnit ? `Isi jumlah ${calcOption.unit}.` : 'Isi berat dalam gram.'}</p>{/if}
									</div>
								{/if}
								<p class="calc-note">Hanya perkiraan. Nilai transaksi ditentukan di toko setelah barang diperiksa, mengikuti harga saat transaksi.</p>
							</aside>
						{/if}
					</div>
				</div>
			</section>
		{/if}

		<section id="layanan" class="services" aria-labelledby="layanan-title">
			<div class="container reveal">
				<div class="section-head">
					<h2 id="layanan-title">Logam mulia dan perhiasan</h2>
					<span class="rule" aria-hidden="true"></span>
					<p class="section-lead">Dua jalur antrean di kios, dengan pemeriksaan yang sama terbukanya.</p>
				</div>
				<div class="service-grid">
					<article class="service lm">
						<div class="service-media"><img src={emasBatangan} alt="Emas batangan logam mulia" width="1600" height="800" loading="lazy" /></div>
						<div class="service-text"><h3>Logam mulia</h3><p>Jual beli emas batangan.</p></div>
					</article>
					<article class="service perhiasan">
						<div class="service-media"><img src={perhiasan} alt="Cincin, anting dan kalung perhiasan" width="1200" height="600" loading="lazy" /></div>
						<div class="service-text"><h3>Perhiasan</h3><p>Jual beli dan buyback perhiasan semua kondisi.</p></div>
					</article>
				</div>
			</div>
		</section>

		<section id="pemeriksaan" class="inspection" aria-labelledby="pemeriksaan-title">
			<div class="container reveal">
				<div class="section-head">
					<h2 id="pemeriksaan-title">Empat pengukuran untuk setiap barang</h2>
					<span class="rule" aria-hidden="true"></span>
					<p class="section-lead">Setiap barang diperiksa di meja, di depan Anda, sebelum nilai transaksi dijelaskan.</p>
				</div>
				<div class="inspection-grid">
					<div class="tools">
						<figure class="tool"><img src={xrf} alt="Alat XRF untuk membaca kandungan logam" width="559" height="446" loading="lazy" /><figcaption>XRF</figcaption></figure>
						<figure class="tool"><img src={timbanganAir} alt="Gold and Platinum Tester untuk menimbang di udara dan di dalam air" width="500" height="500" loading="lazy" /><figcaption>Timbangan air dan berat</figcaption></figure>
					</div>
					<ul class="measure-grid">
						{#each measures as measure (measure.name)}
							<li><span class="measure-icon">{@render icon(measure.icon)}</span><h3>{measure.name}</h3><p>{measure.body}</p></li>
						{/each}
					</ul>
				</div>
				<p class="closing"><span class="closing-icon">{@render icon('tablet')}</span><span>Hasil setiap pengukuran tampil di tablet meja Anda.</span></p>
			</div>
		</section>

		<section class="store" aria-labelledby="toko-title">
			<div class="container store-grid reveal">
				<figure class="store-photo"><img src={interior} alt="Ruang layanan Safar Gold dengan etalase dan meja layanan" width="382" height="510" loading="lazy" /></figure>
				<figure class="store-photo"><img src={etalase} alt="Etalase Safar Gold" width="382" height="510" loading="lazy" /></figure>
				<div class="store-text">
					<h2 id="toko-title">Ruang layanan Safar Gold</h2>
					<span class="rule" aria-hidden="true"></span>
					<p>Ambil nomor antrean di kios, lalu Anda dilayani CS di meja. Tablet di meja menampilkan data Anda dan hasil pemeriksaan setiap barang.</p>
					<p>Pembayaran tunai atau transfer dikonfirmasi oleh petugas Finance.</p>
					<figure class="counter"><img src={penghitungUang} alt="Mesin penghitung uang" width="500" height="500" loading="lazy" /><figcaption>Uang tunai dihitung dengan mesin penghitung uang.</figcaption></figure>
				</div>
			</div>
		</section>

		{#if hasVisit}
			<section id="lokasi" class="location" aria-labelledby="lokasi-title">
				<div class="container location-grid reveal">
					<div>
						<div class="section-head"><h2 id="lokasi-title">Kunjungi Safar Gold</h2><span class="rule" aria-hidden="true"></span></div>
						<address>{#each contact.address as line (line)}<span>{line}</span>{/each}</address>
						{#if contact.mapsUrl}<div class="actions"><a class="button primary" href={contact.mapsUrl} target="_blank" rel="noopener">{@render icon('pin')}Petunjuk arah</a></div>{/if}
						<!-- The one complete place for hours and contact; the header, footer and phone bar only point here or to WhatsApp. -->
						<dl class="facts">
							{#each contact.hours as row (row.days)}<div class:today={today !== null && row.weekdays.includes(today)}><dt><span class="day">{row.days}</span>{#if today !== null && row.weekdays.includes(today)}<span class="today-tag">Hari ini</span>{/if}</dt><dd class="num">{row.time}</dd></div>{/each}
							{#if contact.phone && telUrl}<div><dt>Telepon &amp; WhatsApp</dt><dd class="contact-links"><a class="num" href={telUrl}>{contact.phone}</a>{#if whatsappUrl}<a href={whatsappUrl} target="_blank" rel="noopener">Chat WhatsApp</a>{/if}</dd></div>{/if}
							{#if contact.instagram && instagramUrl}<div><dt>Instagram</dt><dd><a href={instagramUrl} target="_blank" rel="noopener">@{contact.instagram}</a></dd></div>{/if}
						</dl>
					</div>
					{#if contact.mapsEmbedUrl}
						<div class="map">
							<div class="map-placeholder" aria-hidden="true">{@render icon('pin')}<span>Memuat peta</span></div>
							<iframe src={contact.mapsEmbedUrl} title="Peta lokasi Safar Gold" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
						</div>
					{/if}
				</div>
			</section>
		{/if}
	</main>

	<footer class="site-footer">
		<div class="container footer-grid">
			<div class="footer-brand">
				<span class="brand"><img src={logo} alt="" width="34" height="37" /><span class="brand-name">Safar Gold</span></span>
				<p>Jual beli logam mulia dan perhiasan di Banguntapan, Bantul.</p>
			</div>
			<!-- A short sign-off: hours, directions and the full contact live once, in Lokasi. -->
			{#if hasVisit}
				<address class="footer-address">{contact.address.join(', ')}</address>
				<ul class="footer-contact" aria-label="Hubungi Safar Gold">
					{#if whatsappUrl}<li><a class="footer-link" href={whatsappUrl} target="_blank" rel="noopener">{@render icon('whatsapp')}<span>WhatsApp <span class="num">{contact.phone}</span></span></a></li>{/if}
					{#if contact.instagram && instagramUrl}<li><a class="footer-link" href={instagramUrl} target="_blank" rel="noopener">{@render icon('instagram')}<span>Instagram @{contact.instagram}</span></a></li>{/if}
				</ul>
			{/if}
		</div>
		<div class="container footer-base"><div><span>© {year} Safar Gold</span></div></div>
	</footer>

	{#if hasVisit && (contact.mapsUrl || whatsappUrl)}
		<div class="action-bar" class:shown={showBar} inert={!showBar}>
			{#if contact.mapsUrl}<a class="button primary" href={contact.mapsUrl} target="_blank" rel="noopener">{@render icon('pin')}Petunjuk arah</a>{/if}
			{#if whatsappUrl}<a class="button ghost" href={whatsappUrl} target="_blank" rel="noopener">{@render icon('whatsapp')}WhatsApp</a>{/if}
		</div>
	{/if}
	<!-- Without the script it is always there; with it, it waits until the reader is past the first screen and rises above the phone action bar. -->
	<a class="to-top" class:shown={pastFold} class:raised={showBar} href="#top" aria-label="Kembali ke atas" inert={enhanced && !pastFold}>{@render icon('arrow-up')}</a>
</div>
