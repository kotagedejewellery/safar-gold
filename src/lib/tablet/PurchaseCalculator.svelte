<script lang="ts" module>
	export type PurchaseOption = { key: string; weight: string; label: string; per_unit: string; available: number };
	export type PurchasePick = { id: string; created_at: string; applied: boolean; total: string; lines: { key: string; label: string; quantity: number; per_unit: string | null; amount: string | null }[] };
	export type Purchase = { publication: { id: string; published_at: string } | null; options: PurchaseOption[]; pick: PurchasePick | null; amounts?: (string | null)[] };
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import TotalCard from './TotalCard.svelte';
	import QueueIcon from '../QueueIcon.svelte';
	import LmBar from '../LmBar.svelte';
	import LmTray from './LmTray.svelte';
	// The customer buying logam mulia picks sizes and keping here, priced by the session's Harga acuan (price per keping
	// × keping, as the CS will be held to), and sends the pick to the CS. A sent pick shows until the CS uses it; the
	// customer can still change it. Quantities never exceed the keping in stock.
	let { purchase, message = null, retry = null }: { purchase: Purchase; message?: string | null; retry?: { key: string; quantity: number }[] | null } = $props();
	const rupiah = (value: bigint | string) => `Rp ${BigInt(value).toLocaleString('id-ID')}`;
	const date = (value: string) => new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' WIB';
	const fromLines = (lines: { key: string; quantity: number }[]) => Object.fromEntries(lines.map((line) => [line.key, line.quantity]));
	// A refused send comes back with its lines, so the customer keeps the quantities (read once, on mount).
	let qty = $state<Record<string, number>>(fromLines(untrack(() => retry) ?? []));
	let editing = $state(Boolean(untrack(() => retry)));
	const sent = $derived(purchase.pick && !purchase.pick.applied && !editing ? purchase.pick : null);
	const sendId = crypto.randomUUID();
	const lines = $derived(purchase.options.filter((option) => (qty[option.key] ?? 0) > 0).map((option) => ({ option, quantity: Math.min(qty[option.key], option.available) })).filter((line) => line.quantity > 0));
	const total = $derived(lines.reduce((sum, line) => sum + BigInt(line.option.per_unit) * BigInt(line.quantity), 0n));
	// Each keping added runs one light sweep over that size's bar.
	let flash = $state<Record<string, number>>({});
	function step(option: PurchaseOption, by: number) {
		const next = Math.max(0, Math.min(option.available, 999, (qty[option.key] ?? 0) + by));
		if (next > (qty[option.key] ?? 0)) flash[option.key] = (flash[option.key] ?? 0) + 1;
		qty[option.key] = next;
	}
	function change() { qty = fromLines(purchase.pick?.lines ?? []); editing = true; }
</script>

