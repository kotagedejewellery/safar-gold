<script lang="ts">
	import { goto } from '$app/navigation';
	import logo from '#lib/assets/safar-logo.webp';

	let email = $state('');
	let password = $state('');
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
	<div class="brand"><img src={logo} alt="" /><span>Safar Gold</span></div>
	<section class="login-panel" aria-labelledby="login-heading">
		<p class="context">Sistem operasional</p>
		<h1 id="login-heading">Selamat datang</h1>
		<p class="description">Masuk untuk melanjutkan pekerjaan Anda.</p>
		<form method="post" action="/api/auth/sign-in/email" onsubmit={signIn}>
			<label for="email">Email</label>
			<input id="email" name="email" type="email" autocomplete="username" required bind:value={email} />
			<label for="password">Kata sandi</label>
			<input id="password" name="password" type="password" autocomplete="current-password" required bind:value={password} />
			{#if message}<p class="error" role="alert">{message}</p>{/if}
			<button type="submit" disabled={pending}>{pending ? 'Sedang masuk…' : 'Masuk'}</button>
		</form>
		<noscript>Aktifkan JavaScript untuk masuk.</noscript>
		<p class="help">Kesulitan masuk? Hubungi administrator sistem.</p>
	</section>
	<p class="footer">Safar Gold · Akses staf</p>
</main>

<style>
	:global(body) { margin: 0; color: #1a1a1a; background: #f8f6f0; font-family: system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	.login-shell { min-height: 100dvh; display: flex; flex-direction: column; align-items: center; padding: 36px 20px 24px; }
	.brand { display: flex; align-items: center; gap: 12px; font-weight: 700; letter-spacing: .01em; }
	.brand img { width: 38px; height: 38px; object-fit: contain; border-radius: 4px; }
	.login-panel { width: min(100%, 440px); margin: auto 0; padding: 42px; border: 1px solid #e8e4d8; border-radius: 12px; background: #fff; }
	.context { margin: 0 0 12px; color: #6b6b6b; font-size: .875rem; }
	h1 { margin: 0; font-family: Georgia, serif; font-size: 2rem; line-height: 1.2; }
	.description { margin: 10px 0 30px; color: #606060; line-height: 1.5; }
	form { display: grid; }
	label { margin-bottom: 8px; font-size: .875rem; font-weight: 650; }
	input { width: 100%; min-height: 48px; padding: 12px; margin: 0 0 22px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; color: #1a1a1a; font: inherit; }
	input:focus-visible, button:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	button { min-height: 48px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 700; cursor: pointer; }
	button:hover:not(:disabled) { background: #e0b547; }
	button:disabled { opacity: .6; cursor: wait; }
	.error { margin: 0 0 18px; color: #a12222; line-height: 1.5; font-size: .875rem; }
	.help { margin: 25px 0 0; color: #606060; font-size: .875rem; line-height: 1.5; }
	.footer { color: #6b6b6b; font-size: .8125rem; }
	@media (max-width: 480px) { .login-panel { padding: 28px 22px; } }
</style>
