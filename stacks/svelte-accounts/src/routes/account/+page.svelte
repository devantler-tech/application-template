<script lang="ts">
	import { resolve } from '$app/paths';
	import Confirm from '#lib/Confirm.svelte';
	import Panel from '#lib/Panel.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const da = $derived(data.lang === 'da');
</script>

<Panel title={da ? 'Min konto' : 'My account'} lang={data.lang}>
	<p>{data.user.email}</p>
	<form method="POST" action="?/save&lang={data.lang}" novalidate>
		<label for="name">{da ? 'Navn' : 'Name'}</label>
		<input id="name" name="name" value={data.user.name} autocomplete="name" maxlength="120" required
			aria-invalid={form?.error} aria-describedby={form?.error ? 'name-error' : undefined} />
		{#if form?.error}
			<p class="error" id="name-error" role="alert">{da ? 'Skriv et navn på op til 120 tegn.' : 'Enter a name of up to 120 characters.'}</p>
		{/if}
		<button>{da ? 'Gem navn' : 'Save name'}</button>
	</form>
	{#if form?.saved}<p role="status">{da ? 'Navnet er gemt.' : 'Name saved.'}</p>{/if}
	<p><a href="{resolve('/note/[id]', { id: data.user.id })}?lang={data.lang}">{da ? 'Min note' : 'My note'}</a></p>
	{#if data.owner}
		<p><a href="{resolve('/owner')}?lang={data.lang}">{da ? 'Alle konti' : 'All accounts'}</a></p>
	{/if}
	<form method="POST" action="?/logout&lang={data.lang}">
		<button class="secondary">{da ? 'Log ud' : 'Sign out'}</button>
	</form>
	<Confirm lang={data.lang} action="delete" />
</Panel>
