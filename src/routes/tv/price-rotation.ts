export function nextPriceIndex(index: number, count: number) {
	return count > 0 ? (index + 1) % count : 0;
}
