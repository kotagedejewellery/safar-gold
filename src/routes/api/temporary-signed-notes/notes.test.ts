import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { auth, authPool } from '../../../lib/server/auth';
import { GET, POST } from './+server';

const local = ['postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55440/safar_system_local', 'postgresql://safar_system_local:safar_system_local_only@127.0.0.1:55441/safar_system_local'].includes(process.env.DATABASE_URL ?? '');
describe.skipIf(!local)('temporary signed notes', () => {
	afterAll(async () => { await authPool.end(); });
	it('stores private session documents and safely resolves uncertain uploads', async () => {
		const ids: string[] = [], cookies: string[] = [], ticket = randomUUID(), note = randomUUID(), pdfNote = randomUUID(), cancelled = randomUUID(), racing = randomUUID();
		const pageIds: string[] = [];
		try {
			for (const role of ['cs','cs','finance','admin','kiosk'] as const) {
				const email = `${randomUUID()}@example.test`, password = `${randomUUID()}-${randomUUID()}`;
				const user = await auth.api.createUser({ body: { email,password,name:'Temporary Note Test',role } }); ids.push(user.user.id);
				const response = await auth.api.signInEmail({ body:{email,password}, asResponse:true }); cookies.push(response.headers.getSetCookie().map(v => v.split(';')[0]).join('; '));
			}
			await authPool.query("INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ($1,'1900-01-01','perhiasan',$2)",[ticket,Math.floor(Math.random()*1000000000)+1]);
			await authPool.query('INSERT INTO service_sessions (ticket_id,owner_id) VALUES ($1,$2)',[ticket,ids[0]]);
			const bytes = new Uint8Array([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,1]);
			const base = `http://localhost:5173/api/temporary-signed-notes?ticketId=${ticket}`;
			const post = (cookie:string,id:string, data=bytes, origin='http://localhost:5173', type='image/png') => { const url = new URL(`${base}&id=${id}`); return POST({request:new Request(url,{method:'POST',headers:{cookie,origin,'content-type':type},body:data}),url} as any); };
			const resolve = (cookie:string,id:string) => { const url = new URL(`${base}&id=${id}&resolve=1`); return POST({request:new Request(url,{method:'POST',headers:{cookie,origin:'http://localhost:5173'}}),url} as any); };
			const get = (cookie:string,id='') => { const url = new URL(`${base}${id ? `&id=${id}` : ''}`); return GET({request:new Request(url,{headers:{cookie}}),url} as any); };
			await expect(post('',note)).rejects.toMatchObject({status:401}); await expect(post(cookies[2],note)).rejects.toMatchObject({status:403});
			await expect(post(cookies[1],note)).rejects.toMatchObject({status:400}); await expect(post(cookies[0],note,bytes,'https://other.example')).rejects.toMatchObject({status:403});
			await expect(post(cookies[0],randomUUID(),new Uint8Array([1,2]))).rejects.toMatchObject({status:400});
			await expect(post(cookies[0],randomUUID(),new Uint8Array(1048577))).rejects.toMatchObject({status:413});
			expect(await (await post(cookies[0],note)).json()).toEqual({id:note}); expect(await (await post(cookies[0],note)).json()).toEqual({id:note});
			const pdf = new TextEncoder().encode('%PDF-1.7\nsample');
			await expect(post(cookies[0],randomUUID(),bytes,'http://localhost:5173','application/pdf')).rejects.toMatchObject({status:400});
			await expect(post(cookies[0],randomUUID(),pdf,'http://localhost:5173','image/png')).rejects.toMatchObject({status:400});
			expect(await (await post(cookies[0],pdfNote,pdf,'http://localhost:5173','application/pdf')).json()).toEqual({id:pdfNote});
			expect(await (await post(cookies[0],pdfNote,pdf,'http://localhost:5173','application/pdf')).json()).toEqual({id:pdfNote});
			const pdfResponse = await get(cookies[0],pdfNote); expect(pdfResponse.headers.get('content-type')).toBe('application/pdf'); expect(pdfResponse.headers.get('content-disposition')).toBe('attachment; filename="salinan-nota.pdf"'); expect(pdfResponse.headers.get('cache-control')).toBe('private, no-store'); expect(new Uint8Array(await pdfResponse.arrayBuffer())).toEqual(pdf);
			await expect(get(cookies[1],pdfNote)).rejects.toMatchObject({status:404});
			await expect(post(cookies[0],note,new Uint8Array([...bytes,2]))).rejects.toMatchObject({status:400});
			expect(await (await resolve(cookies[0],note)).json()).toEqual({status:'saved'});
			expect(await (await resolve(cookies[0],cancelled)).json()).toEqual({status:'cancelled'}); await expect(post(cookies[0],cancelled)).rejects.toMatchObject({status:400});
			const race = await Promise.allSettled([post(cookies[0],racing),resolve(cookies[0],racing.toUpperCase())]);
			if (race[1].status !== 'fulfilled') throw race[1].reason;
			expect((await race[1].value.json()).status).toBe(race[0].status === 'fulfilled' ? 'saved' : 'cancelled');
			expect(await (await get(cookies[1])).json()).toEqual({notes:[],nextCursor:null}); await expect(get(cookies[1],note)).rejects.toMatchObject({status:404}); await expect(get(cookies[2],note)).rejects.toMatchObject({status:403});
			await expect(get(cookies[3],note)).rejects.toMatchObject({status:404}); await expect(get(cookies[4],note)).rejects.toMatchObject({status:403}); await expect(get('',note)).rejects.toMatchObject({status:401});
			const result = await get(cookies[0],note); expect(result.headers.get('cache-control')).toBe('private, no-store'); expect(result.headers.get('content-disposition')).toMatch(/^attachment/); expect(result.headers.get('x-content-type-options')).toBe('nosniff'); expect(new Uint8Array(await result.arrayBuffer())).toEqual(bytes);
			for (let i=0; i<22; i++) { const id=randomUUID(); pageIds.push(id); await authPool.query("INSERT INTO temporary_signed_notes (id,ticket_id,actor_id,content_type,content,created_at) VALUES ($1,$2,$3,'image/png',$4,'2000-01-01 00:00:00+00')",[id,ticket,ids[0],Buffer.from(bytes)]); }
			const first = await (await get(cookies[0])).json(); expect(first.notes).toHaveLength(20); expect(first.nextCursor).toBeTruthy();
			const nextUrl = new URL(`${base}&after=${first.nextCursor}`);
			const next = await (await GET({request:new Request(nextUrl,{headers:{cookie:cookies[0]}}),url:nextUrl} as any)).json();
			expect(next.notes.length).toBeGreaterThanOrEqual(3); expect(next.nextCursor).toBeNull();
			expect(new Set([...first.notes,...next.notes].map((n:{id:string}) => n.id)).size).toBe(first.notes.length+next.notes.length);
			const otherPage = await (await GET({request:new Request(nextUrl,{headers:{cookie:cookies[1]}}),url:nextUrl} as any)).json(); expect(otherPage).toEqual({notes:[],nextCursor:null});
			const invalidUrl = new URL(`${base}&after=invalid`); await expect(GET({request:new Request(invalidUrl,{headers:{cookie:cookies[0]}}),url:invalidUrl} as any)).rejects.toMatchObject({status:400});
			await authPool.query('UPDATE service_sessions SET owner_id=$2 WHERE ticket_id=$1',[ticket,ids[1]]);
			await expect(get(cookies[0],note)).rejects.toMatchObject({status:404}); expect(new Uint8Array(await (await get(cookies[1],note)).arrayBuffer())).toEqual(bytes);
		} finally {
			for (const id of [note,pdfNote,cancelled,racing,...pageIds]) { await authPool.query('DELETE FROM temporary_signed_notes WHERE id=$1 AND ticket_id=$2',[id,ticket]); await authPool.query('DELETE FROM temporary_signed_note_cancellations WHERE id=$1 AND ticket_id=$2',[id,ticket]); }
			await authPool.query('DELETE FROM service_sessions WHERE ticket_id=$1 AND owner_id=ANY($2::text[])',[ticket,ids]); await authPool.query('DELETE FROM queue_tickets WHERE id=$1',[ticket]);
			for (const id of ids) await authPool.query('DELETE FROM "user" WHERE id=$1',[id]);
		}
	},30000);
});
