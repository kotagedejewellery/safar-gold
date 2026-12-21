<script lang="ts">
	import { sessionReadonly } from '../../../lib/session-readonly';
	const readonly = sessionReadonly();
	import { karatOf } from '../../../lib/karat';
	import { priceProblemText } from '../../../lib/item-price';

	// One card per item for the open phase (specs/modul-cs-pelanggan.md, bagian 3): tick magnet, water scale and XRF,
	// type the weight with two decimals, then one purity per item ("Estimasi kadar awal" or "Kadar final"). The
	// purity opens once the checklist is done; the card shows the karat and the price Harga acuan gives, which the
	// customer tablet shows too. Ticks go through the notes form (onTick), so a held device still gives its photo.
	type Item = { id: string; description: string; buyback_label?: string | null };
	type Note = { id: string; item_id: string; phase: string; kind: string; status: string; note: string; weight_grams?: string | null; created_at: string };
	type Price = { ok: boolean; label: string | null; karat: number | null; per_gram: string | null; amount: string | null; problem: string | null };
	type PhasePrice = { weight: string | null; purity: string | null; checklist_complete: boolean | null; price: Price };
	type Pricing = { publication: { id: string; published_at: string } | null; fixed: boolean; newer: boolean; items: { item_id: string; initial: PhasePrice; validation: PhasePrice }[] };
	let { ticketId, items, notes, phase, busy, graphql, onTick, onChanged }: {
		ticketId: string; items: Item[]; notes: Note[]; phase: 'initial' | 'validation'; busy: boolean;
		graphql: (query: string, variables?: Record<string, unknown>) => Promise<any>;
		onTick: (itemId: string, kind: string, weight?: string) => void; onChanged: () => void;
	} = $props();

	// The water scale also gives the weight (P13): one row records both, the weight kept as the item's weight check.
	const kinds = [{ kind: 'magnet', label: 'Magnet' }, { kind: 'water', label: 'Timbangan air (berat dan uji air)' }, { kind: 'xrf', label: 'XRF' }];
	// The water row is done once both its result and the weight are recorded; a recorded weight shows as its value.
	function rowNote(itemId: string, kind: string) {
		const note = latest(itemId, kind);
		if (kind !== 'water') return note;
		const weighed = latest(itemId, 'weight');
		if (note?.status === 'recorded' && weighed?.status === 'recorded' && weighed.weight_grams) return { ...note, weight_grams: weighed.weight_grams };
		return note?.status === 'recorded' ? { ...note, status: 'weight_missing' } : note;
	}
	const latest = (itemId: string, kind: string) => notes.filter((n) => n.item_id === itemId && n.phase === phase && n.kind === kind).sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))[0] ?? null;
	const twoDecimals = /^\d+[.,]\d{2}$/;
	const purityPattern = /^(\d{1,3})(?:[.,](\d{1,2}))?$/;
	const purityValid = (value: string) => { const m = purityPattern.exec(value.trim()); return Boolean(m) && Number(m![1]) * 100 + Number((m![2] ?? '').padEnd(2, '0')) <= 10000; };
	const rupiah = (digits: string | null) => digits ? `Rp ${BigInt(digits).toLocaleString('id-ID')}` : '—';
	const shown = (value: string | null) => value ? value.replace('.', ',') : '—';
	// Logam mulia keeps its XRF purity as evidence; its price comes from the buyback category, not the purity.
	const purityLabel = (lm: boolean) => lm ? (phase === 'validation' ? 'Kadar XRF validasi' : 'Kadar XRF awal') : phase === 'validation' ? 'Kadar final' : 'Estimasi kadar awal';
	const wib = (value: string) => `${new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'long', timeStyle: 'short' })} WIB`;

	let pricing = $state<Pricing | null>(null), loadError = $state('');
	let weights = $state<Record<string, string>>({}), purities = $state<Record<string, string>>({});
	let saving = $state(''), message = $state(''), problem = $state('');
	// The checklist of each phase starts without the other phase's message.
	$effect(() => { void phase; message = ''; problem = ''; });
	// A purity request kept for "Coba lagi" with the same id, so a lost answer never saves the purity twice.
	let retry = $state<{ id: string; itemId: string; purity: string } | null>(null);

	async function load() {
		loadError = '';
		try { pricing = (await graphql(`query($ticketId: ID!) { sessionPricing(ticketId: $ticketId) { publication { id published_at } fixed newer items { item_id
			initial { weight purity checklist_complete price { ok label karat per_gram amount problem } } validation { weight purity checklist_complete price { ok label karat per_gram amount problem } } } } }`, { ticketId })).sessionPricing; }
		catch { loadError = 'Perkiraan harga tidak dapat dimuat. Muat ulang pemeriksaan.'; }
	}
	// Reload whenever the notes change (a tick, a weight or a note saved below).
	$effect(() => { void notes; void items; void load(); });

	const phaseOf = (itemId: string) => pricing?.items.find((entry) => entry.item_id === itemId)?.[phase] ?? null;
	function tick(itemId: string, kind: string) {
		problem = ''; message = '';
		if (kind === 'water') {
			const value = (weights[itemId] ?? '').trim();
			if (!twoDecimals.test(value) || !/[1-9]/.test(value)) { problem = 'Isi berat dengan dua angka di belakang koma, misalnya 3,55.'; return; }
			onTick(itemId, kind, value);
			weights[itemId] = '';
			return;
		}
		onTick(itemId, kind);
	}
	async function savePurity(itemId: string) {
		problem = ''; message = '';
		const value = (purities[itemId] ?? '').trim();
		if (!retry || retry.itemId !== itemId || retry.purity !== value) {
			if (!purityValid(value)) { problem = 'Isi kadar dalam persen dengan paling banyak dua angka di belakang koma, misalnya 71,05.'; return; }
			retry = { id: crypto.randomUUID(), itemId, purity: value };
		}
		saving = itemId;
		try {
			const result = (await graphql('mutation($ticketId: ID!, $input: ItemPurityInput!) { saveItemPurity(ticketId: $ticketId, input: $input) { status } }',
				{ ticketId, input: { id: retry.id, itemId, phase, purity: value } })).saveItemPurity;
			retry = null;
			if (result.status === 'checklist_incomplete') { problem = 'Lengkapi checklist barang ini dulu: magnet dan XRF dicentang atau tertunda dengan alasan, dan berat dicatat dari timbangan air.'; await load(); return; }
			purities[itemId] = '';
			const lm = Boolean(items.find((item) => item.id === itemId)?.buyback_label);
			message = lm ? `${purityLabel(true)} tersimpan dan tampil di tablet pelanggan.` : phase === 'validation' ? 'Kadar final tersimpan.' : 'Estimasi kadar awal tersimpan dan tampil di tablet pelanggan.';
			onChanged();
			await load();
		} catch { problem = 'Kadar belum dapat dipastikan tersimpan. Tekan Simpan kadar lagi untuk mengirim isian yang sama.'; }
		finally { saving = ''; }
	}
	async function useLatest() {
		problem = ''; message = '';
		try { await graphql('mutation($ticketId: ID!) { useLatestPrices(ticketId: $ticketId) }', { ticketId }); message = 'Harga memakai Harga acuan terbaru.'; onChanged(); await load(); }
		catch { problem = 'Harga acuan terbaru belum dapat dipakai. Coba lagi.'; }
	}
