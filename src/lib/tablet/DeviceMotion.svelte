<script lang="ts" module>
	export type MotionKind = 'magnet' | 'weight' | 'xrf' | 'pmv' | 'water';
</script>

<script lang="ts">
	// A small line drawing of a check at work for the check strip; the large picture is DeviceScene. In the desk's order
	// (owner, 2026-12-24). Magnet: the magnet comes down to
	// the piece and back while its field pulses; the piece stays still (no result is implied). Berat: the piece comes
	// down onto the water scale's pan, the pan dips and settles, the display blinks. XRF: a beam goes down from the head
	// to the piece and the reading comes back up in three short waves. PMV: the probe rests on the bar and its signal goes
	// through the inside of the bar and back. Timbangan air: the piece hangs in water, the
	// surface ripples and the piece settles as the scale steadies. Transform, opacity and a dash offset only, one 1.6 s
	// loop; once: the same motion played a single time (1.2 s) when the check is just done. It stands still when the
	// tablet asks for reduced motion. Decorative: the state is said in text beside it.
	// still: drawn at rest (the next check, not yet under way).
	let { kind, size = 22, once = false, still = false }: { kind: MotionKind; size?: number; once?: boolean; still?: boolean } = $props();
	const uid = $props.id();
	const clip = `water-${uid}`;
</script>

