<script lang="ts">
	import { company, pages, siteName, type Language } from '#lib/site.js';

	let { language }: { language: Language } = $props();
	let text = $derived(pages.privacy[language]);
</script>

<h1>{text.menu}</h1>
<p>{siteName} {text.responsible} <a href="mailto:{company.email}">{company.email}</a>{text.questions}</p>
<h2>{text.visiting}</h2>
<p>{text.visit}</p>
<h2>{text.writing}</h2>
<p>{text.message}</p>
<h2>{text.rights}</h2>
<p>{text.complaint} <a href={text.link}>{text.authority}</a>.</p>
