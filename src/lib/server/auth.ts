import { betterAuth } from 'better-auth';
import { APIError, createAuthEndpoint, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { deleteSessionCookie } from 'better-auth/cookies';
import { admin } from 'better-auth/plugins';
import { adminAc, userAc } from 'better-auth/plugins/admin/access';
import { Pool } from 'pg';

export const authPool = new Pool({ connectionString: process.env.DATABASE_URL ?? 'postgresql://127.0.0.1:1/unconfigured' });

export const auth = betterAuth({
	database: authPool,
	emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 },
	rateLimit: { enabled: true },
	plugins: [admin({ roles: { admin: adminAc, user: userAc, cs: userAc, finance: userAc, kiosk: userAc, customer_tablet: userAc } }), {
		id: 'kiosk-sign-out',
		endpoints: {
			kioskSignOut: createAuthEndpoint('/kiosk-sign-out', { method: 'POST', requireHeaders: true }, async (ctx) => {
				const session = await getSessionFromCtx(ctx, { disableCookieCache: true });
				// Kiosks and desk tablets sign out on the device with their own account password.
				if (!session || (session.user.role !== 'kiosk' && session.user.role !== 'customer_tablet')) throw new APIError('UNAUTHORIZED');
				const attempt = await authPool.query(`INSERT INTO kiosk_logout_attempts (user_id, attempts, window_started_at)
					VALUES ($1, 1, now()) ON CONFLICT (user_id) DO UPDATE SET
					attempts = CASE WHEN kiosk_logout_attempts.window_started_at <= now() - interval '1 minute' THEN 1 ELSE kiosk_logout_attempts.attempts + 1 END,
					window_started_at = CASE WHEN kiosk_logout_attempts.window_started_at <= now() - interval '1 minute' THEN now() ELSE kiosk_logout_attempts.window_started_at END
					WHERE kiosk_logout_attempts.window_started_at <= now() - interval '1 minute' OR kiosk_logout_attempts.attempts < 5
					RETURNING attempts`, [session.user.id]);
				if (!attempt.rowCount) throw new APIError('TOO_MANY_REQUESTS', { message: 'Too many attempts' });
				const password = (ctx.body as { password?: unknown } | undefined)?.password;
				if (typeof password !== 'string' || password.length > 128 || !password) throw new APIError('BAD_REQUEST', { message: 'Invalid password' });
				const account = await ctx.context.internalAdapter.findCredentialAccount(session.user.id);
				if (!account?.password || !await ctx.context.password.verify({ hash: account.password, password })) throw new APIError('BAD_REQUEST', { message: 'Invalid password' });
				const client = await authPool.connect();
				try {
					await client.query('BEGIN');
					await client.query("SELECT pg_advisory_xact_lock(hashtextextended('kiosk:' || $1, 0))", [session.user.id]);
					if (session.user.role === 'kiosk' && (await client.query('SELECT 1 FROM kiosk_pending_tickets WHERE user_id = $1', [session.user.id])).rowCount) throw new APIError('CONFLICT', { message: 'Kiosk ticket awaiting completion' });
					const removed = await client.query('DELETE FROM "session" WHERE id = $1 AND "userId" = $2 AND "expiresAt" > now()', [session.session.id, session.user.id]);
					if (!removed.rowCount) throw new APIError('UNAUTHORIZED');
					await client.query('COMMIT');
				} catch (error) { await client.query('ROLLBACK'); throw error; }
				finally { client.release(); }
				deleteSessionCookie(ctx);
				return ctx.json({ success: true });
			})
		},
		hooks: { before: [{
			matcher: (ctx) => ['/sign-out', '/revoke-session', '/revoke-sessions'].includes(ctx.path ?? ''),
			handler: createAuthMiddleware(async (ctx) => {
				const session = await getSessionFromCtx(ctx, { disableCookieCache: true });
				if (session?.user.role === 'kiosk') throw new APIError('FORBIDDEN', { message: 'Use kiosk logout' });
				// A desk tablet cannot be signed out by a customer tap: staff use the password-checked device logout.
				if (session?.user.role === 'customer_tablet') throw new APIError('FORBIDDEN', { message: 'Use device logout' });
			})
		}] }
	}, {
		// Akun saya: staff change their own name, and their sign-in email after giving their current password. A changed
		// email signs the account out everywhere else. Kiosks and desk tablets are changed by an admin in Pengguna.
		id: 'own-account',
		rateLimit: [{ pathMatcher: (path) => path === '/own-account', window: 60, max: 10 }],
		endpoints: {
			updateOwnAccount: createAuthEndpoint('/own-account', { method: 'POST', requireHeaders: true }, async (ctx) => {
				const session = await getSessionFromCtx(ctx, { disableCookieCache: true });
				if (!session || !['admin', 'cs', 'finance'].includes((session.user as { role?: string | null }).role ?? '')) throw new APIError('UNAUTHORIZED');
				const body = (ctx.body ?? {}) as Record<string, unknown>;
				const name = typeof body.name === 'string' ? body.name.trim() : '', email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
				if (!name || name.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new APIError('BAD_REQUEST', { code: 'INVALID_ACCOUNT', message: 'Invalid account' });
				const emailChanged = email !== session.user.email.toLowerCase();
				if (emailChanged) {
					const account = await ctx.context.internalAdapter.findCredentialAccount(session.user.id);
					if (typeof body.password !== 'string' || !body.password || body.password.length > 128 || !account?.password || !await ctx.context.password.verify({ hash: account.password, password: body.password })) {
						throw new APIError('BAD_REQUEST', { code: 'INVALID_PASSWORD', message: 'Invalid password' });
					}
				}
				const client = await authPool.connect();
				try {
					await client.query('BEGIN');
					if (emailChanged) {
						// One change of a given address at a time, so two accounts never take it in different letter cases.
						await client.query("SELECT pg_advisory_xact_lock(hashtextextended('account-email:' || $1, 0))", [email]);
						if ((await client.query('SELECT 1 FROM "user" WHERE lower(email) = $1 AND id <> $2', [email, session.user.id])).rowCount) throw new APIError('CONFLICT', { code: 'EMAIL_TAKEN', message: 'Email taken' });
						await client.query('UPDATE "user" SET name = $2, email = $3, "updatedAt" = now() WHERE id = $1', [session.user.id, name, email]);
						await client.query('DELETE FROM "session" WHERE "userId" = $1 AND id <> $2', [session.user.id, session.session.id]);
					} else await client.query('UPDATE "user" SET name = $2, "updatedAt" = now() WHERE id = $1', [session.user.id, name]);
					await client.query('COMMIT');
				} catch (error) { await client.query('ROLLBACK'); throw error; }
				finally { client.release(); }
				return ctx.json({ name, email, emailChanged });
			})
		}
	}]
});
