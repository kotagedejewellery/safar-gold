<script lang="ts">
	import '#lib/admin-workspace.css';
	import { getContext, tick } from 'svelte';
	const confirmAction = getContext<(message: string) => Promise<boolean>>('safar-admin-confirm');
	import type { ActionData, PageData } from './$types';
	import { cameraAddress } from '../../../lib/camera-pilot';
	let { data, form }: { data: PageData; form: ActionData } = $props();
	// One desk at a time shows its rename field.
	let renaming = $state<string | null>(null);
	// One device at a time shows its edit form.
	let editingDevice = $state<string | null>(null);
	// The water scale also gives the weight (P13): a digital scale is no longer added; an existing one shows as retired.
	const deviceKinds = { weight: 'Timbangan digital (tidak dipakai lagi)', water: 'Timbangan air (berat dan uji air)', xrf: 'XRF' } as const;

	// Unsaved input per form; any of them makes leaving the page ask first (data-unsaved).
	let deskDirty = $state(false), renameDirty = $state(false), deviceNewDirty = $state(false), deviceEditDirty = $state(false);
	$effect(() => { deskDirty = Boolean(form?.deskError && form?.label); deviceNewDirty = Boolean(form?.deviceError && !form?.deviceId && form?.label); });
	const discard = 'Perubahan belum disimpan. Tutup dan buang perubahan?';
	// A form counts as changed only while its values differ from where it started (empty for the add forms).
	const valuesOf = (form: HTMLFormElement) => { const read = new FormData(form); return (name: string) => String(read.get(name) ?? '').trim(); };
	const differs = (form: HTMLFormElement, start: Record<string, string>) => { const value = valuesOf(form); return Object.entries(start).some(([name, initial]) => value(name) !== initial); };
	const emptyDevice = { label: '', kind: '', cameraUrl: '', cameraStream: '', screenArea: '' };
	const deviceStart = (device: PageData['devices'][number]) => ({ label: device.label, kind: device.kind, cameraUrl: device.camera_url ?? '', cameraStream: device.camera_stream ?? '', screenArea: device.screen_area ?? '', active: device.active ? 'on' : '' });
	async function startRename(id: string) {
		if (renaming && renaming !== id && renameDirty && !(await confirmAction(discard))) return;
		renaming = id; renameDirty = false; clearErrors('rename');
		await tick();
		const input = document.getElementById(`rename-input-${id}`) as HTMLInputElement | null;
		input?.focus(); input?.select();
	}
	async function cancelRename() {
		const id = renaming;
		renaming = null; renameDirty = false; clearErrors('rename');
		await tick();
		if (id) document.getElementById(`rename-button-${id}`)?.focus();
	}
	async function startDeviceEdit(id: string) {
		if (editingDevice && editingDevice !== id && deviceEditDirty && !(await confirmAction(discard))) return;
		editingDevice = id; deviceEditDirty = false; clearErrors('device-edit');
		await tick();
		(document.querySelector(`#device-edit-${id} input[name=label]`) as HTMLInputElement | null)?.focus();
	}
	async function cancelDeviceEdit() {
		const id = editingDevice;
		editingDevice = null; deviceEditDirty = false; clearErrors('device-edit');
		await tick();
		if (id) document.getElementById(`device-button-${id}`)?.focus();
	}

	// Field checks in Indonesian instead of the browser's own bubbles, as on Pengguna. Errors appear after the first
	// save attempt of a form and then follow the values. Keys: desk, rename, device-new, device-edit.
	const missing: Record<string, string> = { 'desk:label': 'Isi nama meja.', 'rename:label': 'Isi nama meja.', label: 'Isi nama alat.', kind: 'Pilih jenis alat.' };
	let errors = $state<Record<string, string>>({});
	let attempted = $state<Record<string, boolean>>({});
	const err = (key: string, name: string) => errors[`${key}:${name}`] ?? '';
	function messageFor(field: HTMLInputElement | HTMLSelectElement, form: HTMLFormElement, key: string) {
		if (field.validity.valueMissing) return missing[`${key}:${field.name}`] ?? missing[field.name] ?? 'Wajib diisi.';
		const value = field.value.trim();
		const other = (name: string) => ((form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? '').trim();
		// The same rule as the server: HTTPS, or plain HTTP on localhost for testing on the developer's computer.
		if (field.name === 'cameraUrl' && value && !cameraAddress(value, 'kamera')) return 'Alamat server harus diawali https://, misalnya https://kamera.contoh.id (http://localhost hanya untuk uji di komputer pengembang).';
		if (field.name === 'cameraUrl' && !value && other('cameraStream')) return 'Isi juga alamat server, atau kosongkan nama kamera.';
		if (field.name === 'cameraStream' && value && !/^[A-Za-z0-9_-]+$/.test(value)) return 'Nama kamera hanya huruf, angka, - atau _.';
		if (field.name === 'cameraStream' && !value && other('cameraUrl')) return 'Isi juga nama kamera, atau kosongkan alamat server.';
		if (field.name === 'screenArea' && value && !other('cameraStream')) return 'Area layar hanya untuk alat berkamera.';
		if (field.name === 'screenArea' && value) {
			const area = /^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/.exec(value)?.slice(1).map(Number);
			if (!area || area[2] < 5 || area[3] < 5 || area[0] + area[2] > 100 || area[1] + area[3] > 100) return 'Isi empat angka persen: x, y, lebar, tinggi, misalnya 30, 40, 35, 20. Lebar dan tinggi minimal 5; x + lebar dan y + tinggi paling besar 100.';
		}
		return '';
	}
	function check(form: HTMLFormElement, key: string) {
		const next = { ...errors };
		let first: HTMLInputElement | HTMLSelectElement | null = null;
		for (const field of form.elements) {
			if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement) || !field.name || field.type === 'hidden' || field.type === 'checkbox') continue;
			const message = messageFor(field, form, key);
			next[`${key}:${field.name}`] = message;
			if (message && !first) first = field;
		}
		errors = next;
		return first;
	}
	function validate(event: SubmitEvent, key: string) {
		attempted[key] = true;
		const first = check(event.currentTarget as HTMLFormElement, key);
		if (!first) return true;
		event.preventDefault();
		first.focus();
		return false;
	}
	function recheck(event: Event, key: string) { if (attempted[key]) check(event.currentTarget as HTMLFormElement, key); }
	function clearErrors(...keys: string[]) {
		errors = Object.fromEntries(Object.entries(errors).filter(([name]) => !keys.some((key) => name.startsWith(`${key}:`))));
		for (const key of keys) attempted[key] = false;
	}
	const invalid = (key: string, name: string) => Boolean(err(key, name)) || undefined;
	const described = (key: string, name: string, hint?: string) => [err(key, name) ? `${key}-${name}-error` : '', hint ?? ''].filter(Boolean).join(' ') || undefined;
