<script lang="ts">
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount, setContext, tick } from 'svelte';
	import logo from '#lib/assets/safar-logo.webp';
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
	// Menu groups by the work they serve; icon is the menu icon of the group's rail button.
	const groups = [
		{ label: 'Dashboard', icon: '/admin', paths: ['/admin'] },
		{ label: 'Pelayanan', icon: '/admin/antrean', paths: ['/admin/antrean', '/admin/pelanggan', '/admin/pengalihan-sesi'] },
		{ label: 'Keuangan', icon: '/admin/pembayaran', paths: ['/admin/pembayaran', '/admin/tutup-kas', '/admin/rekening-safar'] },
		{ label: 'Barang & harga', icon: '/admin/stok', paths: ['/admin/harga', '/admin/stok'] },
		{ label: 'Laporan', icon: '/admin/ringkasan-harian', paths: ['/admin/ringkasan-harian', '/admin/penilaian-cs'] },
		{ label: 'Riwayat', icon: '/admin/riwayat', paths: ['/admin/riwayat/pelayanan', '/admin/riwayat/transaksi', '/admin/riwayat/tutup-kas', '/admin/riwayat/stok', '/admin/riwayat/harga', '/admin/riwayat/pengalihan'] },
		{ label: 'Layar TV', icon: '/admin/video', paths: ['/admin/tampilan-harga', '/admin/video'] },
		{ label: 'Pengaturan', icon: '/admin/pengaturan', paths: ['/admin/users', '/admin/meja', '/admin/naskah-persetujuan'] }
	];
	// A Riwayat page shows the icon of the work it records.
	const iconOf = (href: string) => ({ '/admin/riwayat/pelayanan': '/admin/antrean', '/admin/riwayat/transaksi': '/admin/pembayaran', '/admin/riwayat/tutup-kas': '/admin/tutup-kas', '/admin/riwayat/stok': '/admin/stok', '/admin/riwayat/harga': '/admin/harga', '/admin/riwayat/pengalihan': '/admin/pengalihan-sesi' } as Record<string, string>)[href] ?? href;
	// Finance sees how many payments wait, from any page; refreshed on navigation and every 30 seconds.
	let pendingPayments = $state(0);
	async function loadPendingPayments() {
		if (data.user.role !== 'finance') return;
		try {
			const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ financeSummary { pending } }' }) });
			const result = await response.json();
			if (response.ok && result.data) pendingPayments = result.data.financeSummary.pending;
		} catch { /* the count stays as it was until the next refresh */ }
	}
	afterNavigate(() => { void loadPendingPayments(); });
	onMount(() => {
		if (data.user.role !== 'finance') return;
		const timer = setInterval(() => { if (document.visibilityState === 'visible') void loadPendingPayments(); }, 30000);
		return () => clearInterval(timer);
	});
	let navigation = $derived(groups.map(group => ({ ...group, items: links.filter(link => group.paths.includes(link.href) && link.roles.includes(data.user.role)) })).filter(group => group.items.length));
	let activeGroup = $derived(navigation.find(group => group.items.some(link => link.label === current)));
	let groupOverride = $state<string | null>(null);
	let expandedGroup = $derived(groupOverride ?? (activeGroup && activeGroup.items.length > 1 ? activeGroup.label : ''));
	$effect(() => {
		const path = page.url.pathname;
		groupOverride = null;
	});
	async function collapseGroup() { const label = expandedGroup; groupOverride = ''; await tick(); document.querySelector<HTMLButtonElement>(`button.rail-control[aria-label="${label}"]`)?.focus(); }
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
						{:else if href === '/admin/pelanggan'}<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M5.5 16.5a3.5 3.5 0 0 1 7 0M15 10h3m-3 3h3"/>
						{:else if href === '/admin/users'}<circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v1"/>
						{:else if href === '/admin/harga'}<path d="M20 13 13 20a2 2 0 0 1-2.8 0L4 13.8V4h9.8L20 10.2a2 2 0 0 1 0 2.8Z"/><circle cx="8.5" cy="8.5" r="1"/>
						{:else if href === '/admin/stok'}<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10"/>
						{:else if href === '/admin/tutup-kas'}<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 11h8M8 15h4"/><path d="m14 16.5 1.5 1.5 3-3"/>
						{:else if href === '/admin/ringkasan-harian'}<path d="M3 20h18"/><rect x="5" y="12" width="3" height="6" rx="1"/><rect x="10.5" y="7" width="3" height="11" rx="1"/><rect x="16" y="4" width="3" height="14" rx="1"/>
						{:else if href === '/admin/pembayaran'}<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9.5v5M18 9.5v5"/>
						{:else if href === '/admin/pengalihan-sesi'}<path d="M4 8h14l-3-3M20 16H6l3 3"/>
						{:else if href === '/admin/penilaian-cs'}<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>
						{:else if href === '/admin/naskah-persetujuan'}<path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5"/>
						{:else if href === '/admin/rekening-safar'}<path d="M3 10 12 4l9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>
						{:else if href === '/admin/meja'}<rect x="3" y="4" width="11" height="15" rx="1.5"/><path d="M8 16h1M17 9h4v10h-4zM3 22h18"/>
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
}} onpointerdown={(event) => { if (accountOpen && !accountDetails?.contains(event.target as Node)) accountOpen = false; }} onresize={() => { if (window.innerWidth > 900 && window.innerHeight > 600 && menuOpen) void closeMenu(); }} />
<div class="shell">
	{#if menuOpen}<button class="scrim" tabindex="-1" aria-label="Tutup menu" onclick={closeMenu}></button>{/if}
	<aside id="admin-menu" class:open={menuOpen} class:with-panel={expandedGroup !== ''} aria-label="Navigasi Safar Gold">
		<div class="rail">
			<button class="close-menu" bind:this={closeMenuButton} onclick={closeMenu}>Tutup menu</button>
			<div class="rail-top">
			<a class="brand" href="/admin" aria-label="Safar Gold - Dashboard" onclick={() => menuOpen = false}><img class="brand-logo" src={logo} alt="" /><span class="brand-label">Safar Gold<small>Sistem operasional</small></span></a>
			<nav aria-label="Menu utama">
				{#each navigation as group}
					<div class="nav-group">
						{#if group.items.length === 1}
							<a class="rail-control" href={group.items[0].href} aria-label={group.items[0].href === '/admin/pembayaran' && pendingPayments ? `${group.label}, ${pendingPayments} pembayaran menunggu konfirmasi` : group.label} class:active={activeGroup?.label === group.label} aria-current={activeGroup?.label === group.label ? 'page' : undefined} onclick={() => menuOpen = false}>
								{@render menuIcon(group.icon)}<span class="nav-label">{group.label}</span>{#if group.items[0].href === '/admin/pembayaran' && pendingPayments}<span class="nav-badge" aria-hidden="true">{pendingPayments > 99 ? '99+' : pendingPayments}</span>{/if}
							</a>
						{:else}
							<button class="rail-control" aria-label={group.items.some((link) => link.href === '/admin/pembayaran') && pendingPayments ? `${group.label}, ${pendingPayments} pembayaran menunggu konfirmasi` : group.label} class:active={activeGroup?.label === group.label} aria-expanded={expandedGroup === group.label} aria-controls="management-menu" onclick={() => groupOverride = expandedGroup === group.label ? '' : group.label}>
								{@render menuIcon(group.icon)}<span class="nav-label">{group.label}</span>{#if group.items.some((link) => link.href === '/admin/pembayaran') && pendingPayments}<span class="nav-badge" aria-hidden="true">{pendingPayments > 99 ? '99+' : pendingPayments}</span>{/if}<svg class="submenu-indicator" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m4 2 4 4-4 4" /></svg>
							</button>
							{#if expandedGroup === group.label}
								<section class="subpanel" id="management-menu" aria-label={group.label}>
									<div class="panel-heading"><h2>{group.label}</h2><button aria-label="Tutup submenu" onclick={collapseGroup}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg></button></div>
									{#each group.items as link}
										<a class="sub-link" href={link.href} aria-current={current === link.label ? 'page' : undefined} onclick={() => menuOpen = false}>{@render menuIcon(iconOf(link.href))}<span>{link.short ?? link.label}</span>{#if link.href === '/admin/pembayaran' && pendingPayments}<span class="sub-count">{pendingPayments > 99 ? '99+' : pendingPayments}<span class="sr-only"> menunggu konfirmasi</span></span>{/if}</a>
									{/each}
								</section>
							{/if}
						{/if}
					</div>
				{/each}
			</nav>
			</div>
			<div class="sidebar-foot"><button class="rail-control rail-logout" aria-label="Keluar dari akun" onclick={() => { signOutError = ''; logoutDialog.showModal(); }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 4H5v16h5m4-4 4-4-4-4m4 4H9"/></svg><span class="nav-label">Keluar</span></button></div>
		</div>
	</aside>
	<div class="workspace" inert={menuOpen}>
		<header class="topbar">
			<div class="heading"><button class="menu" bind:this={menuButton} aria-label="Buka menu" aria-controls="admin-menu" aria-expanded={menuOpen} onclick={openMenu}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg></button><div class="page-heading"><span class="crumb">Safar Gold <span>/</span> {#if activeGroup && activeGroup.items.length > 1}{activeGroup.label}<span>/</span>{/if}<strong aria-current="page">{current}</strong></span></div></div>
			<details class="account" bind:this={accountDetails} bind:open={accountOpen}>
				<summary class="account-trigger" bind:this={accountTrigger} aria-label={`Menu akun ${data.user.name}`}><span class="avatar" aria-hidden="true">{data.user.name.slice(0, 1).toUpperCase()}</span><span class="account-name">{data.user.name}<small>{data.user.role === 'cs' ? 'CS' : data.user.role === 'finance' ? 'Finance' : 'Admin'}</small></span><svg class="account-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary>
				<div class="account-menu"><a href="/admin/akun" onclick={() => { accountOpen = false; }}>Akun saya</a><button onclick={() => { accountOpen = false; signOutError = ''; logoutDialog.showModal(); }}>Keluar</button></div>
			</details>
		</header>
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
	:global(body) { margin: 0; background: #f8f6f0; color: #242321; font-family: 'Safar Manrope', system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	.shell { --navy: #182332; --gold: #e7c77f; display: flex; gap: 12px; min-height: 100dvh; padding: 12px; }
	/* The navy column runs the full page height with Keluar at its foot; the logo and menu stay in view while the page
	   scrolls. Keluar is also in the account menu of the sticky top bar. */
	aside { position: relative; z-index: 20; flex: 0 0 80px; width: 80px; align-self: stretch; color: #ede9e1; }
	aside.with-panel { flex-basis: 320px; width: 320px; }
	.rail { width: 80px; height: 100%; min-height: calc(100dvh - 24px); display: flex; flex-direction: column; align-items: center; padding: 0 10px; background: var(--navy); border-radius: 18px; }
	.rail-top { position: sticky; top: 12px; z-index: 1; display: flex; flex-direction: column; width: 100%; }
	.brand { display: flex; justify-content: center; align-items: center; color: #ede9e1; text-decoration: none; flex: 0 0 76px; padding: 0; }
	.brand-logo { width: 36px; height: 36px; object-fit: contain; }
	.brand-label { display: none; }
	nav { display: flex; flex-direction: column; gap: 8px; width: 100%; flex: 1; padding-top: 12px; border-top: 1px solid #354255; }
	.rail-control { position: relative; display: flex; align-items: center; justify-content: center; width: 52px; min-height: 48px; padding: 0; margin: 0 auto; border: 1px solid transparent; border-radius: 14px; color: #ede9e1; background: transparent; text-decoration: none; }
	svg { width: 22px; height: 22px; flex-shrink: 0; }
	.rail-control:hover { background: #344255; color: #fffdf8; }
	.nav-badge { position: absolute; top: 2px; right: 2px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px; background: #c89116; color: #182332; font-size: .72rem; font-weight: 800; line-height: 20px; text-align: center; font-variant-numeric: tabular-nums; }
	.rail-control.active .nav-badge { background: #182332; color: #fffcf5; }
	.rail-control[aria-expanded="true"] { border-color: var(--gold); }
	.rail-control.active { background: var(--gold); color: #182332; border-radius: 12px; }
	.rail-control.active:hover { background: #f0d99e; }
	.submenu-indicator { position: absolute; right: 3px; bottom: 5px; width: 10px; height: 10px; }
	.rail-control[aria-expanded="true"] .submenu-indicator { transform: rotate(90deg); }
	.nav-label { position: absolute; z-index: 25; left: calc(100% + 18px); top: 50%; transform: translateY(-50%); padding: 10px 14px; background: #182332; border-radius: 8px; color: #ede9e1; font-size: .85rem; font-weight: 600; white-space: nowrap; visibility: hidden; opacity: 0; pointer-events: none; }
	.rail-control:hover .nav-label, .rail-control:focus-visible .nav-label { visibility: visible; opacity: 1; }
	@media (min-width: 901px) and (min-height: 601px) {
		.with-panel .rail { border-radius: 18px 0 0 18px; }
		.with-panel .rail-control .nav-label { left: calc(100% + 258px); }
		.with-panel .rail-control[aria-expanded="true"] .nav-label { display: none; }
		.nav-label::before { content: ''; position: absolute; left: -6px; top: calc(50% - 6px); width: 12px; height: 12px; background: #182332; transform: rotate(45deg); }
	}
	.sidebar-foot { display: grid; place-items: center; width: 100%; flex: 0 0 72px; margin-top: auto; border-top: 1px solid #354255; }
	.avatar { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; background: var(--gold); color: #242321; font-weight: 700; flex-shrink: 0; }
	.subpanel { position: absolute; top: 0; left: 70px; height: calc(100dvh - 24px); width: 240px; overflow-y: auto; padding: 0 16px 16px; background: #202e3e; border-left: 1px solid #354255; border-radius: 0 18px 18px 0; scrollbar-width: thin; scrollbar-color: #aab3bf #202e3e; }
	.panel-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 76px; margin-bottom: 12px; border-bottom: 1px solid #354255; }
	.panel-heading h2 { margin: 0; color: #fffaf0; font-size: 1rem; font-weight: 700; }
	.panel-heading button { display: grid; place-items: center; min-width: 44px; min-height: 44px; border: 0; border-radius: 8px; color: #b9c3ce; background: transparent; }
	.panel-heading button svg { width: 18px; height: 18px; }
	.panel-heading button:hover { background: #405169; }
	.sub-link { position: relative; display: flex; align-items: center; gap: 12px; min-height: 48px; padding: 12px; margin-bottom: 6px; color: #f5f0e8; border: 1px solid transparent; border-radius: 8px; text-decoration: none; font-size: .9rem; font-weight: 550; }
	.sub-link svg { width: 20px; height: 20px; }
	.sub-link:hover { background: #405169; }
	.sub-link:focus-visible, .panel-heading button:focus-visible { outline: 3px solid #f5d488; outline-offset: -3px; }
	.sub-link[aria-current="page"] { background: #35465a; color: #fffaf0; font-weight: 700; }
	.sub-link[aria-current="page"]::before { content: ''; position: absolute; left: 0; top: 11px; bottom: 11px; width: 2px; border-radius: 2px; background: var(--gold); }
	.sub-link[aria-current="page"]:hover { background: #405169; }
	.sub-count { margin-left: auto; min-width: 22px; padding: 1px 7px; border-radius: 99px; background: #c89116; color: #182332; font-size: .75rem; font-weight: 800; text-align: center; font-variant-numeric: tabular-nums; }
	.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	.workspace { min-width: 0; flex: 1; }
	.topbar { position: sticky; top: 12px; z-index: 10; min-height: 72px; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 24px; background: #fffcf5; color: #242321; border: 1px solid #e9e1d2; border-radius: 12px; }
	/* The sticky bar sits 8–12px below the viewport edge; this strip in the page colour keeps scrolled content out of that gap. */
	.topbar::before { content: ''; position: absolute; top: -13px; left: -1px; right: -1px; height: 12px; background: #f8f6f0; pointer-events: none; }
	.heading { display: flex; align-items: center; gap: 12px; min-width: 0; }
	.page-heading { display: grid; gap: 2px; min-width: 0; } .crumb strong { color: #182332; font-weight: 700; }
	.crumb { font-size: .875rem; color: #625c53; line-height: 1.5; }
	.crumb span { margin: 0 8px; color: #806225; }
	.account { position: relative; flex-shrink: 0; }
	.account-trigger { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 5px 8px; border-radius: 9px; cursor: pointer; list-style: none; }
	.account-trigger::-webkit-details-marker { display: none; } .account-trigger:hover, .account[open] .account-trigger { background: #f3eee3; }
	.account-trigger:focus-visible { outline: 3px solid #bd8e28; outline-offset: 2px; }
	.account-chevron { width: 16px; height: 16px; } .account[open] .account-chevron { transform: rotate(180deg); }
	.account-menu { position: absolute; z-index: 30; right: 0; top: calc(100% + 10px); min-width: 210px; padding: 6px; border: 1px solid #e9e1d2; border-radius: 10px; background: #fffcf5; box-shadow: 0 12px 28px #18233226; }
	.account-menu a, .account-menu button { display: block; width: 100%; padding: 12px; border: 0; border-radius: 7px; background: transparent; color: #202b3a; text-align: left; text-decoration: none; font: inherit; font-size: .875rem; }
	.account-menu a:hover, .account-menu button:hover { background: #f3eee3; }
	.account-name { font-size: .875rem; font-weight: 650; max-width: 200px; overflow-wrap: anywhere; }
	.brand small { display: block; margin-top: 4px; color: #d4cabb; font-size: .75rem; font-weight: 400; }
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
		aside, aside.with-panel { position: fixed; top: 8px; bottom: 8px; left: 8px; width: min(320px, calc(100vw - 32px)); height: calc(100dvh - 16px); visibility: hidden; transform: translateX(calc(-100% - 16px)); transition: transform .18s ease, visibility .18s; }
		aside.open { visibility: visible; transform: translateX(0); }
		.rail-top { display: contents; }
		.rail { width: 100%; height: 100%; min-height: 0; padding: 16px; border-radius: 18px; align-items: stretch; background: var(--navy); }
		.close-menu { display: block; align-self: flex-end; min-height: 44px; padding: 8px 12px; border: 1px solid #847862; border-radius: 8px; background: transparent; color: #ede9e1; }
		.brand { justify-content: flex-start; gap: 12px; flex: 0 0 auto; padding: 12px 0 24px; }
		.brand-label { display: block; font-weight: 650; }
		nav { overflow-y: auto; min-height: 0; padding-top: 12px; }
		.submenu-indicator { position: static; width: 16px; height: 16px; margin-left: auto; }
		.rail-control { justify-content: flex-start; gap: 14px; width: 100%; padding: 12px; }
		.nav-label { position: static; transform: none; padding: 0; background: none; color: inherit; visibility: visible; opacity: 1; white-space: normal; }
		.subpanel { position: static; height: auto; width: auto; margin: 8px 0 0 24px; padding: 8px; border-radius: 12px; overflow: visible; }
		.panel-heading { display: none; }
		.sidebar-foot { display: flex; align-items: center; flex: 0 0 auto; padding: 16px 0 0; }
		.rail-logout { width: auto; flex: 1; }
		.scrim { display: block; position: fixed; z-index: 19; inset: 0; border: 0; background: #17120c99; }
		.topbar { top: 8px; padding: 12px 16px; }
		.menu { display: grid; place-items: center; min-width: 44px; min-height: 44px; padding: 8px; border: 1px solid #c9beaa; border-radius: 8px; background: transparent; color: #242321; }
	}
	@media (max-width: 540px) { .account-name { display: none; } .topbar { gap: 8px; padding-inline: 12px; } .crumb { font-size: .78rem; } .crumb span { margin: 0 4px; } }
	@media (prefers-reduced-motion: reduce) { aside { transition: none; } }
	@media print { aside, .topbar, .scrim { display: none !important; } .shell { display: block; min-height: 0; padding: 0; } }
</style>