</script>

<section class="checklists" aria-label={phase === 'validation' ? 'Checklist validasi' : 'Checklist pemeriksaan awal'}>
	<header>
		<h4>{phase === 'validation' ? 'Checklist validasi ulang' : 'Checklist pemeriksaan awal'}</h4>
		{#if pricing?.publication}<p>Harga acuan terbitan {wib(pricing.publication.published_at)}{pricing.fixed ? ', dikunci untuk sesi ini' : ''}.
			{#if pricing.newer && !readonly()}<button type="button" class="link" onclick={useLatest}>Pakai harga acuan terbaru</button>{/if}</p>
		{:else if pricing}<p>Belum ada Harga acuan terbit; perkiraan harga belum tersedia.</p>{/if}
	</header>
	{#if loadError}<p class="error" role="alert">{loadError}</p>{/if}
	{#if problem}<p class="error" role="alert">{problem}</p>{/if}
	{#if message}<p role="status">{message}</p>{/if}
	{#each items as item, index (item.id)}
		{@const entry = phaseOf(item.id)}
		{@const lm = Boolean(item.buyback_label)}
		<article class="card">
			<h5>{index + 1}. {item.description}</h5>
			<div class="grid">
				<ul class="checks">
					{#each kinds as { kind, label } (kind)}
						{@const note = rowNote(item.id, kind)}
						<li>
							<span class="state" class:done={note?.status === 'recorded'} class:waiting={note?.status === 'pending'} aria-hidden="true">{note?.status === 'recorded' ? '✓' : note?.status === 'pending' ? '…' : ''}</span>
							<span class="name">{label}</span>
							{#if note?.status === 'recorded'}<span class="value">{kind === 'water' && note.weight_grams ? `${shown(note.weight_grams)} gram` : 'Dicentang'}</span>
							{:else if note?.status === 'weight_missing'}<span class="value muted">Uji air dicatat, berat belum</span>
							{:else if note?.status === 'pending'}<span class="value muted">Tertunda{note.note ? `: ${note.note}` : ' tanpa alasan'}</span>{/if}
							{#if note?.status !== 'recorded' && !readonly()}
								{#if kind === 'water'}
									<label class="inline"><span class="visually-hidden">Berat {item.description} dalam gram</span><input inputmode="decimal" placeholder="0,00" maxlength="12" bind:value={weights[item.id]} disabled={busy} /><span>gram</span></label>
									<button type="button" class="small" disabled={busy} onclick={() => tick(item.id, kind)}>Simpan berat dan uji air</button>
								{:else}
									<button type="button" class="small" disabled={busy} onclick={() => tick(item.id, kind)} aria-label={`Centang ${label} untuk ${item.description}`}>Centang</button>
								{/if}
							{/if}
						</li>
					{/each}
				</ul>
				<div class="estimate">
					{#if lm}<p class="hint">Logam mulia: harga dari kategori {item.buyback_label}. Kadar dari XRF tetap dicatat sebagai bukti dan tidak mengubah harga.</p>{/if}
						<p class="label">{purityLabel(lm)}{#if entry?.purity}{' '}<strong>{shown(entry.purity)}%</strong>{/if}</p>
						{#if !readonly()}
							<div class="purity">
								<label class="inline"><span class="visually-hidden">{purityLabel(lm)} {item.description} dalam persen</span><input inputmode="decimal" placeholder="00,00" maxlength="6" bind:value={purities[item.id]} disabled={!entry?.checklist_complete || saving === item.id} /><span>%</span></label>
								<button type="button" class="small" disabled={!entry?.checklist_complete || saving === item.id || !(purities[item.id] ?? '').trim()} onclick={() => savePurity(item.id)}>{saving === item.id ? 'Menyimpan…' : entry?.purity ? 'Ganti kadar' : 'Simpan kadar'}</button>
							</div>
							{#if entry && !entry.checklist_complete}<p class="hint">Centang magnet dan XRF, lalu simpan berat dari timbangan air untuk mengisi kadar.</p>{/if}
							{#if !lm && (purities[item.id] ?? '').trim() && purityValid(purities[item.id])}<p class="hint">Golongan {karatOf(purities[item.id]) ? `${karatOf(purities[item.id])} karat` : 'di bawah K6'}.</p>{/if}
						{/if}
					<dl>
						{#if lm}<div><dt>Kategori</dt><dd>{item.buyback_label}</dd></div>{:else}<div><dt>Golongan</dt><dd>{entry?.price.karat ? `${entry.price.karat} karat` : '—'}</dd></div>{/if}
						<div><dt>Harga acuan per gram</dt><dd>{rupiah(entry?.price.per_gram ?? null)}</dd></div>
						<div class="price"><dt>{phase === 'validation' ? 'Harga final' : 'Perkiraan harga'}</dt><dd>{rupiah(entry?.price.amount ?? null)}</dd></div>
					</dl>
					{#if entry && !entry.price.ok && entry.price.problem && entry.price.problem !== 'no_weight' && entry.price.problem !== 'no_purity'}<p class="hint">{priceProblemText[entry.price.problem as keyof typeof priceProblemText]}</p>{/if}
				</div>
			</div>
		</article>
	{/each}
</section>

<style>
	.checklists { display: grid; gap: 14px; margin: 18px 0 24px; }
	header { display: grid; gap: 4px; }
	h4 { margin: 0; font-size: 1rem; }
	header p, .hint { margin: 0; color: #5f6672; font-size: .9rem; }
	.card { padding: 16px 18px; border: 1px solid #e8e4d8; border-radius: 12px; background: #fffcf5; }
	h5 { margin: 0 0 10px; font: 700 1.05rem 'Safar Playfair', Georgia, serif; color: #182332; }
	.grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(260px, 320px); gap: 18px; }
	@media (max-width: 900px) { .grid { grid-template-columns: 1fr; } }
	.checks { display: grid; margin: 0; padding: 0; list-style: none; }
	.checks li { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; min-height: 52px; padding: 6px 0; border-top: 1px solid #ece6d8; }
	.state { display: inline-grid; place-items: center; width: 24px; height: 24px; border: 2px solid #cfc5b1; border-radius: 6px; font-weight: 700; font-size: .85rem; }
	.state.done { border-color: #1f6b46; background: #1f6b46; color: #fff; }
	.state.waiting { border-color: #c89116; color: #8a5f00; }
	.name { color: #182332; font-weight: 700; }
	.value { color: #182332; } .value.muted { color: #8a5f00; }
	.inline { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; }
	.inline input { width: 110px; min-height: 40px; padding: 6px 10px; border: 1px solid #cfc5b1; border-radius: 8px; font: 700 1rem inherit; text-align: right; }
	.inline input:disabled { background: #eee9de; }
	.checks li > button { margin-left: auto; } .checks li > .inline + button { margin-left: 0; }
	.estimate { display: grid; align-content: start; gap: 8px; padding: 14px; border-radius: 10px; background: #f6f1e6; }
	.label { margin: 0; color: #182332; font-weight: 700; }
	.purity { display: flex; align-items: center; gap: 8px; } .purity .inline { margin-left: 0; }
	dl { display: grid; margin: 0; } dl div { display: flex; justify-content: space-between; gap: 8px; padding: 5px 0; border-bottom: 1px solid #e3dccb; }
	dt { color: #5f6672; } dd { margin: 0; color: #182332; font-weight: 700; } .price dd { font: 700 1.15rem 'Safar Playfair', Georgia, serif; }
	.checklists button { min-height: 40px; padding: 6px 14px; border: 1px solid #c89116; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-size: .9rem; font-weight: 700; white-space: nowrap; cursor: pointer; }
	.checklists button:disabled { opacity: .45; cursor: not-allowed; }
	.checklists button.link { min-height: 0; padding: 0; border: 0; background: none; color: #8a5f00; text-decoration: underline; }
	.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	.error { margin: 0; color: #a12b2b; }
</style>
