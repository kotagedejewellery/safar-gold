<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	// The three parts of Stok: items with a balance, items bought from customers, and their handovers for processing.
	// Barang masuk shows how many items wait in the store, Serah terima how many handovers are still at processing.
	const tabs = [{ href: '/admin/stok', label: 'Stok barang', count: null }, { href: '/admin/stok/barang-masuk', label: 'Barang masuk', count: 'intake' }, { href: '/admin/stok/serah-terima', label: 'Serah terima', count: 'processing' }] as const;
	const active = $derived(tabs.findLast((tab) => page.url.pathname === tab.href || page.url.pathname.startsWith(`${tab.href}/`))?.href);
	let counts = $state<{ intake: number; processing: number } | null>(null);
	// Read again on each move between the tabs, so a new handover or a finished service shows at once, and when a page
	// changes them in place (refreshStockCounts: a result or a cancellation).
	let changes = $state(0);
	onMount(() => { const changed = () => { changes += 1; }; window.addEventListener('stock-counts', changed); return () => window.removeEventListener('stock-counts', changed); });
	$effect(() => {
		void page.url.pathname; void changes;
		fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ adminStockTabCounts { intake processing } }' }) })
			.then((response) => response.json()).then((body) => { if (body?.data?.adminStockTabCounts) counts = body.data.adminStockTabCounts; }).catch(() => {});
	});
</script>

<nav class="stock-tabs" aria-label="Bagian stok">
	{#each tabs as tab (tab.href)}<a href={tab.href} aria-current={active === tab.href ? 'page' : undefined}>{tab.label}{#if tab.count && counts && counts[tab.count] > 0}<span class="count" aria-hidden="true">{counts[tab.count]}</span><span class="sr-only">({tab.count === 'intake' ? `${counts.intake} barang di toko` : `${counts.processing} dalam pengolahan`})</span>{/if}</a>{/each}
</nav>

<style>
	.stock-tabs { display: flex; flex-wrap: wrap; gap: 4px; width: fit-content; max-width: 100%; margin: 0 0 20px; padding: 4px; border: 1px solid #e9e1d2; border-radius: 10px; background: #f3ecdc; }
	.stock-tabs a { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 16px; border-radius: 7px; color: #3f4b5a; font-size: .9rem; font-weight: 650; text-decoration: none; }
	.stock-tabs a:hover { background: #fffaf0; color: #182332; }
	.stock-tabs a[aria-current='page'] { background: #182332; color: #fff; }
	.stock-tabs a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
	.count { min-width: 22px; padding: 1px 7px; border-radius: 99px; background: #c89116; color: #182332; font-size: .75rem; font-weight: 750; text-align: center; font-variant-numeric: tabular-nums; }
</style>
