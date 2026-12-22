// Browser check for Konten TV (/admin/video) with the synthetic admin account. The library, saved layouts and the screen
// status are answered by the browser; files are only chosen (never uploaded), and saving, publishing, pausing and
// deleting are either cancelled at their confirmation or stopped in the browser, so nothing is stored or published.
// Covers the screen status, the layout list and editor (templates, preview zones, the library target zone, adding by
// button and by dragging, moving between zones, the two-video-zone limit, the template confirmation, unsaved state and
// undo), confirmations and message placement, deleting media in use,  file checks, and layouts at four widths.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { waitForLoginHydration } from './ui-login-hydration.mjs';

const origin = new URL(process.env.SAFAR_UI_TEST_URL ?? 'http://127.0.0.1:4178');
if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(origin.hostname)) throw new Error('Loopback test server required');
if (!process.env.SAFAR_UI_ADMIN_EMAIL?.endsWith('@example.test')) throw new Error('Synthetic admin account required');
const session = `safar-video-page-${randomUUID()}`;
function run(...args) {
	const result = spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, ...args], { encoding: 'utf8', windowsHide: true });
	if (result.error) throw result.error;
	if (result.status !== 0) throw new Error(`Browser command failed: ${args.join(' ').slice(0, 120)}: ${result.stdout}${result.stderr}`);
	return result.stdout ?? '';
}
const value = (script) => { let parsed = JSON.parse(run('eval', `JSON.stringify(${script})`).trim()); if (typeof parsed === 'string') { try { parsed = JSON.parse(parsed); } catch { /* plain text */ } } return parsed; };
function assert(condition, message) { if (!condition) throw new Error(message); }
const clickText = (scope, text) => run('eval', `[...document.querySelectorAll(${JSON.stringify(scope)})].find((b) => b.textContent.trim() === ${JSON.stringify(text)}).click()`);
const clickLabel = (label) => run('eval', `document.querySelector('[aria-label=${JSON.stringify(label)}]').click()`);
const zoneRows = () => value(`[...document.querySelectorAll('.zones .zone')].map((zone) => [...zone.querySelectorAll('.playlist li:not(.drop-end) .item-text strong')].map((s) => s.textContent))`);
const dialog = () => { run('wait', 'dialog[open]'); return value(`document.querySelector('dialog[open]').textContent`); };

