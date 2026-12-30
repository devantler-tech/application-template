<script lang="ts">
	import { pages, posts, sitePages, type Language, type Post } from '#lib/site.js';

	let { language, post }: { language: Language; post?: Post } = $props();

	const formats = { da: 'da-DK', en: 'en-GB' };
	const back = { da: 'Alle nyheder', en: 'All news' };
	const day = (date: string) => new Date(date).toLocaleDateString(formats[language], { dateStyle: 'long', timeZone: 'UTC' });
	const pathOf = (wanted: Post) => sitePages.find(({ post }) => post?.id === wanted.id)?.texts[language].path;
</script>

{#if post}
	<h1>{post.texts[language].title}</h1>
	<p><time datetime={post.date}>{day(post.date)}</time></p>
	{#if post.picture}<img src={post.picture} alt={post.texts[language].picture ?? ''} />{/if}
	{#each post.texts[language].text.split(/\n\s*\n/) as paragraph, index (index)}
		<p>{paragraph}</p>
	{/each}
	<p><a href={pages.news[language].path}>{back[language]}</a></p>
{:else}
	<h1>{pages.news[language].menu}</h1>
	<ul>
		{#each posts as item (item.id)}
			<li>
				<h2><a href={pathOf(item)}>{item.texts[language].title}</a></h2>
				<time datetime={item.date}>{day(item.date)}</time>
			</li>
		{/each}
	</ul>
{/if}

<style>
	ul {
		padding: 0;
		list-style: none;
	}

	h2 {
		margin-bottom: 0.2rem;
		font-size: 1.3rem;
	}

	time { color: var(--muted); }

	img {
		max-width: 100%;
		height: auto;
	}

	p { white-space: pre-line; }
</style>
