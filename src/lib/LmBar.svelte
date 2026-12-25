<script lang="ts">
	import { barSize, barWeightLabel } from './lm-bar';
	// A Safar Gold logam mulia bar drawn from its weight: minted gold with the stamp SAFAR GOLD · 999,9 · weight.
	// shine: a counter; each change runs one light sweep. Decorative unless a label is given.
	let { weight, scale = 4, shine = 0, label = '', maxHeight = 0 }: { weight: string; scale?: number; shine?: number; label?: string; maxHeight?: number } = $props();
	const id = $props.id();
	// maxHeight keeps a heavy bar inside its frame: it shrinks in proportion.
	const size = $derived.by(() => { const full = barSize(weight, scale); return maxHeight && full.height > maxHeight ? barSize(weight, (scale * maxHeight) / full.height) : full; });
	const g = $derived.by(() => {
		const w = size.width, h = size.height, r = (n: number) => Math.round(n * 10) / 10;
		const inset = r(w * 0.085), radius = r(w * 0.09), lift = r(Math.max(0.5, w * 0.008));
		return {
			w, h, radius, inset, faceW: r(w - inset * 2), faceH: r(h - inset * 2), faceR: r(radius * 0.6), hair: r(Math.max(0.6, w * 0.012)), cx: r(w / 2),
			fs1: r(w * 0.105), fs2: r(w * 0.17), fs3: r(w * 0.2), ls: r(w * 0.012), y1: r(h * 0.3), y2: r(h * 0.55), y3: r(h * 0.78), lift, yl: r(h * 0.38), lx1: r(w * 0.3), lx2: r(w * 0.7)
		};
	});
	const text = $derived(barWeightLabel(weight));
</script>

<span class="lm-bar" style:width="{g.w}px" style:height="{g.h}px" style:border-radius="{g.radius}px" role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : 'true'}>
	<svg width={g.w} height={g.h} viewBox="0 0 {g.w} {g.h}" aria-hidden="true">
		<defs>
			<linearGradient id="{id}-edge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1d27c" /><stop offset=".5" stop-color="#b8860f" /><stop offset="1" stop-color="#8f6510" /></linearGradient>
			<linearGradient id="{id}-face" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7e09a" /><stop offset=".42" stop-color="#e0b443" /><stop offset=".78" stop-color="#c4931f" /><stop offset="1" stop-color="#e9c662" /></linearGradient>
		</defs>
		<rect width={g.w} height={g.h} rx={g.radius} fill="url(#{id}-edge)" />
		<rect x={g.inset} y={g.inset} width={g.faceW} height={g.faceH} rx={g.faceR} fill="url(#{id}-face)" />
		<rect x={g.inset} y={g.inset} width={g.faceW} height={g.faceH} rx={g.faceR} fill="none" stroke="#fff3c9" stroke-opacity=".7" stroke-width={g.hair} />
		<g text-anchor="middle" font-weight="800">
			<text x={g.cx} y={g.y1 + g.lift} font-size={g.fs1} letter-spacing={g.ls} fill="#fff1c2" fill-opacity=".75">SAFAR GOLD</text>
			<text x={g.cx} y={g.y1} font-size={g.fs1} letter-spacing={g.ls} fill="#7d5a0c">SAFAR GOLD</text>
			<line x1={g.lx1} y1={g.yl} x2={g.lx2} y2={g.yl} stroke="#7d5a0c" stroke-opacity=".55" stroke-width={g.hair} />
			<text x={g.cx} y={g.y2 + g.lift} font-size={g.fs2} fill="#fff1c2" fill-opacity=".75">999,9</text>
			<text x={g.cx} y={g.y2} font-size={g.fs2} fill="#7d5a0c">999,9</text>
			<text x={g.cx} y={g.y3 + g.lift} font-size={g.fs3} fill="#fff1c2" fill-opacity=".75">{text}</text>
			<text x={g.cx} y={g.y3} font-size={g.fs3} fill="#6b4c08">{text}</text>
		</g>
	</svg>
	{#key shine}{#if shine}<span class="shine"></span>{/if}{/key}
</span>

<style>
	.lm-bar { position: relative; display: inline-block; flex: none; overflow: hidden; vertical-align: bottom; filter: drop-shadow(0 5px 8px rgba(110, 80, 10, .22)); font-family: 'Safar Manrope', system-ui, sans-serif; }
	svg { display: block; }
	.shine { position: absolute; top: -10%; bottom: -10%; left: 0; width: 38%; background: linear-gradient(90deg, rgba(255, 250, 230, 0), rgba(255, 250, 230, .75), rgba(255, 250, 230, 0)); transform: translateX(320%) skewX(-18deg); pointer-events: none; animation: lm-shine .7s cubic-bezier(.22, 1, .36, 1); }
	@keyframes lm-shine { from { transform: translateX(-140%) skewX(-18deg); } to { transform: translateX(320%) skewX(-18deg); } }
	@media (prefers-reduced-motion: reduce) { .shine { animation: none; display: none; } }
</style>
