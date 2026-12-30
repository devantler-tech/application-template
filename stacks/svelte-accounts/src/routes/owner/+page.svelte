<script lang="ts">
	import Confirm from '#lib/Confirm.svelte';
	import Panel from '#lib/Panel.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const da = $derived(data.lang === 'da');
</script>

<Panel title={da ? 'Alle konti' : 'All accounts'} lang={data.lang} back>
	{#if form?.error}<p class="error" role="alert">{da ? 'Kontoen kunne ikke ændres.' : 'Could not change the account.'}</p>{/if}
	{#if form?.saved}<p role="status">{da ? 'Kontoen er opdateret.' : 'Account updated.'}</p>{/if}
	{#each data.users as user (user.id)}
		<section aria-labelledby={user.id}>
			<h2 id={user.id}>{user.email}</h2>
			{#if user.name}<p>{user.name}</p>{/if}
			{#if user.id === data.id}
				<p>{da ? 'Din konto' : 'Your account'}</p>
			{:else if user.closed}
				<p>{da ? 'Lukket' : 'Closed'}</p>
			{:else}
				<form method="POST" action="?/revoke&lang={data.lang}">
					<input type="hidden" name="id" value={user.id} />
					<button class="secondary">{da ? 'Log ud på alle enheder' : 'Sign out everywhere'}</button>
				</form>
				<Confirm lang={data.lang} action="close" id={user.id} />
			{/if}
		</section>
	{/each}
</Panel>

<style>
	section { border-top: 1px solid #cedbdd; padding: 1rem 0; }
	h2 { font-size: 1.1rem; margin: 0 0 0.75rem; }
</style>
