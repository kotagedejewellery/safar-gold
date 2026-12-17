<script lang="ts">
	import { page } from '$app/state';
	// The three parts of Stok: items with a balance, items bought from customers, and their handovers for processing.
	const tabs = [{ href: '/admin/stok', label: 'Stok barang' }, { href: '/admin/stok/barang-masuk', label: 'Barang masuk' }, { href: '/admin/stok/serah-terima', label: 'Serah terima' }];
	const active = $derived(tabs.findLast((tab) => page.url.pathname === tab.href || page.url.pathname.startsWith(`${tab.href}/`))?.href);
</script>

<nav class="stock-tabs" aria-label="Bagian stok">
	{#each tabs as tab (tab.href)}<a href={tab.href} aria-current={active === tab.href ? 'page' : undefined}>{tab.label}</a>{/each}
</nav>

<style>
	.stock-tabs { display: flex; flex-wrap: wrap; gap: 4px; width: fit-content; max-width: 100%; margin: 0 0 20px; padding: 4px; border: 1px solid #e9e1d2; border-radius: 10px; background: #f3ecdc; }
	.stock-tabs a { display: inline-flex; align-items: center; min-height: 40px; padding: 0 16px; border-radius: 7px; color: #3f4b5a; font-size: .9rem; font-weight: 650; text-decoration: none; }
	.stock-tabs a:hover { background: #fffaf0; color: #182332; }
	.stock-tabs a[aria-current='page'] { background: #182332; color: #fff; }
	.stock-tabs a:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
</style>
