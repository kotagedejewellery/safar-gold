<script lang="ts">
	let { name }: { name: 'user' | 'arrow' | 'printer' | 'eye' | 'eye-off' | 'retry' | 'wifi-off' | 'alert' | 'volume' | 'volume-off' | 'clock' | 'check' } = $props();
</script>

<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
	{#if name === 'user'}<circle cx="12" cy="8" r="4" /><path d="M5 21v-1a7 7 0 0 1 14 0v1" />
	{:else if name === 'check'}<path d="M5 12.5l4.5 4.5L19 7" />
	{:else if name === 'arrow'}<path d="M4 12h15m-5-5 5 5-5 5" />
	{:else if name === 'printer'}<path d="M7 8V3h10v5M7 17H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-3M7 14h10v7H7zM17 11h.01" />
	{:else if name === 'eye' || name === 'eye-off'}<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.5" />{#if name === 'eye-off'}<path d="M3 3l18 18" />{/if}
	{:else if name === 'retry'}<path d="M4 5v5h5M4 10a8 8 0 1 1 2 7" />
	{:else if name === 'wifi-off'}<path d="M3 3l18 18M2 9a16 16 0 0 1 5-3M10 5a16 16 0 0 1 12 4M5 13a11 11 0 0 1 5-2M14 11a11 11 0 0 1 5 2M9 17a5 5 0 0 1 6 0M12 21h.01" />
	{:else if name === 'alert'}<circle cx="12" cy="12" r="9" /><path d="M12 7v6m0 4h.01" />
	{:else if name === 'volume' || name === 'volume-off'}<path d="M4 9v6h4l5 4V5L8 9H4z" />{#if name === 'volume'}<path d="M16 9a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12" />{:else}<path d="m16 10 4 4m0-4-4 4" />{/if}
	{:else if name === 'clock'}<circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />{/if}
</svg>

<style>
	svg { display: inline-block; flex: none; width: 1.2em; height: 1.2em; vertical-align: -.2em; }
</style>
