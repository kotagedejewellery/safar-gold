<script lang="ts">
	let { open, disabled }: { open: (ticketId: string) => void; disabled: boolean } = $props();
	type Session = { ticket_id: string; name: string | null; lane: 'lm' | 'perhiasan'; number: number; service_date: string; cancelled: boolean };
	let kind = $state<'phone' | 'nik' | 'name'>('phone'), value = $state('');
	let query = $state<{ kind: 'phone' | 'nik' | 'name'; value: string } | null>(null);
	let sessions = $state<Session[]>([]), cursors = $state<(string | null)[]>([null]), next = $state<string | null>(null);
	let busy = $state(false), message = $state(''), searched = $state(false);

	async function search(criteria: { kind: 'phone' | 'nik' | 'name'; value: string }, pages: (string | null)[]) {
		if (busy) return;
		busy = true; message = ''; sessions = []; searched = false;
		try {
			const response = await fetch('/api/customer-identity/search', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...criteria, after: pages[pages.length - 1] }) });
			if (!response.ok) throw new Error();
			const result = await response.json();
			sessions = result.sessions; next = result.nextCursor; cursors = pages; query = criteria; searched = true;
		} catch { query = null; next = null; message = 'Pencarian tidak dapat dilakukan. Periksa input, koneksi, dan sesi Anda.'; }
		finally { busy = false; }
	}
</script>

<div class="customer-search">
	<h3>Cari sesi berdasarkan identitas</h3>
	<p>Hanya sesi yang menjadi tanggung jawab Anda. Cari dengan minimal 3 karakter nama, nomor HP (0812…, +62812… atau 62812… dianggap sama), atau NIK 16 digit.</p>
	<form onsubmit={(event) => { event.preventDefault(); void search({ kind, value: value.trim() }, [null]); }}>
		<label>Cari berdasarkan<select bind:value={kind} disabled={busy}><option value="phone">Nomor HP</option><option value="nik">NIK</option><option value="name">Nama</option></select></label>
		<label>{kind === 'nik' ? 'NIK' : kind === 'name' ? 'Nama' : 'Nomor HP'}<input bind:value required minlength={kind === 'name' ? 3 : undefined} maxlength={kind === 'nik' ? 16 : kind === 'name' ? 200 : 32} pattern={kind === 'nik' ? '[0-9]{16}' : undefined} autocomplete="off" disabled={busy} /></label>
		<button disabled={busy}>Cari sesi</button>
	</form>
	{#if message}<p role="alert">{message}</p>{:else if busy}<p>Memuat hasil…</p>{:else if searched && sessions.length === 0}<p role="status">Tidak ada sesi yang cocok di daftar Anda.</p>{:else if searched}
		<ul>{#each sessions as session (session.ticket_id)}<li><span>{session.name ?? 'Nama belum dicatat'} · {session.lane === 'lm' ? 'LM' : 'Perhiasan'} {session.number} · {session.service_date}{#if session.cancelled}{' '}· <strong class="cancelled">Dibatalkan</strong>{/if}</span> <button type="button" class="secondary" {disabled} onclick={() => open(session.ticket_id)}>Buka sesi</button></li>{/each}</ul>
		{#if cursors.length > 1 || next}<div class="actions"><button type="button" class="secondary" disabled={busy || cursors.length === 1} onclick={() => query && search(query, cursors.slice(0, -1))}>Sebelumnya</button><span>Halaman {cursors.length}</span><button type="button" class="secondary" disabled={busy || !next} onclick={() => query && next && search(query, [...cursors, next])}>Berikutnya</button></div>{/if}
	{/if}
</div>

<style>
	.cancelled { color: #8e1e1e; font-weight: 700; }
	.customer-search { margin: 20px 0; }
	h3 { font-family: 'Safar Playfair', Georgia, serif; font-size: 1.1rem; }
	p, li { color: #606060; line-height: 1.5; }
	form, label { display: grid; gap: 12px; }
	label { gap: 6px; font-weight: 600; }
	input, select { width: 100%; min-height: 48px; padding: 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; font: inherit; }
	button { min-height: 48px; padding: 10px 18px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	button:focus-visible, input:focus-visible, select:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	li { margin-bottom: 8px; overflow-wrap: anywhere; }
	.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
</style>
