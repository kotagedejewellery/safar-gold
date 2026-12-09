import { building, dev } from '$app/env';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { auth, authPool } from './lib/server/auth';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';

export const init: ServerInit = async () => {
	if (building) return;
	const { scheduleEnabled } = await import('./lib/server/market-schedule');
	if (!scheduleEnabled(dev, process.env.MARKET_PRICES_SCHEDULE)) return;
	const { startMarketSchedule } = await import('./lib/server/market-runner');
	startMarketSchedule(authPool);
};

export const handle: Handle = ({ event, resolve }) =>
	svelteKitHandler({ event, resolve, auth, building });
