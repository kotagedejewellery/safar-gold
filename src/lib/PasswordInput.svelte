<script lang="ts">
	import QueueIcon from '#lib/QueueIcon.svelte';
	// A labelled password field with a show/hide toggle. The toggle sits outside the <label> so the field's
	// accessible name stays the label text; the value hides again whenever its form is submitted.
	let { value = $bindable(''), label, id, name, autocomplete = 'current-password', required = false, disabled = false, minlength, maxlength = 128, describedby, invalid = false }: {
		value?: string; label: string; id?: string; name?: string; autocomplete?: 'current-password' | 'new-password'; required?: boolean; disabled?: boolean; minlength?: number; maxlength?: number; describedby?: string; invalid?: boolean;
	} = $props();
	let show = $state(false);
	let input: HTMLInputElement;
	const fallbackId = `password-${Math.random().toString(36).slice(2, 10)}`;
	const inputId = $derived(id ?? fallbackId);
	$effect(() => {
		const form = input.form;
		if (!form) return;
		const hide = () => { show = false; };
		form.addEventListener('submit', hide);
		return () => form.removeEventListener('submit', hide);
	});
</script>

<span class="password">
<label for={inputId}>{label}</label>
<span class="password-field">
	<input bind:this={input} bind:value id={inputId} {name} type={show ? 'text' : 'password'} {autocomplete} {required} {disabled} {minlength} {maxlength} aria-describedby={describedby} aria-invalid={invalid || undefined} spellcheck="false" autocapitalize="off" />
	<button class="password-toggle" type="button" aria-controls={inputId} aria-pressed={show} aria-label={show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} {disabled} onclick={() => show = !show}><QueueIcon name={show ? 'eye-off' : 'eye'} /></button>
</span>
</span>

<style>
	.password { display: grid; gap: 6px; }
	label { font-weight: 600; }
	.password-field { position: relative; display: block; }
	input { width: 100%; min-height: 48px; padding: 10px 56px 10px 12px; border: 1px solid #c9c5bb; border-radius: 8px; background: #fff; color: #182332; font: inherit; caret-color: #9b7110; }
	input::-ms-reveal { display: none; }
	input:disabled { background: #f4f1ea; }
	/* Repeated classes outrank the admin workspace's field border (two classes and two :not()). */
	.password-field.password-field.password-field input[aria-invalid='true'] { border-color: #b42318; }
	/* Doubled classes keep the admin workspace's gold button style off this icon button. */
	.password-field.password-field .password-toggle { position: absolute; top: 50%; right: 2px; display: grid; place-items: center; width: 44px; height: 44px; padding: 10px; border: 0; border-radius: 6px; background: transparent; color: #405168; transform: translateY(-50%); cursor: pointer; }
	.password-toggle :global(svg) { width: 22px; height: 22px; }
	.password-field.password-field .password-toggle:hover:not(:disabled) { background: #f2efe7; }
	.password-toggle:disabled { opacity: .55; cursor: not-allowed; }
	input:focus-visible, .password-toggle:focus-visible { outline: 3px solid #9b7110; outline-offset: 2px; }
</style>
