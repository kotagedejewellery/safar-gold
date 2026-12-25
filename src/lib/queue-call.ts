// A called customer who has not come: after REMIND_SECONDS the CS is reminded to recall the number, and after
// ABSENT_AFTER_RECALLS recalls the number may be marked absent. Nothing happens by itself.
export const REMIND_SECONDS = 120;
export const ABSENT_AFTER_RECALLS = 2;

/** Seconds since the last call or recall: the server's count at load time plus the time since that load. */
export function waitedSeconds(calledSecondsAgo: number | null | undefined, loadedAt: number, now: number) {
	return calledSecondsAgo == null ? null : calledSecondsAgo + Math.max(0, Math.floor((now - loadedAt) / 1000));
}

/** "Dipanggil 3×, terakhir 2 menit lalu" for a number called once and recalled twice; from an hour on, in hours. */
export function callSummary(recallCount: number | null | undefined, seconds: number | null) {
	const times = 1 + (recallCount ?? 0);
	const ago = seconds === null ? '' : seconds < 60 ? ', baru saja' : seconds < 3600 ? `, terakhir ${Math.floor(seconds / 60)} menit lalu` : `, terakhir ${Math.floor(seconds / 3600)} jam lalu`;
	return `Dipanggil ${times}×${ago}`;
}

/** Why a new call was refused: the CS still has a customer on the way or at the desk (one customer at a time). */
export const callRefusalText: Record<string, string> = {
	CALLER_AWAITING_CUSTOMER: 'Nomor yang Anda panggil sebelumnya belum dimulai. Mulai sesinya saat pelanggan tiba, panggil ulang, atau tandai tidak hadir, lalu panggil nomor berikutnya.',
	CALLER_SERVING: 'Anda masih melayani pelanggan di meja. Selesaikan atau batalkan pelayanan itu, atau tekan "Selesai di meja" pada sesinya, lalu panggil nomor berikutnya.',
	CALLER_WITHOUT_DESK: 'Pilih meja Anda di dashboard terlebih dahulu, supaya TV menyebut meja yang dituju pelanggan.'
};
