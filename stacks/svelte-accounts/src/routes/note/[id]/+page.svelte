<script lang="ts">
	import Panel from '#lib/Panel.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const da = $derived(data.lang === 'da');
</script>

<Panel title={da ? 'Min note' : 'My note'} lang={data.lang} back>
	<form method="POST" action="?/save&lang={data.lang}">
		<label for="note">{da ? 'Privat note' : 'Private note'}</label>
		<textarea id="note" name="note" rows="8" maxlength="2000"
			aria-invalid={form?.error} aria-describedby={form?.error ? 'note-error' : undefined}>{data.note}</textarea>
		{#if form?.error}
			<p class="error" id="note-error" role="alert">{da ? 'Skriv højst 2.000 tegn.' : 'Write up to 2,000 characters.'}</p>
		{/if}
		<button>{da ? 'Gem note' : 'Save note'}</button>
	</form>
	{#if form?.saved}<p role="status">{da ? 'Noten er gemt.' : 'Note saved.'}</p>{/if}
</Panel>

<style>
	textarea { font: inherit; padding: 0.6rem; border: 1px solid #576772; border-radius: 0.25rem; resize: vertical; }
</style>
