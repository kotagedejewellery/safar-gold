import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import type { Pool } from 'pg';
import { parseSignature, signatureHeight, signatureWidth } from '../signature';
import { paymentMethodText } from '../payment-method';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Inspection = { phase: string; kind: string; status: string; weight_grams: string | null; purity_percent: string | null };
type Line = { description: string; inspections: Inspection[]; amount_rupiah: string };

const rupiah = (digits: string) => `Rp ${BigInt(digits).toLocaleString('id-ID')}`;
const wib = (value: Date | string) => `${new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'long', timeStyle: 'short' })} WIB`;
const ticketLabel = (lane: string, number: number) => `${lane === 'lm' ? 'LM' : 'P'}-${String(number).padStart(3, '0')}`;
// What an amount rests on: the latest validated weight and purity, otherwise the first check's.
function basis(inspections: Inspection[]) {
	const pick = (kind: string, field: 'weight_grams' | 'purity_percent') => ['validation', 'initial']
		.map((phase) => inspections.find((entry) => entry.phase === phase && entry.kind === kind && entry.status === 'recorded')?.[field]).find((value) => value != null);
	const weight = pick('weight', 'weight_grams'), purity = pick('xrf', 'purity_percent');
	return [weight && `${weight.replace('.', ',')} gram`, purity && `kadar ${purity.replace('.', ',')}%`].filter(Boolean).join(', ');
}

