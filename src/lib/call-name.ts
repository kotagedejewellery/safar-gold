// The name a customer is greeted by ("Bu Rina"), typed at the kiosk. Letters, spaces, full stops and apostrophes;
// spaces are tidied; at most 30 characters. Shared by the kiosk form and the server.
export const CALL_NAME_MAX = 30;
export const normalizeCallName = (value: string) => value.normalize('NFC').replace(/\s+/g, ' ').trim();
export function callNameProblem(value: string): 'empty' | 'long' | 'characters' | null {
	const name = normalizeCallName(value);
	if (!name) return 'empty';
	if ([...name].length > CALL_NAME_MAX) return 'long';
	if (!/^\p{L}[\p{L}\p{M} .'’]*$/u.test(name)) return 'characters';
	return null;
}