</script>

{#snippet fieldError(key: string, name: string)}{#if err(key, name)}<p class="field-error" id="{key}-{name}-error">{err(key, name)}</p>{/if}{/snippet}

{#snippet deviceFields(key: string, values: { label: string; kind: string; cameraUrl: string; cameraStream: string; screenArea: string }, labelText: string)}
	<div class="field"><label>{labelText}<input name="label" maxlength="60" required placeholder={key === 'device-new' ? 'Contoh: Timbangan air 1' : undefined} value={values.label} aria-invalid={invalid(key, 'label')} aria-describedby={described(key, 'label')} /></label>{@render fieldError(key, 'label')}</div>
	<div class="field"><label>Jenis<select name="kind" required aria-invalid={invalid(key, 'kind')} aria-describedby={described(key, 'kind')}>{#if key === 'device-new'}<option value="">Pilih jenis</option>{/if}{#each Object.entries(deviceKinds) as [value, text] (value)}{#if value !== 'weight' || values.kind === 'weight'}<option {value} selected={values.kind === value}>{text}</option>{/if}{/each}</select></label>{@render fieldError(key, 'kind')}</div>
	<fieldset class="camera">
		<legend>Kamera (opsional)</legend>
		<p class="hint" id="{key}-camera-hint">Isi keduanya bila alat memiliki kamera, atau kosongkan keduanya. Datanya dari petugas yang memasang kamera.</p>
		<div class="field"><label>Alamat server<input name="cameraUrl" type="url" maxlength="200" placeholder="https://kamera.safargold.com" value={values.cameraUrl} aria-invalid={invalid(key, 'cameraUrl')} aria-describedby={described(key, 'cameraUrl', `${key}-camera-hint`)} /></label>{@render fieldError(key, 'cameraUrl')}</div>
		<div class="field"><label>Nama kamera<input name="cameraStream" maxlength="40" placeholder="timbangan" value={values.cameraStream} aria-invalid={invalid(key, 'cameraStream')} aria-describedby={described(key, 'cameraStream', `${key}-camera-hint`)} /></label>{@render fieldError(key, 'cameraStream')}</div>
		<div class="field"><label>Area layar angka<input name="screenArea" maxlength="20" inputmode="numeric" placeholder="30, 40, 35, 20" value={values.screenArea} aria-invalid={invalid(key, 'screenArea')} aria-describedby={described(key, 'screenArea', `${key}-area-hint`)} /></label>{@render fieldError(key, 'screenArea')}<p class="hint" id="{key}-area-hint">x, y, lebar, tinggi dalam persen gambar kamera. Tablet memperbesar bagian ini; kosongkan untuk gambar penuh.</p></div>
	</fieldset>
{/snippet}

<svelte:head><title>Meja & tablet — Safar Gold</title><meta name="robots" content="noindex" /></svelte:head>
<main data-unsaved={deskDirty || renameDirty || deviceNewDirty || deviceEditDirty}>
	<section class="admin-workspace">
		<h1>Meja & tablet</h1>
		<p>CS memilih meja di dashboard saat mulai bekerja. Pelayanan yang dimulai CS tampil otomatis di tablet pelanggan meja tersebut, tanpa kode. Tablet rusak dapat dilepas dari meja, lalu meja dipasangi akun tablet baru dari halaman Pengguna.</p>
		<div class="page-panel">
			<div class="panel-heading"><div><h2>Meja pelayanan</h2><p>Nama meja tampil di TV dan dibacakan saat panggilan, jadi jangan berisi nama atau data pelanggan.</p></div></div>
			{#if form?.deskError}<p class="error" role="alert">{form.deskError}</p>{/if}
			{#if form?.deskMessage}<p class="success" role="status">{form.deskMessage}</p>{/if}
			{#if data.desks.length === 0}<p class="empty">Belum ada meja.</p>{:else}
				<div class="table-wrap"><table class="desk-table"><thead><tr><th>Meja</th><th>Tablet pelanggan</th><th>Pemakaian</th><th class="actions-head">Tindakan</th></tr></thead><tbody>{#each data.desks as desk (desk.id)}<tr>
					<td>{#if renaming === desk.id}<form method="POST" class="rename" id="rename-{desk.id}" novalidate oninput={(event) => { renameDirty = differs(event.currentTarget, { label: desk.label }); recheck(event, 'rename'); }} onsubmit={(event) => { if (validate(event, 'rename')) renameDirty = false; }}><input type="hidden" name="operation" value="rename-desk" /><input type="hidden" name="deskId" value={desk.id} /><input id="rename-input-{desk.id}" name="label" maxlength="40" required value={desk.label} aria-label={`Nama baru untuk ${desk.label}`} aria-invalid={invalid('rename', 'label')} aria-describedby={described('rename', 'label', `rename-hint-${desk.id}`)} onkeydown={(event) => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancelRename(); } }} />{@render fieldError('rename', 'label')}<p class="hint" id="rename-hint-{desk.id}">Maksimal 40 karakter. Nama ini tampil di TV dan dibacakan saat panggilan.</p></form>{:else}<strong>{desk.label}</strong>{/if}</td>
					<td>{#if desk.tablet}{desk.tablet} <span class="status" class:off={desk.tablet_disabled}>{desk.tablet_disabled ? 'Nonaktif' : 'Terpasang'}</span>{#if desk.tablet_disabled}<a class="next" href="/admin/users?q={encodeURIComponent(desk.tablet)}">Aktifkan di Pengguna</a>{/if}{:else}<span class="muted">Belum ada</span>{#if !data.spareTablets.length}<a class="next" href="/admin/users?peran=customer_tablet">Buat akun tablet di Pengguna</a>{/if}{/if}</td>
					<td><div class="usage">{#if desk.serving}<span class="status busy">Melayani hari ini</span>{/if}{#if desk.holder}<span>Dipilih {desk.holder}</span>{:else}<span class="muted">Belum dipilih CS</span>{/if}{#if desk.serving}<small class="muted" id="rename-blocked-{desk.id}">Nama dapat diubah setelah pelayanan hari ini di meja ini selesai.</small>{/if}</div></td>
					<td><div class="row-actions">
						{#if renaming === desk.id}<button form="rename-{desk.id}">Simpan nama</button><button type="button" class="secondary quiet" onclick={cancelRename}>Batal</button>
						{:else}
							{#if desk.tablet}<form method="POST" class="inline" onsubmit={async (event) => { event.preventDefault(); const target = event.currentTarget; if (await confirmAction(`Lepas tablet ${desk.tablet} dari ${desk.label}? Tablet berhenti menampilkan pelayanan; akunnya tetap ada dan dapat dipasang di meja lain.`)) target.submit(); }}><input type="hidden" name="operation" value="unbind-tablet" /><input type="hidden" name="deskId" value={desk.id} /><button class="secondary">Lepas tablet</button></form>
							{:else if data.spareTablets.length}<form method="POST" class="inline"><input type="hidden" name="operation" value="bind-tablet" /><input type="hidden" name="deskId" value={desk.id} /><select name="userId" required aria-label={`Akun tablet untuk ${desk.label}`}><option value="">Pilih akun tablet</option>{#each data.spareTablets as tablet (tablet.id)}<option value={tablet.id}>{tablet.name}</option>{/each}</select><button class="secondary">Pasang tablet</button></form>{/if}
							<button type="button" class="secondary quiet" id="rename-button-{desk.id}" aria-label={`Ubah nama ${desk.label}`} disabled={desk.serving} aria-describedby={desk.serving ? `rename-blocked-${desk.id}` : undefined} onclick={() => startRename(desk.id)}>Ubah nama</button>
						{/if}
					</div></td>
				</tr>{/each}</tbody></table></div>
			{/if}
			<form method="POST" class="desk-form" novalidate oninput={(event) => { deskDirty = differs(event.currentTarget, { label: '' }); recheck(event, 'desk'); }} onsubmit={(event) => { if (validate(event, 'desk')) deskDirty = false; }}><input type="hidden" name="operation" value="create-desk" /><div class="field"><label>Nama meja baru<input name="label" maxlength="40" required placeholder="Contoh: Meja 2" value={form?.deskError ? (form?.label ?? '') : ''} aria-invalid={invalid('desk', 'label')} aria-describedby={described('desk', 'label')} /></label>{@render fieldError('desk', 'label')}</div><button type="submit">Tambah meja</button></form>
		</div>
		<div class="page-panel">
			<div class="panel-heading"><div><h2>Alat uji</h2><p>Satu alat dipakai bergantian oleh semua meja. CS memesan alat sebelum memakainya; pemesanan tanpa aktivitas 2 menit dilepas otomatis. Alat dengan kamera menampilkan gambar langsungnya kepada CS dan di tablet pelanggan; tanpa kamera, alat tetap dapat dipakai.</p></div></div>
			{#if form?.deviceError}<p class="error" role="alert">{form.deviceError}</p>{/if}
			{#if form?.deviceMessage}<p class="success" role="status">{form.deviceMessage}</p>{/if}
			<div class="device-layout">
			<div class="device-list">
			{#if data.devices.length === 0}<p class="empty">Belum ada alat. Selama belum ada alat, CS mencatat pemeriksaan seperti biasa.</p>{:else}
				<div class="table-wrap"><table class="device-table"><thead><tr><th>Alat</th><th>Jenis</th><th>Kamera</th><th class="actions-head">Tindakan</th></tr></thead><tbody>{#each data.devices as device (device.id)}
					{#if editingDevice === device.id}
						<tr class="edit-row"><td colspan="4">
							<form method="POST" class="device-form" id="device-edit-{device.id}" novalidate oninput={(event) => { deviceEditDirty = differs(event.currentTarget, deviceStart(device)); recheck(event, 'device-edit'); }} onchange={(event) => { deviceEditDirty = differs(event.currentTarget, deviceStart(device)); recheck(event, 'device-edit'); }} onsubmit={(event) => { if (validate(event, 'device-edit')) deviceEditDirty = false; }}><input type="hidden" name="operation" value="save-device" /><input type="hidden" name="deviceId" value={device.id} />
								{@render deviceFields('device-edit', { label: device.label, kind: device.kind, cameraUrl: device.camera_url ?? '', cameraStream: device.camera_stream ?? '', screenArea: device.screen_area ?? '' }, 'Nama alat')}
								<label class="check"><input type="checkbox" name="active" checked={device.active} /> Aktif (tampil untuk CS)</label>
								<div class="row-actions"><button>Simpan alat</button><button type="button" class="secondary quiet" onclick={cancelDeviceEdit}>Batal</button></div>
							</form>
						</td></tr>
					{:else}
						<tr>
							<td><strong>{device.label}</strong>{#if !device.active} <span class="status off">Nonaktif</span>{/if}</td>
							<td>{deviceKinds[device.kind]}</td>
							<td>{#if device.camera_stream}<span class="camera-name">{device.camera_stream}</span><small class="muted camera-url">{device.camera_url}</small>{#if device.screen_area}<small class="muted camera-url">Area layar {device.screen_area}</small>{/if}{:else}<span class="muted">Tanpa kamera</span>{/if}</td>
							<td><div class="row-actions"><button type="button" class="secondary quiet" id="device-button-{device.id}" aria-label={`Ubah ${device.label}`} onclick={() => startDeviceEdit(device.id)}>Ubah</button></div></td>
						</tr>
					{/if}
				{/each}</tbody></table></div>
			{/if}
			</div>
			<div class="device-add">
			<h3 id="device-add-title">Tambah alat</h3>
			<form method="POST" class="device-form new" aria-labelledby="device-add-title" novalidate oninput={(event) => { deviceNewDirty = differs(event.currentTarget, emptyDevice); recheck(event, 'device-new'); }} onchange={(event) => { deviceNewDirty = differs(event.currentTarget, emptyDevice); recheck(event, 'device-new'); }} onsubmit={(event) => { if (validate(event, 'device-new')) deviceNewDirty = false; }}><input type="hidden" name="operation" value="save-device" />
				{@render deviceFields('device-new', form?.deviceError && !form?.deviceId ? { label: form?.label ?? '', kind: form?.kind ?? '', cameraUrl: form?.cameraUrl ?? '', cameraStream: form?.cameraStream ?? '', screenArea: form?.screenArea ?? '' } : emptyDevice, 'Nama alat baru')}
				<button type="submit">Tambah alat</button>
			</form>
			</div>
			</div>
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
	button:disabled { opacity: .55; cursor: not-allowed; }
	.secondary { background: #fff; border: 1px solid #c9c5bb; }
	.error, .success { padding: 12px; border: 1px solid #dca8a8; border-radius: 8px; color: #8e1e1e; background: #fff7f7; }
	.success { color: #28542e; border-color: #a9c5ab; background: #f4fbf4; }
	th.actions-head { text-align: right; }
	td { vertical-align: middle; }
	.row-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 8px; }
	.admin-workspace .row-actions button { min-height: 40px; padding: 8px 14px; font-size: .875rem; }
	.admin-workspace .row-actions button.secondary.quiet { border-color: transparent; background: transparent; color: #3f4b5a; }
	.admin-workspace .row-actions button.secondary.quiet:hover:not(:disabled) { border-color: #e2dccd; background: #f6f2e8; }
	.inline { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
	.inline select { width: auto; min-width: 11rem; min-height: 40px; font-size: .875rem; }
	.rename { display: grid; gap: 6px; max-width: 18rem; }
	.status { display: inline-block; margin-left: 6px; padding: 2px 9px; border-radius: 99px; background: #e2efe3; color: #28542e; font-size: .75rem; font-weight: 700; }
	.status.off { background: #ece9e2; color: #4c4a45; }
	.status.busy { margin-left: 0; background: #fdf1cf; color: #6b4e0a; }
	.usage { display: grid; justify-items: start; gap: 4px; font-size: .9375rem; }
	.next { display: block; margin-top: 4px; color: #71520b; font-size: .875rem; font-weight: 650; text-underline-offset: 3px; }
	.muted { color: #6b6b6b; }
	small.muted { font-size: .8125rem; }
	.hint { margin: 0; color: #526070; font-size: .8125rem; line-height: 1.4; }
	.field { display: grid; gap: 6px; align-content: start; }
	.field-error.field-error { margin: 0; color: #8e1e1e; font-size: .875rem; font-weight: 600; }
	/* Repeated classes outrank the admin workspace's field border (two classes and two :not()). */
	.field.field.field :is(input, select)[aria-invalid='true'], .rename.rename.rename input[aria-invalid='true'] { border-color: #b42318; }
	.desk-form { display: flex; flex-wrap: wrap; align-items: start; gap: 12px; margin-top: 20px; }
	.desk-form .field { flex: 0 1 20rem; }
	/* The button lines up with the field, under its label. */
	.desk-form button { margin-top: 27px; }
	.device-form { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; gap: 12px 16px; }
	/* Alat uji: the device list on the left and "Tambah alat" on the right when the workspace is wide, stacked otherwise.
	   Each column is its own admin-content container, so the table and the form fields lay out for the column's width. */
	.device-layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; }
	.device-list, .device-add { container: admin-content / inline-size; min-width: 0; }
	.device-add h3 { margin: 0 0 12px; color: #182332; font-size: 1.05rem; }
	@container admin-content (min-width: 1100px) {
		.device-layout { grid-template-columns: minmax(0, 1.3fr) minmax(340px, .7fr); align-items: start; gap: 32px; }
		.device-add { padding-left: 32px; border-left: 1px solid #e9e1d2; }
	}
	.device-form > button { justify-self: start; grid-column: 1 / -1; }
	.camera { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px 16px; min-width: 0; margin: 0; padding: 12px 16px 16px; border: 1px solid #e9e1d2; border-radius: 10px; }
	.camera legend { padding: 0 6px; font-weight: 700; }
	.camera .hint { grid-column: 1 / -1; }
	.device-form .check { display: flex; align-items: center; gap: 8px; min-height: 44px; grid-column: 1 / -1; }
	.device-form .check input { width: auto; min-height: 0; }
	.device-form .row-actions { justify-content: flex-start; grid-column: 1 / -1; }
	.camera-url { display: block; overflow-wrap: anywhere; }
	/* Two columns when there is room: name beside kind, server beside camera name. */
	@container admin-content (min-width: 560px) { .device-form, .camera { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
	/* Narrow workspaces: each desk or device reads as a card, actions below. */
	@container admin-content (max-width: 640px) {
		.desk-table thead, .device-table thead { display: none; }
		.desk-table tr, .device-table tr:not(.edit-row) { display: grid; gap: 8px; padding: 14px 16px; border-bottom: 1px solid #eeeae2; }
		.desk-table.desk-table td, .device-table.device-table tr:not(.edit-row) td { padding: 0; border: 0; }
		.device-table .edit-row, .device-table .edit-row td { display: block; }
		.row-actions { justify-content: flex-start; }
		.status { margin-left: 0; }
		.desk-form .field { flex-basis: 100%; }
		.desk-form button { margin-top: 0; }
	}
</style>
