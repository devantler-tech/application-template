<script lang="ts">
	import { languages, pages } from '#lib/site.js';
	import { words } from '#lib/text.js';

	const first = languages[0];
</script>

<svelte:head>
	<title>{languages.map((language) => words[language].missing).join(' / ')}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main>
	<h1>{words[first].missing}</h1>
	<p><a href={pages.front[first].path}>{words[first].home}</a></p>
	{#each languages.slice(1) as language (language)}
		<p lang={language}>{words[language].explanation} <a href={pages.front[language].path}>{words[language].home}</a></p>
	{/each}
</main>
