// The rule for saving a customer's NIK, shared by the CS form and the API: empty, or 16 digits not starting with 0
// (a NIK opens with a province code from 11 to 94). Searching keeps accepting any 16 digits so older entries stay findable.
export function nikProblem(nik: string): string | null {
	if (!nik) return null;
	if (!/^\d+$/.test(nik)) return 'NIK hanya berisi angka.';
	if (nik.length !== 16) return `NIK harus 16 digit; yang diisi ${nik.length} digit.`;
	if (nik.startsWith('0')) return 'NIK tidak diawali angka 0. Periksa kembali dari KTP.';
	return null;
}
