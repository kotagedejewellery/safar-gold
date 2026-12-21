<script lang="ts">
	import '#lib/admin-workspace.css';
	import ConsentDrafts from '../ConsentDrafts.svelte';
	type Kind = 'inspection' | 'akad' | 'akad_buy' | 'declaration';
	type Status = { ready: boolean; published_at: string | null };
	const sections: { kind: Kind; title: string }[] = [
		{ kind: 'inspection', title: 'Persetujuan pemeriksaan barang' },
		{ kind: 'akad', title: 'Akad pelanggan menjual' },
		{ kind: 'akad_buy', title: 'Akad pelanggan membeli' },
		{ kind: 'declaration', title: 'Pernyataan asal barang' }
	];
	// Each section reports whether its text is published, so the top links show which texts still need one.
	let status = $state<Partial<Record<Kind, Status>>>({});
	const shortDate = (value: string) => new Date(value).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric' });
</script>

<svelte:head><title>Naskah persetujuan — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace">
		<h1>Naskah persetujuan</h1>
		<p>Siapkan, tinjau, dan tetapkan redaksi yang dibacakan CS dan tampil di tablet pelanggan. Setiap naskah memiliki riwayat penetapannya sendiri.</p>
		<nav class="sections" aria-label="Bagian naskah">
			{#each sections as section (section.kind)}
				{@const info = status[section.kind]}
				<a href={`#naskah-${section.kind}`}><span class="name">{section.title}</span>
					{#if !info}<span class="pill">Memuat…</span>{:else if !info.ready}<span class="pill">Belum dapat dipastikan</span>{:else if info.published_at}<span class="pill ok">Ditetapkan {shortDate(info.published_at)}</span>{:else}<span class="pill warn">Belum ditetapkan</span>{/if}</a>
			{/each}
		</nav>
		{#each sections as section (section.kind)}
			<h2 id={`naskah-${section.kind}`}>{section.title}</h2>
			<div class="tool"><ConsentDrafts kind={section.kind} onStatus={(value) => status[section.kind] = value} /></div>
		{/each}
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	h2 { margin: 40px 0 0; font-size: 1.25rem; color: #182332; scroll-margin-top: 110px; }
	.tool { margin-top: 16px; }
	.sections { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 24px; }
	.sections a { display: grid; align-content: start; gap: 8px; padding: 14px 16px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fffcf6; color: #182332; text-decoration: none; }
	.sections a:hover { border-color: #c9a63f; }
	.sections a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.name { font-weight: 700; }
	.pill { justify-self: start; padding: 2px 10px; border-radius: 99px; background: #efe9da; color: #3f4b5a; font-size: .78rem; font-weight: 700; }
	.pill.ok { background: #dcefe0; color: #22543a; } .pill.warn { background: #f6ecd0; color: #6b4e0c; }
	@container admin-content (max-width: 1000px) { .sections { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
	@container admin-content (max-width: 520px) { .sections { grid-template-columns: minmax(0, 1fr); } }
</style>
