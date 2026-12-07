// A desk placement counts only on the service day (WIB) it was made. A session left at a desk from an
// earlier day no longer shows on the customer tablet or keeps the desk busy; the row itself is not changed.
export const placedToday = (alias: string) =>
	`(${alias}.released_at IS NULL AND ${alias}.assigned_at >= (((now() AT TIME ZONE 'Asia/Jakarta')::date)::timestamp AT TIME ZONE 'Asia/Jakarta'))`;
