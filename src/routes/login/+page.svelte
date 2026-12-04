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
	<img class="watermark" src={logo} alt="" aria-hidden="true" />
	<section class="login-panel" aria-labelledby="login-heading">
		<div class="brand"><img src={logo} alt="" /><span>Safar Gold</span></div>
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
	</section>
	<p class="footer">Safar Gold · Sistem operasional</p>
</main>

<style>
	@font-face { font-family: 'Safar Playfair'; src: url('../../lib/assets/fonts/playfair-display-latin.woff2') format('woff2'); font-style: normal; font-weight: 600 700; font-display: swap; }
	@font-face { font-family: 'Safar Manrope'; src: url('../../lib/assets/fonts/manrope-latin.woff2') format('woff2'); font-style: normal; font-weight: 400 700; font-display: swap; }
	:global(body) { margin: 0; color: #182332; background: #f8f6f0; font-family: 'Safar Manrope', system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	.login-shell { position: relative; isolation: isolate; overflow-x: clip; min-height: 100dvh; display: flex; flex-direction: column; align-items: center; padding: 32px 20px 24px; }
	.watermark { position: fixed; z-index: -1; right: -70px; bottom: -85px; width: clamp(240px, 29vw, 400px); opacity: .05; pointer-events: none; user-select: none; }
	.login-panel { width: min(100%, 480px); margin: auto 0; border: 1px solid #dfc799; border-radius: 14px; overflow: hidden; background: #fffcf5; }
	.brand { display: flex; align-items: center; gap: 12px; padding: 22px 40px; border-bottom: 2px solid #d6b56f; color: #fff; background: #182b3a; font-family: 'Safar Playfair', Georgia, serif; font-size: 1.4rem; font-weight: 700; }
	.brand img { width: 40px; height: 40px; object-fit: contain; }
	.panel-content { padding: 38px 40px 40px; }
	h1 { margin: 0; font-family: 'Safar Playfair', Georgia, serif; font-size: clamp(1.8rem, 4vw, 2.2rem); line-height: 1.2; }
	.description { margin: 12px 0 30px; color: #4a5868; line-height: 1.5; }
	form { display: grid; }
	label { margin-bottom: 8px; font-size: .875rem; font-weight: 700; }
	input { width: 100%; min-height: 52px; padding: 12px 14px; margin: 0 0 22px; border: 1px solid #b8b3a8; border-radius: 8px; background: #fff; color: #182332; font: inherit; }
	.password-field { position: relative; margin-bottom: 22px; }
	.password-field input { margin: 0; padding-right: 58px; }
	.password-toggle { position: absolute; right: 4px; top: 4px; display: grid; place-items: center; width: 44px; height: 44px; padding: 10px; border: 0; border-radius: 6px; background: transparent; color: #405168; cursor: pointer; }
	.password-toggle :global(svg) { width: 22px; height: 22px; }
	.password-toggle:hover { background: #f2efe7; }
	input:focus-visible, button:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.submit { min-height: 52px; border: 0; border-radius: 8px; background: #c89116; color: #182332; font: inherit; font-weight: 700; cursor: pointer; }
	.submit:hover:not(:disabled) { background: #e0b547; }
	.submit:disabled { opacity: .6; cursor: wait; }
	.error { margin: 0 0 18px; color: #a12222; line-height: 1.5; font-size: .875rem; }
	.help { margin: 25px 0 0; color: #4a5868; font-size: .875rem; line-height: 1.5; }
	.footer { margin: 24px 0 0; color: #596576; font-size: .8125rem; }
	@media (max-width: 600px) { .watermark { display: none; } }
	@media (max-width: 480px) { .brand { padding: 18px 24px; } .panel-content { padding: 30px 24px; } }
</style>