// A small A4 writer: wrapped paragraphs, label/value rows and item lines, with a new page when the space runs out.
// Standard PDF fonts cannot show every character, so anything outside their set is replaced.
class Writer {
	page!: PDFPage;
	y = 0;
	readonly margin = 56;
	readonly width = 595.28 - 2 * 56;
	constructor(private doc: PDFDocument, private font: PDFFont, private bold: PDFFont, private footer: string) { this.addPage(); }
	clean(text: string) {
		const set = new Set(this.font.getCharacterSet());
		return [...text.replace(/\r\n?/g, '\n')].map((char) => char === '\n' ? char : /\s/.test(char) ? ' ' : set.has(char.codePointAt(0)!) ? char : '?').join('');
	}
	addPage() {
		this.page = this.doc.addPage([595.28, 841.89]);
		this.y = 841.89 - this.margin;
		this.page.drawText(this.clean(this.footer), { x: this.margin, y: 32, size: 8, font: this.font, color: rgb(0.4, 0.42, 0.45) });
	}
	room(height: number) { if (this.y - height < 60) this.addPage(); }
	wrap(text: string, size: number, font: PDFFont, width: number) {
		const lines: string[] = [];
		for (const paragraph of this.clean(text).split('\n')) {
			let line = '';
			for (const word of paragraph.split(' ')) {
				const next = line ? `${line} ${word}` : word;
				if (font.widthOfTextAtSize(next, size) <= width) { line = next; continue; }
				if (line) lines.push(line);
				line = word;
				// A single word wider than the column is cut.
				while (font.widthOfTextAtSize(line, size) > width) {
					let cut = line.length - 1;
					while (cut > 1 && font.widthOfTextAtSize(line.slice(0, cut), size) > width) cut--;
					lines.push(line.slice(0, cut)); line = line.slice(cut);
				}
			}
			lines.push(line);
		}
		return lines;
	}
	text(text: string, { size = 10, bold = false, gap = 4, color = rgb(0.1, 0.11, 0.13) } = {}) {
		const font = bold ? this.bold : this.font;
		for (const line of this.wrap(text, size, font, this.width)) {
			this.room(size * 1.4);
			this.y -= size * 1.4;
			this.page.drawText(line, { x: this.margin, y: this.y, size, font, color });
		}
		this.y -= gap;
	}
	space(height: number) { this.y -= height; }
	rule() { this.room(8); this.y -= 6; this.page.drawLine({ start: { x: this.margin, y: this.y }, end: { x: this.margin + this.width, y: this.y }, thickness: 0.6, color: rgb(0.8, 0.77, 0.7) }); this.y -= 6; }
	// A row with wrapped text on the left and a value on the right.
	row(left: string, right: string, { size = 10, bold = false, note = '' } = {}) {
		const font = bold ? this.bold : this.font;
		const value = this.clean(right), valueWidth = font.widthOfTextAtSize(value, size);
		const lines = this.wrap(left, size, font, this.width - valueWidth - 24), notes = note ? this.wrap(note, size - 1, this.font, this.width - valueWidth - 24) : [];
		this.room((lines.length + notes.length) * size * 1.4 + 4);
		lines.forEach((line, index) => {
			this.y -= size * 1.4;
			this.page.drawText(line, { x: this.margin, y: this.y, size, font });
			if (index === 0) this.page.drawText(value, { x: this.margin + this.width - valueWidth, y: this.y, size, font });
		});
		for (const line of notes) { this.y -= (size - 1) * 1.4; this.page.drawText(line, { x: this.margin, y: this.y, size: size - 1, font: this.font, color: rgb(0.35, 0.37, 0.4) }); }
		this.y -= 4;
	}
	// Photos side by side, each scaled to the given height (narrower when it would not fit the column), with a caption
	// under each; a photo that does not fit the row starts the next one.
	photos(images: { image: PDFImage; caption: string }[], height = 130) {
		let x = this.margin;
		this.room(height + 22);
		for (const { image, caption } of images) {
			const width = Math.min((image.width / image.height) * height, this.width), drawn = (width * image.height) / image.width;
			if (x > this.margin && x + width > this.margin + this.width) { x = this.margin; this.y -= height + 22; this.room(height + 22); }
			this.page.drawImage(image, { x, y: this.y - 4 - drawn, width, height: drawn });
			this.page.drawText(this.wrap(caption, 8, this.font, width)[0] ?? '', { x, y: this.y - 4 - drawn - 11, size: 8, font: this.font, color: rgb(0.35, 0.37, 0.4) });
			x += width + 10;
		}
		this.y -= height + 22;
	}
	// Empty boxes side by side, each with its label above, to be signed by hand on the printed page.
	signBoxes(labels: string[]) {
		const gap = 24, width = (this.width - gap * (labels.length - 1)) / labels.length;
		this.room(110);
		const top = this.y;
		labels.forEach((label, index) => {
			const x = this.margin + index * (width + gap);
			this.page.drawText(this.clean(label), { x, y: top - 12, size: 9, font: this.font });
			this.page.drawRectangle({ x, y: top - 92, width, height: 72, borderColor: rgb(0.8, 0.77, 0.7), borderWidth: 0.6 });
			this.page.drawText('Nama dan tanda tangan', { x: x + 6, y: top - 88, size: 7, font: this.font, color: rgb(0.4, 0.42, 0.45) });
		});
		this.y = top - 104;
	}
	// The drawn signature, scaled into a 240 x 96 box, as vector lines.
	signature(strokes: [number, number][][]) {
		const w = 240, h = (240 * signatureHeight) / signatureWidth;
		this.room(h + 10);
		const top = this.y - 4, left = this.margin;
		this.page.drawRectangle({ x: left, y: top - h, width: w, height: h, borderColor: rgb(0.8, 0.77, 0.7), borderWidth: 0.6 });
		const at = ([x, y]: [number, number]) => ({ x: left + (x / signatureWidth) * w, y: top - (y / signatureHeight) * h });
		for (const stroke of strokes) {
			if (stroke.length === 1) { const p = at(stroke[0]); this.page.drawCircle({ x: p.x, y: p.y, size: 0.8, color: rgb(0.08, 0.15, 0.2) }); continue; }
			for (let i = 1; i < stroke.length; i++) this.page.drawLine({ start: at(stroke[i - 1]), end: at(stroke[i]), thickness: 1.4, color: rgb(0.08, 0.15, 0.2) });
		}
		this.y = top - h - 8;
	}
}

async function start(title: string, footer: string) {
	const doc = await PDFDocument.create();
	doc.setTitle(title); doc.setCreator('Safar Gold'); doc.setProducer('Safar Gold');
	const [font, bold] = await Promise.all([doc.embedFont(StandardFonts.Helvetica), doc.embedFont(StandardFonts.HelveticaBold)]);
	return { doc, out: new Writer(doc, font, bold, footer) };
}

