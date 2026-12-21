<script lang="ts">
	import type { AkadPart } from '../akad';
	// The akad as read aloud: the basmalah, then the paragraphs with the transaction's values highlighted. Free text
	// (an akad written by the admin) is shown as is when no parts are given.
	let { parts = null, text = null }: { parts?: AkadPart[][] | null; text?: string | null } = $props();
</script>

<div class="akad">
	<p class="basmalah" lang="ar" dir="rtl">بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ</p>
	{#if parts}
		{#each parts as paragraph, index (index)}
			<p class:question={index === parts.length - 1}>{#each paragraph as part, j (j)}{#if part.value}<mark>{part.text}</mark>{:else}{part.text}{/if}{/each}</p>
		{/each}
	{:else if text}<p class="free">{text}</p>{/if}
</div>

<style>
	.akad { display: grid; gap: 18px; max-width: 62ch; }
	.basmalah { margin: 0 0 6px; color: var(--t-ink); font: 600 clamp(1.6rem, 2.6vw, 2rem)/1.6 'Amiri', 'Traditional Arabic', 'Scheherazade New', serif; text-align: center; }
	p { margin: 0; color: var(--t-text); font: 500 clamp(1.15rem, 1.7vw, 1.35rem)/1.7 var(--t-sans); text-wrap: pretty; }
	mark { padding: 0 2px; border-bottom: 2px solid var(--t-gold); background: var(--t-gold-soft); color: var(--t-ink); font-weight: 700; }
	.question { color: var(--t-ink); font-weight: 700; }
	.free { white-space: pre-wrap; }
</style>
