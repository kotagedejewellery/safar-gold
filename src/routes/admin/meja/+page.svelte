<script lang="ts">
	import '#lib/admin-workspace.css';
	import { getContext } from 'svelte';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	import type { ActionData, PageData } from './$types';
	let { data, form }: { data: PageData; form: ActionData } = $props();
	// One desk at a time shows its rename field.
	let renaming = $state<string | null>(null);
	// One device at a time shows its edit form.
	let editingDevice = $state<string | null>(null);
	const deviceKinds = { weight: 'Timbangan digital (berat)', water: 'Timbangan air', xrf: 'XRF' } as const;
</script>

<svelte:head><title>Meja & tablet — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main>
	<section class="admin-workspace">
		<h1>Meja & tablet</h1>
		<p>CS memilih meja di dashboard saat mulai bekerja. Pelayanan yang dimulai CS tampil otomatis di tablet pelanggan meja tersebut, tanpa kode. Tablet rusak dapat dilepas dari meja, lalu meja dipasangi akun tablet baru dari halaman Pengguna.</p>
		<div class="page-panel">
			<div class="panel-heading"><div><h2>Meja pelayanan</h2><p>Nama meja tampil di TV dan dibacakan saat panggilan, jadi jangan berisi nama atau data pelanggan.</p></div></div>
			{#if form?.deskError}<p class="error" role="alert">{form.deskError}</p>{/if}
			{#if form?.deskMessage}<p class="success" role="status">{form.deskMessage}</p>{/if}
			{#if data.desks.length === 0}<p class="empty">Belum ada meja.</p>{:else}
				<div class="table-wrap"><table><thead><tr><th>Meja</th><th>Tablet pelanggan</th><th class="actions-head">Tindakan</th></tr></thead><tbody>{#each data.desks as desk (desk.id)}<tr>
					<td>{#if renaming === desk.id}<form method="POST" class="inline" id="rename-{desk.id}"><input type="hidden" name="operation" value="rename-desk" /><input type="hidden" name="deskId" value={desk.id} /><input name="label" maxlength="40" required value={desk.label} aria-label={`Nama baru untuk ${desk.label}`} /></form>{:else}<strong>{desk.label}</strong>{/if}</td>
					<td>{#if desk.tablet}{desk.tablet} <span class="status" class:off={desk.tablet_disabled}>{desk.tablet_disabled ? 'Nonaktif' : 'Terpasang'}</span>{:else}<span class="muted">Belum ada</span>{/if}</td>
					<td><div class="row-actions">
						{#if renaming === desk.id}<button class="secondary" form="rename-{desk.id}">Simpan nama</button><button type="button" class="secondary quiet" onclick={() => renaming = null}>Batal</button>
						{:else}
							{#if desk.tablet}<form method="POST" class="inline" onsubmit={async (event) => { event.preventDefault(); const target = event.currentTarget; if (await confirmAction(`Lepas tablet ${desk.tablet} dari ${desk.label}? Tablet berhenti menampilkan pelayanan; akunnya tetap ada dan dapat dipasang di meja lain.`)) target.submit(); }}><input type="hidden" name="operation" value="unbind-tablet" /><input type="hidden" name="deskId" value={desk.id} /><button class="secondary">Lepas tablet</button></form>
							{:else if data.spareTablets.length}<form method="POST" class="inline"><input type="hidden" name="operation" value="bind-tablet" /><input type="hidden" name="deskId" value={desk.id} /><select name="userId" required aria-label={`Akun tablet untuk ${desk.label}`}><option value="">Pilih akun tablet</option>{#each data.spareTablets as tablet (tablet.id)}<option value={tablet.id}>{tablet.name}</option>{/each}</select><button class="secondary">Pasang tablet</button></form>{/if}
							<button type="button" class="secondary quiet" aria-label={`Ubah nama ${desk.label}`} onclick={() => renaming = desk.id}>Ubah nama</button>
						{/if}
					</div></td>
				</tr>{/each}</tbody></table></div>
			{/if}
			<form method="POST" class="desk-form"><input type="hidden" name="operation" value="create-desk" /><label>Nama meja baru<input name="label" maxlength="40" required placeholder="Contoh: Meja 2" value={form?.deskError ? (form?.label ?? '') : ''} /></label><button type="submit">Tambah meja</button></form>
		</div>
		<div class="page-panel">
			<div class="panel-heading"><div><h2>Alat uji</h2><p>Satu alat dipakai bergantian oleh semua meja. CS memesan alat sebelum memakainya; pemesanan tanpa aktivitas 2 menit dilepas otomatis. Isi alamat server kamera dan nama kamera bila alat memiliki kamera (lihat <code>deploy/kamera/README.md</code>); tanpa keduanya, alat dipakai tanpa kamera.</p></div></div>
			{#if form?.deviceError}<p class="error" role="alert">{form.deviceError}</p>{/if}
			{#if form?.deviceMessage}<p class="success" role="status">{form.deviceMessage}</p>{/if}
			{#if data.devices.length === 0}<p class="empty">Belum ada alat. Selama belum ada alat, CS mencatat pemeriksaan seperti biasa.</p>{:else}
				<div class="table-wrap"><table><thead><tr><th>Alat</th><th>Jenis</th><th>Kamera</th><th class="actions-head">Tindakan</th></tr></thead><tbody>{#each data.devices as device (device.id)}
					{#if editingDevice === device.id}
						<tr><td colspan="4">
							<form method="POST" class="device-form"><input type="hidden" name="operation" value="save-device" /><input type="hidden" name="deviceId" value={device.id} />
								<label>Nama alat<input name="label" maxlength="60" required value={device.label} /></label>
								<label>Jenis<select name="kind" required>{#each Object.entries(deviceKinds) as [value, text] (value)}<option {value} selected={device.kind === value}>{text}</option>{/each}</select></label>
								<label>Alamat server kamera (opsional)<input name="cameraUrl" type="url" maxlength="200" value={device.camera_url ?? ''} placeholder="https://kamera.safargold.com" /></label>
								<label>Nama kamera (opsional)<input name="cameraStream" maxlength="40" value={device.camera_stream ?? ''} placeholder="timbangan" /></label>
								<label class="check"><input type="checkbox" name="active" checked={device.active} /> Aktif (tampil untuk CS)</label>
								<div class="row-actions"><button>Simpan alat</button><button type="button" class="secondary quiet" onclick={() => editingDevice = null}>Batal</button></div>
							</form>
						</td></tr>
					{:else}
						<tr>
							<td><strong>{device.label}</strong>{#if !device.active} <span class="status off">Nonaktif</span>{/if}</td>
							<td>{deviceKinds[device.kind]}</td>
							<td>{#if device.camera_stream}{device.camera_stream} <span class="muted">· {device.camera_url}</span>{:else}<span class="muted">Tanpa kamera</span>{/if}</td>
							<td><div class="row-actions"><button type="button" class="secondary quiet" aria-label={`Ubah ${device.label}`} onclick={() => editingDevice = device.id}>Ubah</button></div></td>
						</tr>
					{/if}
				{/each}</tbody></table></div>
			{/if}
			<form method="POST" class="device-form new"><input type="hidden" name="operation" value="save-device" />
				<label>Nama alat baru<input name="label" maxlength="60" required placeholder="Contoh: Timbangan digital" value={form?.deviceError && !form?.deviceId ? (form?.label ?? '') : ''} /></label>
				<label>Jenis<select name="kind" required><option value="">Pilih jenis</option>{#each Object.entries(deviceKinds) as [value, text] (value)}<option {value} selected={Boolean(form?.deviceError && !form?.deviceId && form?.kind === value)}>{text}</option>{/each}</select></label>
				<label>Alamat server kamera (opsional)<input name="cameraUrl" type="url" maxlength="200" placeholder="https://kamera.safargold.com" value={form?.deviceError && !form?.deviceId ? (form?.cameraUrl ?? '') : ''} /></label>
				<label>Nama kamera (opsional)<input name="cameraStream" maxlength="40" placeholder="timbangan" value={form?.deviceError && !form?.deviceId ? (form?.cameraStream ?? '') : ''} /></label>
				<button type="submit">Tambah alat</button>
			</form>
		</div>
	</section>
</main>

<style>
	:global(body) { margin: 0; background: #f8f6f0; color: #1a1a1a; font-family: 'Safar Manrope', system-ui, sans-serif; }
	:global(*) { box-sizing: border-box; }
	.page-panel { margin-top: 24px; }
	p { color: #606060; line-height: 1.5; }
	label { display: grid; gap: 6px; font-weight: 600; }
	input, select { width: 100%; min-height: 44px; padding: 8px 12px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; font: inherit; }
	button { min-height: 44px; padding: 8px 16px; border: 0; border-radius: 8px; background: #c89116; color: #1a1a1a; font: inherit; font-weight: 650; cursor: pointer; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	.error, .success { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
	.success { color: #28542e; border-color: #a9c5ab; background: #f4fbf4; }
	th.actions-head { text-align: right; }
	td { vertical-align: middle; }
	.row-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 8px; }
	.admin-workspace .row-actions button.secondary { min-height: 40px; padding: 8px 14px; font-size: .875rem; }
	.admin-workspace .row-actions button.secondary.quiet { border-color: transparent; background: transparent; color: #3f4b5a; }
	.admin-workspace .row-actions button.secondary.quiet:hover { border-color: #e2dccd; background: #f6f2e8; }
	.inline { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
	.inline select { width: auto; min-width: 11rem; min-height: 40px; font-size: .875rem; }
	.inline input { max-width: 16rem; }
	.status { display: inline-block; margin-left: 6px; padding: 2px 9px; border-radius: 99px; background: #e2efe3; color: #28542e; font-size: .75rem; font-weight: 700; }
	.status.off { background: #ece9e2; color: #4c4a45; }
	.muted { color: #6b6b6b; }
	.desk-form { display: flex; flex-wrap: wrap; align-items: end; gap: 12px; margin-top: 20px; }
	.desk-form label { flex: 0 1 20rem; }
	.device-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); align-items: end; gap: 12px; }
	.device-form.new { margin-top: 20px; }
	.device-form .check { display: flex; align-items: center; gap: 8px; min-height: 44px; }
	.device-form .check input { width: auto; min-height: 0; }
	.device-form .row-actions { justify-content: flex-start; }
	code { font-size: .9em; }
</style>
