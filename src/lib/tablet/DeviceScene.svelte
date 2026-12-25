<script lang="ts">
	import type { MotionKind } from './DeviceMotion.svelte';
	// The check at work, drawn large as the devices look on the desk (owner, UAT 2026-12-25). Magnet: a horseshoe magnet
	// comes down over the piece, passes over it and lifts. Berat: tweezers lay the piece on the balance, the pan dips and
	// the display runs until it settles. XRF: the piece lies in the chamber, the tube lights it and the spectrum builds up
	// on the screen. PMV: the wand rests on the bar and its field spreads inside the metal. Timbangan air: the piece is
	// lowered on its wire into the beaker, the water rises and ripples, bubbles come up. The pictures never show a number
	// or a verdict: results come from the CS only. Decorative: the state is said in text beside it.
	// still: at rest, for the next check. Reduced motion shows the same picture at rest.
	let { kind, still = false, bar = false }: { kind: MotionKind; still?: boolean; bar?: boolean } = $props();
	const uid = $props.id();
	const id = (name: string) => `${name}-${uid}`;
	const fill = (name: string) => `url(#${name}-${uid})`;
</script>

<!-- The customer's piece: a gold ring, or a small bar for logam mulia; drawn around 0,0. -->
{#snippet piece()}
	{#if bar}
		<path d="M-24 4 -17 -8H17L24 4Z" fill={fill('gold-top')} /><path d="M-24 4H24V13H-24Z" fill={fill('gold')} />
		<path d="M-13 -4H13" stroke="#fff6d8" stroke-width="1.5" opacity=".8" />
	{:else}
		<ellipse rx="22" ry="9.5" fill="none" stroke="#7d5512" stroke-width="8.5" transform="translate(0 1.2)" />
		<ellipse rx="22" ry="9.5" fill="none" stroke={fill('gold')} stroke-width="7" />
		<path d="M-21 -4C-15 -11.5 -2 -12.5 8 -11" fill="none" stroke="#fff8e0" stroke-width="1.8" stroke-linecap="round" />
		<path d="M-12 9.500C-2 12.5 10 11.5 17 7.5" fill="none" stroke="#fff1c2" stroke-width="1.6" stroke-linecap="round" opacity=".85" />
	{/if}
{/snippet}

<!-- A balance's display while it weighs: segments run, then rest as dashes beside a steady lamp; never a number. -->
{#snippet display(x: number, y: number)}
	<g transform="translate({x} {y})">
		<rect width="78" height="22" rx="4" fill="#16232b" /><rect x="1" y="1" width="76" height="9" rx="3" fill="#fff" opacity=".05" />
		{#each [0, 1, 2, 3] as digit (digit)}
			<g transform="translate({14 + digit * 13} 5)" stroke="#8fe3d2" stroke-width="1.8" stroke-linecap="round" fill="none">
				<path class="segments s{digit}" d="M1 0H6M1 12H6M0 1V5M7 1V5M0 7V11M7 7V11" /><path d="M1 6H6" />
			</g>
		{/each}
		<circle class="lamp" cx="69" cy="11" r="2.6" fill="#7ee0a4" />
	</g>
{/snippet}

<svg class="motion scene {kind}" class:still viewBox="0 0 320 200" aria-hidden="true">
	<defs>
		<linearGradient id={id('gold')} x1="0" x2="1"><stop offset="0" stop-color="#b17f25" /><stop offset=".3" stop-color="#f6d98a" /><stop offset=".55" stop-color="#d9a940" /><stop offset=".8" stop-color="#f3d27c" /><stop offset="1" stop-color="#a67420" /></linearGradient>
		<linearGradient id={id('gold-top')} x1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdedb8" /><stop offset="1" stop-color="#dfb250" /></linearGradient>
		<linearGradient id={id('steel')} x1="0" x2="1"><stop offset="0" stop-color="#8e99a8" /><stop offset=".35" stop-color="#f3f5f8" /><stop offset=".7" stop-color="#bcc5d0" /><stop offset="1" stop-color="#7d8898" /></linearGradient>
		<linearGradient id={id('shell')} x2="0" y2="1"><stop offset="0" stop-color="#ffffff" /><stop offset="1" stop-color="#d5dbe3" /></linearGradient>
		<linearGradient id={id('dark')} x2="0" y2="1"><stop offset="0" stop-color="#3a4d69" /><stop offset="1" stop-color="#1c2a3f" /></linearGradient>
	</defs>
	<ellipse cx="160" cy="184" rx="124" ry="8" fill="#1c2a3f" opacity=".1" />

	{#if kind === 'magnet'}
		<defs><linearGradient id={id('red')} x1="0" x2="1"><stop offset="0" stop-color="#8f1d1d" /><stop offset=".25" stop-color="#e25a4e" /><stop offset=".6" stop-color="#bd2f2b" /><stop offset="1" stop-color="#7c1717" /></linearGradient></defs>
		<path d="M62 154V166C62 178 106 186 160 186S258 178 258 166V154Z" fill="#18243a" />
		<ellipse cx="160" cy="154" rx="98" ry="22" fill={fill('dark')} /><ellipse cx="160" cy="153" rx="86" ry="17" fill="none" stroke="#fff" stroke-opacity=".12" />
		<ellipse cx="160" cy="161" rx="31" ry="7" fill="#0b1322" opacity=".45" />
		<g transform="translate(160 149)">{@render piece()}</g>
		<g class="pass"><g class="lower">
			{#each [0, 1, 2] as line (line)}<path class="field" d="M130 {108 + line * 2}C{128 - line * 5} {130 + line * 9} {192 + line * 5} {130 + line * 9} 190 {108 + line * 2}" fill="none" stroke="#e2ab3e" stroke-width="2.2" stroke-linecap="round" pathLength="60" stroke-dasharray="6 6" />{/each}
			<path d="M116 92V58A44 44 0 0 1 204 58V92H176V58A16 16 0 0 0 144 58V92Z" fill={fill('red')} />
			<path d="M124 88V58A36 36 0 0 1 150 23.5" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="4" stroke-linecap="round" />
			<path d="M116 92H144V108H116ZM176 92H204V108H176Z" fill={fill('steel')} />
		</g></g>
	{:else if kind === 'weight'}
		<path d="M74 136Q76 126 88 126H232Q244 126 246 136L254 172Q255 182 244 182H76Q65 182 66 172Z" fill={fill('shell')} stroke="#aab4c1" />
		{@render display(98, 146)}
		<g fill="#22406a"><circle cx="200" cy="157" r="6" /><circle cx="220" cy="157" r="6" opacity=".35" /></g>
		<g class="pan">
			<path d="M150 114H170V128H150Z" fill={fill('steel')} />
			<path d="M96 106C96 114 124 120 160 120S224 114 224 106Z" fill="#8c97a6" /><ellipse cx="160" cy="106" rx="64" ry="11" fill={fill('steel')} /><ellipse cx="160" cy="105" rx="55" ry="7.5" fill="#fff" opacity=".35" />
			<ellipse class="settled" cx="160" cy="108" rx="28" ry="5" fill="#3d4a5c" opacity=".35" />
			<g class="lay"><g transform="translate(160 {bar ? 94 : 97})">{@render piece()}</g></g>
		</g>
		<g class="tweezers">
			<path class="arm left" d="M156 -170C138 -40 137 50 142 93L146 94C143 50 148 -40 160 -168Z" fill={fill('steel')} stroke="#7d8898" stroke-width=".6" />
			<path class="arm right" d="M164 -170C182 -40 183 50 178 93L174 94C177 50 172 -40 160 -168Z" fill={fill('steel')} stroke="#7d8898" stroke-width=".6" />
		</g>
	{:else if kind === 'xrf'}
		<defs>
			<linearGradient id={id('beam')} x2="0" y2="1"><stop offset="0" stop-color="#c9b8ff" stop-opacity=".95" /><stop offset="1" stop-color="#7f9dff" stop-opacity=".25" /></linearGradient>
			<radialGradient id={id('glow')}><stop offset="0" stop-color="#b9a8ff" stop-opacity=".75" /><stop offset="1" stop-color="#b9a8ff" stop-opacity="0" /></radialGradient>
		</defs>
		<path d="M44 34Q44 18 60 18H260Q276 18 276 34V170Q276 184 262 184H58Q44 184 44 170Z" fill={fill('shell')} stroke="#aab4c1" />
		<path d="M44 34Q44 18 60 18H260Q276 18 276 34V38H44Z" fill={fill('dark')} />
		<rect x="58" y="50" width="128" height="120" rx="9" fill="#0f1a29" stroke="#8c97a6" stroke-width="2" />
		<path d="M100 51H144V66L133 78H111L100 66Z" fill={fill('steel')} /><path d="M116 78H128V83H116Z" fill="#596678" />
		<g transform="translate(166 84) rotate(38)"><rect x="-9" y="-15" width="18" height="26" rx="3" fill={fill('steel')} /><path d="M-6 11H6V15H-6Z" fill="#596678" /></g>
		<ellipse class="glow" cx="122" cy="141" rx="50" ry="26" fill={fill('glow')} />
		<path d="M76 152H168V160H76Z" fill="#48566a" /><ellipse cx="122" cy="152" rx="46" ry="7" fill="#66758a" />
		<g transform="translate(122 {bar ? 140 : 143})">{@render piece()}</g>
		<path class="beam" d="M118 83H126L143 141H101Z" fill={fill('beam')} />
		{#each [0, 1, 2] as line (line)}<path class="fluor" d="M{132 + line * 5} {134 + line * 3}L{153 + line * 5} {101 + line * 3}" stroke="#ffd877" stroke-width="2" stroke-linecap="round" pathLength="30" stroke-dasharray="5 5" />{/each}
		<path d="M66 58H92L66 104Z" fill="#fff" opacity=".07" />
		<rect x="198" y="52" width="66" height="54" rx="5" fill="#101d2b" />
		<path d="M204 98H258" stroke="#46617d" stroke-width="1.2" /><path d="M204 60V98M222 60V98M240 60V98" stroke="#46617d" stroke-opacity=".35" />
		<path class="spectrum" d="M204 96L211 94L214 88L217 95L223 93L227 66L231 93L236 92L240 74L244 94L250 92L253 85L256 95L259 96" fill="none" stroke="#ffd877" stroke-width="2" stroke-linejoin="round" pathLength="100" />
		<circle class="warn" cx="210" cy="126" r="7" fill="#e79a2b" /><rect x="226" y="119" width="38" height="14" rx="7" fill="#22406a" />
		<path d="M200 148H264M200 156H264M200 164H264" stroke="#aab4c1" stroke-width="3" stroke-linecap="round" />
	{:else if kind === 'pmv'}
		<defs><clipPath id={id('metal')}><path d="M168 142 188 108H282L300 142V176H168Z" /></clipPath></defs>
		<path d="M28 96Q28 84 40 84H126Q138 84 138 96V170Q138 182 126 182H40Q28 182 28 170Z" fill={fill('dark')} />
		<rect x="38" y="94" width="90" height="48" rx="5" fill="#0e1a27" />
		<path d="M50 128V122M61 128V124M72 128V122M83 128V120M94 128V122M105 128V124M116 128V122" stroke="#5f7c99" stroke-width="1.6" stroke-linecap="round" />
		<rect class="cursor" x="79.5" y="102" width="7" height="15" rx="2" fill="#8fe3d2" />
		<g fill="#d9e0e8"><circle cx="56" cy="162" r="6" /><circle cx="83" cy="162" r="6" opacity=".5" /><circle cx="110" cy="162" r="6" opacity=".5" /></g>
		<path d="M168 142 188 108H282L300 142Z" fill={fill('gold-top')} /><path d="M168 142H300V176H168Z" fill={fill('gold')} />
		<path d="M194 114H277" stroke="#fff6d8" stroke-width="2" stroke-linecap="round" opacity=".8" /><path d="M182 158H286" stroke="#8a5f17" stroke-opacity=".35" stroke-width="8" stroke-linecap="round" />
		<g clip-path={fill('metal')}>{#each [0, 1, 2] as ring (ring)}<ellipse class="spread r{ring}" cx="234" cy="128" rx="58" ry="40" fill="none" stroke="#22406a" stroke-width="2.4" />{/each}</g>
		<g class="wand">
			<path d="M234 60C234 8 170 14 156 56S150 108 138 112" fill="none" stroke="#1c2a3f" stroke-width="5" stroke-linecap="round" />
			<path d="M222 58H246V104H222Z" fill={fill('dark')} /><path d="M218 104H250V120C250 125 218 125 218 120Z" fill={fill('steel')} /><path d="M227 64V98" stroke="#fff" stroke-opacity=".25" stroke-width="3" stroke-linecap="round" />
		</g>
	{:else}
		<defs>
			<linearGradient id={id('water')} x2="0" y2="1"><stop offset="0" stop-color="#9fd0ea" stop-opacity=".42" /><stop offset="1" stop-color="#3f86b8" stop-opacity=".4" /></linearGradient>
			<clipPath id={id('glass')}><path d="M112 62H208V142Q208 150 200 150H120Q112 150 112 142Z" /></clipPath>
			<clipPath id={id('below')}><rect x="100" y="20" width="120" height="140" /></clipPath>
		</defs>
		<path d="M72 160Q72 152 82 152H252Q262 152 262 160V174Q262 184 252 184H82Q72 184 72 174Z" fill={fill('shell')} stroke="#aab4c1" />
		{@render display(98, 157)}
		<circle cx="200" cy="168" r="5.5" fill="#22406a" />
		<path d="M232 14H242V152H232Z" fill={fill('steel')} /><path d="M150 12H246V20H150Z" fill="#8c97a6" />
		<g clip-path={fill('below')}><g class="dive">
			<path d="M160 -60V100" stroke="#6b7787" stroke-width="1.4" /><path d="M160 96L138 114M160 96L182 114" stroke="#6b7787" stroke-width="1.4" />
			<g transform="translate(160 114)">{@render piece()}</g>
		</g></g>
		<g clip-path={fill('glass')}>
			<g class="level">
				<path class="surface" d="M80 86Q88 82 96 86T112 86T128 86T144 86T160 86T176 86T192 86T208 86T224 86T240 86V170H80Z" fill={fill('water')} />
				<ellipse class="ripple" cx="160" cy="87" rx="34" ry="5" fill="none" stroke="#fff" stroke-width="1.8" />
			</g>
			<g fill="#fff" fill-opacity=".5" stroke="#fff" stroke-opacity=".9" stroke-width=".8"><circle class="bubble b0" cx="142" cy="126" r="2.6" /><circle class="bubble b1" cx="176" cy="122" r="3.2" /><circle class="bubble b2" cx="160" cy="130" r="2" /></g>
		</g>
		<path d="M108 58Q112 60 112 66V142Q112 150 120 150H200Q208 150 208 142V66Q208 60 212 58" fill="none" stroke="#7f9bb3" stroke-width="2.6" stroke-linecap="round" />
		<path d="M120 70V136" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".65" /><path d="M196 100H204M198 112H204M196 124H204" stroke="#7f9bb3" stroke-width="1.6" stroke-linecap="round" />
	{/if}
</svg>

<style>
	.scene { display: block; width: 100%; max-width: 400px; height: auto; overflow: visible; --loop: 4.6s; }
	.scene :is(g, path, ellipse, circle, rect) { animation-duration: var(--loop); animation-iteration-count: infinite; }
	/* Magnet: down (0–22%), slowly over the piece (22–70%), up again. */
	.lower { animation-name: lower; animation-timing-function: cubic-bezier(.45, 0, .25, 1); }
	.pass { animation-name: pass; animation-timing-function: ease-in-out; }
	.field { opacity: 0; animation-name: field; animation-timing-function: linear; }
	@keyframes lower { 0%, 100% { transform: translateY(-14px); } 22%, 72% { transform: translateY(12px); } }
	@keyframes pass { 0%, 22% { transform: translateX(0); } 38% { transform: translateX(-20px); } 58% { transform: translateX(20px); } 72%, 100% { transform: translateX(0); } }
	@keyframes field { 0%, 14% { opacity: 0; stroke-dashoffset: 48; } 26%, 66% { opacity: .95; } 80%, 100% { opacity: 0; stroke-dashoffset: 0; } }
	/* Berat: laid down (0–28%), released (28–36%), tweezers away (36–54%); the pan dips; the display runs, then rests. */
	.lay { animation-name: lay; animation-timing-function: cubic-bezier(.33, 0, .3, 1); }
	.tweezers { animation-name: tweezers; animation-timing-function: cubic-bezier(.33, 0, .3, 1); }
	.arm { transform-origin: 160px -168px; animation-name: open-left; } .arm.right { animation-name: open-right; }
	.pan { animation-name: dip; animation-timing-function: ease-out; }
	.settled { animation-name: shade; }
	@keyframes lay { 0% { transform: translateY(-76px); opacity: 0; } 5% { transform: translateY(-76px); opacity: 1; } 28%, 94% { transform: translateY(0); opacity: 1; } 100% { transform: translateY(0); opacity: 0; } }
	@keyframes tweezers { 0% { transform: translateY(-76px); opacity: 0; } 5% { transform: translateY(-76px); opacity: 1; } 28%, 36% { transform: translateY(2px); opacity: 1; } 54%, 100% { transform: translateY(-150px); opacity: 0; } }
	@keyframes open-left { 0%, 29% { transform: rotate(0); } 36%, 100% { transform: rotate(2.4deg); } }
	@keyframes open-right { 0%, 29% { transform: rotate(0); } 36%, 100% { transform: rotate(-2.4deg); } }
	@keyframes dip { 0%, 26% { transform: translateY(0); } 32% { transform: translateY(5px); } 39% { transform: translateY(1.500px); } 46% { transform: translateY(3.500px); } 54%, 94% { transform: translateY(2.500px); } 100% { transform: translateY(0); } }
	@keyframes shade { 0%, 16% { opacity: 0; } 28%, 94% { opacity: .35; } 100% { opacity: 0; } }
	/* The display of a balance: the segments run from the first contact, then rest and the lamp comes on. */
	.segments { opacity: 0; animation-name: run; animation-timing-function: steps(1); }
	.s1 { animation-name: run-b; } .s2 { animation-name: run-c; } .s3 { animation-name: run-b; }
	.lamp { opacity: .2; animation-name: lamp; }
	@keyframes run { 0%, 28% { opacity: 0; } 30% { opacity: 1; } 36% { opacity: .15; } 42% { opacity: 1; } 47% { opacity: .15; } 52% { opacity: 1; } 58%, 100% { opacity: 0; } }
	@keyframes run-b { 0%, 28% { opacity: 0; } 32% { opacity: 1; } 35% { opacity: .1; } 39% { opacity: 1; } 45% { opacity: .1; } 50% { opacity: 1; } 55% { opacity: .1; } 60% { opacity: 1; } 65%, 100% { opacity: 0; } }
	@keyframes run-c { 0%, 28% { opacity: 0; } 31% { opacity: 1; } 34% { opacity: .1; } 40% { opacity: 1; } 43% { opacity: .1; } 49% { opacity: 1; } 56% { opacity: .1; } 61% { opacity: 1; } 69%, 100% { opacity: 0; } }
	@keyframes lamp { 0%, 69% { opacity: .2; } 74%, 94% { opacity: 1; } 100% { opacity: .2; } }
	/* XRF: the tube lights (10–80%), the answer of the metal runs to the detector, the spectrum builds up on the screen. */
	.beam { opacity: 0; animation-name: beam; }
	.glow { opacity: 0; animation-name: beam; }
	.fluor { opacity: 0; animation-name: fluor; animation-timing-function: linear; }
	.spectrum { stroke-dasharray: 100; stroke-dashoffset: 100; animation-name: spectrum; animation-timing-function: linear; }
	.warn { opacity: .35; animation-name: warn; animation-timing-function: ease-in-out; }
	@keyframes beam { 0%, 8% { opacity: 0; } 14% { opacity: .9; } 22% { opacity: .65; } 32% { opacity: 1; } 44% { opacity: .7; } 56% { opacity: 1; } 68% { opacity: .75; } 78% { opacity: .95; } 86%, 100% { opacity: 0; } }
	@keyframes fluor { 0%, 18% { opacity: 0; stroke-dashoffset: 80; } 26%, 74% { opacity: 1; } 84%, 100% { opacity: 0; stroke-dashoffset: 0; } }
	@keyframes spectrum { 0%, 20% { stroke-dashoffset: 100; opacity: 1; } 80%, 94% { stroke-dashoffset: 0; opacity: 1; } 100% { stroke-dashoffset: 0; opacity: 0; } }
	@keyframes warn { 0%, 8%, 88%, 100% { opacity: .35; } 14%, 34%, 54%, 74% { opacity: 1; } 24%, 44%, 64% { opacity: .5; } }
	/* PMV: the wand comes to rest on the bar, its field spreads through the metal, the needle on the screen searches. */
	.wand { animation-name: wand; animation-timing-function: cubic-bezier(.45, 0, .25, 1); }
	.spread { opacity: 0; transform-origin: 234px 128px; animation-name: spread-a; animation-timing-function: cubic-bezier(.2, .6, .4, 1); }
	.r1 { animation-name: spread-b; } .r2 { animation-name: spread-c; }
	.cursor { animation-name: search; animation-timing-function: ease-in-out; }
	@keyframes wand { 0%, 100% { transform: translateY(-20px); } 20%, 84% { transform: translateY(2px); } }
	@keyframes spread-a { 0%, 20% { opacity: 0; transform: scale(.25); } 26% { opacity: .75; } 50%, 100% { opacity: 0; transform: scale(1.2); } }
	@keyframes spread-b { 0%, 34% { opacity: 0; transform: scale(.25); } 40% { opacity: .75; } 64%, 100% { opacity: 0; transform: scale(1.2); } }
	@keyframes spread-c { 0%, 48% { opacity: 0; transform: scale(.25); } 54% { opacity: .75; } 80%, 100% { opacity: 0; transform: scale(1.2); } }
	@keyframes search { 0%, 20% { transform: translateX(-32px); opacity: .3; } 32% { transform: translateX(26px); opacity: 1; } 44% { transform: translateX(-20px); } 56% { transform: translateX(16px); } 68% { transform: translateX(-10px); } 80% { transform: translateX(8px); opacity: 1; } 92%, 100% { transform: translateX(-32px); opacity: .3; } }
	/* Timbangan air: lowered into the water (0–30%), the level rises and ripples, the piece sways to rest, bubbles rise. */
	.dive { animation-name: dive; animation-timing-function: cubic-bezier(.4, 0, .3, 1); }
	.level { animation-name: level; animation-timing-function: ease-out; }
	.surface { animation-name: flow; animation-timing-function: linear; animation-duration: calc(var(--loop) / 2) !important; }
	.ripple { opacity: 0; transform-origin: 160px 87px; animation-name: ripple; animation-timing-function: ease-out; }
	.bubble { opacity: 0; animation-name: bubble; animation-timing-function: ease-in; }
	.b1 { animation-name: bubble-late; } .b2 { animation-name: bubble-last; }
	@keyframes dive { 0%, 100% { transform: translateY(-66px); } 30% { transform: translateY(5px); } 38% { transform: translateY(-2px); } 46%, 84% { transform: translateY(0); } }
	@keyframes level { 0%, 14%, 100% { transform: translateY(5px); } 30%, 86% { transform: translateY(0); } }
	@keyframes flow { to { transform: translateX(-32px); } }
	@keyframes ripple { 0%, 15% { opacity: 0; transform: scale(.3); } 20% { opacity: .9; } 46%, 100% { opacity: 0; transform: scale(1.4); } }
	@keyframes bubble { 0%, 28% { opacity: 0; transform: translateY(0); } 32% { opacity: 1; } 52%, 100% { opacity: 0; transform: translateY(-38px); } }
	@keyframes bubble-late { 0%, 38% { opacity: 0; transform: translateY(0); } 42% { opacity: 1; } 64%, 100% { opacity: 0; transform: translateY(-34px); } }
	@keyframes bubble-last { 0%, 50% { opacity: 0; transform: translateY(0); } 54% { opacity: 1; } 78%, 100% { opacity: 0; transform: translateY(-42px); } }
	/* At rest: the device with the piece in place, nothing switched on. */
	.still :is(g, path, ellipse, circle, rect) { animation: none !important; }
	.still .tweezers { opacity: 0; }
	.still .lower { transform: translateY(-14px); }
	.still .wand { transform: translateY(-12px); }
	@media (prefers-reduced-motion: reduce) {
		.scene :is(g, path, ellipse, circle, rect) { animation: none !important; }
		.tweezers { opacity: 0; }
		.spectrum { stroke-dashoffset: 0; } .beam, .glow { opacity: .8; }
	}
</style>
