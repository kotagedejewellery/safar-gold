// The drawn logam mulia bar (Beli LM): its face size follows the weight, from the proportions of minted bars
// (width × height in mm), interpolated on a log scale between the anchors and held at the ends.
const anchors: [number, number, number][] = [
	[0.5, 8, 13], [1, 9, 15], [2, 11, 18], [5, 15, 25], [10, 18, 31], [25, 23, 40], [50, 28, 50], [100, 31, 55], [250, 40, 75], [500, 50, 95], [1000, 60, 115]
];

export function barSize(weight: string | number, scale = 4) {
	const grams = Number(weight);
	const value = Number.isFinite(grams) && grams > 0 ? grams : 5;
	let [w, h] = [anchors[0][1], anchors[0][2]];
	if (value >= anchors[anchors.length - 1][0]) [w, h] = [anchors[anchors.length - 1][1], anchors[anchors.length - 1][2]];
	else for (let i = 0; i < anchors.length - 1; i++) {
		const [g0, w0, h0] = anchors[i], [g1, w1, h1] = anchors[i + 1];
		if (value >= g0 && value <= g1) {
			const t = (Math.log(value) - Math.log(g0)) / (Math.log(g1) - Math.log(g0));
			[w, h] = [w0 + (w1 - w0) * t, h0 + (h1 - h0) * t];
			break;
		}
	}
	return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

// "5" → "5 gr", "0.5" → "0,5 gr".
export const barWeightLabel = (weight: string | number) => `${String(weight).replace('.', ',')} gr`;

// The bars for a list of sizes and keping, in order, at most `max`; the rest is counted.
export function barsFor(lines: { weight: string | null | undefined; quantity: string | number | null | undefined }[], max = 8) {
	const all: string[] = [];
	for (const line of lines) {
		if (!line.weight) continue;
		const count = Math.max(0, Math.floor(Number(line.quantity ?? 1)) || 0);
		for (let i = 0; i < count; i++) all.push(line.weight);
	}
	return { bars: all.slice(0, max), more: Math.max(0, all.length - max), total: all.length };
}
