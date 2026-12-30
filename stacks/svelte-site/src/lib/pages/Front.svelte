<script lang="ts">
	import { pages, type Language } from '#lib/site.js';

	let { language }: { language: Language } = $props();
	let text = $derived(pages.front[language]);
</script>

<h1>{text.heading}</h1>
<p>{text.intro}</p>
<p><a class="action" href={pages.contact[language].path}>{text.action}</a></p>
<h2>{text.steps}</h2>
<ol>
	<li>{text.first}</li>
	<li>{text.next}</li>
	<li>{text.last}</li>
</ol>