async function versionLines(pool: Pool, versionId: string) {
	return (await pool.query('SELECT description, inspections, amount_rupiah::text AS amount_rupiah FROM transaction_version_items WHERE version_id = $1 ORDER BY position', [versionId])).rows as Line[];
}

// The signed agreement of one request, for the session's CS: details, akad, declaration and the drawn signature.
// ownerId null is only for a valid share link, which was checked against the session's owner when it was made.
export async function agreementPdf(pool: Pool, requestId: string, ownerId: string | null) {
	if (!uuid.test(requestId)) return null;
	const result = await pool.query(`SELECT r.id, dec.created_at AS signed_at, dec.signature, dec.declared, v.id AS version_id, v.version, v.intent, v.total_rupiah::text AS total_rupiah,
		akad.body AS akad, decl.body AS declaration, t.lane, t.number, s.customer_name, u.name AS cs_name, d.desk_label,
		r.payout_bank, r.payout_account_number, r.payout_account_name, r.payment_method
		FROM sale_agreement_requests r JOIN sale_agreement_decisions dec ON dec.request_id = r.id AND dec.decision = 'agree'
		JOIN transaction_versions v ON v.id = r.version_id JOIN service_sessions s ON s.ticket_id = r.ticket_id JOIN queue_tickets t ON t.id = r.ticket_id
		JOIN "user" u ON u.id = r.created_by JOIN service_desk_assignments d ON d.id = r.assignment_id
		JOIN inspection_consent_publications akad ON akad.id = r.akad_publication_id LEFT JOIN inspection_consent_publications decl ON decl.id = r.declaration_publication_id
		WHERE r.id = $1 AND ($2::text IS NULL OR s.owner_id = $2)`, [requestId, ownerId]);
	const row = result.rows[0];
	const strokes = row && parseSignature(row.signature);
	if (!row || !strokes) return null;
	const sells = row.intent === 'customer_sells', ticket = ticketLabel(row.lane, row.number);
	const { doc, out } = await start(`Persetujuan transaksi ${ticket}`, `Safar Gold. Persetujuan transaksi ${ticket}, versi ${row.version}. Ref. ${row.id}`);
	out.text('Safar Gold', { size: 18, bold: true, gap: 2 });
	out.text('Persetujuan transaksi', { size: 13, bold: true, gap: 10 });
	out.row('Nomor antrean', ticket);
	out.row('Pelanggan', row.customer_name ?? 'Tidak dicatat');
	out.row('Jenis transaksi', sells ? 'Pelanggan menjual kepada Safar' : 'Pelanggan membeli dari Safar');
	out.row('Rincian', `Versi ${row.version}`);
	out.row('CS', row.cs_name);
	out.rule();
	for (const line of await versionLines(pool, row.version_id)) out.row(line.description, rupiah(line.amount_rupiah), { note: sells ? basis(line.inspections) : '' });
	out.rule();
	out.row(sells ? 'Total yang Safar bayarkan kepada pelanggan' : 'Total yang dibayar pelanggan', rupiah(row.total_rupiah), { bold: true, size: 11 });
	// The method the customer agreed to (agreements from before it was asked have none).
	if (row.payment_method) out.row('Cara pembayaran', paymentMethodText(row.payment_method, sells));
	if (sells && row.payout_account_number) out.row('Rekening tujuan pembayaran', `${row.payout_bank} ${row.payout_account_number}`, { note: `Atas nama ${row.payout_account_name}` });
	out.space(10);
	out.text('Akad jual beli', { bold: true, size: 11 });
	out.text(row.akad);
	if (row.declaration) {
		out.space(4);
		out.text('Pernyataan asal barang', { bold: true, size: 11 });
		out.text(row.declaration);
		out.text(row.declared ? 'Pelanggan mencentang pernyataan ini.' : 'Pernyataan tidak dicentang.', { size: 9 });
	}
	out.space(8);
	out.text('Tanda tangan pelanggan', { bold: true, size: 11 });
	out.signature(strokes);
	out.text(`Ditandatangani pada tablet ${row.desk_label}, ${wib(row.signed_at)}.`, { size: 9 });
	out.text('Dokumen ini belum dibubuhi e-Meterai.', { size: 9 });
	return { bytes: await doc.save(), filename: `persetujuan-${ticket}-versi-${row.version}.pdf` };
}

