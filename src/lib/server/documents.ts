import { checkOrderSql } from '../customer-inspection';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import type { Pool } from 'pg';
import { parseSignature, signatureHeight, signatureWidth } from '../signature';
import { paymentMethodText } from '../payment-method';
import { inspectionBasis, type InspectionEntry } from './inspection-basis';
import { getProcessingHandover } from './processing-handovers';
import { karatWithPercent } from '../processing';
import { filledAkad } from './sale-agreements';
import { karatChoiceText, karatOf } from '../karat';
import { maskNik } from '../customer-format';
import { landingContact } from '../landing-contact';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Inspection = InspectionEntry;
type Line = { description: string; inspections: Inspection[]; amount_rupiah: string; weight_grams: string | null; purity_percent: string | null;
	/** The karat picked as Kadar final: the line names it in place of the percent it was priced from. */
	karat?: string | null; price_label?: string | null; per_gram_rupiah?: string | null; formula_rupiah?: string | null;
	/** Bought from stock: the stock item's name, the quantity and its unit. */
	stock_name?: string | null; quantity?: string | null; unit?: string | null };

const rupiah = (digits: string) => `Rp ${BigInt(digits).toLocaleString('id-ID')}`;
const wib = (value: Date | string) => `${new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'long', timeStyle: 'short' })} WIB`;
const ticketLabel = (lane: string, number: number) => `${lane === 'lm' ? 'LM' : 'P'}-${String(number).padStart(3, '0')}`;
// What an amount rests on, as one line: the latest validated weight and purity, otherwise the first check's.
function basis(line: Line) {
	const { weight, purity } = inspectionBasis(line.inspections, { weight: line.weight_grams, purity: line.purity_percent });
	return [weight && `${weight.replace('.', ',')} gram`, line.karat ? karatChoiceText(line.karat).toLowerCase() : purity && `kadar ${purity.replace('.', ',')}%`].filter(Boolean).join(', ');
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
	// Every page carries "Halaman n dari N" at the bottom right, beside the footer; then the document is saved.
	async done() {
		const pages = this.doc.getPages();
		pages.forEach((page, index) => {
			const label = `Halaman ${index + 1} dari ${pages.length}`;
			page.drawText(label, { x: this.margin + this.width - this.font.widthOfTextAtSize(label, 8), y: 32, size: 8, font: this.font, color: rgb(0.4, 0.42, 0.45) });
		});
		return this.doc.save();
	}
	// Two blocks side by side, the left one aligned left and the right one aligned right (a document's masthead).
	masthead(left: { text: string; size: number; bold?: boolean; muted?: boolean }[], right: { text: string; size: number; bold?: boolean; muted?: boolean }[]) {
		const half = (this.width - 24) / 2;
		const lay = (pieces: typeof left) => pieces.flatMap((piece) => this.wrap(piece.text, piece.size, piece.bold ? this.bold : this.font, half).map((line) => ({ ...piece, line })));
		const sides = [lay(left), lay(right)], height = (lines: ReturnType<typeof lay>) => lines.reduce((sum, piece) => sum + piece.size * 1.4, 0);
		this.room(Math.max(...sides.map(height)));
		const top = this.y;
		sides.forEach((lines, side) => {
			let y = top;
			for (const piece of lines) {
				const font = piece.bold ? this.bold : this.font;
				y -= piece.size * 1.4;
				const x = side === 0 ? this.margin : this.margin + this.width - font.widthOfTextAtSize(piece.line, piece.size);
				this.page.drawText(piece.line, { x, y, size: piece.size, font, color: piece.muted ? rgb(0.35, 0.37, 0.4) : rgb(0.1, 0.11, 0.13) });
			}
		});
		this.y = top - Math.max(...sides.map(height)) - 6;
	}
	// Two columns of fields, each a small grey label over its value; a full-width field may follow under both.
	fields(left: [string, string][], right: [string, string][], wide: [string, string][] = []) {
		const gap = 24, half = (this.width - gap) / 2, label = 7.5, value = 9.5;
		const block = (pairs: [string, string][], width: number) => pairs.map(([name, text]) => ({ name, lines: this.wrap(text, value, this.font, width) }));
		const height = (rows: ReturnType<typeof block>) => rows.reduce((sum, row) => sum + label * 1.3 + row.lines.length * value * 1.35 + 5, 0);
		const draw = (rows: ReturnType<typeof block>, x: number, top: number) => {
			let y = top;
			for (const row of rows) {
				y -= label * 1.3;
				this.page.drawText(this.clean(row.name), { x, y, size: label, font: this.font, color: rgb(0.35, 0.37, 0.4) });
				for (const line of row.lines) { y -= value * 1.35; this.page.drawText(line, { x, y, size: value, font: this.font, color: rgb(0.1, 0.11, 0.13) }); }
				y -= 5;
			}
		};
		const columns = [block(left, half), block(right, half)], tall = Math.max(...columns.map(height));
		this.room(tall);
		draw(columns[0], this.margin, this.y); draw(columns[1], this.margin + half + gap, this.y);
		this.y -= tall;
		const below = block(wide, this.width);
		if (below.length) { this.room(height(below)); draw(below, this.margin, this.y); this.y -= height(below); }
	}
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
	// A row with wrapped text on the left and a value on the right. keep: the height of what follows it (its photo), so
	// both stay on one page.
	row(left: string, right: string, { size = 10, bold = false, note = '', keep = 0 } = {}) {
		const font = bold ? this.bold : this.font;
		const value = this.clean(right), valueWidth = font.widthOfTextAtSize(value, size);
		const lines = this.wrap(left, size, font, this.width - valueWidth - 24), notes = note ? this.wrap(note, size - 1, this.font, this.width - valueWidth - 24) : [];
		this.room((lines.length + notes.length) * size * 1.4 + 4 + keep);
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
	// A ruled table: wrapped cells, a shaded header row repeated on each new page, label columns shaded, an optional
	// bold total row. Column widths add up to the column width.
	table(columns: { title?: string; width: number; align?: 'left' | 'right' | 'center'; label?: boolean }[], rows: string[][], { size = 8, total = null as string[] | null } = {}) {
		const pad = 4, line = size * 1.3, edge = rgb(0.78, 0.74, 0.64), shade = rgb(0.96, 0.92, 0.82);
		const cells = (row: string[], bold: boolean) => row.map((cell, index) => this.wrap(cell, size, bold || columns[index].label ? this.bold : this.font, columns[index].width - 2 * pad));
		const draw = (row: string[], { bold = false, fill = false } = {}) => {
			const wrapped = cells(row, bold), height = Math.max(...wrapped.map((lines) => lines.length)) * line + 2 * pad;
			if (this.y - height < 60) { this.addPage(); if (header) drawHeader(); }
			let x = this.margin;
			wrapped.forEach((lines, index) => {
				const column = columns[index], font = bold || column.label ? this.bold : this.font;
				this.page.drawRectangle({ x, y: this.y - height, width: column.width, height, borderColor: edge, borderWidth: 0.5, ...(fill || column.label ? { color: shade } : {}) });
				lines.forEach((text, n) => {
					const width = font.widthOfTextAtSize(text, size);
					const left = column.align === 'right' ? x + column.width - pad - width : column.align === 'center' ? x + (column.width - width) / 2 : x + pad;
					this.page.drawText(text, { x: left, y: this.y - pad - (n + 1) * line + size * 0.3, size, font, color: rgb(0.1, 0.11, 0.13) });
				});
				x += column.width;
			});
			this.y -= height;
		};
		const header = columns.some((column) => column.title);
		const drawHeader = () => draw(columns.map((column) => column.title ?? ''), { bold: true, fill: true });
		if (header) { this.room(line * 3 + 4 * pad); drawHeader(); }
		for (const row of rows) draw(row);
		if (total) draw(total, { bold: true, fill: true });
		this.y -= 8;
	}
	// Empty boxes side by side, each with its label above, to be signed by hand on the printed page.
	// stamp: the box (by index) that gets a place for the physical meterai, pasted where the customer signs.
	// signed: the box (by index) that carries the signature the customer drew on the tablet, with when it was drawn.
	// boxHeight: the height of each box (72 by default; the invoice uses a shorter one so one item fits one page).
	signBoxes(labels: string[], stamp: number | null = null, signed: { index: number; strokes: [number, number][][]; note: [string, string] } | null = null, boxHeight = 72) {
		const gap = 24, width = (this.width - gap * (labels.length - 1)) / labels.length;
		this.room(boxHeight + 38);
		const top = this.y, bottom = top - 20 - boxHeight, stampSize = Math.min(48, boxHeight - 22);
		labels.forEach((label, index) => {
			const x = this.margin + index * (width + gap);
			this.page.drawText(this.clean(label), { x, y: top - 12, size: 9, font: this.font });
			this.page.drawRectangle({ x, y: bottom, width, height: boxHeight, borderColor: rgb(0.8, 0.77, 0.7), borderWidth: 0.6 });
			if (signed?.index === index) {
				// The strokes fill the box above its note, left of the meterai place when there is one, keeping the pad's 5:2 shape.
				const room = width - 12 - (index === stamp ? stampSize + 8 : 0), h = Math.min(boxHeight - 26, (room * signatureHeight) / signatureWidth), w = (h * signatureWidth) / signatureHeight;
				const at = ([px, py]: [number, number]) => ({ x: x + 6 + (px / signatureWidth) * w, y: top - 24 - (py / signatureHeight) * h });
				for (const stroke of signed.strokes) {
					if (stroke.length === 1) { const p = at(stroke[0]); this.page.drawCircle({ x: p.x, y: p.y, size: 0.6, color: rgb(0.08, 0.15, 0.2) }); continue; }
					for (let i = 1; i < stroke.length; i++) this.page.drawLine({ start: at(stroke[i - 1]), end: at(stroke[i]), thickness: 1, color: rgb(0.08, 0.15, 0.2) });
				}
				// Two short lines, so the note fits the narrow boxes of the invoice.
				signed.note.forEach((line, row) => this.page.drawText(this.clean(line), { x: x + 6, y: bottom + 12 - row * 8, size: 6.5, font: this.font, color: rgb(0.4, 0.42, 0.45) }));
			} else this.page.drawText('Nama dan tanda tangan', { x: x + 6, y: bottom + 4, size: 7, font: this.font, color: rgb(0.4, 0.42, 0.45) });
			if (index === stamp) {
				// The meterai place hangs from the top of the box, clear of the signature note at its foot.
				const stampY = bottom + boxHeight - stampSize - 4;
				this.page.drawRectangle({ x: x + width - stampSize - 6, y: stampY, width: stampSize, height: stampSize, borderColor: rgb(0.55, 0.57, 0.6), borderWidth: 0.6, borderDashArray: [2, 2] });
				this.page.drawText('Meterai', { x: x + width - 6 - stampSize / 2 - this.font.widthOfTextAtSize('Meterai', 7) / 2, y: stampY + stampSize / 2 - 2, size: 7, font: this.font, color: rgb(0.4, 0.42, 0.45) });
			}
		});
		this.y = bottom - 12;
	}
	// Two signing places side by side: the role above, room to sign, then the name in bold over a line.
	signNames(people: [string, string][]) {
		const width = this.width / people.length;
		this.room(120);
		const top = this.y;
		people.forEach(([role, name], index) => {
			const centre = this.margin + index * width + width / 2;
			const put = (text: string, y: number, font: PDFFont) => { const value = this.clean(text); this.page.drawText(value, { x: centre - font.widthOfTextAtSize(value, 10) / 2, y, size: 10, font }); };
			put(role, top - 12, this.font);
			put(name, top - 86, this.bold);
			this.page.drawLine({ start: { x: centre - 80, y: top - 92 }, end: { x: centre + 80, y: top - 92 }, thickness: 0.6, color: rgb(0.4, 0.42, 0.45) });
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
	return (await pool.query(`SELECT t.description, t.inspections, t.amount_rupiah::text AS amount_rupiah, t.weight_grams::text AS weight_grams, t.purity_percent::text AS purity_percent, t.karat, t.price_label, t.per_gram_rupiah::text AS per_gram_rupiah, t.formula_rupiah::text AS formula_rupiah,
		k.name AS stock_name, trim_scale(i.quantity)::text AS quantity, k.unit
		FROM transaction_version_items t LEFT JOIN service_items i ON i.id = t.item_id LEFT JOIN stock_items k ON k.id = i.stock_item_id
		WHERE t.version_id = $1 ORDER BY t.position`, [versionId])).rows as Line[];
}

// The signed agreement of one request, for the session's CS: details, akad, declaration and the drawn signature.
// ownerId null is only for a valid share link, which was checked against the session's owner when it was made.
export async function agreementPdf(pool: Pool, requestId: string, ownerId: string | null) {
	if (!uuid.test(requestId)) return null;
	const result = await pool.query(`SELECT r.id, dec.created_at AS signed_at, dec.signature, dec.declared, v.id AS version_id, v.version, v.intent, v.total_rupiah::text AS total_rupiah,
		v.discount_rupiah::text AS discount_rupiah, v.discount_reason, akad.body AS akad, decl.body AS declaration, t.lane, t.number, s.customer_name, u.name AS cs_name, d.desk_label,
		r.payout_bank, r.payout_account_number, r.payout_account_name, r.payment_method, r.salutation, r.safar_bank, r.safar_account_number, r.safar_account_name, r.customer_name AS akad_name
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
	for (const line of await versionLines(pool, row.version_id)) out.row(line.description, rupiah(line.amount_rupiah), { note: sells ? basis(line) : '' });
	out.rule();
	// A purchase may carry one discount: the items add up to the subtotal, the total is what the customer pays.
	if (row.discount_rupiah !== '0') {
		out.row('Subtotal', rupiah((BigInt(row.total_rupiah) + BigInt(row.discount_rupiah)).toString()));
		out.row('Diskon', `- ${rupiah(row.discount_rupiah)}`, { note: row.discount_reason ?? '' });
	}
	out.row(sells ? 'Total yang Safar bayarkan kepada pelanggan' : 'Total yang dibayar pelanggan', rupiah(row.total_rupiah), { bold: true, size: 11 });
	// The method the customer agreed to (agreements from before it was asked have none).
	if (row.payment_method) out.row('Cara pembayaran', paymentMethodText(row.payment_method, sells));
	if (sells && row.payout_account_number) out.row('Rekening tujuan pembayaran', `${row.payout_bank} ${row.payout_account_number}`, { note: `Atas nama ${row.payout_account_name}` });
	if (!sells && row.safar_account_number) out.row('Rekening tujuan pembayaran', `${row.safar_bank} ${row.safar_account_number}`, { note: `Atas nama ${row.safar_account_name}` });
	out.space(10);
	out.text('Akad jual beli', { bold: true, size: 11 });
	// The akad as it was read and signed: the admin's text filled from this version (placeholders), or as written.
	out.text(filledAkad(row.akad, { intent: row.intent, salutation: row.salutation, akad_name: row.akad_name, total_rupiah: row.total_rupiah, payment_method: row.payment_method, payout_bank: row.payout_bank, payout_name: row.payout_account_name, safar_bank: row.safar_bank, safar_name: row.safar_account_name, items: await versionLines(pool, row.version_id) }).text);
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
	return { bytes: await out.done(), filename: `persetujuan-${ticket}-versi-${row.version}.pdf` };
}

// The customer's sign box filled from the signature of the agreement a document rests on; none without one.
function tabletSigned(row: { signature?: unknown; signed_at?: Date | string | null }, index = 0) {
	const strokes = row.signature ? parseSignature(row.signature) : null;
	return strokes && row.signed_at ? { index, strokes, note: ['Ditandatangani di tablet,', wib(row.signed_at)] as [string, string] } : null;
}

// Above this amount a document stating money owes stamp duty (Bea Meterai, UU 10/2020).
export const needsStamp = (totalRupiah: string) => BigInt(totalRupiah) > 5000000n;

// The customer's invoice once Finance confirmed the payment, for the session's CS. Laid out as the store's purchase note
// (specs/modul-cs-pelanggan.md, bagian 8): store, customer, items with their group, weight and price per gram, total,
// payment, the declaration of origin the customer signed with the origin answers, and boxes to sign by hand.
export async function invoicePdf(pool: Pool, paymentId: string, ownerId: string | null) {
	if (!uuid.test(paymentId)) return null;
	const result = await pool.query(`SELECT r.id, r.invoice_number, r.direction, r.total_rupiah::text AS total_rupiah, r.version_id, v.version, v.discount_rupiah::text AS discount_rupiah, t.lane, t.number,
		s.customer_name, s.customer_phone, s.customer_nik, s.customer_address, s.gold_ownership, s.gold_origin, s.purchase_place, s.purchase_year,
		le.method, le.reference, le.created_at AS paid_at, a.payout_bank, a.payout_account_number, a.payout_account_name, a.declaration, a.declared, a.safar_bank, a.safar_account_number, a.safar_account_name, a.signature, a.signed_at
		FROM payment_requests r JOIN transaction_versions v ON v.id = r.version_id JOIN service_sessions s ON s.ticket_id = r.ticket_id JOIN queue_tickets t ON t.id = r.ticket_id
		JOIN LATERAL (SELECT e.action, e.method, e.reference, e.created_at FROM payment_events e WHERE e.request_id = r.id ORDER BY e.sequence DESC LIMIT 1) le ON le.action = 'confirmed'
		LEFT JOIN LATERAL (SELECT q.payout_bank, q.payout_account_number, q.payout_account_name, decl.body AS declaration, dec.declared, q.safar_bank, q.safar_account_number, q.safar_account_name,
			dec.signature, dec.created_at AS signed_at
			FROM sale_agreement_requests q JOIN sale_agreement_decisions dec ON dec.request_id = q.id AND dec.decision = 'agree'
			LEFT JOIN inspection_consent_publications decl ON decl.id = q.declaration_publication_id
			WHERE q.version_id = r.version_id ORDER BY dec.created_at DESC LIMIT 1) a ON true
		WHERE r.id = $1 AND ($2::text IS NULL OR s.owner_id = $2)`, [paymentId, ownerId]);
	const row = result.rows[0];
	if (!row) return null;
	const buys = row.direction === 'receive', ticket = ticketLabel(row.lane, row.number);
	const { out } = await start(`Invoice ${row.invoice_number}`, `Safar Gold. Invoice ${row.invoice_number}. Ref. ${row.id}`);
	// Compact on purpose: a transaction of one item always fits one page (owner 2026-12-24). The store and its address on
	// the left, the invoice's title, number and date on the right; then the transaction and the customer side by side.
	out.masthead([{ text: 'Safar Gold', size: 18, bold: true }, ...[...landingContact.address, landingContact.phone ? `Telepon ${landingContact.phone}` : ''].filter(Boolean).map((text) => ({ text, size: 8, muted: true }))],
		[{ text: 'Invoice pelanggan', size: 13, bold: true }, ...(buys ? [] : [{ text: 'Nota pembelian', size: 9, muted: true }]), { text: row.invoice_number, size: 11, bold: true }, { text: wib(row.paid_at), size: 9 }]);
	out.rule();
	out.fields([['Nomor antrean', ticket], ['Jenis transaksi', buys ? 'Pelanggan membeli dari Safar' : 'Pelanggan menjual kepada Safar'], ['Rincian', `Versi ${row.version}`]],
		[['Pelanggan', row.customer_name ?? 'Tidak dicatat'], ...(row.customer_nik ? [['NIK', maskNik(row.customer_nik)] as [string, string]] : []), ...(row.customer_phone ? [['Telepon', row.customer_phone] as [string, string]] : [])],
		row.customer_address ? [['Alamat', row.customer_address]] : []);
	out.space(2);
	// Per item: the name with its group (karat from the purity, or the reference price row), net weight, price per gram, total.
	const lines = await versionLines(pool, row.version_id);
	const dash = '-';
	// Buying from stock: per item the quantity and the price per unit (per keping for logam mulia), not weight and gram.
	if (buys) out.table([{ title: 'No', width: 22, align: 'center' }, { title: 'Barang', width: 215 }, { title: 'Jumlah', width: 62, align: 'right' }, { title: 'Harga satuan', width: 88, align: 'right' }, { title: 'Total', width: 96.28, align: 'right' }],
		lines.map((line, index) => {
			const quantity = line.quantity && /^[1-9]\d*$/.test(line.quantity) ? BigInt(line.quantity) : null;
			const unitPrice = quantity && BigInt(line.amount_rupiah) % quantity === 0n ? (BigInt(line.amount_rupiah) / quantity).toString() : null;
			return [String(index + 1), line.stock_name ?? line.description, line.quantity ? `${line.quantity.replace('.', ',')} ${line.unit ?? ''}`.trim() : dash, unitPrice ? rupiah(unitPrice) : dash, rupiah(line.amount_rupiah)];
		}), { size: 9 });
	else out.table([{ title: 'No', width: 22, align: 'center' }, { title: 'Barang dan karat', width: 215 }, { title: 'Berat bersih', width: 62, align: 'right' }, { title: 'Harga per gram', width: 88, align: 'right' }, { title: 'Total', width: 96.28, align: 'right' }],
		lines.map((line, index) => {
			const weight = line.weight_grams ?? inspectionBasis(line.inspections).weight;
			const karat = karatOf(line.purity_percent);
			const group = line.karat ? `Perhiasan ${karatChoiceText(line.karat).toLowerCase()}` : karat ? `Perhiasan ${karat} karat` : line.price_label?.replace(/^Buyback /, '') ?? '';
			return [String(index + 1), group ? `${line.description} · ${group}` : line.description, weight ? `${weight.replace('.', ',')} g` : dash, line.per_gram_rupiah ? rupiah(line.per_gram_rupiah) : dash, rupiah(line.amount_rupiah)];
		}), { size: 9 });
	// An agreed amount other than the Harga acuan price (berat × harga per gram) is named, so the row does not look miscalculated.
	if (!buys) lines.forEach((line, index) => {
		if (line.formula_rupiah && line.formula_rupiah !== line.amount_rupiah)
			out.text(`Barang ${index + 1}: Harga acuan ${rupiah(line.formula_rupiah)}, disesuaikan menjadi ${rupiah(line.amount_rupiah)} sesuai rincian yang disetujui pelanggan.`, { size: 8 });
	});
	// No stamp-duty deduction: Safar bears it (P11). A purchase may carry one discount from the CS, shown between the
	// items' subtotal and the total.
	if (row.discount_rupiah !== '0') {
		out.row('Subtotal', rupiah((BigInt(row.total_rupiah) + BigInt(row.discount_rupiah)).toString()));
		out.row('Diskon', `- ${rupiah(row.discount_rupiah)}`);
	}
	out.row(buys ? 'Total dibayar pelanggan' : 'Total dibayarkan Safar kepada pelanggan', rupiah(row.total_rupiah), { bold: true, size: 11 });
	out.space(2);
	const account = !buys && row.method === 'transfer' && row.payout_account_number ? `${row.payout_bank} ${row.payout_account_number}, atas nama ${row.payout_account_name}`
		: buys && row.method === 'transfer' && row.safar_account_number ? `${row.safar_bank} ${row.safar_account_number}, atas nama ${row.safar_account_name}` : null;
	out.fields([['Status', 'Lunas'], ['Metode', row.method === 'transfer' ? `Transfer${row.reference ? `, ref. ${row.reference}` : ''}` : 'Tunai']],
		[['Dikonfirmasi Finance', wib(row.paid_at)], ...(account ? [['Rekening tujuan', account] as [string, string]] : [])]);
	// Selling: ownership and origin as the customer answered at intake, and the declaration they signed (K4).
	if (!buys) {
		out.space(4);
		out.text('Pernyataan asal barang', { bold: true, size: 10.5, gap: 2 });
		const origin = row.gold_origin === 'Beli' && (row.purchase_place || row.purchase_year) ? `Beli${row.purchase_place ? ` di ${row.purchase_place}` : ''}${row.purchase_year ? `, tahun ${row.purchase_year}` : ''}` : row.gold_origin;
		if (row.gold_ownership || origin) out.fields(row.gold_ownership ? [['Status kepemilikan', row.gold_ownership]] : [], origin ? [['Asal usul perolehan', origin]] : []);
		if (row.declaration) {
			out.text(row.declaration, { size: 8.5, gap: 2 });
			out.text(row.declared ? 'Pelanggan mencentang pernyataan ini pada persetujuan transaksi.' : 'Pernyataan tidak dicentang.', { size: 8.5 });
		}
	}
	out.space(6);
	// The printed invoice carries a physical meterai where the customer signs when its amount is above the stamp-duty
	// threshold (Rp5.000.000, UU 10/2020); Safar bears its cost.
	const stamped = needsStamp(row.total_rupiah);
	// The customer's box carries the signature drawn on the tablet for this version (one signature per session); Safar's are signed by hand.
	out.signBoxes(buys ? ['Disetujui oleh (pelanggan)', 'Diterima oleh (Safar Gold)', 'Diperiksa oleh'] : ['Disetujui oleh (pelanggan)', 'Dibayar oleh (Safar Gold)', 'Diperiksa oleh'], stamped ? 0 : null, tabletSigned(row), 58);
	if (stamped) out.text('Tempelkan meterai Rp10.000 pada kotak tanda tangan pelanggan. Bea meterai ditanggung Safar Gold.', { size: 8.5 });
	return { bytes: await out.done(), filename: `invoice-${row.invoice_number}.pdf` };
}

// The handover record (BAST) of a paid transaction, for the session's CS: who hands the items over to whom, the items
// of the paid version and the signed agreement it rests on. The customer's box carries the signature drawn on the
// tablet for that agreement (one signature per session, owner 2026-12-24); Safar's box is signed by hand when printed. Neutral layout: Safar's
// official BAST template has not been provided (the document does not say so).
export async function handoverPdf(pool: Pool, paymentId: string, ownerId: string | null) {
	if (!uuid.test(paymentId)) return null;
	const result = await pool.query(`SELECT r.id, r.invoice_number, r.direction, r.version_id, v.version, t.lane, t.number, s.customer_name, u.name AS cs_name,
		le.created_at AS paid_at, ag.signed_at, ag.signature, ag.desk_label
		FROM payment_requests r JOIN transaction_versions v ON v.id = r.version_id JOIN service_sessions s ON s.ticket_id = r.ticket_id JOIN queue_tickets t ON t.id = r.ticket_id
		JOIN "user" u ON u.id = s.owner_id
		JOIN LATERAL (SELECT e.action, e.created_at FROM payment_events e WHERE e.request_id = r.id ORDER BY e.sequence DESC LIMIT 1) le ON le.action = 'confirmed'
		LEFT JOIN LATERAL (SELECT dec.created_at AS signed_at, dec.signature, d.desk_label FROM sale_agreement_requests a JOIN sale_agreement_decisions dec ON dec.request_id = a.id AND dec.decision = 'agree'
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
	for (const line of await versionLines(pool, row.version_id)) out.row(line.description, '', { note: sells ? basis(line) : '' });
	out.rule();
	out.text(`Pembayaran transaksi ini dikonfirmasi Finance pada ${wib(row.paid_at)}. ${row.signed_at
		? `Rincian ini disetujui dan ditandatangani pelanggan pada persetujuan transaksi versi ${row.version} di tablet ${row.desk_label}, ${wib(row.signed_at)}.`
		: `Tidak ada persetujuan bertanda tangan di tablet untuk rincian versi ${row.version}.`}`, { size: 10 });
	out.space(16);
	out.signBoxes([sells ? 'Yang menyerahkan (pelanggan)' : 'Yang menyerahkan (Safar Gold)', sells ? 'Yang menerima (Safar Gold)' : 'Yang menerima (pelanggan)'], null, tabletSigned(row, sells ? 0 : 1));
	return { bytes: await out.done(), filename: `bast-${ticket}-${row.invoice_number}.pdf` };
}

const kinds: Record<string, string> = { magnet: 'Magnet', weight: 'Berat', water: 'Timbangan air', xrf: 'XRF', pmv: 'PMV' };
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
		     'photo_source', (SELECT ph.source FROM item_photos ph WHERE ph.note_id = n.id ORDER BY ph.created_at DESC, ph.id DESC LIMIT 1)) ORDER BY n.phase, ${checkOrderSql('n.kind')})
		  FROM (SELECT DISTINCT ON (phase, kind) * FROM inspection_notes WHERE item_id = i.id ORDER BY phase, kind, created_at DESC, id DESC) n
		  JOIN "user" a ON a.id = n.actor_id), '[]'::jsonb) AS checks,
		-- The checklist keeps the purity per phase apart from the notes: the latest one of each phase, with who set it.
		COALESCE((SELECT jsonb_agg(jsonb_build_object('phase', pa.phase, 'purity_percent', pa.purity_percent::text, 'karat', pa.karat, 'created_at', pa.created_at, 'actor', pu.name) ORDER BY pa.phase)
		  FROM (SELECT DISTINCT ON (phase) * FROM item_purity_assessments WHERE item_id = i.id ORDER BY phase, created_at DESC, id DESC) pa
		  JOIN "user" pu ON pu.id = pa.actor_id), '[]'::jsonb) AS purities
		FROM service_items i WHERE i.ticket_id = $1 AND i.removed_at IS NULL ORDER BY i.created_at, i.id`, [ticketId])).rows;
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
		// The item's name stays with its photos (or its first line).
		out.room(item.photos.length ? 204 : 60);
		out.rule();
		out.text(item.description, { bold: true, size: 12, gap: 6 });
		if (item.photos.length) out.photos(await Promise.all(item.photos.map(async (id: string, index: number) => ({ image: await image(id), caption: `Foto barang ${index + 1}` }))));
		if (!item.checks.length) { out.text('Belum ada pemeriksaan yang dicatat.', { size: 9 }); continue; }
		const purities = item.purities as { phase: string; purity_percent: string | null; karat: string | null; created_at: string; actor: string }[];
		// Each phase's purity follows that phase's checks.
		const purityRow = (phase: string) => {
			const purity = purities.find((entry) => entry.phase === phase);
			if (!purity) return;
			// A Kadar final picked as a karat is printed as that karat; a percent keeps its karat beside it.
			const karat = karatOf(purity.purity_percent);
			out.row(phase === 'initial' ? 'Pemeriksaan awal: Estimasi kadar' : 'Validasi ulang: Kadar final',
				purity.karat ? karatChoiceText(purity.karat) : `${decimal(purity.purity_percent!)}%${karat !== null ? ` · ${karat} karat` : ''}`,
				{ note: `Dicatat ${purity.actor}, ${wib(purity.created_at)}` });
		};
		// Logam mulia is checked once (owner, 2026-12-25), so its report names no first and second check, and its weight is the
		// one on the packaging; an item validated before that prints as it was recorded.
		const once = row.lane === 'lm' && item.checks.some((check: { kind: string }) => check.kind === 'pmv') && !item.checks.some((check: { phase: string }) => check.phase === 'validation');
		for (const [index, check] of item.checks.entries()) {
			if (index > 0 && item.checks[index - 1].phase !== check.phase) purityRow(item.checks[index - 1].phase);
			const value = check.status === 'pending' ? 'Sedang diperiksa'
				: check.kind === 'weight' && check.weight_grams ? `${decimal(check.weight_grams)} gram`
				: check.kind === 'xrf' && check.purity_percent ? `${decimal(check.purity_percent)}%`
				: check.kind === 'pmv' ? check.customer_result
				: 'Dicatat';
			const note = [check.kind === 'pmv' ? '' : check.customer_result, check.status === 'recorded' ? `Dicatat ${check.actor}, ${wib(check.created_at)}` : ''].filter(Boolean).join('. ');
			out.row(`${once ? 'Pemeriksaan' : check.phase === 'initial' ? 'Pemeriksaan awal' : 'Validasi ulang'}: ${kinds[check.kind]}${once && check.kind === 'weight' ? ' (kemasan atau sertifikat)' : ''}`, value, { note, keep: check.photo_id ? 132 : 0 });
			if (check.photo_id) out.photos([{ image: await image(check.photo_id), caption: `${check.photo_source === 'camera' ? 'Foto kamera alat' : 'Foto unggahan CS'}: ${kinds[check.kind]}` }], 110);
		}
		purityRow(item.checks[item.checks.length - 1].phase);
	}
	out.space(6);
	out.text('Hasil pada laporan ini dicatat oleh CS saat pelayanan. Foto saat hasil ditetapkan ditampilkan bila diambil: foto kamera alat diambil otomatis dari kamera di atas alat, foto unggahan CS diambil CS secara manual.', { size: 9 });
	return { bytes: await out.done(), filename: `laporan-hasil-uji-${ticket}.pdf` };
}

// Finance opens the check report of a buyback that came to it as a payment request (owner 2026-12-24): what the amount
// it pays rests on. Any other session, and a purchase from stock (which has no checks), stays closed to Finance.
export async function financeReportPdf(pool: Pool, ticketId: string) {
	if (!uuid.test(ticketId)) return null;
	const sent = await pool.query("SELECT 1 FROM payment_requests WHERE ticket_id = $1 AND direction = 'pay' LIMIT 1", [ticketId]);
	return sent.rowCount ? reportPdf(pool, ticketId, null) : null;
}

const grams = (value: string) => Number(value).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const purityText = (value: string) => karatWithPercent(value, Number(value).toLocaleString('id-ID', { maximumFractionDigits: 3 }));
const longDate = (value: string) => new Date(`${value.slice(0, 10)}T00:00:00Z`).toLocaleDateString('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });

// The handover form of Serah terima pengolahan, for admins: the header grid, the items with their purity, weight,
// amount and estimated fine weight, the totals, and the result (filled once recorded, otherwise blank lines to fill by
// hand), closed by the two parties' signatures. The layout follows Safar's own handover form.
export async function processingHandoverPdf(pool: Pool, id: string) {
	const handover = await getProcessingHandover(pool, id);
	if (!handover) return null;
	const { doc, out } = await start(`Serah terima ${handover.number}`, `Safar Gold. Form serah terima ${handover.number}. Ref. ${handover.id}`);
	const blank = '______________';
	const createdOn = new Date(handover.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
	out.text('Safar Gold', { size: 11, bold: true, gap: 0, color: rgb(0.44, 0.32, 0.04) });
	out.text('Form serah terima barang untuk pengolahan', { size: 15, bold: true, gap: 2 });
	out.text('Dokumen serah terima internal', { size: 9, gap: 10, color: rgb(0.35, 0.37, 0.4) });
	if (handover.status === 'cancelled') out.text(`DIBATALKAN ${new Date(handover.cancelled_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'long', timeStyle: 'short' })} WIB oleh ${handover.cancelled_by_name}: ${handover.cancel_reason}`, { size: 10, bold: true, color: rgb(0.7, 0.15, 0.12) });
	const half = out.width / 2;
	const grid = [{ width: 112, label: true }, { width: half - 112 }, { width: 112, label: true }, { width: half - 112 }];
	out.table(grid, [
		['No. dokumen', handover.number, 'Tanggal', longDate(createdOn)],
		['Pihak penyerah', handover.giver_name, 'Pihak penerima', handover.receiver_name],
		['Keperluan', handover.purpose, 'Jumlah data', `${handover.item_count} barang`],
		['No. segel/kemasan', handover.seal_number ?? blank, 'Jumlah kemasan', handover.package_count ? String(handover.package_count) : blank]
	], { size: 9 });
	out.text('Dengan ini pihak penyerah menyerahkan barang kepada pihak penerima untuk dilakukan proses pengolahan, dengan rincian sebagai berikut:', { size: 9, gap: 6 });
	const totals = { weight: handover.total_weight, estimate: handover.total_estimate, amount: handover.total_amount };
	out.table([
		{ title: 'No.', width: 22, align: 'center' }, { title: 'Asal', width: 70 }, { title: 'Barang', width: 117 }, { title: 'Kadar', width: 66, align: 'center' },
		{ title: 'Gramasi (gram)', width: 52, align: 'right' }, { title: 'Total transaksi', width: 86, align: 'right' }, { title: 'Estimasi pemurnian (gram)', width: out.width - 413, align: 'right' }
	], handover.items.map((item: { position: number; source_label: string; description: string; purity_percent: string; weight_grams: string; amount_rupiah: string; estimate_grams: string }) =>
		[String(item.position), item.source_label, item.description, purityText(item.purity_percent), grams(item.weight_grams), rupiah(item.amount_rupiah), grams(item.estimate_grams)]),
	{ total: ['', '', 'Total', '', grams(totals.weight), rupiah(totals.amount), grams(totals.estimate)] });
	out.text('Ringkasan serah terima', { size: 10, bold: true, gap: 4 });
	out.table(grid, [
		['Total gramasi', `${grams(totals.weight)} gram`, 'Estimasi pemurnian', `${grams(totals.estimate)} gram`],
		['Total nilai transaksi', rupiah(totals.amount), 'Jumlah data', `${handover.item_count} barang`]
	], { size: 9 });
	out.text(`Catatan: estimasi pemurnian adalah perkiraan awal dari berat dan kadar hasil pemeriksaan (gramasi × kadar). Hasil akhir mengikuti hasil timbang dan kadar aktual setelah proses pengolahan. Setiap selisih wajib dicatat dan dikonfirmasi oleh kedua pihak.${handover.note ? ` ${handover.note}` : ''}`, { size: 8.5, gap: 6 });
	const done = handover.status === 'done';
	const difference = done ? Number(handover.fine_weight) - Number(totals.estimate) : null;
	out.table(grid, [
		['Tanggal selesai', done ? longDate(handover.finished_on) : blank, 'Berat hasil murni aktual', done ? `${grams(handover.fine_weight)} gram` : `${blank} gram`],
		['Selisih vs estimasi', difference === null ? `${blank} gram` : `${difference > 0 ? '+' : ''}${difference.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} gram`, 'Keterangan', done ? handover.result_note ?? '-' : blank]
	], { size: 9 });
	out.text('Form ini dibuat sebagai bukti serah terima dan tanggung jawab atas barang yang diserahkan untuk proses pengolahan. Dengan menandatangani dokumen ini, kedua pihak menyatakan bahwa data dan barang telah diperiksa serta disepakati pada saat serah terima.', { size: 8.5, gap: 10 });
	out.signNames([['Yang menyerahkan,', handover.giver_name], ['Yang menerima,', handover.receiver_name]]);
	return { bytes: await out.done(), filename: `serah-terima-${handover.number}.pdf` };
}
