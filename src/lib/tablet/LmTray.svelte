<script lang="ts">
	import LmBar from '../LmBar.svelte';
	import { barWeightLabel, barsFor } from '../lm-bar';
	// The tray of drawn bars for a pick or a purchase: one bar per keping, a new one drops in. tone ok: the paid,
	// ready-to-hand-over look; lift raises the bars once (the handover moment).
	let { lines, scale = 1.5, tall = 128, max = 8, tone = 'gold', lift = false, empty = '' }: {
		lines: { weight: string | null | undefined; quantity: string | number | null | undefined }[]; scale?: number; tall?: number; max?: number;
		tone?: 'gold' | 'ok'; lift?: boolean; empty?: string
	} = $props();
	const tray = $derived(barsFor(lines, max));
	// Keys by size and count, so adding a keping drops in only the new bar.
	const keyed = $derived.by(() => { const seen: Record<string, number> = {}; return tray.bars.map((weight) => ({ weight, key: `${weight}#${(seen[weight] = (seen[weight] ?? 0) + 1)}` })); });
	const label = $derived(tray.total ? `${tray.total} keping logam mulia: ${lines.filter((line) => line.weight).map((line) => `${barWeightLabel(line.weight!)} × ${line.quantity ?? 1}`).join(', ')}` : empty);
</script>

{#if tray.total || empty}
	<div class="tray {tone}" style:height="{tall}px" role="img" aria-label={label}>
		<span class="ledge" aria-hidden="true"></span>
		{#if tray.total}
			<span class="bars" class:lift>{#each keyed as bar (bar.key)}<span class="drop"><LmBar weight={bar.weight} {scale} maxHeight={tall - 36} shine={lift ? 1 : 0} /></span>{/each}</span>
			{#if tray.more}<span class="more">+{tray.more}</span>{/if}
		{:else}<span class="hint">{empty}</span>{/if}
	</div>
{/if}

<style>
	.tray { position: relative; display: flex; align-items: flex-end; justify-content: center; padding: 0 14px 18px; border-radius: 12px; background: var(--t-tint, #f6f1e6); overflow: hidden; }
	.tray.ok { background: var(--t-ok-soft, #e5f2e8); }
	.ledge { position: absolute; left: 12px; right: 12px; bottom: 10px; height: 12px; border-radius: 8px; background: #e8dcc2; }
	.ok .ledge { background: #cfe5d5; }
	.bars { position: relative; display: flex; align-items: flex-end; gap: 8px; }
	.drop { display: block; animation: lm-drop .55s cubic-bezier(.22, 1, .36, 1); }
	.bars.lift { transform: translateY(-6px); animation: lm-lift .6s cubic-bezier(.22, 1, .36, 1) .2s backwards; }
	.more { position: absolute; top: 10px; right: 12px; padding: 3px 9px; border-radius: 99px; background: #fff; color: var(--t-gold-ink, #8a6410); font-size: .85rem; font-weight: 700; }
	.hint { position: relative; align-self: center; color: var(--t-muted, #5f6876); font-size: .9rem; text-align: center; }
	@keyframes lm-drop { from { transform: translateY(-56px); opacity: 0; } 70% { transform: translateY(2px); opacity: 1; } to { transform: translateY(0); opacity: 1; } }
	@keyframes lm-lift { from { transform: translateY(0); } to { transform: translateY(-6px); } }
	@media (prefers-reduced-motion: reduce) { .drop, .bars.lift { animation: none; } }
</style>
