<script lang="ts">
	import { onMount } from 'svelte';
	import QueueIcon from '#lib/QueueIcon.svelte';
	type Call = { id: string; lane: 'lm' | 'perhiasan'; number: number; desk?: string; recall?: true };
	let enabled = $state(false), starting = $state(false);
	let feed = $state<'idle' | 'loading' | 'ready' | 'offline'>('idle');
	let notice = $state('');
	let stopped = false, epoch = 0, cursor: string | null = null;
	let lastSuccess = 0;
	let timer: ReturnType<typeof setTimeout>;
	let startTimer: ReturnType<typeof setTimeout>;
	let voice: SpeechSynthesisVoice | undefined;
	// Each call opens with a short two-tone chime and is read twice, one call after another.
	let chimeContext: AudioContext | undefined;
	let queue: { text: string; epoch: number }[] = [], announcing = false;
	const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
	function chime(): Promise<void> {
		const context = chimeContext;
		if (!context) return Promise.resolve();
		try {
			const start = context.currentTime + .05;
			[784, 1047].forEach((frequency, index) => {
				const oscillator = context.createOscillator(), gain = context.createGain(), at = start + index * .32;
				oscillator.type = 'sine'; oscillator.frequency.value = frequency;
				gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(.22, at + .03); gain.gain.exponentialRampToValueAtTime(.001, at + .6);
				oscillator.connect(gain).connect(context.destination); oscillator.start(at); oscillator.stop(at + .65);
			});
		} catch { return Promise.resolve(); }
		return pause(1100);
	}
	function speak(text: string, current: number): Promise<void> {
		return new Promise((resolve) => {
			const utterance = new SpeechSynthesisUtterance(text);
			utterance.lang = 'id-ID'; utterance.voice = voice ?? null;
			// Some browsers never report the end of an utterance; the next one still follows.
			const guard = setTimeout(resolve, 20000);
			utterance.onend = () => { clearTimeout(guard); resolve(); };
			utterance.onerror = () => { clearTimeout(guard); if (!stopped && epoch === current) failAudio(); resolve(); };
			window.speechSynthesis.speak(utterance);
		});
	}
	async function announce(text: string) {
		queue.push({ text, epoch });
		if (announcing) return;
		announcing = true;
		try {
			while (queue.length) {
				const next = queue.shift()!;
				if (stopped || next.epoch !== epoch) continue;
				await chime();
				for (const round of [1, 2]) {
					if (stopped || next.epoch !== epoch) break;
					await speak(next.text, next.epoch);
					await pause(round === 1 ? 700 : 900);
				}
			}
		} finally { announcing = false; }
	}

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
		// The chime needs an audio context started by this tap; without one the calls are still read.
		try { chimeContext ??= new AudioContext(); void chimeContext.resume(); } catch { chimeContext = undefined; }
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
			if (typeof data.cursor !== 'string' || !/^(0|[1-9]\d{0,18})$/.test(data.cursor) || !Array.isArray(data.calls) || data.calls.some((call) => !call || !/^[1-9]\d{0,18}$/.test(call.id) || !['lm', 'perhiasan'].includes(call.lane) || !Number.isInteger(call.number) || call.number < 1 || (call.desk !== undefined && (typeof call.desk !== 'string' || !call.desk.trim() || call.desk.length > 40)) || (call.recall !== undefined && call.recall !== true))) throw new Error('Invalid audio feed');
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
				void announce(`${call.recall ? 'Panggilan ulang. ' : ''}Nomor antrean ${call.lane === 'lm' ? 'L M' : 'P'} ${digits}, silakan menuju ${call.desk ?? 'petugas'}.`);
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
	button { display: inline-flex; align-items: center; gap: 8px; min-height: 48px; padding: 10px 16px; border: 1px solid rgba(240, 215, 156, .6); border-radius: 8px; background: transparent; color: #f0d79c; font: inherit; font-weight: 600; cursor: pointer; }
	/* Before activation the staff control is an outline: visible to staff, but quieter than the queue itself. */
	button:hover:not(:disabled) { border-color: #f0d79c; background: rgba(240, 215, 156, .1); }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button:focus-visible { outline: 3px solid #e7c77f; outline-offset: 2px; }
	/* Once audio is on, the staff control steps back so customers see the queue, not the setting. */
	.quiet { min-width: 44px; min-height: 44px; justify-content: center; padding: 8px; border-color: rgba(255, 249, 239, .28); background: transparent; color: rgba(255, 249, 239, .72); }
	.quiet:hover { border-color: rgba(255, 249, 239, .6); color: #fff9ef; }
	.quiet:focus-visible { outline-color: #e7c77f; }
	.status { color: rgba(255, 249, 239, .72); font-size: .875rem; }
	.status.warn { color: #f2c48a; font-weight: 600; }
	p { flex-basis: 100%; margin: 0; color: #fff9ef; text-align: right; font-size: .875rem; }
</style>
