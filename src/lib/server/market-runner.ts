import type { Pool } from 'pg';
import { isConfigured, refreshMarketSource } from './market-prices';
import { currentSlot, marketSources } from './market-schedule';

let started = false;

/**
 * Checks once a minute whether a market slot is due and fetches it (see scheduleEnabled for where this runs).
 * A source without an API key is skipped.
 */
export function startMarketSchedule(pool: Pool) {
	if (started) return;
	started = true;
	let running = false;
	const tick = async () => {
		if (running) return;
		running = true;
		try {
			for (const source of marketSources) {
				const slot = currentSlot(source, new Date());
				if (!slot || !isConfigured(source)) continue;
				try {
					const result = await refreshMarketSource(pool, source, { trigger: 'schedule', slotStart: slot });
					// Only fetches are logged (never prices or keys); skipped minutes stay silent.
					if (result.status === 'ok') console.log('[market] schedule ok', { source });
					else if (result.status === 'failed') console.error('[market] schedule', { source, errorType: result.error_type });
				} catch (error) {
					console.error('[market] schedule', { source, errorType: error instanceof Error ? error.name : typeof error });
				}
			}
		} finally { running = false; }
	};
	setTimeout(() => void tick(), 15_000).unref();
	setInterval(() => void tick(), 60_000).unref();
}