// The customer's invoice once Finance confirmed the payment, for the session's CS.
export async function invoicePdf(pool: Pool, paymentId: string, ownerId: string | null) {
	if (!uuid.test(paymentId)) return null;
	const result = await pool.query(`SELECT r.id, r.invoice_number, r.direction, r.total_rupiah::text AS total_rupiah, r.version_id, v.version, t.lane, t.number, s.customer_name,
		le.method, le.reference, le.created_at AS paid_at
		FROM payment_requests r JOIN transaction_versions v ON v.id = r.version_id JOIN service_sessions s ON s.ticket_id = r.ticket_id JOIN queue_tickets t ON t.id = r.ticket_id
		JOIN LATERAL (SELECT e.action, e.method, e.reference, e.created_at FROM payment_events e WHERE e.request_id = r.id ORDER BY e.sequence DESC LIMIT 1) le ON le.action = 'confirmed'
		WHERE r.id = $1 AND ($2::text IS NULL OR s.owner_id = $2)`, [paymentId, ownerId]);
	const row = result.rows[0];
	if (!row) return null;
	const buys = row.direction === 'receive', ticket = ticketLabel(row.lane, row.number);
	const { doc, out } = await start(`Invoice ${row.invoice_number}`, `Safar Gold. Invoice ${row.invoice_number}. Ref. ${row.id}`);
	out.text('Safar Gold', { size: 18, bold: true, gap: 2 });
	out.text('Invoice pelanggan', { size: 13, bold: true, gap: 10 });
	out.row('Nomor invoice', row.invoice_number);
	out.row('Nomor antrean', ticket);
	out.row('Pelanggan', row.customer_name ?? 'Tidak dicatat');
	out.row('Jenis transaksi', buys ? 'Pelanggan membeli dari Safar' : 'Pelanggan menjual kepada Safar');
	out.row('Rincian', `Versi ${row.version}`);
	out.rule();
	for (const line of await versionLines(pool, row.version_id)) out.row(line.description, rupiah(line.amount_rupiah), { note: buys ? '' : basis(line.inspections) });
	out.rule();
	out.row(buys ? 'Total dibayar pelanggan' : 'Total dibayarkan Safar kepada pelanggan', rupiah(row.total_rupiah), { bold: true, size: 11 });
	out.space(10);
	out.row('Status', 'Lunas');
	out.row('Metode', row.method === 'transfer' ? `Transfer${row.reference ? `, ref. ${row.reference}` : ''}` : 'Tunai');
	out.row('Dikonfirmasi Finance', wib(row.paid_at));
	return { bytes: await doc.save(), filename: `invoice-${row.invoice_number}.pdf` };
}

