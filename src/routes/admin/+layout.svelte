<script lang="ts">
	import { beforeNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { setContext, tick } from 'svelte';
	import type { LayoutData } from './$types';
	let { data, children }: { data: LayoutData; children: import('svelte').Snippet } = $props();
	let menuOpen = $state(false);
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
	async function closeMenu() { menuOpen = false; await tick(); if (window.innerWidth <= 900) menuButton?.focus(); }
	function hasUnsavedChanges() { return document.querySelector('[data-unsaved="true"]') !== null; }
	function confirmDiscard() { return !hasUnsavedChanges() || window.confirm('Ada isian yang belum disimpan. Tinggalkan halaman dan buang perubahan?'); }
	beforeNavigate((navigation) => {
		if (!signedOut && hasUnsavedChanges()) {
			if (navigation.willUnload) navigation.cancel();
			else if (!confirmDiscard()) navigation.cancel();
		}
	});
	const links = [
		{ href: '/admin', label: 'Dashboard', roles: ['admin', 'cs', 'finance'] },
		{ href: '/admin/antrean', label: 'Antrean', roles: ['admin', 'cs'] },
		{ href: '/admin/users', label: 'Pengguna', roles: ['admin'] },
		{ href: '/admin/harga', label: 'Harga acuan', roles: ['admin'] },
		{ href: '/admin/stok', label: 'Stok manual', roles: ['admin'] },
		{ href: '/admin/video', label: 'Video TV', roles: ['admin'] }
	];
	let current = $derived(links.findLast((link) => page.url.pathname === link.href || (link.href !== '/admin' && page.url.pathname.startsWith(`${link.href}/`)))?.label ?? 'Dashboard');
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

<svelte:window onkeydown={(event) => { if (event.key === 'Escape' && menuOpen) void closeMenu(); }} onresize={() => { if (window.innerWidth > 900 && menuOpen) void closeMenu(); }} />
<div class="shell">
	{#if menuOpen}<button class="scrim" tabindex="-1" aria-label="Tutup menu" onclick={closeMenu}></button>{/if}
	<aside id="admin-menu" class:open={menuOpen} aria-label="Navigasi Safar Gold">
		<button class="close-menu" bind:this={closeMenuButton} onclick={closeMenu}>Tutup menu</button>
		<a class="brand" href="/admin" onclick={() => menuOpen = false}><span class="brand-mark">S</span><span>Safar Gold<small>Sistem operasional</small></span></a>
		<nav aria-label="Menu utama">
			<p>MENU UTAMA</p>
			{#each links.filter((link) => link.roles.includes(data.user.role)) as link}
				<a href={link.href} class:active={current === link.label} aria-current={current === link.label ? 'page' : undefined} onclick={() => menuOpen = false}>{link.label}</a>
			{/each}
		</nav>
		<div class="sidebar-foot">Safar Gold <span>·</span> Operasional</div>
	</aside>
	<div class="workspace" inert={menuOpen}>
		<header class="topbar">
			<div class="heading"><button class="menu" bind:this={menuButton} aria-label="Buka menu" aria-controls="admin-menu" aria-expanded={menuOpen} onclick={openMenu}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg></button><span class="crumb">Safar Gold <span>/</span> <strong>{current}</strong></span></div>
			<div class="account"><span class="avatar" aria-hidden="true">{data.user.name.slice(0, 1).toUpperCase()}</span><span class="account-name">{data.user.name}<small>{data.user.role === 'cs' ? 'CS' : data.user.role === 'finance' ? 'Finance' : 'Admin'}</small></span><button class="logout" onclick={() => { signOutError = ''; logoutDialog.showModal(); }}>Keluar</button></div>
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
	:global(body) { margin: 0; background: #f8f6f0; color: #211d19; font-family: system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	.shell { display: flex; min-height: 100vh; }
	aside { width: 238px; flex: 0 0 238px; background: #211c17; color: #f5efe3; display: flex; flex-direction: column; position: sticky; top: 0; height: 100vh; }
	.brand { display: flex; align-items: center; gap: 12px; padding: 24px 20px; color: #fff9ef; font: 600 1.2rem Georgia, serif; text-decoration: none; }
	.brand-mark { display: grid; place-items: center; width: 38px; height: 38px; border: 1px solid #ba9650; color: #e4c27c; font-size: 1.3rem; }
	.brand small, .account-name small { display: block; margin-top: 4px; color: #c9bda9; font: 400 .72rem system-ui, sans-serif; }
	nav { padding: 20px 12px; } nav p { margin: 0 12px 12px; color: #c1b5a4; font-size: .68rem; font-weight: 700; letter-spacing: .08em; }
	nav a { display: block; padding: 12px 14px; margin: 3px 0; border-radius: 7px; color: #eee7dc; text-decoration: none; font-size: .91rem; }
	nav a:hover { background: #393128; } nav a.active { background: #4c3b22; color: #f7dda3; font-weight: 650; }
	.sidebar-foot { margin: auto 24px 24px; padding-top: 18px; border-top: 1px solid #51483e; color: #c1b5a4; font-size: .75rem; } .sidebar-foot span { color: #d8ba7a; }
	.workspace { min-width: 0; flex: 1; } .topbar { min-height: 76px; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px clamp(20px, 3vw, 40px); background: #fff; border-bottom: 1px solid #e8e4d8; }
	.heading, .account { display: flex; align-items: center; gap: 12px; } .crumb { color: #665f56; font-size: .875rem; } .crumb span { margin: 0 8px; color: #a69d90; } .crumb strong { color: #211d19; }
	.avatar { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; background: #eee4d0; color: #664b17; font-weight: 700; } .account-name { font-size: .85rem; font-weight: 650; } .account-name small { color: #665f56; }
	button { font: inherit; cursor: pointer; } .menu, .logout, .dialog-actions button { min-height: 44px; padding: 9px 15px; border: 1px solid #d5cec2; border-radius: 8px; background: white; color: #29231c; } .menu { display: none; font-size: 1.1rem; } .logout { font-size: .85rem; }
	button:focus-visible, a:focus-visible { outline: 3px solid #bd8e28; outline-offset: 3px; } button:disabled { opacity: .6; cursor: not-allowed; }
	dialog { width: min(440px, calc(100% - 32px)); padding: 26px; border: 0; border-radius: 12px; color: #211d19; box-shadow: 0 16px 50px #0003; } dialog::backdrop { background: #17120cc0; } dialog h2 { margin: 0; font: 600 1.35rem Georgia, serif; } dialog p { color: #5d564d; line-height: 1.5; } dialog .error { color: #8e1e1e; } .dialog-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 24px; } .dialog-actions .primary { background: #c89116; border-color: #c89116; color: #1a1a1a; font-weight: 700; }
	.scrim, .close-menu { display: none; }
	@media (max-width: 900px) { aside { position: fixed; z-index: 21; left: 0; visibility: hidden; transform: translateX(-100%); transition: transform .18s ease, visibility .18s; } aside.open { visibility: visible; transform: translateX(0); } .menu { display: inline-block; } .close-menu { display: block; align-self: flex-end; margin: 12px 12px 0; padding: 10px; border: 1px solid #6f6251; border-radius: 7px; background: transparent; color: #fff; } .scrim { display: block; position: fixed; z-index: 20; inset: 0; border: 0; background: #17120c99; } }
	@media (max-width: 540px) { .account-name, .avatar { display: none; } .topbar { padding-inline: 16px; } }
	@media (prefers-reduced-motion: reduce) { aside { transition: none; } }
	@media print { aside, .topbar, .scrim { display: none !important; } .shell { display: block; min-height: 0; } }
</style>