<svg class="motion {kind}" class:once class:still width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
	{#if kind === 'magnet'}
		<g class="magnet-body">
			<path d="M15 22V15a9 9 0 0 1 18 0v7" />
			<path class="pole" d="M15 21v4M33 21v4" stroke-width="4.2" stroke-linecap="butt" />
		</g>
		<path class="field f1" d="M19 31q5 3 10 0" stroke-width="2" />
		<path class="field f2" d="M17 34q7 4 14 0" stroke-width="2" />
		<ellipse class="piece" cx="24" cy="40" rx="7" ry="2.6" />
		<path d="M9 45h30" />
	{:else if kind === 'weight'}
		<g class="pan">
			<g class="drop"><ellipse class="piece" cx="24" cy="24" rx="6" ry="2.6" /></g>
			<path d="M11 28h26" />
			<path d="M24 28v5" stroke-width="2.2" />
		</g>
		<rect x="8" y="33" width="32" height="11" rx="3" />
		<path class="digits" d="M15 38.5h3M20 38.5h3M26 38.5h3M31 38.5h2" stroke-width="2" />
	{:else if kind === 'xrf'}
		<rect x="13" y="4" width="22" height="12" rx="3" />
		<path d="M21 16v3h6v-3" />
		<line class="beam" x1="24" y1="21" x2="24" y2="35" stroke-dasharray="2.5 3.5" />
		<path class="wave w1" d="M19 33q5 -4 10 0" />
		<path class="wave w2" d="M17 29q7 -5.5 14 0" />
		<path class="wave w3" d="M15 25q9 -7 18 0" />
		<ellipse class="piece" cx="24" cy="39" rx="8" ry="3" />
		<path d="M9 45h30" />
	{:else if kind === 'pmv'}
		<g class="probe"><path d="M24 4v7" /><rect x="17" y="11" width="14" height="9" rx="2.5" /></g>
		<rect class="piece" x="8" y="24" width="32" height="16" rx="3" />
		<path class="through" d="M20 28v7h8v-7" stroke-dasharray="22" stroke-width="2.2" />
		<path d="M9 45h30" />
	{:else}
		<defs><clipPath id={clip}><rect x="12" y="22" width="24" height="22" /></clipPath></defs>
		<path d="M13 4h22" />
		<g class="hang">
			<line x1="24" y1="4" x2="24" y2="27" stroke-width="1.8" />
			<ellipse class="piece" cx="24" cy="31" rx="5" ry="3" />
		</g>
		<g clip-path="url(#{clip})">
			<path class="surface" d="M0 26q3 -2.4 6 0t6 0t6 0t6 0t6 0t6 0t6 0t6 0V48H0Z" stroke="none" />
		</g>
		<path d="M12 16v24a4 4 0 0 0 4 4h16a4 4 0 0 0 4 -4V16" />
	{/if}
</svg>

<style>
	.motion { flex: none; overflow: visible; --loop: 1.6s; --count: infinite; }
	/* A check just done plays its motion once, a little quicker. */
	.motion.once { --loop: 1.2s; --count: 1; }
	.piece { stroke: var(--t-gold); }
	/* Magnet: down to the piece (0–40%), held while the field pulses (40–60%), back up. */
	.magnet-body { animation: approach var(--loop) cubic-bezier(.33, 1, .68, 1) var(--count); }
	.pole { stroke: var(--t-gold); }
	.field { opacity: 0; animation: field var(--loop) ease-out var(--count); }
	.f2 { animation-delay: .1s; }
	@keyframes approach { 0%, 100% { transform: translateY(-4px); } 40%, 60% { transform: translateY(3px); } }
	@keyframes field { 0%, 35% { opacity: 0; } 48% { opacity: 1; } 70%, 100% { opacity: 0; } }
	/* Berat: the piece comes down onto the pan (0–40%), the pan dips and settles (40–75%), the display blinks after it. */
	.drop { animation: drop var(--loop) cubic-bezier(.33, 1, .68, 1) var(--count); }
	.pan { animation: dip var(--loop) ease-out var(--count); }
	.digits { animation: blink var(--loop) steps(1) var(--count); }
	@keyframes drop { 0% { transform: translateY(-9px); opacity: 0; } 15% { opacity: 1; } 40%, 100% { transform: translateY(0); opacity: 1; } }
	@keyframes dip { 0%, 40% { transform: translateY(0); } 50% { transform: translateY(1.8px); } 62% { transform: translateY(-.6px); } 75%, 100% { transform: translateY(0); } }
	@keyframes blink { 0%, 45% { opacity: .25; } 55% { opacity: 1; } 65% { opacity: .25; } 75%, 100% { opacity: 1; } }
	/* XRF: a dashed beam runs down to the piece (0–35%), the reading rises back in three waves (30–80%), then a short rest. */
	.beam { stroke: var(--t-gold); stroke-width: 2.2; animation: beam var(--loop) linear var(--count); }
	.wave { stroke-width: 2.2; opacity: 0; transform-box: fill-box; animation: wave var(--loop) cubic-bezier(.16, 1, .3, 1) var(--count); }
	.w2 { animation-delay: .12s; } .w3 { animation-delay: .24s; }
	@keyframes beam { 0% { stroke-dashoffset: 12; opacity: 0; } 8% { opacity: 1; } 35% { stroke-dashoffset: 0; opacity: 1; } 45%, 100% { stroke-dashoffset: 0; opacity: 0; } }
	@keyframes wave { 0%, 30% { opacity: 0; transform: translateY(3px); } 45% { opacity: 1; } 75%, 100% { opacity: 0; transform: translateY(-3px); } }
	/* PMV: the probe comes down onto the bar (0–25%), its signal runs inside the bar and out again (25–80%). */
	.probe { animation: rest var(--loop) cubic-bezier(.33, 1, .68, 1) var(--count); }
	.through { animation: through var(--loop) ease-in-out var(--count); }
	@keyframes rest { 0%, 100% { transform: translateY(-3px); } 25%, 85% { transform: translateY(1px); } }
	@keyframes through { 0%, 25% { stroke-dashoffset: 22; opacity: 1; } 65% { stroke-dashoffset: 0; opacity: 1; } 85%, 100% { stroke-dashoffset: 0; opacity: 0; } }
	/* Water scale: one wavelength of ripple per loop, and the hanging piece bobbing less each time until it rests. */
	.surface { fill: rgb(96 132 190 / .28); animation: ripple var(--loop) linear var(--count); }
	.hang { animation: settle var(--loop) ease-out var(--count); }
	@keyframes ripple { to { transform: translateX(-12px); } }
	@keyframes settle { 0% { transform: translateY(-2.5px); } 25% { transform: translateY(1.8px); } 50% { transform: translateY(-.9px); } 75% { transform: translateY(.4px); } 100% { transform: translateY(-2.5px); } }
	@media (prefers-reduced-motion: reduce) {
		.magnet-body, .field, .drop, .pan, .digits, .beam, .wave, .probe, .through, .surface, .hang { animation: none; }
		.wave, .field { opacity: 1; }
	}
	/* At rest: the drawing without its motion, the device's parts in place (field, beam, waves and signal hidden). */
	.still :is(.magnet-body, .field, .drop, .pan, .digits, .beam, .wave, .probe, .through, .surface, .hang) { animation: none; }
	.still :is(.field, .beam, .wave, .through) { opacity: 0; }
</style>
