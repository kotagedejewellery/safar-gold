<script lang="ts">
	import { onMount } from 'svelte';
	// Every service desk at a glance for the administrator: who works there and whether they can take a customer.
	type State = 'empty' | 'paused' | 'soon' | 'ready' | 'awaiting' | 'serving' | 'no_desk';
	type Desk = { id: string; label: string; has_tablet: boolean; cs_name: string | null; state: State; lane: 'lm' | 'perhiasan' | null; number: number | null };
	let desks = $state<Desk[] | null>(null), failed = $state(false);
	const number = (desk: Desk) => desk.number === null ? '' : ` ${desk.lane === 'lm' ? 'LM' : 'P'}-${String(desk.number).padStart(3, '0')}`;
	const text = (desk: Desk) => ({ empty: 'Belum ada CS', paused: 'Jeda', soon: 'Segera siap', ready: 'Siap', awaiting: `Menunggu${number(desk)}`, serving: `Melayani${number(desk)}`, no_desk: 'Belum ada CS' })[desk.state];
	async function load() {
		try {
			const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ query: '{ adminDeskStatuses { id label has_tablet cs_name state lane number } }' }) });
			const result = await response.json();
			if (!response.ok || result.errors) throw new Error('Unavailable');
			desks = result.data.adminDeskStatuses; failed = false;
		} catch { desks = null; failed = true; }
	}
	onMount(() => {
		void load();
		const refresh = () => { if (!document.hidden) void load(); };
		const timer = setInterval(refresh, 10000);
		document.addEventListener('visibilitychange', refresh);
		return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
	});
</script>

{#if failed || desks?.length}
	<section class="desks" aria-labelledby="desks-title">
		<h2 id="desks-title">Status meja</h2>
		{#if failed}<p class="state" role="alert">Status meja belum dapat dimuat. Dicoba lagi otomatis.</p>
		{:else}<ul>{#each desks ?? [] as desk (desk.id)}
			<li><strong>{desk.label}</strong><span class="chip {desk.state}">{text(desk)}</span><span class="cs">{desk.cs_name ?? 'Tidak ada petugas'}{desk.has_tablet ? '' : ', tanpa tablet'}</span></li>
		{/each}</ul>{/if}
	</section>
{/if}

<style>
	.desks { margin-top: 28px; }
	h2 { margin: 0 0 12px; color: #182332; font: 700 1.3rem/1.25 'Safar Playfair', Georgia, serif; }
	ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); gap: 10px; margin: 0; padding: 0; list-style: none; }
	li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 4px 12px; padding: 14px 18px; border: 1px solid #e9e1d2; border-radius: 14px; background: #fffcf6; }
	strong { color: #182332; } .cs { grid-column: 1 / -1; color: #526070; font-size: .875rem; overflow-wrap: anywhere; }
	.chip { padding: 4px 10px; border-radius: 99px; background: #efe9da; color: #3f4b5a; font-size: .78rem; font-weight: 700; white-space: nowrap; }
	.ready, .soon { background: #dcefe0; color: #22543a; } .awaiting { background: #f8e2c2; color: #7a4b06; } .serving { background: #182332; color: #f0d79c; }
	.state { margin: 0; padding: 14px 16px; border: 1px solid #dca8a8; border-radius: 10px; background: #fff7f7; color: #8e1e1e; }
</style>
