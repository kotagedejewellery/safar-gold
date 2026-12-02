import { describe, expect, it } from 'vitest';
import { yoga } from './graphql';

describe('GraphQL', () => {
	it('responds to a valid service query', async () => {
		const response = await yoga.fetch('http://localhost/api/graphql', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ query: '{ service }' })
		});
		expect(await response.json()).toEqual({ data: { service: 'Safar Gold' } });
	});

	it('rejects unknown fields', async () => {
		const response = await yoga.fetch('http://localhost/api/graphql', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ query: '{ unknownField }' })
		});
		const body = await response.json();
		expect(body.errors).toHaveLength(1);
		expect(body.data).toBeUndefined();
	});
});