{#if sent}
	<!-- The same two columns as the calculator: what happens next on the left, the sent pick and its total on the right. -->
	<div class="calculator">
		<section class="sent" aria-live="polite">
			<span class="mark"><QueueIcon name="check" /></span>
			<h2>Pilihan Anda sudah dikirim ke petugas</h2>
			<p>Petugas akan memeriksa ketersediaannya bersama Anda, lalu memasukkannya ke rincian pembelian. Anda masih dapat mengubah pilihan sebelum petugas memasukkannya.</p>
			<button type="button" class="secondary" onclick={change}>Ubah pilihan</button>
		</section>
		<aside class="summary">
			<LmTray scale={2.4} lines={sent.lines.map((line) => ({ weight: line.key.startsWith('lm:') ? line.key.slice(3) : null, quantity: line.quantity }))} />
			<TotalCard label="Perkiraan yang Anda bayar" amount={sent.total} estimate rows={sent.lines.map((line) => ({ label: `LM ${line.label} × ${line.quantity} keping`, value: line.amount ? rupiah(line.amount) : '—' }))} />
		</aside>
	</div>
{:else}
	<div class="calculator">
		<section class="sizes" aria-labelledby="sizes-title">
			<h2 id="sizes-title">Pilih ukuran dan jumlah keping</h2>
			{#if purchase.options.length === 0}<p class="empty">Harga logam mulia hari ini belum tersedia. Silakan tanyakan kepada petugas.</p>
			{:else}
				<ul>
					{#each purchase.options as option (option.key)}
						{@const count = qty[option.key] ?? 0}
						<li class:chosen={count > 0} class:out={option.available === 0}>
							<div class="art"><LmBar weight={option.weight} scale={2.6} maxHeight={88} shine={flash[option.key] ?? 0} /></div>
							<div class="size"><strong>{option.label}</strong><span>{rupiah(option.per_unit)} <small>per keping</small></span></div>
							{#if option.available === 0}<p class="none">Stok habis</p>
							{:else}
								<div class="stepper" role="group" aria-label={`Jumlah keping ${option.label}`}>
									<button type="button" aria-label={`Kurangi ${option.label}`} disabled={count === 0} onclick={() => step(option, -1)}>−</button>
									<output aria-live="polite">{count}</output>
									<button type="button" aria-label={`Tambah ${option.label}`} disabled={count >= option.available || count >= 999} onclick={() => step(option, 1)}>+</button>
								</div>
								{#if count >= option.available}<p class="limit">Semua stok ukuran ini sudah dipilih</p>{/if}
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</section>
		<aside class="summary">
			<LmTray scale={2.4} lines={lines.map((line) => ({ weight: line.option.weight, quantity: line.quantity }))} empty="Batangan pilihan Anda tampil di sini" />
			<TotalCard label="Perkiraan yang Anda bayar" amount={lines.length ? total.toString() : null} estimate rows={lines.map((line) => ({ label: `LM ${line.option.label} × ${line.quantity} keping`, value: rupiah(BigInt(line.option.per_unit) * BigInt(line.quantity)) }))}>
				<form method="POST" action="?/pick">
					<input type="hidden" name="id" value={sendId} />
					<input type="hidden" name="publicationId" value={purchase.publication?.id ?? ''} />
					<input type="hidden" name="lines" value={JSON.stringify(lines.map((line) => ({ key: line.option.key, quantity: line.quantity })))} />
					<button class="send" disabled={!lines.length || !purchase.publication}>Kirim pilihan ke petugas</button>
				</form>
			</TotalCard>
			{#if message}<p class="message" role="alert">{message}</p>{/if}
			<p class="note">Harga mengikuti Harga acuan Safar Gold{purchase.publication ? ` terbitan ${date(purchase.publication.published_at)}` : ''}: harga per keping × jumlah keping. Rincian final tampil di layar ini untuk Anda setujui.</p>
			{#if editing && purchase.pick && !purchase.pick.applied}<button type="button" class="link" onclick={() => { editing = false; }}>Batal mengubah</button>{/if}
		</aside>
	</div>
{/if}

<style>
	.calculator { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(320px, 1fr); gap: clamp(20px, 3vw, 36px); align-items: start; }
	h2 { margin: 0 0 14px; color: var(--t-ink); font: 700 1.25rem/1.2 var(--t-serif); }
	ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 12px; margin: 0; padding: 0; list-style: none; }
	li { display: grid; gap: 12px; align-content: space-between; padding: 16px; border: 1px solid var(--t-line); border-radius: var(--t-radius); background: var(--t-card); }
	li.chosen { border-color: var(--t-gold); box-shadow: inset 0 0 0 1px var(--t-gold); background: var(--t-gold-soft); }
	li.out { background: var(--t-tint); }
	.art { display: flex; align-items: flex-end; justify-content: center; height: 104px; padding-bottom: 10px; border-radius: 10px; background: var(--t-tint); }
	li.chosen .art { background: #f3e3bb; }
	li.out .art { opacity: .45; filter: grayscale(.6); }
	.size { display: grid; gap: 4px; }
	.size strong { color: var(--t-ink); font: 700 1.5rem/1.1 var(--t-serif); }
	.size span { color: var(--t-text); font-weight: 700; } .size small { color: var(--t-muted); font-weight: 600; }
	li.out .size strong, li.out .size span { color: var(--t-quiet); }
	.none, .limit { margin: 0; color: var(--t-muted); font-size: .85rem; font-weight: 600; }
	.stepper { display: grid; grid-template-columns: 52px minmax(0, 1fr) 52px; align-items: center; border: 1px solid var(--t-line); border-radius: 12px; background: var(--t-card); }
	.stepper button { min-height: 52px; border: 0; background: none; color: var(--t-ink); font: 700 1.5rem/1 var(--t-sans); cursor: pointer; }
	.stepper button:disabled { color: var(--t-quiet); cursor: default; }
	output { color: var(--t-ink); font-size: 1.25rem; font-weight: 700; text-align: center; }
	.summary { display: grid; gap: 12px; position: sticky; top: 16px; }
	.send { width: 100%; min-height: 56px; margin-top: 14px; border: 0; border-radius: 12px; background: var(--t-gold); color: #1a1a1a; font: 700 1.05rem var(--t-sans); cursor: pointer; }
	.send:disabled { background: #4a5563; color: #c9d0d8; cursor: default; }
	.note { margin: 0; color: var(--t-muted); font-size: .9rem; line-height: 1.5; }
	.message { margin: 0; padding: 12px 14px; border-radius: 12px; background: #fdf0ec; color: #8e1e1e; font-weight: 600; }
	.empty { margin: 0; padding: 18px; border-radius: var(--t-radius); background: var(--t-tint); color: var(--t-muted); }
	.sent { display: grid; gap: 14px; max-width: 560px; }
	.sent h2 { margin: 0; font-size: 1.6rem; } .sent p { margin: 0; color: var(--t-muted); line-height: 1.5; }
	.mark { display: grid; place-items: center; width: 52px; height: 52px; border-radius: 50%; background: var(--t-ok-soft); color: var(--t-ok); }
	.secondary { justify-self: start; min-height: 52px; padding: 12px 22px; border: 1px solid var(--t-line); border-radius: 12px; background: var(--t-card); color: var(--t-ink); font: 700 1rem var(--t-sans); cursor: pointer; }
	.link { justify-self: start; padding: 8px 0; border: 0; background: none; color: var(--t-gold-ink); font: 700 .95rem var(--t-sans); text-decoration: underline; cursor: pointer; }
	@media (max-width: 1000px) { .calculator { grid-template-columns: 1fr; } .summary { position: static; } }
</style>
