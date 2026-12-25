import { randomUUID } from 'node:crypto';
import { authPool } from './auth';
import { addInspectionNote } from './inspection';
import { saveItemPurity } from './item-pricing';

// Test fixture: an item's whole second check as the CS records it, the four checks and then its Kadar final.
export async function validateItem(ticketId: string, actorId: string, itemId: string, karat = 'K18', weight = '1.10') {
	for (const kind of ['magnet', 'weight', 'xrf', 'water'] as const) {
		await addInspectionNote(authPool, ticketId, actorId, { id: randomUUID(), itemId, phase: 'validation', kind, status: 'recorded', note: 'Dicatat', weight_grams: kind === 'weight' ? weight : null });
	}
	await saveItemPurity(authPool, ticketId, actorId, { id: randomUUID(), itemId, phase: 'validation', karat });
}
