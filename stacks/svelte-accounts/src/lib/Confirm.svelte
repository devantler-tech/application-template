<script lang="ts">
	let { lang, action, id }: { lang: 'da' | 'en'; action: 'close' | 'delete'; id?: string } = $props();
	const da = $derived(lang === 'da');
	const remove = $derived(action === 'delete');
</script>

<details>
	<summary>{remove ? (da ? 'Slet min konto' : 'Delete my account') : (da ? 'Luk konto' : 'Close account')}</summary>
	<form method="POST" action="?/{action}&lang={lang}">
		{#if id}<input type="hidden" name="id" value={id} />{/if}
		<label>
			<input type="checkbox" name="confirm" value="yes" required />
			{#if remove}
				{da ? 'Slet min konto og min note for altid.' : 'Permanently delete my account and note.'}
			{:else}
				{da ? 'Log brugeren ud og spær for nye login.' : 'Sign this person out and block future sign-ins.'}
			{/if}
		</label>
		<button>{remove ? (da ? 'Slet nu' : 'Delete now') : (da ? 'Luk nu' : 'Close now')}</button>
	</form>
</details>

<style>
	details { margin-top: 1rem; }
	summary { color: #912529; cursor: pointer; }
	form { margin-top: 0.5rem; }
	button { background: #912529; }
</style>