// The handover record (BAST) of a paid transaction, for the session's CS: who hands the items over to whom, the items
// of the paid version and the signed agreement it rests on. The customer's drawn signature belongs to that agreement
// and is not copied here; the record leaves two boxes to be signed by hand when printed. Neutral layout: Safar's
// official BAST template has not been provided.
export async function handoverPdf(pool: Pool, paymentId: string, ownerId: string | null) {
	if (!uuid.test(paymentId)) return null;
	const result = await pool.query(`SELECT r.id, r.invoice_number, r.direction, r.version_id, v.version, t.lane, t.number, s.customer_name, u.name AS cs_name,
		le.created_at AS paid_at, ag.signed_at, ag.desk_label
		FROM payment_requests r JOIN transaction_versions v ON v.id = r.version_id JOIN service_sessions s ON s.ticket_id = r.ticket_id JOIN queue_tickets t ON t.id = r.ticket_id
		JOIN "user" u ON u.id = s.owner_id
		JOIN LATERAL (SELECT e.action, e.created_at FROM payment_events e WHERE e.request_id = r.id ORDER BY e.sequence DESC LIMIT 1) le ON le.action = 'confirmed'
		LEFT JOIN LATERAL (SELECT dec.created_at AS signed_at, d.desk_label FROM sale_agreement_requests a JOIN sale_agreement_decisions dec ON dec.request_id = a.id AND dec.decision = 'agree'
			JOIN service_desk_assignments d ON d.id = a.assignment_id WHERE a.version_id = r.version_id ORDER BY dec.created_at DESC LIMIT 1) ag ON true
		WHERE r.id = $1 AND ($2::text IS NULL OR s.owner_id = $2)`, [paymentId, ownerId]);
	const row = result.rows[0];
	if (!row) return null;
	const sells = row.direction === 'pay', ticket = ticketLabel(row.lane, row.number), customer = row.customer_name ?? 'Pelanggan (nama tidak dicatat)';
	const { doc, out } = await start(`Berita acara serah terima ${ticket}`, `Safar Gold. Berita acara serah terima ${ticket}, ${row.invoice_number}. Ref. ${row.id}`);
	out.text('Safar Gold', { size: 18, bold: true, gap: 2 });
	out.text('Berita acara serah terima barang', { size: 13, bold: true, gap: 10 });
	out.row('Nomor antrean', ticket);
	out.row('Nomor invoice', row.invoice_number);
	out.row('Jenis transaksi', sells ? 'Pelanggan menjual kepada Safar' : 'Pelanggan membeli dari Safar');
	out.row('Yang menyerahkan', sells ? customer : 'Safar Gold');
	out.row('Yang menerima', sells ? 'Safar Gold' : customer);
	out.row('CS', row.cs_name);
	out.rule();
	out.text('Barang yang diserahkan', { bold: true, size: 11 });
	for (const line of await versionLines(pool, row.version_id)) out.row(line.description, '', { note: sells ? basis(line.inspections) : '' });
	out.rule();
	out.text(`Pembayaran transaksi ini dikonfirmasi Finance pada ${wib(row.paid_at)}. ${row.signed_at
		? `Rincian ini disetujui dan ditandatangani pelanggan pada persetujuan transaksi versi ${row.version} di tablet ${row.desk_label}, ${wib(row.signed_at)}.`
		: `Tidak ada persetujuan bertanda tangan di tablet untuk rincian versi ${row.version}.`}`, { size: 10 });
	out.space(16);
	out.signBoxes([sells ? 'Yang menyerahkan (pelanggan)' : 'Yang menyerahkan (Safar Gold)', sells ? 'Yang menerima (Safar Gold)' : 'Yang menerima (pelanggan)']);
	out.text('Tata letak ini belum memakai templat resmi Safar. Dokumen ini belum dibubuhi e-Meterai.', { size: 9 });
	return { bytes: await doc.save(), filename: `bast-${ticket}-${row.invoice_number}.pdf` };
}

const kinds: Record<string, string> = { magnet: 'Magnet', weight: 'Berat', water: 'Timbangan air', xrf: 'XRF' };
const decimal = (value: string) => value.replace('.', ',');

