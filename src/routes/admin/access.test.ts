import { describe, expect, it, vi } from 'vitest';

const getSession = vi.hoisted(() => vi.fn());
vi.mock('../../lib/server/auth', () => ({ auth: { api: { getSession } } }));
import { load } from './+layout.server';

const event = { request: new Request('http://localhost/admin') } as Parameters<typeof load>[0];

describe('operational access', () => {
	it('redirects a visitor without a session', async () => {
		getSession.mockResolvedValueOnce(null);
		await expect(load(event)).rejects.toMatchObject({ status: 303, location: '/login' });
	});
	it('rejects an account without an operational role', async () => {
		getSession.mockResolvedValueOnce({ user: { name: 'Example', role: 'user' } });
		await expect(load(event)).rejects.toMatchObject({ status: 403 });
	});
	it.each(['admin', 'cs', 'finance'])('allows the %s role', async (role) => {
		getSession.mockResolvedValueOnce({ user: { name: 'Example', email: 'contoh@example.test', role } });
		await expect(load(event)).resolves.toEqual({ user: { name: 'Example', email: 'contoh@example.test', role } });
	});
});
