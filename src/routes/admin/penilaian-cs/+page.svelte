<script lang="ts">
	import '#lib/admin-workspace.css';
	import type { PageData } from './$types';
	let { data }: { data: PageData } = $props();
	const ticket = (lane: string, number: number) => `${lane === 'lm' ? 'LM' : 'P'}-${String(number).padStart(3, '0')}`;
	const when = (value: string) => new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }) + ' WIB';
	const average = (value: string | null) => value === null ? '–' : value.replace('.', ',');
	const ratingNames = ['', 'Sangat kurang', 'Kurang', 'Cukup', 'Baik', 'Sangat baik'];
</script>

<svelte:head><title>Penilaian CS — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace">
		<h1>Penilaian CS</h1>
		<p>Setelah CS menyelesaikan pelayanan, pelanggan dapat memberi nilai 1 sampai 5 dan komentar di tablet meja, atau melewatinya. Penilaian hanya dapat dilihat admin.</p>
		<div class="page-panel">
			<div class="panel-heading"><div><h2>Rekap per CS</h2><p>Rata-rata dihitung dari penilaian yang diberi nilai. Nilai rendah berarti nilai 1 atau 2.</p></div></div>
			{#if data.people.length === 0}<p class="empty">Belum ada penilaian dari pelanggan.</p>{:else}
				<div class="table-wrap"><table><thead><tr><th>CS</th><th class="number">Rata-rata 30 hari</th><th class="number">Dinilai 30 hari</th><th class="number">Rata-rata seluruhnya</th><th class="number">Dinilai seluruhnya</th><th class="number">Nilai rendah</th><th class="number">Dilewati</th></tr></thead><tbody>
					{#each data.people as person (person.id)}<tr>
						<td class="name"><strong>{person.name}</strong></td>
						<td class="number">{average(person.recent_average)}</td>
						<td class="number">{person.recent_count}</td>
						<td class="number">{average(person.total_average)}</td>
						<td class="number">{person.total_count}</td>
						<td class="number">{person.low_count}</td>
						<td class="number">{person.skipped_count}</td>
					</tr>{/each}
				</tbody></table></div>
			{/if}
		</div>
		<div class="page-panel">
			<div class="panel-heading"><div><h2>Penilaian terbaru</h2><p>50 penilaian terakhir yang diberi nilai.</p></div></div>
			{#if data.latest.length === 0}<p class="empty">Belum ada penilaian yang diberi nilai.</p>{:else}
				<div class="table-wrap"><table><thead><tr><th>Waktu</th><th>Antrean</th><th>CS</th><th>Nilai</th><th>Komentar</th></tr></thead><tbody>
					{#each data.latest as entry (entry.ticket_id)}<tr>
						<td class="nowrap">{when(entry.created_at)}</td>
						<td class="nowrap">{ticket(entry.lane, entry.number)}</td>
						<td>{entry.cs_name}</td>
						<td class="nowrap"><strong>{entry.rating}</strong> <span class="muted">{ratingNames[entry.rating]}</span></td>
						<td class="comment">{#if entry.comment}{entry.comment}{:else}<span class="muted">Tanpa komentar</span>{/if}</td>
					</tr>{/each}
				</tbody></table></div>
			{/if}
		</div>
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	.page-panel { margin-top: 24px; }
	p { color: #606060; line-height: 1.5; }
	.admin-workspace .number { text-align: right; }
	.name { white-space: nowrap; }
	.nowrap { white-space: nowrap; }
	.comment { min-width: 16rem; white-space: pre-wrap; overflow-wrap: anywhere; }
	.muted { color: #6b6b6b; }
</style>
