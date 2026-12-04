<script lang="ts">
	import { goto } from '$app/navigation';
	import logo from '#lib/assets/safar-logo.webp';
	import QueueIcon from '#lib/QueueIcon.svelte';

	let email = $state('');
	let password = $state('');
	let showPassword = $state(false);
	let pending = $state(false);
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
			await goto(result.user?.role === 'kiosk' ? '/kios' : '/admin');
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
		<h1 id="login-heading">Masuk ke Safar Gold</h1>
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
			<button class="submit" type="submit" disabled={pending}>{pending ? 'Sedang masuk…' : 'Masuk'}</button>
		</form>
		<noscript>Aktifkan JavaScript untuk masuk.</noscript>
		<p class="help">Kesulitan masuk? Hubungi administrator sistem.</p>
		</div>
		<p class="footer">Safar Gold · Sistem operasional</p>
	</section>
</main>

<style>
	@font-face { font-family: 'Safar Playfair'; src: url('../../lib/assets/fonts/playfair-display-latin.woff2') format('woff2'); font-style: normal; font-weight: 600 700; font-display: swap; }
	@font-face { font-family: 'Safar Manrope'; src: url('../../lib/assets/fonts/manrope-latin.woff2') format('woff2'); font-style: normal; font-weight: 400 700; font-display: swap; }
	:global(body) { margin: 0; color: #182332; background: #f8f6f0; font-family: 'Safar Manrope', system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	.login-shell { min-height: 100dvh; display: grid; grid-template-columns: 45fr 55fr; }
	.identity { position: relative; isolation: isolate; overflow: hidden; display: flex; flex-direction: column; padding: clamp(32px, 4vw, 64px); background: linear-gradient(145deg, #1b3040, #122331); color: #fffcf5; }
	.brand { display: flex; align-items: center; gap: 14px; font-family: 'Safar Playfair', Georgia, serif; font-size: 1.5rem; font-weight: 700; }
	.brand img { width: 46px; height: 46px; object-fit: contain; }
	.identity-content { position: relative; margin: auto 0; padding: 48px 0 180px; }
	.identity-title { margin: 0; font-family: 'Safar Playfair', Georgia, serif; font-size: clamp(2.2rem, 3vw, 3.5rem); line-height: 1.2; font-weight: 600; }
	.identity-title span { color: #e7c77f; }
	.identity-rule { width: 72px; height: 2px; margin-top: 25px; background: #d6b56f; }
	.identity-description { max-width: 24rem; margin: 22px 0 0; color: #e0e6e8; line-height: 1.6; }
	.watermark { position: absolute; z-index: -1; right: -45px; top: 8%; width: clamp(200px, 25vw, 360px); opacity: .035; pointer-events: none; user-select: none; }
	.login-panel { min-width: 0; display: flex; flex-direction: column; align-items: center; padding: 40px; background: #f8f6f0; }
	.panel-content { width: min(100%, 440px); margin: auto 0; padding: 32px 0; }
	h1 { margin: 0; font-family: 'Safar Playfair', Georgia, serif; font-size: clamp(1.8rem, 4vw, 2.2rem); line-height: 1.2; }
	.description { margin: 12px 0 30px; padding-bottom: 26px; border-bottom: 1px solid #e1d5bd; color: #4a5868; line-height: 1.5; }
	form { display: grid; }
	label { margin-bottom: 8px; font-size: .875rem; font-weight: 700; }
	input { width: 100%; min-height: 52px; padding: 12px 14px; margin: 0 0 22px; border: 1px solid #b8b3a8; border-radius: 8px; background: #fff; color: #182332; font: inherit; }
	input:autofill { -webkit-text-fill-color: #182332; box-shadow: inset 0 0 0 100px #f5efe2; }
	.password-field { position: relative; margin-bottom: 22px; }
	.password-field input { margin: 0; padding-right: 58px; }
	.password-toggle { position: absolute; right: 4px; top: 4px; display: grid; place-items: center; width: 44px; height: 44px; padding: 10px; border: 0; border-radius: 6px; background: transparent; color: #405168; cursor: pointer; }
	.password-toggle :global(svg) { width: 22px; height: 22px; }
	.password-toggle:hover { background: #f2efe7; }
	input:focus-visible, button:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.submit { min-height: 52px; border: 0; border-radius: 8px; background: #d6b56f; color: #182332; font: inherit; font-weight: 700; cursor: pointer; }
	.submit:hover:not(:disabled) { background: #e0b547; }
	.submit:disabled { opacity: .6; cursor: wait; }
	.error { margin: 0 0 18px; color: #a12222; line-height: 1.5; font-size: .875rem; }
	.help { margin: 25px 0 0; color: #4a5868; font-size: .875rem; line-height: 1.5; }
	.footer { margin: 24px 0 0; color: #596576; font-size: .8125rem; text-align: center; }
	@media (min-width: 901px) and (min-height: 601px) {
		.identity::before { content: ''; position: absolute; z-index: -1; inset: 42% 0 0; background: linear-gradient(to bottom, #182b3a 0%, rgba(24, 43, 58, .68) 28%, rgba(18, 35, 49, .12) 100%), url('../../lib/assets/kiosk-logam-mulia.png') center / cover no-repeat; }
	}
	@media (max-width: 900px), (max-height: 600px) {
		.login-shell { display: flex; flex-direction: column; }
		.identity { padding: 18px 24px; border-bottom: 2px solid #d6b56f; }
		.brand { font-size: 1.25rem; }
		.brand img { width: 38px; height: 38px; }
		.identity-content, .watermark { display: none; }
		.login-panel { flex: 1; padding: 32px 24px 24px; }
	}
</style>
