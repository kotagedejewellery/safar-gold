<script lang="ts">
	import { parseSignature, signatureHeight, signaturePath, signatureWidth, type Signature } from './signature';
	// value holds the strokes as JSON once they make a valid signature, otherwise ''.
	let { value = $bindable(''), id }: { value?: string; id: string } = $props();
	let strokes = $state<Signature>([]);
	let drawing = false, points = 0;
	let pad: SVGSVGElement;
	const path = $derived(signaturePath(strokes));
	function point(event: PointerEvent): [number, number] {
		const box = pad.getBoundingClientRect();
		const x = Math.round(((event.clientX - box.left) / box.width) * signatureWidth), y = Math.round(((event.clientY - box.top) / box.height) * signatureHeight);
		return [Math.min(signatureWidth, Math.max(0, x)), Math.min(signatureHeight, Math.max(0, y))];
	}
	function down(event: PointerEvent) {
		if (strokes.length >= 60 || points >= 3990) return;
		event.preventDefault();
		pad.setPointerCapture(event.pointerId);
		drawing = true; points++;
		strokes.push([point(event)]);
	}
	function move(event: PointerEvent) {
		if (!drawing || points >= 3990) return;
		const stroke = strokes[strokes.length - 1], next = point(event), last = stroke[stroke.length - 1];
		if (Math.hypot(next[0] - last[0], next[1] - last[1]) < 3) return;
		stroke.push(next); points++;
	}
	function up() {
		if (!drawing) return;
		drawing = false;
		value = parseSignature($state.snapshot(strokes)) ? JSON.stringify($state.snapshot(strokes)) : '';
	}
	function clear() { strokes = []; points = 0; value = ''; }
</script>

<div class="signature">
	<svg bind:this={pad} {id} viewBox="0 0 {signatureWidth} {signatureHeight}" role="img" aria-label={value ? 'Tanda tangan sudah dibubuhkan' : 'Kotak tanda tangan, masih kosong'}
		onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}>
		<line class="base" x1="60" y1="320" x2="940" y2="320" />
		<path d={path} />
	</svg>
	<div class="row">
		<p>{value ? 'Tanda tangan siap dikirim.' : strokes.length ? 'Tanda tangan terlalu pendek. Bubuhkan tanda tangan lengkap Anda.' : 'Bubuhkan tanda tangan dengan jari atau pena pada kotak di atas.'}</p>
		<button type="button" class="clear" onclick={clear} disabled={!strokes.length}>Hapus tanda tangan</button>
	</div>
</div>

<style>
	.signature { display: grid; gap: 10px; max-width: 720px; }
	svg { display: block; width: 100%; aspect-ratio: 5 / 2; border: 1px solid #b9ad94; border-radius: 12px; background: #fff; touch-action: none; cursor: crosshair; }
	.base { stroke: #d8cfbd; stroke-width: 2; stroke-dasharray: 8 8; }
	path { fill: none; stroke: #152534; stroke-width: 5; stroke-linecap: round; stroke-linejoin: round; }
	.row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; }
	.row p { margin: 0; color: #475467; font-size: 1rem; }
	.clear { min-height: 48px; padding: 8px 16px; border: 1px solid #8f8778; border-radius: 10px; background: #fff; color: #202b3a; font: inherit; font-size: 1rem; font-weight: 700; cursor: pointer; }
	.clear:hover { background: #f3eee3; }
	.clear:disabled { opacity: .5; cursor: not-allowed; }
	.clear:focus-visible { outline: 3px solid #9b7110; outline-offset: 3px; }
</style>
