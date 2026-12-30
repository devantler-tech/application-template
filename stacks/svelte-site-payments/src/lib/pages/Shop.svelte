<script lang="ts">
	import { page } from '$app/state';
	import { company, pages, siteName, type Language } from '#lib/site.js';
	import { phone, price, products, sections, shop, terms } from '#lib/shop.js';

	let { language }: { language: Language } = $props();

	let text = $derived(shop[language]);
</script>

<h1>{text.menu}</h1>
{#if page.form}
	<p role="alert">{page.status === 400 ? text.unknown : text.failed}</p>
{:else if page.url.searchParams.has('cancel')}
	<p role="status">{text.cancel}</p>
{:else if page.url.searchParams.has('return')}
	<p role="status">{text.returned}</p>
{/if}

<p>{text.pay} <a href="#terms">{text.terms}</a></p>
{#each products as product (product.id)}
	<form method="POST" action={text.path} aria-labelledby="product-{product.id}">
		<h2 id="product-{product.id}">{product.texts[language].name}</h2>
		<p>{product.texts[language].description}</p>
		<button class="action" name="product" value={product.id}>
			{text.order} {price(product.ore, language)} {text.vat}
		</button>
	</form>
{/each}

<h2 id="terms">{text.seller}</h2>
<p>{siteName}, {company.address}, {company.registration}<br />
	<a href="mailto:{company.email}">{company.email}</a> · {phone}</p>
{#each sections as section (section)}
	<h2>{text[section]}</h2>
	<p>{terms[language][section]}</p>
{/each}
<p><a href={pages.privacy[language].path}>{pages.privacy[language].menu}</a></p>

<style>
	h2 { font-size: 1.2rem; margin-bottom: 0.3rem; }
	p { margin-top: 0; white-space: pre-line; }
	form { border-top: 1px solid var(--line); padding-bottom: 1.5rem; }
	button { border: 0; font: inherit; font-weight: 650; cursor: pointer; }
</style>
