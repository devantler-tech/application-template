<script lang="ts">
	import { hours } from '#lib/hours.js';
	import Contact from '#lib/pages/Contact.svelte';
	import Front from '#lib/pages/Front.svelte';
	import Hours from '#lib/pages/Hours.svelte';
	import News from '#lib/pages/News.svelte';
	import Prices from '#lib/pages/Prices.svelte';
	import Privacy from '#lib/pages/Privacy.svelte';
	import { absolute, draft, languages, pageIds, pages, searchable, shareImage, siteName } from '#lib/site.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const contents = { front: Front, prices: Prices, news: News, contact: Contact, privacy: Privacy };
	const locales = { da: 'da_DK', en: 'en_GB' };
	const words = {
		da: {
			skip: 'Gå til indholdet',
			menu: 'Sider',
			switch: 'Dansk',
			example: 'Et eksempel fra Devantler Tech. Butikken findes ikke, men hjemmesiden er bygget som en kundes.',
			order: 'Få en hjemmeside som denne',
			address: 'https://devantler.tech/da/websites/',
			photo: 'Foto på forsiden: Foxtod, CC0.'
		},
		en: {
			skip: 'Skip to content',
			menu: 'Pages',
			switch: 'English',
			example: 'An example from Devantler Tech. The shop doesn’t exist, but the website is built like a customer’s.',
			order: 'Get a website like this',
			address: 'https://devantler.tech/websites/',
			photo: 'Photo on the front page: Foxtod, CC0.'
		}
	};
	let text = $derived(data.texts[data.language]);
	let Content = $derived(contents[data.id]);
</script>

<svelte:head>
	<title>{text.title}</title>
	<meta name="description" content={text.description} />
	{#if draft || !searchable}<meta name="robots" content="noindex" />{/if}
	<link rel="canonical" href={absolute(text.path)} />
	{#each languages as language (language)}
		<link rel="alternate" hreflang={language} href={absolute(data.texts[language].path)} />
	{/each}
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content={siteName} />
	<meta property="og:title" content={text.title} />
	<meta property="og:description" content={text.description} />
	<meta property="og:url" content={absolute(text.path)} />
	<meta property="og:locale" content={locales[data.language]} />
	<meta property="og:image" content={absolute(shareImage)} />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>

<a class="skip" href="#content">{words[data.language].skip}</a>
<aside class="wide example" aria-label={words[data.language].order}>{words[data.language].example} <a href={words[data.language].address}>{words[data.language].order}</a></aside>
<header>
	<a class="name" href={pages.front[data.language].path}>{siteName}</a>
	<nav aria-label={words[data.language].menu}>
		{#each pageIds as id (id)}
			<a href={pages[id][data.language].path} aria-current={id !== data.id ? undefined : data.post ? 'true' : 'page'}>{pages[id][data.language].menu}</a>
		{/each}
		{#each languages.filter((language) => language !== data.language) as language (language)}
			<a href={data.texts[language].path} lang={language} hreflang={language}>{words[language].switch}</a>
		{/each}
	</nav>
</header>
<main id="content" tabindex="-1">
	<Content language={data.language} post={data.post} />
	{#if data.id === 'contact' && hours.week.length > 0}<Hours language={data.language} />{/if}
</main>
<footer>
	<p>{siteName}. {words[data.language].photo}</p>
</footer>
