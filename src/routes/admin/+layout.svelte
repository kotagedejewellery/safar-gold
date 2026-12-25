<script lang="ts">
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount, setContext, tick } from 'svelte';
	import logo from '#lib/assets/safar-logo.webp';
	import { trackPending } from '../../lib/finance-alarm';
	import type { LayoutData } from './$types';
	let { data, children }: { data: LayoutData; children: import('svelte').Snippet } = $props();
	let menuOpen = $state(false);
	let accountOpen = $state(false);
	let accountDetails: HTMLDetailsElement;
	let accountTrigger: HTMLElement;
	let signingOut = $state(false);
	let signOutError = $state('');
	let signedOut = $state(false);
	let logoutDialog: HTMLDialogElement;
	let actionDialog: HTMLDialogElement;
	let actionMessage = $state('');
	let actionResolve: ((accepted: boolean) => void) | null = null;
	function confirmAction(message: string): Promise<boolean> {
		if (actionResolve) return Promise.resolve(false);
		actionMessage = message;
		return new Promise((resolve) => { actionResolve = resolve; actionDialog.showModal(); });
	}
	function finishAction(accepted: boolean) {
		const resolve = actionResolve; actionResolve = null;
		if (actionDialog.open) actionDialog.close();
		resolve?.(accepted);
	}
	setContext('safar-admin-confirm', confirmAction);
	let menuButton: HTMLButtonElement;
	let closeMenuButton: HTMLButtonElement;
	async function openMenu() { menuOpen = true; await tick(); closeMenuButton?.focus(); }
	async function closeMenu() { menuOpen = false; await tick(); if (window.matchMedia('(max-width: 900px), (max-height: 600px)').matches) menuButton?.focus(); }
	function hasUnsavedChanges() { return document.querySelector('[data-unsaved="true"]') !== null; }
	function confirmDiscard() { return !hasUnsavedChanges() || window.confirm('Ada isian yang belum disimpan. Tinggalkan halaman dan buang perubahan?'); }
	beforeNavigate((navigation) => {
		if (!signedOut && hasUnsavedChanges()) {
			if (navigation.willUnload) navigation.cancel();
			else if (!confirmDiscard()) navigation.cancel();
		}
	});
	const links: { href: string; label: string; short?: string; roles: string[] }[] = [
		{ href: '/admin', label: 'Dashboard', roles: ['admin', 'cs', 'finance'] },
		{ href: '/admin/antrean', label: 'Antrean', roles: ['admin', 'cs'] },
		{ href: '/admin/pengalihan-sesi', label: 'Pengalihan sesi', roles: ['admin'] },
		{ href: '/admin/penilaian-cs', label: 'Penilaian CS', roles: ['admin'] },
		{ href: '/admin/pelanggan', label: 'Pelanggan', roles: ['cs'] },
		{ href: '/admin/pembayaran', label: 'Pembayaran', roles: ['finance', 'admin'] },
		{ href: '/admin/tutup-kas', label: 'Tutup kas', roles: ['finance', 'admin'] },
		{ href: '/admin/ringkasan-harian', label: 'Ringkasan harian', roles: ['admin'] },
		{ href: '/admin/laporan-keuangan', label: 'Laporan keuangan', roles: ['finance', 'admin'] },
		{ href: '/admin/audit-penjualan', label: 'Audit penjualan', roles: ['finance', 'admin'] },
		{ href: '/admin/diskon', label: 'Diskon', roles: ['admin'] },
		{ href: '/admin/users', label: 'Pengguna', roles: ['admin'] },
		{ href: '/admin/meja', label: 'Meja & tablet', roles: ['admin'] },
		{ href: '/admin/harga', label: 'Harga acuan', roles: ['admin'] },
		{ href: '/admin/tampilan-harga', label: 'Tampilan harga', roles: ['admin'] },
		{ href: '/admin/stok', label: 'Stok', roles: ['admin'] },
		{ href: '/admin/naskah-persetujuan', label: 'Naskah persetujuan', roles: ['admin'] },
		{ href: '/admin/rekening-safar', label: 'Rekening Safar', roles: ['admin'] },
		{ href: '/admin/video', label: 'Konten TV', roles: ['admin'] },
		// Riwayat: read-only lists across dates; short is the name inside the Riwayat submenu.
		{ href: '/admin/riwayat/pelayanan', label: 'Riwayat pelayanan', short: 'Pelayanan', roles: ['admin', 'cs'] },
		{ href: '/admin/riwayat/transaksi', label: 'Riwayat transaksi', short: 'Transaksi', roles: ['admin', 'finance'] },
		{ href: '/admin/riwayat/tutup-kas', label: 'Riwayat tutup kas', short: 'Tutup kas', roles: ['admin', 'finance'] },
		{ href: '/admin/riwayat/stok', label: 'Riwayat stok', short: 'Stok', roles: ['admin'] },
		{ href: '/admin/riwayat/harga', label: 'Riwayat harga acuan', short: 'Harga acuan', roles: ['admin'] },
		{ href: '/admin/riwayat/pengalihan', label: 'Riwayat pengalihan sesi', short: 'Pengalihan sesi', roles: ['admin'] },
		// Reached from the account menu, not the sidebar.
		{ href: '/admin/akun', label: 'Akun saya', roles: ['admin', 'cs', 'finance'] }
	];
	let current = $derived(links.findLast((link) => page.url.pathname === link.href || (link.href !== '/admin' && page.url.pathname.startsWith(`${link.href}/`)))?.label ?? 'Dashboard');
	// Menu groups by the work they serve, under a small section label; icon is the menu icon of the group's button.
	const sections = ['Utama', 'Operasional', 'Analisis', 'Sistem'];
	const groups = [
		{ label: 'Dashboard', section: 'Utama', icon: '/admin', paths: ['/admin'] },
		{ label: 'Pelayanan', section: 'Operasional', icon: '/admin/antrean', paths: ['/admin/antrean', '/admin/pelanggan', '/admin/pengalihan-sesi'] },
		{ label: 'Keuangan', section: 'Operasional', icon: '/admin/pembayaran', paths: ['/admin/pembayaran', '/admin/tutup-kas', '/admin/rekening-safar'] },
		{ label: 'Barang & harga', section: 'Operasional', icon: '/admin/stok', paths: ['/admin/harga', '/admin/stok'] },
		{ label: 'Laporan', section: 'Analisis', icon: '/admin/ringkasan-harian', paths: ['/admin/ringkasan-harian', '/admin/laporan-keuangan', '/admin/audit-penjualan', '/admin/penilaian-cs', '/admin/diskon'] },
		{ label: 'Riwayat', section: 'Analisis', icon: '/admin/riwayat', paths: ['/admin/riwayat/pelayanan', '/admin/riwayat/transaksi', '/admin/riwayat/tutup-kas', '/admin/riwayat/stok', '/admin/riwayat/harga', '/admin/riwayat/pengalihan'] },
		{ label: 'Layar TV', section: 'Sistem', icon: '/admin/video', paths: ['/admin/tampilan-harga', '/admin/video'] },
		{ label: 'Pengaturan', section: 'Sistem', icon: '/admin/pengaturan', paths: ['/admin/users', '/admin/meja', '/admin/naskah-persetujuan'] }
	];
	// Desktop menu can shrink to icons only; the choice is kept on this device. The drawer (tablet, short screens)
	// always shows the full menu.
	const drawerQuery = '(max-width: 900px), (max-height: 600px)';
	const collapsedKey = 'safar-admin-nav';
	let collapsed = $state(false);
	let narrow = $state(false);
	let iconMode = $derived(collapsed && !narrow);
	onMount(() => {
		narrow = window.matchMedia(drawerQuery).matches;
		try { collapsed = localStorage.getItem(collapsedKey) === 'icons'; } catch { /* storage blocked: the full menu shows */ }
	});
	function toggleCollapsed() {
		collapsed = !collapsed; groupOverride = null;
		try { localStorage.setItem(collapsedKey, collapsed ? 'icons' : 'full'); } catch { /* the choice lasts until reload */ }
	}
	const submenuId = (label: string) => `submenu-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
	// Finance sees how many payments wait, from any page; refreshed on navigation and every 10 seconds, also while
	// the tab is hidden. A new request (a resubmission is a new id) rings a loud alarm every 20 seconds, for at most
	// 2 minutes, until Finance opens it or marks it seen. Browsers play sound only after one click on the page.
	const finance = $derived(data.user.role === 'finance');
	const alarmKey = 'safar-finance-alarm';
	let pendingPayments = $state(0);
	let knownPending: Set<string> | null = null;
	let unseen = $state<string[]>([]);
	let alarmOn = $state(true);
	let audioReady = $state(false);
	let audio: AudioContext | undefined;
	let alarmUntil = 0;
	let ringTimer: ReturnType<typeof setInterval> | undefined;
	async function loadPendingPayments() {
		if (!finance) return;
		try {
			const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ financeSummary { pending } financePayments(status: "pending") { requests { id } } }' }) });
			const result = await response.json();
			if (!response.ok || !result.data) return;
			pendingPayments = result.data.financeSummary.pending;
			const next = trackPending(knownPending, unseen, result.data.financePayments.requests.map((request: { id: string }) => request.id));
			knownPending = next.known; unseen = next.unseen;
			if (next.fresh.length) raiseAlarm(next.fresh.length);
			else if (!unseen.length) stopRinging();
		} catch { /* the count stays as it was until the next refresh */ }
	}
	function ensureAudio() {
		try {
			audio ??= new AudioContext();
			audio.onstatechange = () => { audioReady = audio?.state === 'running'; };
			void audio.resume().then(() => { audioReady = audio?.state === 'running'; });
		} catch { audio = undefined; }
	}
	// Two alternating square tones, about 3 seconds: meant to be heard across the room.
	function ring() {
		const context = audio;
		if (!alarmOn || !context || context.state !== 'running') return;
		const start = context.currentTime + .05;
		for (let index = 0; index < 8; index++) {
			const oscillator = context.createOscillator(), gain = context.createGain(), at = start + index * .38;
			oscillator.type = 'square'; oscillator.frequency.value = index % 2 ? 659 : 988;
			gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(.3, at + .02);
			gain.gain.setValueAtTime(.3, at + .26); gain.gain.exponentialRampToValueAtTime(.001, at + .32);
			oscillator.connect(gain).connect(context.destination); oscillator.start(at); oscillator.stop(at + .34);
		}
	}
	function stopRinging() { clearInterval(ringTimer); ringTimer = undefined; }
	function raiseAlarm(fresh: number) {
		alarmUntil = Date.now() + 120000;
		stopRinging(); ring();
		ringTimer = setInterval(() => { if (!unseen.length || Date.now() > alarmUntil) stopRinging(); else ring(); }, 20000);
		if (document.visibilityState === 'hidden' && alarmOn && 'Notification' in window && Notification.permission === 'granted') {
			try {
				const notice = new Notification('Pembayaran baru menunggu', { body: `${fresh} permintaan baru. ${pendingPayments} menunggu konfirmasi Finance.`, tag: 'safar-finance-payment' });
				notice.onclick = () => { window.focus(); notice.close(); void goto('/admin/pembayaran'); };
			} catch { /* the sound and the tab title still tell */ }
		}
	}
	function markSeen(id?: string) {
		unseen = id ? unseen.filter((other) => other !== id) : [];
		if (!unseen.length) stopRinging();
	}
	// The Pembayaran page reports a request Finance opened.
	setContext('safar-finance-seen', (id: string) => markSeen(id));
	function enableAlarm() {
		ensureAudio();
		if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission();
	}
	function toggleAlarm() {
		alarmOn = !alarmOn;
		try { localStorage.setItem(alarmKey, alarmOn ? 'on' : 'off'); } catch { /* the choice lasts until reload */ }
		if (alarmOn) enableAlarm(); else stopRinging();
	}
	afterNavigate(() => { void loadPendingPayments(); });
	onMount(() => {
		if (!finance) return;
		try { alarmOn = localStorage.getItem(alarmKey) !== 'off'; } catch { /* storage blocked: the alarm stays on */ }
		const timer = setInterval(() => void loadPendingPayments(), 10000);
		return () => { clearInterval(timer); stopRinging(); void audio?.close(); };
	});
	// The tab title shows how many payments wait, so a background tab still tells.
	$effect(() => {
		if (!finance) return;
		const count = pendingPayments;
		void page.url.pathname;
		void tick().then(() => {
			const base = document.title.replace(/^\(\d+\+?\) /, '');
			document.title = count ? `(${count > 99 ? '99+' : count}) ${base}` : base;
		});
	});
	let navigation = $derived(groups.map(group => ({ ...group, items: links.filter(link => group.paths.includes(link.href) && link.roles.includes(data.user.role)) })).filter(group => group.items.length));
	let activeGroup = $derived(navigation.find(group => group.items.some(link => link.label === current)));
	let menuSections = $derived(sections.map(label => ({ label, groups: navigation.filter(group => group.section === label) })).filter(section => section.groups.length));
	let groupOverride = $state<string | null>(null);
	// The full menu opens the current page's group; in icon mode a group opens as a flyout only when chosen.
	let expandedGroup = $derived(groupOverride ?? (!iconMode && activeGroup && activeGroup.items.length > 1 ? activeGroup.label : ''));
	$effect(() => {
		const path = page.url.pathname;
		groupOverride = null;
	});
	async function collapseGroup() { const label = expandedGroup; groupOverride = ''; await tick(); document.querySelector<HTMLButtonElement>(`button.rail-control[data-group="${label}"]`)?.focus(); }
	async function signOut() {
		if (signingOut) return;
		if (!signedOut && !confirmDiscard()) return;
		signingOut = true; signOutError = '';
		try {
			if (!signedOut) {
				const response = await fetch('/api/auth/sign-out', { method: 'POST' });
				if (!response.ok) throw new Error('Sign out failed');
				signedOut = true;
			}
			await goto('/login');
		} catch { signOutError = signedOut ? 'Anda sudah keluar, tetapi halaman masuk tidak dapat dibuka. Coba buka halaman masuk lagi.' : 'Hasil keluar belum dapat dipastikan. Periksa koneksi dan coba lagi.'; }
		finally { signingOut = false; }
	}
</script>

{#snippet menuIcon(href: string)}
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						{#if href === '/admin'}<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>
						{:else if href === '/admin/antrean'}<path d="M4 5h16v4a3 3 0 0 0 0 6v4H4v-4a3 3 0 0 0 0-6z"/><path d="M12 7v2m0 3v2m0 3v1"/>
						{:else if href === '/admin/stok'}<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10"/>
						{:else if href === '/admin/ringkasan-harian'}<path d="M3 20h18"/><rect x="5" y="12" width="3" height="6" rx="1"/><rect x="10.5" y="7" width="3" height="11" rx="1"/><rect x="16" y="4" width="3" height="14" rx="1"/>
						{:else if href === '/admin/pembayaran'}<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9.5v5M18 9.5v5"/>
						{:else if href === '/admin/riwayat'}<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3 4v4h4"/><path d="M12 8v4l3 2"/>
						{:else if href === '/admin/pengaturan'}<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>
						{:else}<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>{/if}
					</svg>
{/snippet}

<svelte:window onkeydown={(event) => {
	// A page that handled Escape itself (an editor, a menu) or an open dialog keeps it: the menu stays as it is.
	if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open]')) return;
	if (accountOpen) { accountOpen = false; accountTrigger?.focus(); }
	else if (menuOpen) void closeMenu();
	else if (expandedGroup) void collapseGroup();
}} onclick={() => {
	// Any first click on the page lets the browser play the Finance alarm. On click, not pointerdown: the activation
	// banner then disappears only after the click reached what was clicked, so the page does not shift under it.
	if (finance && alarmOn && !audioReady) ensureAudio();
}} onpointerdown={(event) => {
	if (accountOpen && !accountDetails?.contains(event.target as Node)) accountOpen = false;
	// An icon-mode flyout closes when the pointer goes elsewhere.
	if (iconMode && expandedGroup && !(event.target as Element).closest?.('.nav-group.expanded')) groupOverride = '';
}} onresize={() => { narrow = window.matchMedia(drawerQuery).matches; if (!narrow && menuOpen) void closeMenu(); }} />
<div class="shell">
	{#if menuOpen}<button class="scrim" tabindex="-1" aria-label="Tutup menu" onclick={closeMenu}></button>{/if}
	<aside id="admin-menu" class:open={menuOpen} class:icons={iconMode} aria-label="Navigasi Safar Gold">
		<div class="rail">
			<div class="rail-inner">
			<div class="rail-head">
				<a class="brand" href="/admin" aria-label="Safar Gold - Dashboard" onclick={() => menuOpen = false}><img class="brand-logo" src={logo} alt="" /><span class="brand-label">Safar Gold<small>Sistem operasional</small></span></a>
				<button class="collapse" aria-label={iconMode ? 'Lebarkan menu' : 'Ciutkan menu'} onclick={toggleCollapsed}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9.5 4v16"/>{#if iconMode}<path d="m14 10 2 2-2 2"/>{:else}<path d="m16 10-2 2 2 2"/>{/if}</svg></button>
				<button class="close-menu" bind:this={closeMenuButton} aria-label="Tutup menu" onclick={closeMenu}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
			</div>
			<nav aria-label="Menu utama">
				{#each menuSections as section}
					<div class="nav-section">
						<p class="section-label">{section.label}</p>
						{#each section.groups as group}
							{@const badge = group.items.some((link) => link.href === '/admin/pembayaran') && pendingPayments}
							<div class="nav-group" class:expanded={expandedGroup === group.label}>
								{#if group.items.length === 1}
									<a class="rail-control" href={group.items[0].href} data-group={group.label} aria-label={badge ? `${group.label}, ${pendingPayments} pembayaran menunggu konfirmasi` : group.label} class:active={activeGroup?.label === group.label} aria-current={activeGroup?.label === group.label ? 'page' : undefined} onclick={() => menuOpen = false}>
										{@render menuIcon(group.icon)}<span class="nav-label">{group.label}</span>{#if badge}<span class="nav-badge" aria-hidden="true">{pendingPayments > 99 ? '99+' : pendingPayments}</span>{/if}
									</a>
								{:else}
									<button class="rail-control" data-group={group.label} aria-label={badge ? `${group.label}, ${pendingPayments} pembayaran menunggu konfirmasi` : group.label} class:active={activeGroup?.label === group.label} aria-expanded={expandedGroup === group.label} aria-controls={submenuId(group.label)} onclick={() => groupOverride = expandedGroup === group.label ? '' : group.label}>
										{@render menuIcon(group.icon)}<span class="nav-label">{group.label}</span>{#if badge}<span class="nav-badge" aria-hidden="true">{pendingPayments > 99 ? '99+' : pendingPayments}</span>{/if}<svg class="submenu-indicator" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m4 2 4 4-4 4" /></svg>
									</button>
									{#if expandedGroup === group.label}
										<div class="subpanel" id={submenuId(group.label)}>
											{#if iconMode}<p class="flyout-title">{group.label}</p>{/if}
											<ul class="tree">
												{#each group.items as link}
													<li><a class="sub-link" href={link.href} aria-current={current === link.label ? 'page' : undefined} onclick={() => menuOpen = false}><span>{link.short ?? link.label}</span>{#if link.href === '/admin/pembayaran' && pendingPayments}<span class="sub-count">{pendingPayments > 99 ? '99+' : pendingPayments}<span class="sr-only">{' '}menunggu konfirmasi</span></span>{/if}</a></li>
												{/each}
											</ul>
										</div>
									{/if}
								{/if}
							</div>
						{/each}
					</div>
				{/each}
			</nav>
			</div>
		</div>
	</aside>
	<div class="workspace" inert={menuOpen}>
		<header class="topbar">
			<div class="heading"><button class="menu" bind:this={menuButton} aria-label="Buka menu" aria-controls="admin-menu" aria-expanded={menuOpen} onclick={openMenu}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg></button><div class="page-heading"><span class="crumb">Safar Gold <span>/</span> {#if activeGroup && activeGroup.items.length > 1}{activeGroup.label}<span>/</span>{/if}<strong aria-current="page">{current}</strong></span></div></div>
			<div class="top-actions">
			{#if finance}<button class="alarm-toggle" aria-pressed={alarmOn} aria-label={!alarmOn ? 'Alarm suara: nonaktif' : audioReady ? 'Alarm suara: aktif' : 'Alarm suara: belum berbunyi, klik halaman sekali'} title={alarmOn ? 'Matikan alarm suara di perangkat ini' : 'Nyalakan alarm suara di perangkat ini'} onclick={toggleAlarm}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9"/><path d="M10 20a2 2 0 0 0 4 0"/>{#if !alarmOn}<path d="M3 3l18 18"/>{/if}</svg><span class="alarm-label" aria-hidden="true">{!alarmOn ? 'Alarm nonaktif' : audioReady ? 'Alarm aktif' : 'Alarm menunggu klik'}</span></button>{/if}
			<details class="account" bind:this={accountDetails} bind:open={accountOpen}>
				<summary class="account-trigger" bind:this={accountTrigger} aria-label={`Menu akun ${data.user.name}`}><span class="avatar" aria-hidden="true">{data.user.name.slice(0, 1).toUpperCase()}</span><span class="account-name">{data.user.name}<small>{data.user.role === 'cs' ? 'CS' : data.user.role === 'finance' ? 'Finance' : 'Admin'}</small></span><svg class="account-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary>
				<div class="account-menu"><a href="/admin/akun" onclick={() => { accountOpen = false; }}>Akun saya</a><hr /><button onclick={() => { accountOpen = false; signOutError = ''; logoutDialog.showModal(); }}>Keluar</button></div>
			</details>
			</div>
		</header>
		{#if finance}
			<div class="alarm-bar" aria-live="polite">
				{#if unseen.length}
					<div class="alarm-notice fresh"><p><strong>{unseen.length} pembayaran baru</strong> menunggu konfirmasi Finance.</p>{#if !page.url.pathname.startsWith('/admin/pembayaran')}<a href="/admin/pembayaran">Buka pembayaran</a>{/if}<button onclick={() => markSeen()}>Tandai sudah dilihat</button></div>
				{/if}
				{#if alarmOn && !audioReady}
					<div class="alarm-notice"><p>Alarm suara belum aktif. Browser baru membunyikan alarm setelah halaman ini diklik sekali.</p><button onclick={enableAlarm}>Aktifkan alarm</button></div>
				{/if}
			</div>
		{/if}
		<div class="content">{@render children()}</div>
	</div>
</div>

<dialog bind:this={actionDialog} oncancel={(event) => { event.preventDefault(); finishAction(false); }} onclose={() => finishAction(false)} aria-labelledby="action-title" aria-describedby="action-description">
	<h2 id="action-title">Konfirmasi tindakan</h2>
	<p id="action-description">{actionMessage}</p>
	<div class="dialog-actions"><button class="secondary" onclick={() => finishAction(false)}>Batal</button><button class="primary" onclick={() => finishAction(true)}>Lanjutkan</button></div>
</dialog>

<dialog bind:this={logoutDialog} oncancel={(event) => { if (signingOut || signedOut) event.preventDefault(); }} aria-labelledby="logout-title" aria-describedby="logout-description">
	<h2 id="logout-title">Keluar dari Safar Gold?</h2>
	<p id="logout-description">Anda perlu masuk kembali untuk menggunakan sistem.</p>
	{#if signOutError}<p class="error" role="alert">{signOutError}</p>{/if}
	<div class="dialog-actions"><button class="secondary" disabled={signingOut || signedOut} onclick={() => logoutDialog.close()}>Batal</button><button class="primary" disabled={signingOut} onclick={signOut}>{signingOut ? 'Sedang keluar…' : signedOut ? 'Buka halaman masuk' : 'Keluar'}</button></div>
</dialog>

<style>
	@font-face { font-family: 'Safar Playfair'; src: url('../../lib/assets/fonts/playfair-display-latin.woff2') format('woff2'); font-style: normal; font-weight: 600 700; font-display: swap; }
	@font-face { font-family: 'Safar Manrope'; src: url('../../lib/assets/fonts/manrope-latin.woff2') format('woff2'); font-style: normal; font-weight: 400 700; font-display: swap; }
	:global(body) { margin: 0; background: #efe8da; color: #242321; font-family: 'Safar Manrope', system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	.shell { --navy: #182332; --gold: #e7c77f; display: flex; gap: 12px; min-height: 100dvh; padding: 12px; }
	/* The menu is a floating ivory card that matches the top bar. It is as tall as the screen inside the shell's 12px
	   inset and stays in place while the page scrolls. It holds navigation only; Keluar lives in the account menu. */
	/* The menu card runs the full length of the page beside the content; its brand and menu stay in view while the page scrolls. */
	aside { position: relative; z-index: 20; flex: 0 0 264px; width: 264px; min-height: calc(100dvh - 24px); align-self: stretch; color: var(--navy); }
	.rail { display: flex; flex-direction: column; height: 100%; padding: 0 10px 12px; background: #fffcf5; border: 1px solid #e9e1d2; border-radius: 12px; }
	.rail-inner { position: sticky; top: 12px; display: flex; flex-direction: column; min-height: 0; max-height: calc(100dvh - 24px); }
	.rail-head { display: flex; align-items: center; gap: 8px; flex: 0 0 70px; padding: 0 2px 0 6px; }
	.brand { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; color: var(--navy); text-decoration: none; border-radius: 10px; }
	.brand-logo { width: 36px; height: 36px; object-fit: contain; flex-shrink: 0; }
	.brand-label { font: 700 1.1rem/1.15 'Safar Playfair', Georgia, serif; }
	.brand small { display: block; margin-top: 3px; color: #6b6252; font: 400 .75rem 'Safar Manrope', system-ui, sans-serif; }
	.collapse { display: grid; place-items: center; flex-shrink: 0; width: 40px; height: 40px; padding: 0; border: 1px solid #e9e1d2; border-radius: 10px; background: #fff; color: #5c5444; }
	.collapse:hover { background: #f3eee3; color: var(--navy); }
	.collapse svg { width: 18px; height: 18px; }
	nav { display: flex; flex-direction: column; gap: 4px; flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: thin; scrollbar-color: #d9ccb2 transparent; }
	.nav-section { display: flex; flex-direction: column; gap: 2px; }
	.section-label { margin: 12px 12px 4px; color: #756a56; font-size: .6875rem; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
	.nav-section:first-child .section-label { margin-top: 2px; }
	.nav-group { position: relative; display: flex; flex-direction: column; }
	.rail-control { position: relative; display: flex; align-items: center; gap: 12px; width: 100%; min-height: 42px; padding: 0 10px 0 12px; border: 0; border-radius: 10px; background: transparent; color: var(--navy); font-size: .9rem; font-weight: 600; text-align: left; text-decoration: none; }
	svg { width: 22px; height: 22px; flex-shrink: 0; }
	.rail-control svg { width: 20px; height: 20px; color: #5c5444; }
	.rail-control:hover { background: #f3eee3; }
	.rail-control.active svg { color: #a87a10; }
	a.rail-control.active { background: #f8efd8; color: #7a5608; font-weight: 700; }
	a.rail-control.active svg { color: #7a5608; }
	.nav-label { flex: 1; min-width: 0; }
	.nav-badge { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; background: #c89116; color: var(--navy); font-size: .72rem; font-weight: 800; line-height: 20px; text-align: center; font-variant-numeric: tabular-nums; }
	.rail-control .submenu-indicator { width: 12px; height: 12px; color: #8a7f6c; transition: transform .15s ease-out; }
	.rail-control[aria-expanded="true"] .submenu-indicator { transform: rotate(90deg); }
	/* Submenu rows hang from their group on a fine tree line. */
	.tree { margin: 2px 0 6px 21px; padding: 0; list-style: none; }
	.tree li { position: relative; padding-left: 18px; }
	.tree li::before { content: ''; position: absolute; left: 0; top: 0; width: 12px; height: 21px; border-left: 1.5px solid #d9ccb2; border-bottom: 1.5px solid #d9ccb2; border-bottom-left-radius: 9px; }
	.tree li:not(:last-child)::after { content: ''; position: absolute; left: 0; top: 20px; bottom: 0; border-left: 1.5px solid #d9ccb2; }
	.sub-link { display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 12px; border-radius: 9px; color: #3d3830; font-size: .875rem; font-weight: 500; text-decoration: none; }
	.sub-link:hover { background: #f3eee3; color: var(--navy); }
	.sub-link[aria-current="page"] { background: #f8efd8; color: #7a5608; font-weight: 700; }
	.sub-count { margin-left: auto; min-width: 22px; padding: 1px 7px; border-radius: 99px; background: #c89116; color: #182332; font-size: .75rem; font-weight: 800; text-align: center; font-variant-numeric: tabular-nums; }
	.flyout-title { margin: 0; padding: 2px 8px 8px; font-size: .8125rem; font-weight: 700; }
	/* Icon mode: a 76px card of icon buttons; names show as tooltips and a group opens as a flyout beside the card. */
	@media (min-width: 901px) and (min-height: 601px) {
		aside.icons { flex-basis: 76px; width: 76px; }
		.icons .rail { align-items: center; padding: 0 0 12px; }
		.icons .rail-inner { align-items: center; width: 100%; }
		.icons .rail-head { flex: 0 0 auto; flex-direction: column; justify-content: center; gap: 8px; padding: 14px 0 6px; }
		.icons .brand { flex: none; }
		.icons .brand-label { display: none; }
		.icons nav { align-items: center; width: 100%; overflow: visible; }
		.icons .section-label, .icons .nav-section:first-child .section-label { width: 28px; height: 1px; margin: 8px auto; overflow: hidden; background: #e6ddcc; color: transparent; }
		.icons .nav-group { width: 44px; }
		.icons .rail-control { justify-content: center; width: 44px; min-height: 44px; padding: 0; border-radius: 12px; }
		.icons .rail-control.active, .icons .rail-control[aria-expanded="true"] { background: #f8efd8; }
		.icons .rail-control.active svg { color: #7a5608; }
		.icons .submenu-indicator { display: none; }
		.icons .nav-badge { position: absolute; top: 1px; right: -2px; min-width: 18px; height: 18px; padding: 0 4px; font-size: .68rem; line-height: 18px; }
		.icons .nav-label { position: absolute; z-index: 25; left: calc(100% + 22px); top: 50%; transform: translateY(-50%); padding: 8px 12px; border-radius: 8px; background: var(--navy); color: #fffcf5; font-size: .85rem; font-weight: 600; white-space: nowrap; visibility: hidden; opacity: 0; pointer-events: none; }
		.icons .rail-control:hover .nav-label, .icons .rail-control:focus-visible .nav-label { visibility: visible; opacity: 1; }
		.icons .rail-control[aria-expanded="true"] .nav-label { display: none; }
		.icons .subpanel { position: absolute; z-index: 30; left: calc(100% + 22px); top: -6px; width: 236px; padding: 12px 10px 8px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fffcf5; box-shadow: 0 14px 36px #18233224; }
		.icons .tree { margin: 0 0 0 12px; }
	}
	.avatar { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; background: var(--gold); color: #242321; font-weight: 700; flex-shrink: 0; }
	.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	.workspace { min-width: 0; flex: 1; }
	.topbar { position: sticky; top: 12px; z-index: 10; min-height: 72px; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 24px; background: #fffcf5; color: #242321; border: 1px solid #e9e1d2; border-radius: 12px; }
	/* The sticky bar sits 8–12px below the viewport edge; this strip in the page colour keeps scrolled content out of that gap. */
	.topbar::before { content: ''; position: absolute; top: -13px; left: -1px; right: -1px; height: 12px; background: #efe8da; pointer-events: none; }
	.heading { display: flex; align-items: center; gap: 12px; min-width: 0; }
	.page-heading { display: grid; gap: 2px; min-width: 0; } .crumb strong { color: #182332; font-weight: 700; }
	.crumb { font-size: .875rem; color: #625c53; line-height: 1.5; }
	.crumb span { margin: 0 8px; color: #806225; }
	.account { position: relative; flex-shrink: 0; }
	.top-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
	.alarm-toggle { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 8px 12px; border: 1px solid #e9e1d2; border-radius: 9px; background: transparent; color: #29231c; font-size: .82rem; font-weight: 600; }
	.alarm-toggle svg { width: 18px; height: 18px; flex-shrink: 0; }
	.alarm-toggle:hover { background: #f3eee3; }
	.alarm-toggle[aria-pressed="true"] { border-color: #e2cf9f; background: #f8efd8; color: #7a5608; }
	.alarm-toggle[aria-pressed="false"] { color: #625c53; }
	.alarm-bar { display: grid; gap: 8px; }
	.alarm-bar:has(.alarm-notice) { margin-top: 12px; }
	.alarm-notice { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; padding: 12px 16px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fffcf5; color: #29231c; }
	.alarm-notice p { flex: 1 1 260px; margin: 0; font-size: .9rem; line-height: 1.5; }
	.alarm-notice.fresh { border-color: #e2cf9f; background: #f8efd8; }
	.alarm-notice.fresh strong { color: #7a5608; }
	.alarm-notice a, .alarm-notice button { display: inline-flex; align-items: center; min-height: 44px; padding: 8px 14px; border: 1px solid #d5cec2; border-radius: 8px; background: #fff; color: #29231c; font-size: .875rem; font-weight: 600; text-decoration: none; }
	.alarm-notice a { border-color: #e7c77f; background: #e7c77f; color: #242321; }
	.account-trigger { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 5px 8px; border-radius: 9px; cursor: pointer; list-style: none; }
	.account-trigger::-webkit-details-marker { display: none; } .account-trigger:hover, .account[open] .account-trigger { background: #f3eee3; }
	.account-trigger:focus-visible { outline: 3px solid #bd8e28; outline-offset: 2px; }
	.account-chevron { width: 16px; height: 16px; } .account[open] .account-chevron { transform: rotate(180deg); }
	.account-menu { position: absolute; z-index: 30; right: 0; top: calc(100% + 10px); min-width: 210px; padding: 6px; border: 1px solid #e9e1d2; border-radius: 10px; background: #fffcf5; box-shadow: 0 12px 28px #18233226; }
	.account-menu a, .account-menu button { display: block; width: 100%; padding: 12px; border: 0; border-radius: 7px; background: transparent; color: #202b3a; text-align: left; text-decoration: none; font: inherit; font-size: .875rem; }
	.account-menu a:hover, .account-menu button:hover { background: #f3eee3; }
	.account-menu hr { margin: 6px; border: 0; border-top: 1px solid #e9e1d2; }
	.account-name { font-size: .875rem; font-weight: 650; max-width: 200px; overflow-wrap: anywhere; }
	.account-name small { display: block; margin-top: 4px; color: #625c53; font-size: .75rem; font-weight: 400; }
	button { font: inherit; cursor: pointer; }
	button:focus-visible, a:focus-visible { outline: 3px solid #bd8e28; outline-offset: 3px; }
	button:disabled { opacity: .6; cursor: not-allowed; }
	.menu, .close-menu { display: none; }
	.scrim { display: none; }
	dialog { width: min(440px, calc(100% - 32px)); padding: 26px; border: 0; border-radius: 12px; color: #242321; box-shadow: 0 16px 50px #0003; }
	dialog::backdrop { background: #17120cc0; }
	dialog h2 { margin: 0; font: 700 1.35rem 'Safar Playfair', Georgia, serif; }
	dialog p { color: #5d564d; line-height: 1.5; }
	dialog .error { color: #8e1e1e; }
	.dialog-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 24px; }
	.dialog-actions button { min-height: 44px; padding: 9px 15px; border: 1px solid #d5cec2; border-radius: 8px; background: white; color: #29231c; }
	.dialog-actions .primary { background: #e7c77f; border-color: #e7c77f; color: #242321; font-weight: 700; }
	@media (max-width: 900px), (max-height: 600px) {
		.shell { padding: 8px; gap: 0; }
		aside { position: fixed; top: 8px; bottom: 8px; left: 8px; width: min(300px, calc(100vw - 32px)); height: calc(100dvh - 16px); visibility: hidden; transform: translateX(calc(-100% - 16px)); transition: transform .18s ease, visibility .18s; }
		aside.open { visibility: visible; transform: translateX(0); }
		.rail { box-shadow: 0 16px 40px #18233233; }
		.rail-inner { position: static; flex: 1; max-height: none; }
		.collapse { display: none; }
		.close-menu { display: grid; place-items: center; flex-shrink: 0; width: 44px; height: 44px; padding: 0; border: 1px solid #e9e1d2; border-radius: 10px; background: #fff; color: #29231c; }
		.close-menu svg { width: 18px; height: 18px; }
		.rail-control { min-height: 46px; }
		.sub-link { min-height: 44px; }
		.scrim { display: block; position: fixed; z-index: 19; inset: 0; border: 0; background: #17120c99; }
		.topbar { top: 8px; padding: 12px 16px; }
		.menu { display: grid; place-items: center; min-width: 44px; min-height: 44px; padding: 8px; border: 1px solid #c9beaa; border-radius: 8px; background: transparent; color: #242321; }
	}
	@media (max-width: 540px) { .account-name, .alarm-label { display: none; } .topbar { gap: 8px; padding-inline: 12px; } .crumb { font-size: .78rem; } .crumb span { margin: 0 4px; } }
	@media (prefers-reduced-motion: reduce) { aside, .rail-control .submenu-indicator { transition: none; } }
	@media print { aside, .topbar, .scrim, .alarm-notice { display: none !important; } .shell { display: block; min-height: 0; padding: 0; } }
</style>
