<script lang="ts">
	import { onMount } from 'svelte';
	type Session = { ticket_id: string; lane: 'lm' | 'perhiasan'; number: number; service_date: string };
	type Inspection = { id: string; lane: 'lm' | 'perhiasan'; number: number; description: string; kind: string };
	let sessions = $state<Session[]>([]), inspections = $state<Inspection[]>([]);
	let moreSessions = $state(false), moreInspections = $state(false), loading = $state(true), error = $state('');
	const kinds: Record<string, string> = { magnet: 'Magnet', weight: 'Berat', water: 'Timbangan air', xrf: 'XRF' };
	const number = (item: { lane: string; number: number }) => `${item.lane === 'lm' ? 'LM' : 'P'}-${String(item.number).padStart(3, '0')}`;
	async function load() {
		loading = true; error = '';
		try {
			const query = '{ myServiceSessions { sessions { ticket_id lane number service_date } nextCursor } myPendingInspections { inspections { id lane number description kind } nextCursor } }';
			const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ query }) });
			const result = await response.json();
			if (!response.ok || result.errors || !result.data?.myServiceSessions || !result.data?.myPendingInspections) throw new Error('Unavailable');
			sessions = result.data.myServiceSessions.sessions; moreSessions = Boolean(result.data.myServiceSessions.nextCursor);
			inspections = result.data.myPendingInspections.inspections; moreInspections = Boolean(result.data.myPendingInspections.nextCursor);
		} catch { sessions = []; inspections = []; error = 'Ringkasan tidak dapat dimuat. Periksa koneksi atau sesi Anda, lalu coba lagi.'; }
		finally { loading = false; }
	}
	onMount(() => { void load(); });
</script>

<section class="overview" aria-labelledby="cs-overview-title">
	<div class="heading"><div><h2 id="cs-overview-title">Pekerjaan saya</h2><p>Sesi dan pemeriksaan yang menjadi tanggung jawab Anda, termasuk hari sebelumnya.</p></div><button disabled={loading} onclick={load}>{error ? 'Coba lagi' : 'Muat ulang'}</button></div>
	{#if error}<p class="error" role="alert">{error}</p>{:else if loading}<p role="status">Memuat ringkasan…</p>{:else}
		<div class="columns">
			<div><h3>Sesi saya</h3>{#if sessions.length === 0}<p>Belum ada sesi yang Anda mulai.</p>{:else}<ul>{#each sessions.slice(0, 3) as session (session.ticket_id)}<li><strong>{number(session)}</strong><span>{session.service_date} · {session.lane === 'lm' ? 'Logam mulia' : 'Perhiasan'}</span></li>{/each}</ul>{#if moreSessions || sessions.length > 3}<p>Daftar lengkap tersedia di halaman antrean.</p>{/if}{/if}<a href="/admin/antrean#sesi-saya">Lihat sesi saya</a></div>
			<div><h3>Pemeriksaan tertunda</h3>{#if inspections.length === 0}<p>Belum ada catatan pemeriksaan tertunda.</p>{:else}<ul>{#each inspections.slice(0, 3) as inspection (inspection.id)}<li><strong>{number(inspection)} · {kinds[inspection.kind] ?? inspection.kind}</strong><span>{inspection.description}</span></li>{/each}</ul>{#if moreInspections || inspections.length > 3}<p>Daftar lengkap tersedia di halaman antrean.</p>{/if}{/if}<a href="/admin/antrean#pemeriksaan-tertunda">Lihat pemeriksaan tertunda</a></div>
		</div>
		<p class="note">Pemeriksaan tertunda hanya mencakup catatan yang sudah dicatat sebagai tertunda; sesi tidak otomatis dianggap selesai.</p>
	{/if}
</section>

<style>
	.overview { margin-top: 18px; padding: 24px; border: 1px solid #e8e4d8; border-radius: 12px; background: #fff; }
	.heading { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: start; gap: 12px; }
	h2 { margin: 0; font: 600 1.35rem 'Safar Playfair', Georgia, serif; } h3 { margin: 0 0 10px; font-size: 1rem; } p { color: #625c53; line-height: 1.5; } .heading p { margin: 8px 0 0; }
	.columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; margin-top: 24px; } ul { padding: 0; margin: 0 0 12px; list-style: none; } li { display: grid; gap: 4px; padding: 10px 0; border-bottom: 1px solid #eeeae2; overflow-wrap: anywhere; } li span { color: #625c53; font-size: .9rem; }
	a { color: #71520b; font-weight: 650; text-underline-offset: 3px; } button { min-height: 44px; padding: 10px 16px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; font: inherit; cursor: pointer; } button:disabled { opacity: .55; } a:focus-visible, button:focus-visible { outline: 3px solid #9b7110; outline-offset: 3px; } .note { margin-bottom: 0; font-size: .85rem; } .error { color: #8e1e1e; }
	@media (max-width: 600px) { .columns { grid-template-columns: 1fr; } }
</style>
