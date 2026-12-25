<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import logo from '#lib/assets/safar-logo.webp';
	import QueueIcon from '#lib/QueueIcon.svelte';

	let email = $state('');
	let password = $state('');
	let showPassword = $state(false);
	let pending = $state(false);
	// The server-rendered form posts straight to the auth API (raw JSON with the session token) if it is
	// submitted before the page hydrates, so submitting stays disabled until the script is running.
	let ready = $state(false);
	onMount(() => { ready = true; });
	let message = $state('');

	async function signIn(event: SubmitEvent) {
		event.preventDefault();
		if (pending) return;
		pending = true;
		message = '';
		try {
			const response = await fetch('/api/auth/sign-in/email', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ email: email.trim(), password })
			});
			if (!response.ok) {
				message = response.status === 429
					? 'Terlalu banyak percobaan. Tunggu sebentar, lalu coba lagi.'
					: response.status >= 500
						? 'Layanan masuk sedang bermasalah. Silakan coba lagi.'
						: 'Email atau kata sandi tidak sesuai. Silakan coba lagi.';
				return;
			}
			const result = await response.json();
			password = '';
			await goto(result.user?.role === 'kiosk' ? '/kios' : result.user?.role === 'customer_tablet' ? '/pelanggan' : '/admin');
		} catch {
			message = 'Tidak dapat terhubung. Periksa koneksi dan coba lagi.';
		} finally {
			pending = false;
		}
	}
</script>

