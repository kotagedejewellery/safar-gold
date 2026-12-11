// Camera photos are usually several MB; the server takes JPEG or PNG up to 1 MiB. A JPEG or PNG already within the
// limit is sent as it is; anything else the browser can open is redrawn as a JPEG, longest side 1600 px, stepping the
// size and quality down until it fits.
export const photoLimit = 1048576;
const steps = [[1600, 0.85], [1600, 0.7], [1200, 0.7], [1000, 0.6]] as const;

export type PreparedPhoto = { bytes: ArrayBuffer; type: 'image/jpeg' | 'image/png' };

function signatureMatches(bytes: ArrayBuffer, type: string) {
	const head = new Uint8Array(bytes);
	const expected = type === 'image/png' ? [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] : [0xff, 0xd8, 0xff];
	return expected.every((value, index) => head[index] === value);
}

export async function preparePhoto(file: File): Promise<PreparedPhoto | null> {
	if ((file.type === 'image/jpeg' || file.type === 'image/png') && file.size > 0 && file.size <= photoLimit) {
		const bytes = await file.arrayBuffer();
		return signatureMatches(bytes, file.type) ? { bytes, type: file.type } : null;
	}
	if (!file.type.startsWith('image/')) return null;
	let bitmap: ImageBitmap;
	try { bitmap = await createImageBitmap(file); } catch { return null; }
	try {
		for (const [side, quality] of steps) {
			const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
			const canvas = document.createElement('canvas');
			canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
			canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
			const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
			if (blob && blob.size <= photoLimit) return { bytes: await blob.arrayBuffer(), type: 'image/jpeg' };
		}
		return null;
	} finally { bitmap.close(); }
}
