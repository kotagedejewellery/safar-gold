// Finance alarm: which pending payment requests are new since the last poll. A resubmission is a new request id,
// so it rings again. The first poll only records what already waits (null = no baseline yet).
export function trackPending(known: ReadonlySet<string> | null, unseen: readonly string[], pending: readonly string[]) {
	const now = new Set(pending);
	const fresh = known ? pending.filter((id) => !known.has(id)) : [];
	// Requests no longer pending (confirmed, cancelled) stop counting as unseen.
	return { known: now, fresh, unseen: [...unseen.filter((id) => now.has(id)), ...fresh.filter((id) => !unseen.includes(id))] };
}
