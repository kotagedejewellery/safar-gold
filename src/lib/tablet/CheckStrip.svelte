<script lang="ts" module>
	import type { MotionKind } from './DeviceMotion.svelte';
	// device: the check drawn at work while it is under way, and played once when it is just done. deferred: put off with
	// a reason the CS keeps internal; it counts as done, so it shows no motion and no value.
	// refused: done, with a result Safar does not accept (PMV tidak sesuai), so it carries no green tick.
	export type StripCheck = { label: string; state: 'done' | 'active' | 'deferred' | 'waiting'; value?: string | null; device?: MotionKind | null; refused?: boolean };
</script>

<script lang="ts">
	import QueueIcon from '#lib/QueueIcon.svelte';
	import DeviceMotion from './DeviceMotion.svelte';
	// The checks of the item being examined (four for jewellery, XRF and PMV for logam mulia), in order: done (with its value), under way, or not yet.
	let { item, checks }: { item: string; checks: StripCheck[] } = $props();
	const stateText = { done: 'selesai', active: 'sedang berjalan', deferred: 'ditunda', waiting: 'belum' };
	// A check that turns done while the tablet watches plays its motion once (1.2 s) before its tick, so a check ticked at
	// once (magnet) is still seen at work. Checks already done when the item comes on screen show the tick straight away,
	// and so does a tablet that asks for reduced motion.
	const seen = new Map<string, StripCheck['state']>();
	let playing = $state<Record<string, boolean>>({});
	$effect(() => {
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		for (const check of checks) {
			const key = `${item}|${check.label}`, before = seen.get(key);
			seen.set(key, check.state);
			if (calm || !check.device || !before || before === 'done' || check.state !== 'done') continue;
			playing[key] = true;
			setTimeout(() => { playing[key] = false; }, 1200);
		}
	});
</script>

<section class="strip" aria-label="Pemeriksaan {item}">
	<p class="item">{item}</p>
	<ol>
		{#each checks as check (check.label)}
			<li class={check.state} class:refused={check.refused}>
				{#if check.state === 'active' && check.device}<DeviceMotion kind={check.device} />
				{:else if check.state === 'done' && check.device && playing[`${item}|${check.label}`]}<DeviceMotion kind={check.device} once />
				{:else}<span class="dot" aria-hidden="true">{#if check.state === 'done'}<QueueIcon name={check.refused ? 'alert' : 'check'} />{/if}</span>{/if}
				<span class="label">{check.label}<span class="visually-hidden">: {stateText[check.state]}</span></span>
				{#if check.value}<strong title={check.value}>{check.value}</strong>{:else if check.state === 'active'}<em>Berjalan</em>{:else if check.state === 'deferred'}<em>Ditunda</em>{/if}
			</li>
		{/each}
	</ol>
</section>

<style>
	.strip { display: flex; align-items: center; gap: 12px 20px; flex-wrap: wrap; padding: 10px 14px 10px 18px; border: 1px solid var(--t-line); border-radius: var(--t-radius); background: var(--t-card); }
	.item { margin: 0; color: var(--t-ink); font-weight: 700; }
	ol { display: flex; flex: 1; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
	li { display: flex; align-items: center; gap: 8px; padding: 6px 12px 6px 8px; border: 1px solid var(--t-line); border-radius: 999px; color: var(--t-quiet); font-size: .92rem; font-weight: 600; }
	.dot { display: grid; place-items: center; width: 20px; height: 20px; border: 1.5px solid currentColor; border-radius: 50%; }
	.dot :global(svg) { width: 13px; height: 13px; stroke-width: 2.6; }
	li.done { color: var(--t-text); } li.done .dot { border-color: var(--t-ok); background: var(--t-ok); color: #fff; }
	li.refused .dot { border-color: #8e1e1e; background: #8e1e1e; } li.refused strong { color: #8e1e1e; }
	li.deferred { border-style: dashed; background: var(--t-tint); color: var(--t-muted); }
	li.deferred .dot { border-style: dashed; }
	li.active { border-color: var(--t-gold); background: var(--t-gold-soft); color: var(--t-gold-ink); }
	li.active .dot { border-color: var(--t-gold); background: radial-gradient(circle, var(--t-gold) 0 4px, transparent 5px); animation: pulse 1.4s ease-in-out infinite; }
	strong { max-width: 22ch; overflow: hidden; color: var(--t-ink); font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
	em { font-style: normal; font-weight: 700; }
	@keyframes pulse { 50% { opacity: .45; } }
</style>
