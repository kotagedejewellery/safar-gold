// A drawn signature is kept as strokes of [x, y] points on a 1000 x 400 pad, so it can be checked on the server,
// shown as SVG on screen and drawn as vector lines in a PDF.
export const signatureWidth = 1000, signatureHeight = 400;
export type Signature = [number, number][][];

const minLength = 150, maxStrokes = 60, maxPoints = 4000;

function strokeLength(stroke: [number, number][]) {
	let total = 0;
	for (let i = 1; i < stroke.length; i++) total += Math.hypot(stroke[i][0] - stroke[i - 1][0], stroke[i][1] - stroke[i - 1][1]);
	return total;
}

// The total drawn length; a dot or a short dash does not count as a signature.
export const signatureLength = (strokes: Signature) => strokes.reduce((sum, stroke) => sum + strokeLength(stroke), 0);

// Returns the strokes when the value is a valid, non-trivial signature, otherwise null.
export function parseSignature(value: unknown): Signature | null {
	let strokes: unknown;
	try { strokes = typeof value === 'string' ? JSON.parse(value) : value; } catch { return null; }
	if (!Array.isArray(strokes) || strokes.length < 1 || strokes.length > maxStrokes) return null;
	let points = 0;
	for (const stroke of strokes) {
		if (!Array.isArray(stroke) || stroke.length < 1) return null;
		points += stroke.length;
		if (points > maxPoints) return null;
		for (const point of stroke) {
			if (!Array.isArray(point) || point.length !== 2) return null;
			const [x, y] = point;
			if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x > signatureWidth || y < 0 || y > signatureHeight) return null;
		}
	}
	return signatureLength(strokes as Signature) >= minLength ? strokes as Signature : null;
}

// One SVG path for all strokes, in pad coordinates.
export const signaturePath = (strokes: Signature) =>
	strokes.map((stroke) => stroke.length === 1 ? `M${stroke[0][0]} ${stroke[0][1]}h1` : `M${stroke.map(([x, y]) => `${x} ${y}`).join('L')}`).join('');
