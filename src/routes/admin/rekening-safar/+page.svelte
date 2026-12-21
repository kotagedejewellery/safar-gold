<script lang="ts">
	import '#lib/admin-workspace.css';
	import { onMount } from 'svelte';
	// The account a customer who buys transfers to. It shows on the CS desk, on the desk tablet and on the agreement
	// and invoice; each agreement keeps the account in force when it was sent, so a change applies to new ones only.
	type Account = { id: string; bank: string; account_number: string; account_name: string; saved_at: string; saved_by_name: string };
	let current = $state<Account | null>(null), loaded = $state(false), loadError = $state('');
	let bank = $state(''), number = $state(''), name = $state('');
	let busy = $state(false), message = $state(''), error = $state('');
	let saveId = crypto.randomUUID();
	const digits = $derived(number.replace(/[\s.-]/g, ''));
	const numberProblem = $derived(number && !/^[0-9]{5,20}$/.test(digits) ? 'Isi 5–20 angka; spasi dan tanda hubung boleh.' : '');
	const changed = $derived(!current || current.bank !== bank.trim() || current.account_number !== digits || current.account_name !== name.trim());
	const ready = $derived(Boolean(bank.trim() && name.trim() && digits && !numberProblem && changed));
	const when = (value: string) => new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }) + ' WIB';
	const fields = 'id bank account_number account_name saved_at saved_by_name';
	async function graphql(query: string, variables: Record<string, unknown> = {}) {
		const response = await fetch('/api/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
		const body = await response.json();
		if (!response.ok || body.errors) throw new Error(body.errors?.[0]?.message ?? 'Unavailable');
		return body.data;
	}
	function use(account: Account | null) { current = account; bank = account?.bank ?? ''; number = account?.account_number ?? ''; name = account?.account_name ?? ''; }
	onMount(async () => {
		try { use((await graphql(`{ safarAccount { ${fields} } }`)).safarAccount); }
		catch { loadError = 'Rekening tidak dapat dimuat. Muat ulang halaman.'; }
		finally { loaded = true; }
	});
	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (!ready || busy) return;
		busy = true; message = ''; error = '';
		try {
			const result = (await graphql(`mutation($id: ID!, $expectedId: ID, $bank: String!, $accountNumber: String!, $accountName: String!) { saveSafarAccount(id: $id, expectedId: $expectedId, bank: $bank, accountNumber: $accountNumber, accountName: $accountName) { status account { ${fields} } } }`,
				{ id: saveId, expectedId: current?.id ?? null, bank, accountNumber: number, accountName: name })).saveSafarAccount as { status: string; account: Account | null };
			saveId = crypto.randomUUID();
			if (result.status === 'saved') { use(result.account); message = 'Rekening disimpan. Persetujuan transfer berikutnya memakai rekening ini.'; }
			else { use(result.account); error = 'Rekening baru saja diubah admin lain. Periksa rekening yang berlaku, lalu simpan lagi bila perlu.'; }
		} catch { error = 'Rekening belum dapat disimpan. Periksa isian, lalu coba lagi.'; }
		finally { busy = false; }
	}
</script>

<svelte:head><title>Rekening Safar — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={loaded && changed && Boolean(bank || number || name)}>
	<section class="admin-workspace">
		<h1>Rekening Safar</h1>
		<p>Rekening tujuan transfer saat pelanggan membeli. Rekening ini tampil untuk CS, di tablet pelanggan, dan tercetak pada persetujuan dan invoice. Persetujuan yang sudah dikirim tetap memakai rekening saat dikirim.</p>
		{#if loadError}<p class="error" role="alert">{loadError}</p>
		{:else if loaded}
			<div class="layout">
			<div class="card current">
				<h2>Rekening yang berlaku</h2>
				{#if current}<dl><div><dt>Bank</dt><dd>{current.bank}</dd></div><div><dt>Nomor rekening</dt><dd class="num">{current.account_number}</dd></div><div><dt>Atas nama</dt><dd>{current.account_name}</dd></div></dl>
					<p class="meta">Disimpan {when(current.saved_at)} oleh {current.saved_by_name}</p>
				{:else}<p class="warn">Belum ada rekening. Selama kosong, CS hanya dapat memilih Tunai untuk pembelian.</p>{/if}
			</div>
			<form class="card" onsubmit={save}>
				<h2>{current ? 'Ganti rekening' : 'Isi rekening'}</h2>
				<div class="fields">
				<label>Bank<input bind:value={bank} maxlength="60" autocomplete="off" placeholder="Contoh: BCA" required disabled={busy} /></label>
				<div class="field"><label>Nomor rekening<input bind:value={number} inputmode="numeric" maxlength="30" autocomplete="off" required disabled={busy} aria-invalid={numberProblem ? 'true' : undefined} aria-describedby="number-help" /></label>
				<p id="number-help" class="help" class:invalid={Boolean(numberProblem)}>{numberProblem || 'Angka saja; disimpan tanpa spasi.'}</p></div>
				<label>Atas nama<input bind:value={name} maxlength="100" autocomplete="off" required disabled={busy} /></label>
				</div>
				<div class="actions"><button disabled={!ready || busy}>{busy ? 'Menyimpan…' : 'Simpan rekening'}</button>{#if message}<span role="status" class="ok">{message}</span>{/if}</div>
				{#if error}<p class="error" role="alert">{error}</p>{/if}
			</form>
			</div>
		{:else}<p>Memuat rekening…</p>{/if}
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	/* The form and the account in use share the workspace: the form on the left, the account on the right when there is
	   room, stacked (account first) otherwise. The three fields sit in one row once the form is wide enough. */
	.layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; margin-top: 24px; }
	@container admin-content (min-width: 900px) { .layout { grid-template-columns: minmax(0, 1.6fr) minmax(280px, 1fr); align-items: start; } .layout > form { grid-column: 1; grid-row: 1; } .layout > .current { grid-column: 2; grid-row: 1; } }
	.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); align-items: start; gap: 12px 16px; }
	.field { display: grid; gap: 12px; }
	.card { display: grid; align-content: start; gap: 12px; padding: 20px; border: 1px solid #e9e1d2; border-radius: 12px; background: #fffcf6; }
	h2 { margin: 0; color: #182332; font-size: 1.15rem; }
	p { margin: 0; color: #526070; line-height: 1.5; }
	dl { display: grid; gap: 8px; margin: 0; } dl div { display: grid; grid-template-columns: 10rem minmax(0, 1fr); gap: 12px; }
	dt { color: #526070; } dd { margin: 0; color: #182332; font-weight: 700; overflow-wrap: anywhere; } .num { font-variant-numeric: tabular-nums; letter-spacing: .03em; }
	.meta { font-size: .85rem; } .warn { padding: 10px 12px; border-radius: 8px; background: #f6ecd0; color: #6b4e0c; }
	label { display: grid; gap: 6px; font-weight: 600; color: #1a1a1a; }
	input { min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; font: inherit; }
	input[aria-invalid='true'] { border: 2px solid #b42318; background: #fff8f7; }
	.help { margin-top: -6px; font-size: .85rem; } .help.invalid { color: #8e1e1e; font-weight: 600; }
	.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button:focus-visible, input:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	.ok { color: #22543a; font-weight: 600; } .error { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
	@container admin-content (max-width: 520px) { dl div { grid-template-columns: minmax(0, 1fr); gap: 2px; } }
</style>
