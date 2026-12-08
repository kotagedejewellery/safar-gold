<script lang="ts">
	import { page } from '$app/state';
	import logo from '#lib/assets/safar-logo.webp';

	// SvelteKit's own messages are English; messages thrown by Safar routes are already Indonesian.
	let title = $derived(page.status === 404 ? 'Halaman tidak ditemukan' : page.status >= 500 ? 'Terjadi gangguan' : 'Halaman tidak dapat dibuka');
	let message = $derived(
		page.status >= 500 || !page.error?.message || page.error.message === 'Not Found'
			? page.status === 404 ? 'Alamat yang Anda buka tidak ada atau sudah dipindahkan.' : 'Silakan coba lagi beberapa saat lagi.'
			: page.error.message
	);
	const staffPrefixes = ['/admin', '/kios', '/pelanggan'];
	let staffArea = $derived(staffPrefixes.some((prefix) => page.url.pathname === prefix || page.url.pathname.startsWith(`${prefix}/`)));
	let adminArea = $derived(page.url.pathname === '/admin' || page.url.pathname.startsWith('/admin/'));
	let showDashboard = $derived(adminArea && page.url.pathname !== '/admin');
</script>

<svelte:head>
	<title>{title} · Safar Gold</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="error-page">
	<img class="mark" src={logo} alt="" width="56" height="62" />
	<h1>{title}</h1>
	<p class="message">{message}</p>
	<div class="actions">
		{#if staffArea}
			<button class="primary" type="button" onclick={() => history.back()}>Kembali ke halaman sebelumnya</button>
			{#if showDashboard}<a class="secondary" href="/admin">Buka dashboard</a>{/if}
		{:else}
			<a class="primary" href="/">Kembali ke beranda</a>
		{/if}
	</div>
	<p class="status">Kode kesalahan {page.status}</p>
</main>

<style>
	@font-face { font-family: 'Safar Playfair'; src: url('../lib/assets/fonts/playfair-display-latin.woff2') format('woff2'); font-style: normal; font-weight: 600 700; font-display: swap; }
	@font-face { font-family: 'Safar Manrope'; src: url('../lib/assets/fonts/manrope-latin.woff2') format('woff2'); font-style: normal; font-weight: 400 700; font-display: swap; }
	:global(body:has(.error-page)) { margin: 0; }
	.error-page { box-sizing: border-box; min-height: 100vh; display: grid; place-content: center; justify-items: start; gap: 0; padding: 48px clamp(20px, 6vw, 64px); background: #182332; color: #fffcf5; font-family: 'Safar Manrope', 'Segoe UI', sans-serif; line-height: 1.6; }
	.mark { width: 56px; height: auto; margin-bottom: 32px; }
	.status { margin: 28px 0 0; color: #aab2bf; font-size: .9rem; font-variant-numeric: tabular-nums; }
	h1 { margin: 0; font-family: 'Safar Playfair', Georgia, serif; font-weight: 600; font-size: clamp(2rem, 5vw, 3.2rem); line-height: 1.1; letter-spacing: -.01em; text-wrap: balance; }
	.message { margin: 16px 0 0; max-width: 48ch; color: #d9dde4; font-size: 1.1rem; }
	.actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 32px; }
	.actions a, .actions button { display: inline-flex; align-items: center; min-height: 52px; padding: 0 24px; border: 1.5px solid transparent; border-radius: 10px; font: 700 1rem/1 'Safar Manrope', 'Segoe UI', sans-serif; text-decoration: none; cursor: pointer; transition: background-color .2s, border-color .2s, color .2s; }
	.primary { background: #c89116; color: #182332; }
	.primary:hover { background: #d9a42e; }
	.actions a:focus-visible { outline: 3px solid #e7c77f; outline-offset: 3px; }
	@media (max-width: 520px) { .actions { display: grid; width: 100%; } .actions a, .actions button { justify-content: center; } }
</style>
