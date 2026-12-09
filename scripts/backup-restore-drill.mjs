import { spawnSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

// This drill creates its own network-isolated, temporary container and uses only synthetic data.
function docker(args, input, allowFailure = false) {
	const result = spawnSync('docker', args, { input, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
	if (result.error || (result.status !== 0 && !allowFailure)) throw new Error(`docker ${args[0]} failed: ${result.error?.message ?? result.stderr.trim()}`);
	return result;
}
const name = `safar-restore-drill-${randomUUID()}`;
let container;
try {
	const files = (await readdir(new URL('../migrations/', import.meta.url))).filter((file) => /^\d{3}_.+\.sql$/.test(file)).sort();
	if (!files.length || files.some((file, i) => Number(file.slice(0, 3)) !== i + 1)) throw new Error('Migration sequence is incomplete');
	container = docker(['run','-d','--rm','--name',name,'--network','none','--tmpfs','/var/lib/postgresql/data','--tmpfs','/tmp',
		'--pull','never','-e','POSTGRES_PASSWORD=local-drill-only','-e','POSTGRES_DB=safar_drill_source','postgres:17-alpine']).stdout.trim();
	if (!/^[a-f0-9]{64}$/.test(container)) throw new Error('Container identifier unavailable');
	let ready = false;
	for (let attempt = 0; attempt < 30; attempt++) {
		if (docker(['exec',container,'pg_isready','-h','127.0.0.1','-U','postgres','-d','safar_drill_source'], undefined, true).status === 0) { ready = true; break; }
		await delay(1000);
	}
	if (!ready) throw new Error('Isolated PostgreSQL did not start');
	const psql = (db, sql) => docker(['exec','-i',container,'psql','-X','-q','-v','ON_ERROR_STOP=1','-U','postgres','-d',db], sql).stdout;
	for (const file of files) psql('safar_drill_source', await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
	const videoId = '66666666-6666-4666-8666-666666666666';
	const videoBytes = Buffer.from('000000186674797069736f6d73796e746865746963','hex');
	const videoHash = createHash('sha256').update(videoBytes).digest('hex');
	docker(['exec',container,'mkdir','-p','/tmp/video-source','/tmp/video-restored','/tmp/video-corrupt']);
	docker(['exec','-i',container,'sh','-c',`cat > /tmp/video-source/${videoId}.mp4`], videoBytes);
	docker(['exec','-i',container,'sh','-c',`cat > /tmp/video-corrupt/${videoId}.mp4`], Buffer.alloc(videoBytes.length));
	psql('safar_drill_source', `
		INSERT INTO "user" (id,name,email,"emailVerified",role) VALUES ('drill-user','Synthetic user','drill@example.test',false,'cs');
		INSERT INTO queue_tickets (id,service_date,lane,number) VALUES ('11111111-1111-4111-8111-111111111111','2000-01-01','perhiasan',1);
		INSERT INTO service_sessions (ticket_id,owner_id) VALUES ('11111111-1111-4111-8111-111111111111','drill-user');
		INSERT INTO service_items (id,ticket_id,description) VALUES ('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','Synthetic item');
		INSERT INTO inspection_notes (id,item_id,actor_id,phase,kind,status,note,weight_grams) VALUES ('33333333-3333-4333-8333-333333333333','22222222-2222-4222-8222-222222222222','drill-user','initial','weight','recorded','Synthetic weight',1.2345);
		INSERT INTO item_photos (id,item_id,actor_id,content_type,content) VALUES ('44444444-4444-4444-8444-444444444444','22222222-2222-4222-8222-222222222222','drill-user','image/png',decode('89504e470d0a1a0a01','hex'));
		INSERT INTO temporary_signed_notes (id,ticket_id,actor_id,content_type,content) VALUES ('55555555-5555-4555-8555-555555555555','11111111-1111-4111-8111-111111111111','drill-user','application/pdf',decode('255044462d312e37','hex'));
		INSERT INTO portrait_videos (id,filename,size_bytes,uploaded_by,request_id,content_sha256) VALUES ('${videoId}','synthetic.mp4',${videoBytes.length},'drill-user','77777777-7777-4777-8777-777777777777','${videoHash}');
		INSERT INTO portrait_video_publication (singleton,video_id,published_by,version) VALUES (true,'${videoId}','drill-user',1);
		INSERT INTO stock_items (id,name,unit,balance,version,created_by) VALUES ('88888888-8888-4888-8888-888888888888','Synthetic stock','gram',0.123456789,3,'drill-user');
		INSERT INTO stock_movements (id,item_id,actor_id,direction,quantity,reason,resulting_balance,sequence) VALUES
		 ('90000000-0000-4000-8000-000000000001','88888888-8888-4888-8888-888888888888','drill-user','in',1,'Initial',1,1),
		 ('90000000-0000-4000-8000-000000000002','88888888-8888-4888-8888-888888888888','drill-user','out',1,'Reversal',0,2),
		 ('90000000-0000-4000-8000-000000000003','88888888-8888-4888-8888-888888888888','drill-user','in',0.123456789,'Replacement',0.123456789,3);
		INSERT INTO stock_corrections (id,item_id,original_id,reversal_id,replacement_id,actor_id,replacement_quantity,expected_version,reason) VALUES ('99999999-9999-4999-8999-999999999999','88888888-8888-4888-8888-888888888888','90000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000002','90000000-0000-4000-8000-000000000003','drill-user',0.123456789,1,'Synthetic correction');
	`);
	docker(['exec',container,'tar','-cf','/tmp/video-backup.tar','-C','/tmp/video-source','.']);
	docker(['exec',container,'createdb','-U','postgres','safar_drill_target']);
	docker(['exec',container,'pg_dump','-U','postgres','-Fc','-f','/tmp/safar-drill.dump','safar_drill_source']);
	docker(['exec',container,'pg_restore','--list','/tmp/safar-drill.dump']);
	docker(['exec',container,'pg_restore','--exit-on-error','--no-owner','--no-acl','-U','postgres','-d','safar_drill_target','/tmp/safar-drill.dump']);
	const query = `SELECT json_build_object(
	 'tables',(SELECT json_agg(tablename ORDER BY tablename) FROM pg_tables WHERE schemaname='public'),
	 'columns',(SELECT json_agg(format('%s.%s:%s',table_name,column_name,data_type) ORDER BY table_name,ordinal_position) FROM information_schema.columns WHERE table_schema='public'),
	 'indexes',(SELECT json_agg(indexdef ORDER BY tablename,indexname) FROM pg_indexes WHERE schemaname='public'),
	 'constraints',(SELECT json_agg(format('%s.%s:%s',c.relname,con.conname,pg_get_constraintdef(con.oid)) ORDER BY c.relname,con.conname) FROM pg_constraint con JOIN pg_class c ON c.oid=con.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'),
	 'weight',(SELECT weight_grams::text FROM inspection_notes WHERE id='33333333-3333-4333-8333-333333333333'),
	 'photo',(SELECT encode(content,'hex') FROM item_photos WHERE id='44444444-4444-4444-8444-444444444444'),
	 'note',(SELECT encode(content,'hex') FROM temporary_signed_notes WHERE id='55555555-5555-4555-8555-555555555555'),
	 'note_type',(SELECT content_type FROM temporary_signed_notes WHERE id='55555555-5555-4555-8555-555555555555'),
	 'stock',(SELECT row_to_json(s) FROM (SELECT id,name,unit,balance::text,version,created_by FROM stock_items WHERE id='88888888-8888-4888-8888-888888888888') s),
	 'stock_movements',(SELECT json_agg(m ORDER BY m.sequence) FROM (SELECT id,item_id,actor_id,direction,quantity::text,reason,resulting_balance::text,sequence FROM stock_movements WHERE item_id='88888888-8888-4888-8888-888888888888') m),
	 'stock_correction',(SELECT row_to_json(c) FROM (SELECT id,item_id,original_id,reversal_id,replacement_id,actor_id,replacement_quantity::text,expected_version,reason FROM stock_corrections WHERE id='99999999-9999-4999-8999-999999999999') c),
	 'video',(SELECT json_build_object('id',v.id,'size',v.size_bytes,'sha',v.content_sha256,'version',p.version) FROM portrait_video_publication p JOIN portrait_videos v ON v.id=p.video_id WHERE p.singleton))::text;`;
	const snapshot = (db) => docker(['exec','-i',container,'psql','-X','-A','-t','-v','ON_ERROR_STOP=1','-U','postgres','-d',db], query).stdout.trim();
	const source = snapshot('safar_drill_source'), target = snapshot('safar_drill_target');
	if (!source || source !== target) throw new Error('Source and restored data differ');
	const restored = JSON.parse(target);
	if (restored.stock?.balance !== '0.123456789' || restored.stock_movements?.length !== 3 || restored.stock_correction?.replacement_quantity !== '0.123456789') throw new Error('Stock fixture is incomplete');
	const video = JSON.parse(target).video;
	if (!video || video.id !== videoId || video.size !== videoBytes.length || video.sha !== videoHash || video.version !== 1) throw new Error('Restored publication differs');
	function videoMatches(dir) {
		const file = `${dir}/${video.id}.mp4`;
		const size = docker(['exec',container,'stat','-c','%s',file], undefined, true);
		const hash = docker(['exec',container,'sha256sum',file], undefined, true);
		return size.status === 0 && hash.status === 0 && Number(size.stdout.trim()) === video.size && hash.stdout.split(' ')[0] === video.sha;
	}
	if (videoMatches('/tmp/video-restored') || videoMatches('/tmp/video-corrupt')) throw new Error('Missing or corrupted video was not detected');
	docker(['exec',container,'tar','-xf','/tmp/video-backup.tar','-C','/tmp/video-restored']);
	if (!videoMatches('/tmp/video-restored')) throw new Error('Restored video does not match publication');
	console.log(`Restore drill passed: ${files.length} migrations, schema, decimal weight, stock history and correction, synthetic photo, PDF, and video metadata and bytes match.`);
	console.log('No application database or persistent volume was accessed.');
} finally {
	if (container) docker(['stop','-t','5',container]);
}
