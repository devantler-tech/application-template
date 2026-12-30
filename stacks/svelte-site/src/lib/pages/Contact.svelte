<script lang="ts">
	import { company, pages, type Language } from '#lib/site.js';

	let { language }: { language: Language } = $props();
	let text = $derived(pages.contact[language]);
</script>

<h1>{text.menu}</h1>
<p>{text.write} <a href="mailto:{company.email}">{company.email}</a>. {text.reply}</p>
<p>{text.before} <a href={pages.privacy[language].path}>{text.privacy}</a> {text.after}</p>
