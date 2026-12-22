<script lang="ts">
	// A small line drawing of the device at work, shown while its check is under way. XRF: a beam goes down from the
	// head to the piece and the reading comes back up in three short waves. Water scale: the piece hangs in water, the
	// surface ripples and the piece settles as the scale steadies. Transform, opacity and a dash offset only, one 1.6 s
	// loop; it stands still when the tablet asks for reduced motion. Decorative: the state is said in text beside it.
	let { kind, size = 22 }: { kind: 'xrf' | 'water'; size?: number } = $props();
	const uid = $props.id();
	const clip = `water-${uid}`;
</script>

<svg class="motion {kind}" width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
	{#if kind === 'xrf'}
		<rect x="13" y="4" width="22" height="12" rx="3" />
		<path d="M21 16v3h6v-3" />
		<line class="beam" x1="24" y1="21" x2="24" y2="35" stroke-dasharray="2.5 3.5" />
		<path class="wave w1" d="M19 33q5 -4 10 0" />
		<path class="wave w2" d="M17 29q7 -5.5 14 0" />
		<path class="wave w3" d="M15 25q9 -7 18 0" />
		<ellipse class="piece" cx="24" cy="39" rx="8" ry="3" />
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
	.motion { flex: none; overflow: visible; }
	.piece { stroke: var(--t-gold); }
	/* XRF: a dashed beam runs down to the piece (0–35%), the reading rises back in three waves (30–80%), then a short rest. */
	.beam { stroke: var(--t-gold); stroke-width: 2.2; animation: beam 1.6s linear infinite; }
	.wave { stroke-width: 2.2; opacity: 0; transform-box: fill-box; animation: wave 1.6s cubic-bezier(.16, 1, .3, 1) infinite; }
	.w2 { animation-delay: .12s; } .w3 { animation-delay: .24s; }
	@keyframes beam { 0% { stroke-dashoffset: 12; opacity: 0; } 8% { opacity: 1; } 35% { stroke-dashoffset: 0; opacity: 1; } 45%, 100% { stroke-dashoffset: 0; opacity: 0; } }
	@keyframes wave { 0%, 30% { opacity: 0; transform: translateY(3px); } 45% { opacity: 1; } 75%, 100% { opacity: 0; transform: translateY(-3px); } }
	/* Water scale: one wavelength of ripple per loop, and the hanging piece bobbing less each time until it rests. */
	.surface { fill: rgb(96 132 190 / .28); animation: ripple 1.6s linear infinite; }
	.hang { animation: settle 1.6s ease-out infinite; }
	@keyframes ripple { to { transform: translateX(-12px); } }
	@keyframes settle { 0% { transform: translateY(-2.5px); } 25% { transform: translateY(1.8px); } 50% { transform: translateY(-.9px); } 75% { transform: translateY(.4px); } 100% { transform: translateY(-2.5px); } }
	@media (prefers-reduced-motion: reduce) { .beam, .wave, .surface, .hang { animation: none; } .wave { opacity: 1; } }
</style>
