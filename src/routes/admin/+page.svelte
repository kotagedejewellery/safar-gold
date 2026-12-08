<script lang="ts">
	import QueueSummary from './QueueSummary.svelte';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import CSDesk from './CSDesk.svelte';
	import AdminActiveServices from './AdminActiveServices.svelte';
	import FinanceSummary from './FinanceSummary.svelte';
	import type { PageData } from './$types';
	let { data }: { data: PageData } = $props();
	// Old links to the password form on the dashboard now open "Akun saya".
	onMount(() => { if (page.url.hash === '#keamanan') void goto('/admin/akun', { replaceState: true }); });
</script>

<svelte:head><title>Sistem operasional — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main class="dashboard" class:admin-dashboard={data.user.role === 'admin'}>
	<section class="intro">
		<div>{#if data.user.role === 'admin'}<h1>Operasional toko</h1><p>Selamat datang, {data.user.name}. Pantau antrean, pelayanan berjalan dan pemeriksaan toko dalam satu tempat.</p>{:else}<h1>Selamat datang, {data.user.name}</h1><p>{data.user.role === 'cs' ? 'Panggil nomor berikutnya dan lanjutkan pelayanan Anda dari sini.' : 'Konfirmasi pembayaran yang diajukan CS, lalu tutup kas di akhir hari.'}</p>{/if}</div>
		{#if data.user.role === 'admin'}<a class="intro-action" href="/admin/antrean">Kelola antrean <span aria-hidden="true">→</span></a>{:else}<span class="role">{data.user.role === 'cs' ? 'Customer Service' : 'Finance'}</span>{/if}
	</section>
	{#if data.user.role === 'admin'}
		<QueueSummary />
		<AdminActiveServices onTransfer={(request) => goto(`/admin/pengalihan-sesi?tanggal=${request.date}&jalur=${request.lane}&nomor=${request.number}`)} />
	{:else if data.user.role === 'cs'}
		<CSDesk />
	{:else}
		<FinanceSummary />
	{/if}
</main>
<style>
	.dashboard { container: dashboard / inline-size; width: 100%; max-width: none; margin: 0; padding: 32px clamp(20px, 2vw, 32px) 56px; }
	.intro { display: flex; align-items: start; justify-content: space-between; gap: 16px; margin-bottom: 28px; }
	h1 { margin: 0; }
	.intro p { margin: 10px 0 0; color: #625c53; line-height: 1.5; }
	.role { padding: 7px 12px; border: 1px solid #dfd5c1; border-radius: 20px; color: #73551d; background: #fbf7ed; font-size: .78rem; white-space: nowrap; }
	a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	@media (max-width: 540px) { .dashboard { padding: 24px 16px 48px; } .intro { flex-direction: column; } h1 { font-size: 1.55rem; } }
	.admin-dashboard { max-width: none; padding-top: 32px; }
	.dashboard .intro { min-height: 0; padding: 0 0 22px; align-items: end; border-bottom: 1px solid #e9e1d2; }
	.dashboard h1::after { content: ''; display: block; width: 72px; height: 2px; margin-top: 14px; background: #c89116; }
	.dashboard h1 { color: #182332; font: 700 clamp(2rem, 2.8vw, 2.8rem)/1.15 'Safar Playfair', Georgia, serif; letter-spacing: 0; }
	.dashboard .intro p { color: #526070; max-width: 65ch; }
	.intro-action { display: inline-flex; align-items: center; gap: 20px; min-height: 48px; padding: 11px 18px; border: 1px solid #c89116; border-radius: 9px; background: #c89116; color: #182332; text-decoration: none; font-weight: 700; white-space: nowrap; }
	.intro-action:hover { border-color: #d9a42e; background: #d9a42e; }
	@media (max-width: 540px) { .dashboard .intro { padding: 0 0 22px; align-items: start; gap: 18px; } .dashboard h1 { font-size: 1.6rem; } }
</style>
