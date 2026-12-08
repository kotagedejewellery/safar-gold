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
	}]
});
