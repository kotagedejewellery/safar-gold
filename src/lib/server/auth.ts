import { betterAuth } from 'better-auth';
import { admin } from 'better-auth/plugins';
import { adminAc, userAc } from 'better-auth/plugins/admin/access';
import { Pool } from 'pg';

export const authPool = new Pool({ connectionString: process.env.DATABASE_URL ?? 'postgresql://127.0.0.1:1/unconfigured' });

export const auth = betterAuth({
	database: authPool,
	emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 },
	rateLimit: { enabled: true },
	plugins: [admin({ roles: { admin: adminAc, user: userAc, cs: userAc, finance: userAc, kiosk: userAc } })]
});
