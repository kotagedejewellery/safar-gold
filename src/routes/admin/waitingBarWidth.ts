export function waitingBarWidth(waiting: number, lanes: ReadonlyArray<{ waiting: number }>): number {
	const max = Math.max(0, ...lanes.map((lane) => lane.waiting));
	return max === 0 ? 0 : (waiting / max) * 100;
}
