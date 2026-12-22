<script lang="ts" module>
	export type ChoiceQuestion = { question: string; options: string[]; selected: string | null; detail?: string | null; asking?: boolean };
</script>

<script lang="ts">
	// Questions the CS asks aloud, shown so the customer sees every option. The CS records the answer; the chosen
	// option is highlighted here. Nothing on this panel can be tapped.
	let { questions, title = 'Pertanyaan dari petugas' }: { questions: ChoiceQuestion[]; title?: string } = $props();
</script>

<section class="choices" aria-label={title}>
	<header><h2>{title}</h2><span>Diisi oleh petugas</span></header>
	{#each questions as q (q.question)}
		<div class="question" class:asking={q.asking}>
			<p>{q.question}{#if q.asking}<span class="now">Sedang ditanyakan</span>{/if}</p>
			<ul>
				{#each q.options as option (option)}
					<li class:chosen={q.selected === option}>{option}{#if q.selected === option && q.detail}: {q.detail}{/if}{#if q.selected === option}<span class="visually-hidden">{' '}(dipilih)</span>{/if}</li>
				{/each}
			</ul>
		</div>
	{/each}
</section>

<style>
	.choices { display: grid; align-content: start; gap: 18px; padding: 22px 24px; border: 1px solid var(--t-line); border-radius: 18px; background: var(--t-card); }
	header { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
	h2 { margin: 0; color: var(--t-ink); font: 700 1.25rem/1.2 var(--t-serif); }
	header span { color: var(--t-muted); font-size: .85rem; font-weight: 600; }
	.question { display: grid; gap: 10px; padding-top: 16px; border-top: 1px solid var(--t-line); }
	.question p { display: flex; align-items: center; gap: 10px; margin: 0; color: var(--t-text); font-weight: 700; }
	.now { padding: 2px 10px; border-radius: 999px; background: var(--t-gold-soft); color: var(--t-gold-ink); font-size: .78rem; }
	ul { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
	li { padding: 8px 14px; border: 1px solid var(--t-line); border-radius: 999px; color: var(--t-muted); font-size: .95rem; font-weight: 600; }
	li.chosen { border-color: var(--t-ink); background: var(--t-ink); color: #fff; }
	.asking li:not(.chosen) { border-color: #e2d3ad; color: var(--t-text); }
</style>
