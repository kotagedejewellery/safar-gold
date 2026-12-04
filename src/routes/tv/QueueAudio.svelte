<script lang="ts">
	import { onMount } from 'svelte';
	import QueueIcon from '#lib/QueueIcon.svelte';
	type Call = { id: string; lane: 'lm' | 'perhiasan'; number: number; desk?: string };
	let enabled = $state(false), starting = $state(false);
	let feed = $state<'idle' | 'loading' | 'ready' | 'offline'>('idle');
	let notice = $state('');
	let stopped = false, epoch = 0, cursor: string | null = null;
	let lastSuccess = 0;
	let timer: ReturnType<typeof setTimeout>;
	let startTimer: ReturnType<typeof setTimeout>;
	let voice: SpeechSynthesisVoice | undefined;

	function stop() {
		epoch++; enabled = false; starting = false; feed = 'idle'; cursor = null;
		clearTimeout(timer); clearTimeout(startTimer);
		window.speechSynthesis?.cancel();
	}
	function failAudio() {
		stop();
		notice = 'Suara tidak dapat diputar. Periksa suara browser dan speaker, lalu aktifkan kembali.';
	}
	function say(text: string, activate = false) {
		const current = epoch;
		const utterance = new SpeechSynthesisUtterance(text);
		utterance.lang = 'id-ID'; utterance.voice = voice ?? null;
		utterance.onstart = () => {
			if (stopped || epoch !== current || !activate) return;
			clearTimeout(startTimer);
			starting = false; enabled = true; feed = 'loading'; cursor = null;
			void refresh(current);
		};
		utterance.onerror = () => { if (!stopped && epoch === current) failAudio(); };
		window.speechSynthesis.speak(utterance);
	}
	function activate() {
		if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) { notice = 'Browser ini tidak mendukung suara panggilan.'; return; }
		voice = window.speechSynthesis.getVoices().find((candidate) => /^id(?:-|$)/i.test(candidate.lang) && candidate.localService)
			?? window.speechSynthesis.getVoices().find((candidate) => /^id(?:-|$)/i.test(candidate.lang));
		if (!voice) { notice = 'Suara bahasa Indonesia belum tersedia di browser. Periksa pengaturan suara perangkat dan coba lagi.'; return; }
		notice = ''; starting = true; epoch++;
		try { say('Suara panggilan siap.', true); startTimer = setTimeout(() => { if (starting) failAudio(); }, 8000); }
		catch { failAudio(); }
	}
	async function refresh(current: number) {
		if (cursor !== null && Date.now() - lastSuccess > 15000) {
			cursor = null; epoch++; current = epoch; window.speechSynthesis.cancel();
			notice = 'Pembaruan suara sempat tertunda. Minta CS memanggil ulang jika diperlukan.';
		}
		try {
			const url = cursor === null ? '/api/queue-audio' : `/api/queue-audio?after=${encodeURIComponent(cursor)}`;
			const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
			if (!response.ok) throw new Error('Unavailable');
			const data: { cursor: string; calls: Call[] } = await response.json();
			if (typeof data.cursor !== 'string' || !/^(0|[1-9]\d{0,18})$/.test(data.cursor) || !Array.isArray(data.calls) || data.calls.some((call) => !call || !/^[1-9]\d{0,18}$/.test(call.id) || !['lm', 'perhiasan'].includes(call.lane) || !Number.isInteger(call.number) || call.number < 1 || (call.desk !== undefined && (typeof call.desk !== 'string' || !call.desk.trim() || call.desk.length > 40)))) throw new Error('Invalid audio feed');
			if (stopped || !enabled || epoch !== current) return;
			if (cursor !== null && Date.now() - lastSuccess > 15000) {
				cursor = null; epoch++; current = epoch; window.speechSynthesis.cancel();
				notice = 'Pembaruan suara sempat tertunda. Minta CS memanggil ulang jika diperlukan.';
				timer = setTimeout(() => void refresh(current), 0); return;
			}
			const baseline = cursor === null;
			cursor = data.cursor; lastSuccess = Date.now(); feed = 'ready';
			if (!baseline) for (const call of data.calls) {
				const digits = String(call.number).padStart(3, '0').split('').join(' ');
				say(`Nomor antrean ${call.lane === 'lm' ? 'L M' : 'P'} ${digits}, silakan menuju ${call.desk ?? 'petugas'}.`);
			}
		} catch {
			if (stopped || !enabled || epoch !== current) return;
			cursor = null; feed = 'offline';
			// Ignore cancellation callbacks; calls during disconnection require a fresh call from CS.
			epoch++; current = epoch; window.speechSynthesis.cancel();
			notice = 'Panggilan saat koneksi terputus tidak dibacakan. Minta CS memanggil ulang jika diperlukan.';
		}
		if (!stopped && enabled && epoch === current) timer = setTimeout(() => void refresh(current), 5000);
	}
	onMount(() => () => { stopped = true; stop(); });
</script>

<div class="audio-control">
	{#if enabled}<span class="status" class:warn={feed === 'offline'} role="status">{feed === 'ready' ? 'Suara aktif' : feed === 'offline' ? 'Koneksi suara terputus' : 'Menghubungkan suara…'}</span><button class="quiet" onclick={stop} aria-label="Nonaktifkan suara" title="Nonaktifkan suara"><QueueIcon name="volume-off" /></button>
	{:else}<button disabled={starting} onclick={activate}><QueueIcon name="volume" /> {starting ? 'Menyiapkan suara…' : 'Aktifkan suara panggilan'}</button>{/if}
	{#if notice}<p role="alert"><QueueIcon name="alert" /> {notice}</p>{/if}
</div>

<style>
	.audio-control { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin: 0; justify-content: flex-end; color: #fff9ef; }
	button { display: inline-flex; align-items: center; gap: 8px; min-height: 48px; padding: 10px 16px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; color: #1a1a1a; font: inherit; font-weight: 600; cursor: pointer; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
	/* Once audio is on, the staff control steps back so customers see the queue, not the setting. */
	.quiet { min-width: 44px; min-height: 44px; justify-content: center; padding: 8px; border-color: rgba(255, 249, 239, .28); background: transparent; color: rgba(255, 249, 239, .72); }
	.quiet:hover { border-color: rgba(255, 249, 239, .6); color: #fff9ef; }
	.quiet:focus-visible { outline-color: #e7c77f; }
	.status { color: rgba(255, 249, 239, .72); font-size: .875rem; }
	.status.warn { color: #f2c48a; font-weight: 600; }
	p { flex-basis: 100%; margin: 0; color: #fff9ef; text-align: right; font-size: .875rem; }
</style>