<svelte:head>
	<title>Masuk — Safar Gold</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="login-shell">
	<aside class="identity" aria-label="Safar Gold">
		<div class="brand"><img src={logo} alt="" /><span>Safar Gold</span></div>
		<div class="identity-content">
			<p class="identity-title">Sistem operasional<br /><span>Safar Gold</span></p>
			<div class="identity-rule" aria-hidden="true"></div>
			<p class="identity-description">Mendukung pelayanan Safar Gold dalam satu sistem.</p>
		</div>
		<img class="watermark" src={logo} alt="" aria-hidden="true" />
	</aside>
	<section class="login-panel" aria-labelledby="login-heading">
		<div class="panel-content">
		<h1 id="login-heading">Masuk</h1>
		<p class="description">Gunakan akun yang diberikan oleh administrator.</p>
		<form method="post" action="/api/auth/sign-in/email" onsubmit={signIn}>
			<label for="email">Email</label>
			<input id="email" name="email" type="email" autocomplete="username" required bind:value={email} />
			<label for="password">Kata sandi</label>
			<div class="password-field">
				<input id="password" name="password" type={showPassword ? 'text' : 'password'} autocomplete="current-password" required bind:value={password} />
				<button class="password-toggle" type="button" aria-controls="password" aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} onclick={() => showPassword = !showPassword}><QueueIcon name={showPassword ? 'eye-off' : 'eye'} /></button>
			</div>
			{#if message}<p class="error" role="alert">{message}</p>{/if}
			<button class="submit" type="submit" disabled={pending || !ready}>{pending ? 'Sedang masuk…' : 'Masuk'}</button>
		</form>
		<noscript>Aktifkan JavaScript untuk masuk.</noscript>
		</div>
		<p class="help"><QueueIcon name="user" /><span>Kesulitan masuk? Hubungi administrator sistem.</span></p>
	</section>
</main>

<style>
	@font-face { font-family: 'Safar Playfair'; src: url('../../lib/assets/fonts/playfair-display-latin.woff2') format('woff2'); font-style: normal; font-weight: 600 700; font-display: swap; }
	@font-face { font-family: 'Safar Manrope'; src: url('../../lib/assets/fonts/manrope-latin.woff2') format('woff2'); font-style: normal; font-weight: 400 700; font-display: swap; }
	/* Tied to this page being on screen: after a client-side move its stylesheet stays, and must not colour the next page. */
	:global(body:has(.login-shell)) { margin: 0; color: #182332; background: #122331; font-family: 'Safar Manrope', system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	::selection { background: #e7c77f; color: #182332; }
	/* The gold photograph spans the whole screen; the login card stands on it as a full-height panel. */
	.login-shell { position: relative; isolation: isolate; min-height: 100dvh; display: grid; grid-template-columns: minmax(0, 1fr) clamp(440px, 36%, 620px); gap: 24px; padding: 24px; background: #122331 url('../../lib/assets/kiosk-logam-mulia.png') 92% 62% / max(100%, 256dvh) auto no-repeat; }
	/* The 2:1 photo is enlarged (at least 128% of the height) and shifted so the large bar's engraving stays left of the card. */
	.login-shell::before { content: ''; position: absolute; z-index: -1; inset: 0; background: linear-gradient(90deg, rgba(18, 35, 49, .97) 0%, rgba(18, 35, 49, .92) 28%, rgba(18, 35, 49, .6) 46%, rgba(18, 35, 49, .12) 64%, rgba(18, 35, 49, .18) 100%); }
	.identity { position: relative; isolation: isolate; overflow: hidden; display: flex; flex-direction: column; padding: clamp(16px, 2.5vw, 40px); color: #fffcf5; }
	.brand { display: flex; align-items: center; gap: 14px; font-family: 'Safar Playfair', Georgia, serif; font-size: 1.5rem; font-weight: 700; }
	.brand img { width: 46px; height: 46px; object-fit: contain; }
	.identity-content { position: relative; margin: auto 0; padding: 48px 0; }
	.identity-title { margin: 0; font-family: 'Safar Playfair', Georgia, serif; font-size: clamp(2.4rem, 3.6vw, 4rem); line-height: 1.15; font-weight: 600; text-wrap: balance; text-shadow: 0 2px 24px rgba(18, 35, 49, .5); }
	.identity-title span { color: #e7c77f; }
	.identity-rule { width: 72px; height: 2px; margin-top: 28px; background: #d6b56f; }
	.identity-description { max-width: 28rem; text-wrap: pretty; margin: 22px 0 0; color: #e0e6e8; line-height: 1.6; }
	.watermark { position: absolute; z-index: -1; right: -45px; top: 8%; width: clamp(200px, 25vw, 360px); opacity: .035; pointer-events: none; user-select: none; }
	.login-panel { position: relative; min-width: 0; display: flex; flex-direction: column; align-items: center; padding: 40px clamp(32px, 4vw, 72px) 28px; border-radius: 16px; background: #fffcf5; box-shadow: 0 24px 64px rgba(6, 14, 22, .38); }
	.panel-content { width: min(100%, 460px); margin: auto 0; padding: 16px 0; }
	h1 { margin: 0; font-family: 'Safar Playfair', Georgia, serif; font-size: clamp(2rem, 2.6vw, 3rem); line-height: 1.2; }
	.description { margin: 12px 0 30px; font-size: 1.0625rem; padding-bottom: 26px; border-bottom: 1px solid #e1d5bd; color: #4a5868; line-height: 1.5; }
	form { display: grid; }
	label { margin-bottom: 8px; font-size: .875rem; font-weight: 700; }
	input { width: 100%; min-height: 52px; padding: 12px 14px; margin: 0 0 22px; border: 1px solid #b8b3a8; border-radius: 8px; background: #fff; color: #182332; font: inherit; caret-color: #9b7110; }
	/* Autofilled fields keep the same white surface as empty ones. */
	input:autofill { -webkit-text-fill-color: #182332; box-shadow: inset 0 0 0 100px #fff; }
	.password-field { position: relative; margin-bottom: 22px; }
	.password-field input { margin: 0; padding-right: 58px; }
	.password-toggle { position: absolute; right: 4px; top: 4px; display: grid; place-items: center; width: 44px; height: 44px; padding: 10px; border: 0; border-radius: 6px; background: transparent; color: #405168; cursor: pointer; }
	.password-toggle :global(svg) { width: 22px; height: 22px; }
	.password-toggle:hover { background: #f2efe7; }
	input:focus-visible, button:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.submit { min-height: 52px; border: 0; border-radius: 8px; background: #c89116; color: #182332; font: inherit; font-weight: 700; cursor: pointer; transition: background-color .15s ease-out; }
	.submit:hover:not(:disabled) { background: #d9a42e; }
	.submit:disabled { opacity: .6; cursor: wait; }
	.error { margin: 0 0 18px; color: #a12222; line-height: 1.5; font-size: .875rem; }
	/* Help sits at the foot of the card so the full-height panel has a defined top, middle and end. */
	.help { display: flex; align-items: center; gap: 12px; width: min(100%, 460px); margin: 24px 0 0; padding: 14px 16px; border-radius: 10px; background: #f5efe2; color: #4a5868; font-size: .875rem; line-height: 1.5; }
	.help :global(svg) { flex: none; width: 20px; height: 20px; color: #9b7110; }
	/* Tall desktop screens: a larger form fills the full-height card instead of floating in it. */
	@media (min-width: 901px) and (min-height: 860px) {
		h1 { font-size: 3.25rem; }
		.description { margin: 14px 0 36px; padding-bottom: 32px; font-size: 1.125rem; }
		label { margin-bottom: 10px; font-size: .9375rem; }
		input, .submit { min-height: 60px; font-size: 1.0625rem; }
		input { margin-bottom: 28px; }
		.password-field { margin-bottom: 28px; }
		.password-toggle { top: 8px; }
		.help { font-size: .9375rem; }
	}
	@media (prefers-reduced-motion: reduce) { .submit { transition: none; } }
	@media (max-width: 900px), (max-height: 600px) {
		/* The photograph becomes a short header; the card fills the width below it. */
		.login-shell { display: flex; flex-direction: column; gap: 0; padding: 0; background-position: center 60%; background-size: cover; }
		.login-shell::before { background: linear-gradient(180deg, rgba(18, 35, 49, .92), rgba(18, 35, 49, .75)); }
		.identity { padding: 18px 24px 34px; }
		.brand { font-size: 1.25rem; }
		.brand img { width: 38px; height: 38px; }
		.identity-content, .watermark { display: none; }
		.login-panel { flex: 1; margin-top: -16px; padding: 32px 24px 24px; border-radius: 16px 16px 0 0; box-shadow: none; }
	}
	/* Short landscape screens (for example 1024x600): tighter spacing so the whole form fits without scrolling. */
	@media (max-height: 600px) {
		.identity { padding: 12px 24px 26px; }
		.login-panel { padding: 20px 24px 16px; }
		.panel-content { padding: 0; }
		h1 { font-size: 1.75rem; }
		.description { margin: 6px 0 16px; padding-bottom: 14px; }
		input, .password-field { margin-bottom: 14px; }
		.help { margin-top: 14px; padding: 10px 14px; }
	}
</style>
