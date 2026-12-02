import { describe, expect, it } from 'vitest';
import { latestInspectionNotes, type InspectionNote } from './inspection-summary';

describe('latest inspection notes', () => {
	it('keeps the newest entry independently for each item, phase and kind', () => {
		const entry = (id: string, item_id: string, phase: string, kind: string, status: string): InspectionNote => ({ id, item_id, phase, kind, status, note: '', created_at: '' });
		const notes = [entry('1', 'a', 'initial', 'xrf', 'pending'), entry('2', 'a', 'initial', 'xrf', 'recorded'), entry('3', 'a', 'validation', 'xrf', 'recorded'), entry('4', 'b', 'initial', 'xrf', 'recorded'), entry('5', 'a', 'initial', 'weight', 'recorded')];
		const summary = latestInspectionNotes(notes);
		expect(summary.get('a')?.map((note) => [note.id, note.status])).toEqual([['1', 'pending'], ['3', 'recorded'], ['5', 'recorded']]);
		expect(summary.get('b')?.map((note) => note.id)).toEqual(['4']);
		expect(latestInspectionNotes([]).size).toBe(0);
	});
});
