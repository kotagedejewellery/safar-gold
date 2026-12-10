import { requireAdmin } from '../../../lib/server/admin-auth';
import type { PageServerLoad } from './$types';

// Customer reviews of completed services are for admins only; CS do not see their own or others' scores here.
export const load: PageServerLoad = async ({ request, setHeaders }) => {
	await requireAdmin(request);
	setHeaders({ 'cache-control': 'private, no-store' });
	const [{ authPool }, { serviceReviewRecap }] = await Promise.all([import('../../../lib/server/auth'), import('../../../lib/server/service-reviews')]);
	return serviceReviewRecap(authPool);
};
