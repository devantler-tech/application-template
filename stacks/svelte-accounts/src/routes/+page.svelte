<script lang="ts">
	import { resolve } from '$app/paths';
	import Panel from '#lib/Panel.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const da = $derived(data.lang === 'da');
	const sent = $derived(form && form.error !== 'email');
	const title = $derived(sent ? (da ? 'Se din mail' : 'Check your email') : (da ? 'Log ind' : 'Sign in'));
</script>

<Panel {title} lang={data.lang}>
	{#if sent && form}
		<p>
			{da ? 'Se efter en kode på' : 'Look for a code at'} <strong>{form.email}</strong>.
			{da ? 'Den gælder i fem minutter.' : 'It works for five minutes.'}
		</p>
		<form method="POST" action="?/verify&lang={data.lang}" novalidate>
			<input type="hidden" name="email" value={form.email} />
			<label for="code">{da ? 'Kode på 8 cifre' : '8-digit code'}</label>
			<input name="code" id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" required
				aria-invalid={form.error === 'code'} aria-describedby={form.error ? 'code-error' : undefined} />
			{#if form.error}
				<p class="error" role="alert" id="code-error">
					{da ? 'Koden virker ikke. Prøv igen eller bed om en ny.' : 'That code didn’t work. Try again or ask for a new one.'}
				</p>
			{/if}
			<button>{da ? 'Log ind' : 'Sign in'}</button>
		</form>
		<p><a href="{resolve('/')}?lang={data.lang}">{da ? 'Bed om en ny kode' : 'Ask for a new code'}</a></p>
	{:else}
		<p>{da ? 'Første gang du logger ind, opretter vi din konto.' : 'We create your account the first time you sign in.'}</p>
		<form method="POST" action="?/send&lang={data.lang}" novalidate>
			<label for="email">{da ? 'Mailadresse' : 'Email address'}</label>
			<input type="email" name="email" id="email" value={form?.email ?? ''} autocomplete="email" maxlength="254"
				required aria-invalid={Boolean(form)} aria-describedby={form ? 'email-error' : undefined} />
			{#if form}
				<p class="error" role="alert" id="email-error">{da ? 'Skriv en gyldig mailadresse.' : 'Enter a valid email address.'}</p>
			{/if}
			<button>{da ? 'Send kode' : 'Send code'}</button>
		</form>
	{/if}
</Panel>
