import { beforeEach, expect, it, vi } from 'vitest';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../../../lib/server/auth', () => ({ authPool: { query } }));
import { GET } from './+server';

beforeEach(() => query.mockReset());

it('returns unavailable without exposing database errors when a query fails', async () => {
	query.mockRejectedValue(new Error('private database details'));
	const response = await GET({} as Parameters<typeof GET>[0]);
	expect(response.status).toBe(503);
	expect(response.headers.get('cache-control')).toBe('no-store');
	query.mockReset();
	expect(await response.text()).toBe('unavailable');
});

it('reports readiness only when both database queries succeed', async () => {
	query.mockResolvedValue({});
	const response = await GET({} as Parameters<typeof GET>[0]);
	expect(response.status).toBe(200);
	expect(query).toHaveBeenCalledTimes(2);
});
