import { authPool, auth } from './auth';
import { customerView, tabletToken } from './customer-pairing';
import { cancelledServicePrompt, serviceReviewPrompt } from './service-reviews';

// The signed-in desk tablet, its desk label and the service currently placed at that desk; with no service placed,
// the review request for the service just completed there ({ review }) or a goodbye after a cancelled one ({ cancelled }).
export async function tabletState(headers: Headers) {
	const session = await auth.api.getSession({ headers });
	if (!session) return { status: 'signed-out' as const };
	if (session.user.role !== 'customer_tablet') return { status: 'forbidden' as const };
	const desk = await authPool.query('SELECT k.label FROM customer_tablets t JOIN service_desks k ON k.id = t.desk_id WHERE t.user_id = $1', [session.user.id]);
	const token = tabletToken(session.user.id);
	return { status: 'ready' as const, userId: session.user.id, token, desk: (desk.rows[0]?.label as string | undefined) ?? null, view: (await customerView(authPool, token)) ?? (await serviceReviewPrompt(authPool, token)) ?? (await cancelledServicePrompt(authPool, token)) };
}