const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222', C = '33333333-3333-4333-8333-333333333333', D = '44444444-4444-4444-8444-444444444444', E = '55555555-5555-4555-8555-555555555555';
const L1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', L2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const item = (id, kind, filename, duration = kind === 'image' ? 10 : null) => ({ id, source: 'file', kind, filename, url: null, duration, enabled: true });
const Y = '66666666-6666-4666-8666-666666666666', V = '77777777-7777-4777-8777-777777777777';
const mock = {
	media: [
		{ id: A, kind: 'image', content_type: 'image/png', filename: 'promo-desember.png', size_bytes: 1258291, uploaded_at: '2026-12-13 09:15:00+07', on_air: true, layouts: ['Harian', 'Promo akhir tahun'], source: 'file', url: null },
		{ id: B, kind: 'video', content_type: 'video/mp4', filename: 'harga-emas-minggu-ini.mp4', size_bytes: 9437184, uploaded_at: '2026-12-10 14:02:00+07', on_air: true, layouts: ['Promo akhir tahun'], source: 'file', url: null },
		{ id: C, kind: 'video', content_type: 'video/mp4', filename: 'profil-toko.mp4', size_bytes: 47185920, uploaded_at: '2026-11-28 08:40:00+07', on_air: false, layouts: [], source: 'file', url: null },
		{ id: D, kind: 'image', content_type: 'image/jpeg', filename: 'cincin-baru.jpg', size_bytes: 524288, uploaded_at: '2026-11-20 10:00:00+07', on_air: false, layouts: [], source: 'file', url: null },
		{ id: E, kind: 'video', content_type: 'video/mp4', filename: 'gelang.mp4', size_bytes: 2097152, uploaded_at: '2026-11-18 10:00:00+07', on_air: false, layouts: [], source: 'file', url: null },
		{ id: Y, source: 'link', kind: 'youtube', content_type: null, filename: 'Iklan YouTube', size_bytes: null, url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', uploaded_at: '2026-11-10 10:00:00+07', on_air: false, layouts: [] },
		{ id: V, source: 'link', kind: 'vimeo', content_type: null, filename: 'Vimeo 76979871', size_bytes: null, url: 'https://vimeo.com/76979871', uploaded_at: '2026-11-09 10:00:00+07', on_air: false, layouts: [] }],
	layouts: [
		{ id: L1, name: 'Promo akhir tahun', template: 'main-side', version: 2, updated_at: '2026-12-14 10:00:00+07', zones: [[item(B, 'video', 'harga-emas-minggu-ini.mp4'), item(A, 'image', 'promo-desember.png', 8)], []] },
		{ id: L2, name: 'Harian', template: 'full', version: 1, updated_at: '2026-12-01 10:00:00+07', zones: [[item(A, 'image', 'promo-desember.png')]] }],
	publication: { version: 3, paused: false, published_at: '2026-12-14 15:00:00+07', template: 'main-side', layout_id: L1, layout_name: 'Promo akhir tahun', layout_version: 1,
		zones: [[item(B, 'video', 'harga-emas-minggu-ini.mp4')], []] } };
// Local files to choose; only their names, types and sizes are read by the page.
const folder = mkdtempSync(join(tmpdir(), 'safar-video-files-'));
const text = join(folder, 'catatan.txt'), image = join(folder, 'promo-uji.png');
writeFileSync(text, 'bukan video');
writeFileSync(image, Buffer.alloc(2048));

try {
	run('open', new URL('/login', origin).href);
	waitForLoginHydration(run);
	const login = run('snapshot', '-i');
	const field = (label) => `@${login.split('\n').find((line) => line.includes(label)).match(/\bref=(e\d+)\]/)[1]}`;
	run('fill', field('textbox "Email"'), process.env.SAFAR_UI_ADMIN_EMAIL);
	run('fill', field('textbox "Kata sandi"'), process.env.SAFAR_UI_ADMIN_PASSWORD);
	run('click', field('button "Masuk"'));
	run('wait', '--url', '**/admin');
	run('network', 'route', '**/api/portrait-videos', '--body', JSON.stringify(mock));
	for (const query of ['link', 'save', 'publish', 'removeLayout', 'pause', 'delete', 'resolve']) run('network', 'route', `**/api/portrait-videos?${query}=1`, '--abort');
	run('set', 'viewport', '1440', '900');
	run('open', new URL('/admin/video', origin).href);
	run('wait', '.zones');

	// Screen status and the layout list: the layout on air is opened first and marked.
	const top = value(`({ intro: document.querySelector('h1 + p').textContent, air: document.querySelector('.on-air').innerText.replace(/\\s+/g, ' ').trim(), cards: [...document.querySelectorAll('.layout-card')].map((card) => [card.innerText.replace(/\\s+/g, ' ').trim(), card.getAttribute('aria-pressed')]) })`);
	assert(top.intro.includes('50 MB') && top.intro.includes('10 MB') && top.intro.includes('mendatar'), `Wording wrong: ${top.intro}`);
	assert(top.air.toLowerCase() === 'sedang tayang di tv promo akhir tahun utama + samping · mendatar, diubah 14 desember 2026 pukul 15.00 wib jeda tayangan', `On-air card wrong: ${top.air}`);
	assert(JSON.stringify(top.cards) === JSON.stringify([['Promo akhir tahun Utama + samping · mendatar Tayang', 'true'], ['Harian Penuh · mendatar', 'false']]), `Layout list wrong: ${JSON.stringify(top.cards)}`);

	// Editor: name, the chosen template, the preview zones, zone sizes on a 1920 × 1080 screen, and the newer-version hint.
	const editor = value(`({ name: document.querySelector('.name input').value, template: document.querySelector('.templates input:checked').value, options: document.querySelectorAll('.template-option').length, preview: [...document.querySelectorAll('.preview-zone')].map((zone) => zone.getAttribute('aria-label')), sizes: [...document.querySelectorAll('.zone-head > span:not(.pill)')].map((s) => s.textContent), hint: [...document.querySelectorAll('.layouts-panel .hint')].map((h) => h.textContent).join(' '), publish: [...document.querySelectorAll('.publish button')].map((b) => [b.textContent.trim(), b.disabled]) })`);
	assert(editor.name === 'Promo akhir tahun' && editor.template === 'main-side' && editor.options === 8, `Editor wrong: ${JSON.stringify(editor)}`);
	assert(JSON.stringify(editor.preview) === JSON.stringify(['Zona 1, 2 konten, zona tujuan', 'Zona 2, 0 konten']) && JSON.stringify(editor.sizes) === JSON.stringify(['1344 × 1080 px, 2/30 konten', '576 × 1080 px, 0/30 konten']), `Zones wrong: ${JSON.stringify(editor)}`);
	assert(editor.hint.includes('Zona 2 kosong') && editor.hint.includes('Versi tersimpan ini belum tayang'), `Hints wrong: ${editor.hint}`);
	assert(JSON.stringify(editor.publish) === JSON.stringify([['Simpan tata letak', true], ['Terbitkan ke TV', false], ['Hapus tata letak', false]]), `Actions wrong: ${JSON.stringify(editor.publish)}`);

	// Library: used items are marked and cannot be deleted; the add button follows the target zone chosen in the preview.
	const library = value(`[...document.querySelectorAll('.media li')].map((li) => [li.querySelector('.used')?.textContent ?? '', !!li.querySelector('.danger'), li.querySelector('.card-actions button').textContent])`);
	assert(library[0][0] === 'Dipakai di Harian, Promo akhir tahun' && library[0][1] && library[2][1] && library[2][2] === 'Tambah ke zona 1', `Library wrong: ${JSON.stringify(library)}`);
	run('eval', `document.querySelectorAll('.preview-zone')[1].click()`);
	assert(value(`document.querySelector('.media .card-actions button').textContent`) === 'Tambah ke zona 2', 'Target zone not followed');
	clickLabel('Tambahkan profil-toko.mp4 ke zona 2');
	assert(JSON.stringify(zoneRows()) === JSON.stringify([['harga-emas-minggu-ini.mp4', 'promo-desember.png'], ['profil-toko.mp4']]), `Add wrong: ${JSON.stringify(zoneRows())}`);
	const dirty = value(`({ unsaved: document.querySelector('main').dataset.unsaved, note: document.querySelector('.unsaved')?.textContent, buttons: [...document.querySelectorAll('.publish button')].map((b) => [b.textContent.trim(), b.disabled]) })`);
	assert(dirty.unsaved === 'true' && dirty.note === 'Ada perubahan yang belum disimpan.' && JSON.stringify(dirty.buttons.slice(0, 3)) === JSON.stringify([['Simpan tata letak', false], ['Terbitkan ke TV', true], ['Batalkan perubahan', false]]), `Dirty state wrong: ${JSON.stringify(dirty)}`);

	// More zones: grid 2 × 2 keeps the content; a video in a third zone is refused until it is hidden.
	run('eval', `document.querySelector('.templates input[value="grid"]').click()`);
	run('wait', '200');
	assert(value(`document.querySelectorAll('.preview-zone').length`) === 4, 'Grid template not applied');
	run('eval', `document.querySelectorAll('.preview-zone')[2].click()`);
	clickLabel('Tambahkan gelang.mp4 ke zona 3');
	const limit = value(`({ errors: document.querySelector('.field-error')?.textContent ?? '', save: document.querySelector('.publish button').disabled })`);
	assert(limit.errors.includes('Video tampil di 3 zona. Maksimal 2 zona berisi video') && limit.save, `Video zone limit wrong: ${JSON.stringify(limit)}`);
	clickLabel('Tampilkan gelang.mp4');
	assert(!value(`!!document.querySelector('.field-error')`), 'Hidden video still counted');

	// Dragging a library card into zone 4, and moving a row to another zone with its zone select.
	run('eval', `(() => { const card = [...document.querySelectorAll('.media li')].find((li) => li.querySelector('h3').textContent === 'cincin-baru.jpg'); const list = document.querySelectorAll('.zones .playlist')[3]; const data = new DataTransfer(); card.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: data })); list.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data })); list.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data })); })()`);
	run('wait', '200');
	run('eval', `(() => { const select = document.querySelector('[aria-label="Pindahkan promo-desember.png ke zona"]'); select.value = '3'; select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
	run('wait', '200');
	assert(JSON.stringify(zoneRows()) === JSON.stringify([['harga-emas-minggu-ini.mp4'], ['profil-toko.mp4'], ['gelang.mp4'], ['cincin-baru.jpg', 'promo-desember.png']]), `Drag or zone move wrong: ${JSON.stringify(zoneRows())}`);
	// Dragging a row within a zone puts it before the row it is dropped on.
	run('eval', `(() => { const rows = document.querySelectorAll('.zones .zone')[3].querySelectorAll('.playlist li:not(.drop-end)'); const data = new DataTransfer(); rows[1].dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: data })); rows[0].dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data })); rows[0].dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data })); })()`);
	run('wait', '200');
	assert(JSON.stringify(zoneRows()[3]) === JSON.stringify(['promo-desember.png', 'cincin-baru.jpg']), `Row drag wrong: ${JSON.stringify(zoneRows())}`);

	// Fewer zones ask before dropping content; cancelling keeps the grid.
	run('eval', `document.querySelector('.templates input[value="full"]').click()`);
	assert(dialog().includes('Templat Penuh hanya punya 1 zona. 4 konten di zona 2–4 akan dikeluarkan.'), 'Template confirmation wrong');
	clickText('dialog[open] button', 'Batal');
	run('wait', '200');
	assert(value(`document.querySelectorAll('.preview-zone').length`) === 4, 'Cancelled template change still applied');

	// Saving (stopped in the browser) reports in the editor and keeps the draft; undo returns to the saved layout.
	clickText('.publish button', 'Simpan tata letak');
	run('wait', '.layouts-panel .error');
	assert(value(`document.querySelector('.layouts-panel .error').textContent`).includes('Hasil penyimpanan belum dapat dipastikan') && value(`document.querySelector('main').dataset.unsaved`) === 'true', 'Save failure handling wrong');
	assert(!value(`!!document.querySelector('.upload-panel .error, .library-panel .error, .status-panel .error')`), 'Save result shown outside the editor');
	clickText('.publish button', 'Batalkan perubahan');
	assert(JSON.stringify(zoneRows()) === JSON.stringify([['harga-emas-minggu-ini.mp4', 'promo-desember.png'], []]) && value(`document.querySelector('main').dataset.unsaved`) === 'false', `Undo wrong: ${JSON.stringify(zoneRows())}`);
	// The target zone was zone 3 of the grid; after undo to two zones the library adds to zone 1 again.
	assert(value(`document.querySelector('.media .card-actions button').textContent`) === 'Tambah ke zona 1', 'Target zone not reset after undo');

	// Publishing, pausing, deleting a layout and deleting a library item ask first.
	clickText('.publish button', 'Terbitkan ke TV');
	assert(dialog().includes('Terbitkan Promo akhir tahun (Utama + samping · mendatar, 2 konten tampil) ke TV?'), 'Publish confirmation wrong');
	clickText('dialog[open] button', 'Batal');
	clickText('.publish button', 'Hapus tata letak');
	assert(dialog().includes('Hapus tata letak Promo akhir tahun? TV tetap menayangkan versi yang sudah terbit'), 'Layout delete confirmation wrong');
	clickText('dialog[open] button', 'Batal');
	clickText('.on-air button', 'Jeda tayangan');
	assert(dialog().includes('Jeda tayangan? TV menampilkan logo Safar Gold'), 'Pause confirmation wrong');
	clickText('dialog[open] button', 'Batal');
	clickLabel('Hapus cincin-baru.jpg dari pustaka');
	assert(dialog().includes('Hapus cincin-baru.jpg dari pustaka? File dihapus permanen'), 'Delete confirmation wrong');
	clickText('dialog[open] button', 'Batal');

	// Opening another layout, then starting a new one.
	run('eval', `[...document.querySelectorAll('.layout-card')].find((card) => card.querySelector('strong').textContent === 'Harian').click()`);
	run('wait', '200');
	assert(value(`document.querySelector('.name input').value`) === 'Harian' && value(`document.querySelector('.templates input:checked').value`) === 'full', 'Opening a layout failed');
	clickText('.layouts-panel .panel-heading button', 'Tata letak baru');
	run('wait', '200');
	const fresh = value(`({ name: document.querySelector('.name input').value, card: [...document.querySelectorAll('.layout-card')].at(-1).innerText.replace(/\\s+/g, ' ').trim(), publish: [...document.querySelectorAll('.publish button')].find((b) => b.textContent.includes('Terbitkan')).disabled })`);
	assert(fresh.name === 'Tata letak 3' && fresh.card === 'Tata letak 3 Baru, belum disimpan' && fresh.publish, `New layout wrong: ${JSON.stringify(fresh)}`);
	// A new layout counts as unsaved until it is saved; dropping it asks nothing more.
	clickText('.publish button', 'Hapus tata letak');
	dialog(); clickText('dialog[open] button', 'Lanjutkan');
	run('wait', '300');

	// Adding a link: read as it is typed, refused until it is recognised, and the result reported under the form.
	const typeLink = (url) => run('eval', `(() => { const input = document.querySelector('.link-form input[type=url]'); input.value = ${JSON.stringify(url)}; input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
	// Social media links cannot play on the TV: the platform is named and the original file is asked for instead.
	const readLink = () => value(`({ read: document.querySelector('.link-read').textContent.trim(), disabled: document.querySelector('.link-form button').disabled, invalid: document.querySelector('.link-form input[type=url]').getAttribute('aria-invalid') })`);
	typeLink('https://www.instagram.com/reel/DhKNfH6SzXo/?hvrq=abc');
	const instagram = readLink();
	assert(instagram.read === 'Link Instagram tidak dapat diputar otomatis di TV. Unggah file video aslinya (MP4) lewat "Pilih file" di atas.' && instagram.disabled && instagram.invalid === 'true', `Instagram link wrong: ${JSON.stringify(instagram)}`);
	// TikTok plays from the full video address; a short link is explained, not refused without a word.
	typeLink('https://vt.tiktok.com/ZSabc/');
	const shortTiktok = readLink();
	assert(shortTiktok.read.startsWith('Link TikTok ini belum dikenali. Gunakan alamat video lengkap (tiktok.com/@akun/video/…).') && shortTiktok.disabled, `TikTok short link wrong: ${JSON.stringify(shortTiktok)}`);
	typeLink('https://www.tiktok.com/@safar.gold/video/7451234567890123456?is_from_webapp=1');
	const tiktok = readLink();
	assert(tiktok.read === 'Terbaca: TikTok, tampil sesuai durasi yang diatur' && !tiktok.disabled, `TikTok link wrong: ${JSON.stringify(tiktok)}`);
	typeLink('https://example.com/promo');
	const unknown = readLink();
	assert(unknown.read === 'Link belum dikenali. Gunakan link YouTube, Vimeo, TikTok, atau link langsung https yang berakhiran .jpg, .png, .webp atau .mp4.' && unknown.disabled && unknown.invalid === 'true', `Unknown link wrong: ${JSON.stringify(unknown)}`);
	typeLink('https://youtu.be/dQw4w9WgXcQ');
	const known = value(`({ read: document.querySelector('.link-read').textContent.trim(), disabled: document.querySelector('.link-form button').disabled, placeholder: document.querySelectorAll('.link-form input')[1].placeholder })`);
	assert(known.read === 'Terbaca: YouTube, tampil sesuai durasi yang diatur' && !known.disabled && known.placeholder === 'YouTube dQw4w9WgXcQ', `Known link wrong: ${JSON.stringify(known)}`);
	clickText('.link-form button', 'Tambah link ke pustaka');
	run('wait', '.link-form .error');
	assert(value(`document.querySelector('.link-form .error').textContent`).includes('Hasil penambahan link belum dapat dipastikan') && value(`document.querySelector('.link-form input[type=url]').value`) === 'https://youtu.be/dQw4w9WgXcQ', 'Link failure handling wrong');
	typeLink('');

	// Link cards: YouTube with its picture, Vimeo on a dark tile, the host and a link to open it.
	const links = value(`[...document.querySelectorAll('.media li')].slice(-2).map((li) => ({ meta: li.querySelector('.meta').textContent, picture: li.querySelector('img')?.getAttribute('src') ?? null, tile: li.querySelector('.link-tile')?.textContent ?? null, open: li.querySelector('a.source')?.getAttribute('href'), rel: li.querySelector('a.source')?.rel }))`);
	assert(links[0].meta === 'YouTube, youtube.com, 10 Nov 2026' && links[0].picture === 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' && links[0].open === 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' && links[0].rel === 'noopener noreferrer', `YouTube card wrong: ${JSON.stringify(links[0])}`);
	assert(links[1].meta === 'Vimeo, vimeo.com, 9 Nov 2026' && links[1].tile === 'Vimeo', `Vimeo card wrong: ${JSON.stringify(links[1])}`);
	// In a zone a YouTube link shows for 60 seconds by default, up to an hour, and counts as a video zone.
	run('eval', `document.querySelectorAll('.preview-zone')[1].click()`);
	clickLabel('Tambahkan Iklan YouTube ke zona 2');
	const youtubeRow = value(`(() => { const row = [...document.querySelectorAll('.zones .zone')[1].querySelectorAll('.playlist li:not(.drop-end)')].at(-1); const input = row.querySelector('.duration input'); return { meta: row.querySelector('.meta').textContent, duration: input?.value, max: input?.max }; })()`);
	assert(youtubeRow.meta === 'YouTube' && youtubeRow.duration === '60' && youtubeRow.max === '3600', `YouTube row wrong: ${JSON.stringify(youtubeRow)}`);
	run('eval', `document.querySelector('.templates input[value="main-two"]').click()`);
	run('wait', '200');
	run('eval', `document.querySelectorAll('.preview-zone')[2].click()`);
	clickLabel('Tambahkan Vimeo 76979871 ke zona 3');
	assert(value(`document.querySelector('.field-error')?.textContent ?? ''`).includes('Video tampil di 3 zona'), 'Embedded players not counted as video zones');
	clickText('.publish button', 'Batalkan perubahan');

	// Choosing a file: checked at once with its name; an image is accepted with name and size.
	run('upload', '#video-file', text);
	assert(value(`document.querySelector('.upload-panel .error')?.textContent`) === 'catatan.txt bukan video MP4 atau gambar JPG, PNG atau WebP.', 'Wrong file not refused on choosing');
	run('upload', '#video-file', image);
	assert(value(`document.querySelector('#video-file-info').textContent.trim()`) === 'promo-uji.png, 2 KB' && !value(`!!document.querySelector('.upload-panel .error')`), 'Chosen image wrong');
	run('eval', `const input = document.querySelector('#video-file'); input.value = ''; input.dispatchEvent(new Event('change', { bubbles: true }))`);

	// Widths: no horizontal overflow and nothing outside the zone lists; two library cards per row at 1024px (the Layar TV
	// submenu is open beside the page) and at 390px.
	for (const [width, perRow] of [[1440, 4], [1024, 2], [768, null], [390, 2]]) {
		run('set', 'viewport', String(width), '900');
		run('wait', '300');
		const layout = value(`(() => { const tops = [...document.querySelectorAll('.media li')].map((li) => Math.round(li.getBoundingClientRect().top)); const outside = [...document.querySelectorAll('.zones .zone')].flatMap((zone) => [...zone.querySelectorAll('*')].filter((el) => el.getBoundingClientRect().right > zone.getBoundingClientRect().right + 1)).length; return { width: document.documentElement.scrollWidth, perRow: tops.filter((t) => t === tops[0]).length, outside }; })()`);
		assert(layout.width <= width && (perRow === null || layout.perRow === perRow) && layout.perRow >= 2 && layout.outside === 0, `${width}px layout wrong: ${JSON.stringify(layout)}`);
		if (process.env.SAFAR_UI_SCREENSHOT_DIR) run('screenshot', '--full', `${process.env.SAFAR_UI_SCREENSHOT_DIR}/admin-video-${width}.png`);
	}
	run('set', 'viewport', '1440', '900');

	// An upload whose answer never arrived is checked with the server as soon as the page opens. Unreachable: it says so
	// and offers "Periksa lagi", with the form still tied to that file. Not saved: the form is free again with a clear
	// "upload again". Saved: the file is reported as already in the library.
	const waiting = JSON.stringify({ id: '99999999-9999-4999-8999-999999999999', name: 'vo-safargold.mp4', size: 30303846, type: 'video/mp4' });
	const reopen = () => { run('eval', `sessionStorage.setItem('safar-video-upload-pending', ${JSON.stringify(waiting)})`); run('open', new URL('/admin/video', origin).href); run('wait', '.zones'); run('wait', '--fn', `!document.querySelector('.upload-panel .notice')?.textContent.startsWith('Memeriksa')`); };
	const uploadState = () => value(`({ notice: document.querySelector('.upload-panel .notice')?.textContent.trim() ?? null, error: document.querySelector('.upload-panel .error')?.textContent.trim() ?? null, success: document.querySelector('.upload-panel .success')?.textContent.trim() ?? null, buttons: [...document.querySelectorAll('.upload-panel > .actions button')].map((b) => b.textContent.trim()), stored: sessionStorage.getItem('safar-video-upload-pending') })`);
	reopen();
	const offline = uploadState();
	assert(offline.notice === 'Unggahan vo-safargold.mp4 belum dapat dipastikan tersimpan. Tekan "Periksa lagi" untuk menanyakannya ke server.' && offline.error?.startsWith('Belum dapat memeriksa apakah vo-safargold.mp4 sudah tersimpan') && JSON.stringify(offline.buttons) === JSON.stringify(['Coba unggah lagi', 'Periksa lagi']) && offline.stored, `Unreachable check wrong: ${JSON.stringify(offline)}`);
	run('upload', '#video-file', image);
	assert(value(`document.querySelector('.upload-panel .error')?.textContent`).startsWith('Periksa dulu unggahan vo-safargold.mp4 dengan "Periksa lagi"'), 'Other file not refused while the check is open');
	run('network', 'unroute', '**/api/portrait-videos?resolve=1');
	run('network', 'route', '**/api/portrait-videos?resolve=1', '--body', JSON.stringify({ status: 'cancelled', id: null }));
	clickText('.upload-panel .actions button', 'Periksa lagi');
	run('wait', '--fn', `!!document.querySelector('.upload-panel .error')?.textContent.startsWith('Unggahan vo-safargold.mp4 gagal')`);
	const stopped = uploadState();
	assert(stopped.error === 'Unggahan vo-safargold.mp4 gagal dan tidak tersimpan; tidak ada yang tertinggal di server. Pilih file, lalu unggah lagi.' && !stopped.notice && JSON.stringify(stopped.buttons) === JSON.stringify(['Unggah ke pustaka']) && !stopped.stored, `Not-saved check wrong: ${JSON.stringify(stopped)}`);
	run('upload', '#video-file', image);
	assert(value(`document.querySelector('#video-file-info').textContent.trim()`) === 'promo-uji.png, 2 KB' && !value(`!!document.querySelector('.upload-panel .error')`), 'Form not free after the check');
	run('network', 'unroute', '**/api/portrait-videos?resolve=1');
	run('network', 'route', '**/api/portrait-videos?resolve=1', '--body', JSON.stringify({ status: 'saved', id: C }));
	reopen();
	const found = uploadState();
	assert(found.success === 'Unggahan vo-safargold.mp4 ternyata sudah tersimpan di pustaka, jadi tidak perlu diunggah lagi.' && !found.error && !found.notice && !found.stored, `Saved check wrong: ${JSON.stringify(found)}`);

	// A publication whose content was all deleted shows only the logo: it says so, names what to do, and offers neither
	// pausing nor resuming. Paused or not makes no difference; a deleted layout is named as deleted.
	for (const [paused, layoutId, detail] of [[true, L1, 'Tata letak Promo akhir tahun tidak berisi konten aktif.'], [false, 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Tata letak Promo lama sudah dihapus.']]) {
		const empty = { ...mock, publication: { ...mock.publication, paused, layout_id: layoutId, layout_name: layoutId === L1 ? 'Promo akhir tahun' : 'Promo lama', zones: [[], []] } };
		run('network', 'unroute', '**/api/portrait-videos');
		run('network', 'route', '**/api/portrait-videos', '--body', JSON.stringify(empty));
		run('open', new URL('/admin/video', origin).href);
		run('wait', '.zones');
		const air = value(`({ text: document.querySelector('.on-air').innerText.replace(/\\s+/g, ' ').trim(), buttons: document.querySelectorAll('.on-air button').length, idle: document.querySelector('.on-air').classList.contains('idle'), pill: [...document.querySelectorAll('.layout-card .pill')].map((p) => p.textContent) })`);
		assert(air.text.toLowerCase() === `Tidak ada konten tayang TV menampilkan logo Safar Gold ${detail} Tambahkan konten ke tata letak, simpan, lalu terbitkan.`.toLowerCase() && air.buttons === 0 && air.idle, `Empty publication wrong: ${JSON.stringify(air)}`);
		assert(JSON.stringify(air.pill) === JSON.stringify(layoutId === L1 ? ['Kosong di TV'] : []), `Layout pill wrong: ${JSON.stringify(air.pill)}`);
	}
	console.log('Video page UI passed: screen status, layout list and editor, adding links and link cards, social media links named, YouTube rows and their video-zone count, templates and preview zones, target zone, add by button and drag, zone moves and row drag, two-video-zone limit, template confirmation, save failure and undo, confirmations, new layout, file checks, widths 1440/1024/768/390, upload check on opening (unreachable, not saved, saved), empty publication.');
} finally {
	spawnSync(process.env.AGENT_BROWSER_BIN ?? 'agent-browser', ['--session', session, 'close'], { windowsHide: true });
	rmSync(folder, { recursive: true, force: true });
}