// The check report of one session: each item with its photos and, per stage and check, the latest result the CS
// recorded for the customer, with its evidence photo. Internal CS notes are never included.
// ownerId null is only for a valid share link, which was checked against the session's owner when it was made.
export async function reportPdf(pool: Pool, ticketId: string, ownerId: string | null) {
	if (!uuid.test(ticketId)) return null;
	const session = await pool.query(`SELECT t.lane, t.number, t.service_date::text AS service_date, s.customer_name, u.name AS cs_name
		FROM service_sessions s JOIN queue_tickets t ON t.id = s.ticket_id JOIN "user" u ON u.id = s.owner_id
		WHERE s.ticket_id = $1 AND ($2::text IS NULL OR s.owner_id = $2)`, [ticketId, ownerId]);
	const row = session.rows[0];
	if (!row) return null;
	const items = (await pool.query(`SELECT i.id, i.description,
		COALESCE((SELECT jsonb_agg(ph.id ORDER BY ph.created_at, ph.id) FROM item_photos ph WHERE ph.item_id = i.id AND ph.note_id IS NULL), '[]'::jsonb) AS photos,
		COALESCE((SELECT jsonb_agg(jsonb_build_object('phase', n.phase, 'kind', n.kind, 'status', n.status, 'weight_grams', n.weight_grams::text,
		  'purity_percent', n.purity_percent::text, 'customer_result', n.customer_result, 'created_at', n.created_at, 'actor', a.name,
		  'photo_id', (SELECT ph.id FROM item_photos ph WHERE ph.note_id = n.id ORDER BY ph.created_at DESC, ph.id DESC LIMIT 1),
		     'photo_source', (SELECT ph.source FROM item_photos ph WHERE ph.note_id = n.id ORDER BY ph.created_at DESC, ph.id DESC LIMIT 1)) ORDER BY n.phase, n.kind)
		  FROM (SELECT DISTINCT ON (phase, kind) * FROM inspection_notes WHERE item_id = i.id ORDER BY phase, kind, created_at DESC, id DESC) n
		  JOIN "user" a ON a.id = n.actor_id), '[]'::jsonb) AS checks
		FROM service_items i WHERE i.ticket_id = $1 ORDER BY i.created_at, i.id`, [ticketId])).rows;
	if (!items.length) return null;
	const ticket = ticketLabel(row.lane, row.number);
	const { doc, out } = await start(`Laporan hasil uji ${ticket}`, `Safar Gold. Laporan hasil uji ${ticket}, ${row.service_date}. Ref. ${ticketId}`);
	const embedded = new Map<string, PDFImage>();
	async function image(id: string) {
		if (!embedded.has(id)) {
			const photo = (await pool.query('SELECT content_type, content FROM item_photos WHERE id = $1', [id])).rows[0];
			embedded.set(id, photo.content_type === 'image/png' ? await doc.embedPng(photo.content) : await doc.embedJpg(photo.content));
		}
		return embedded.get(id)!;
	}
	out.text('Safar Gold', { size: 18, bold: true, gap: 2 });
	out.text('Laporan hasil uji', { size: 13, bold: true, gap: 10 });
	out.row('Nomor antrean', ticket);
	out.row('Pelanggan', row.customer_name ?? 'Tidak dicatat');
	out.row('CS', row.cs_name);
	out.row('Dibuat', wib(new Date()));
	for (const item of items) {
		out.rule();
		out.text(item.description, { bold: true, size: 12, gap: 6 });
		if (item.photos.length) out.photos(await Promise.all(item.photos.map(async (id: string, index: number) => ({ image: await image(id), caption: `Foto barang ${index + 1}` }))));
		if (!item.checks.length) { out.text('Belum ada pemeriksaan yang dicatat.', { size: 9 }); continue; }
		for (const check of item.checks) {
			const value = check.status === 'pending' ? 'Sedang diperiksa'
				: check.kind === 'weight' && check.weight_grams ? `${decimal(check.weight_grams)} gram`
				: check.kind === 'xrf' && check.purity_percent ? `${decimal(check.purity_percent)}%`
				: 'Dicatat';
			const note = [check.customer_result, check.status === 'recorded' ? `Dicatat ${check.actor}, ${wib(check.created_at)}` : ''].filter(Boolean).join('. ');
			out.row(`${check.phase === 'initial' ? 'Pemeriksaan awal' : 'Validasi ulang'}: ${kinds[check.kind]}`, value, { note });
			if (check.photo_id) out.photos([{ image: await image(check.photo_id), caption: `${check.photo_source === 'camera' ? 'Foto kamera alat' : 'Foto unggahan CS'}: ${kinds[check.kind]}` }], 110);
		}
	}
	out.space(6);
	out.text('Hasil pada laporan ini dicatat oleh CS saat pelayanan. Foto saat hasil ditetapkan ditampilkan bila diambil: foto kamera alat diambil otomatis dari kamera di atas alat, foto unggahan CS diambil CS secara manual.', { size: 9 });
	return { bytes: await doc.save(), filename: `laporan-hasil-uji-${ticket}.pdf` };
}
