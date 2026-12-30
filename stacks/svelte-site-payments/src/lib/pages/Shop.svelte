<script lang="ts">
	import { page } from '$app/state';
	import { company, pages, siteName, type Language } from '#lib/site.js';
	import { phone, price, products, terms } from '#lib/shop.js';

	let { language }: { language: Language } = $props();

	const words = {
		da: {
			seller: 'Sælger', delivery: 'Levering', withdrawal: 'Fortrydelsesret', exceptions: 'Undtagelser',
			complaints: 'Reklamation og klager', privacy: 'Dine oplysninger',
			pay: 'Betal på Stripes side. Alle priser er med moms og levering.',
			terms: 'Læs om levering, fortrydelsesret og klager, før du bestiller.',
			order: 'Bestil og betal', vat: 'inkl. moms',
			cancel: 'Betalingen blev afbrudt. Du kan vælge en vare igen.',
			returned: 'Stripe sender en kvittering, når betalingen er gået igennem. Kontakt os, hvis du er i tvivl.',
			unknown: 'Varen findes ikke. Vælg en vare her på siden.',
			failed: 'Vi kunne ikke åbne betalingen. Prøv igen om lidt.'
		},
		en: {
			seller: 'Seller', delivery: 'Delivery', withdrawal: 'Right to withdraw', exceptions: 'Exceptions',
			complaints: 'Faulty goods and complaints', privacy: 'Your details',
			pay: 'Pay on Stripe’s page. All prices include VAT and delivery.',
			terms: 'Read about delivery, withdrawal and complaints before you order.',
			order: 'Order and pay', vat: 'incl. VAT',
			cancel: 'Payment was cancelled. You can choose an item again.',
			returned: 'Stripe sends a receipt once payment goes through. Contact us if you are unsure.',
			unknown: 'We could not find that item. Choose one on this page.',
			failed: 'We could not open the payment page. Please try again later.'
		}
	};
	const sections = ['delivery', 'withdrawal', 'exceptions', 'complaints', 'privacy'] as const;
	let text = $derived(words[language]);
</script>

<h1>{pages.shop[language].menu}</h1>
{#if page.form}
	<p role="alert">{page.status === 400 ? text.unknown : text.failed}</p>
{:else if page.url.searchParams.has('cancel')}
	<p role="status">{text.cancel}</p>
{:else if page.url.searchParams.has('return')}
	<p role="status">{text.returned}</p>
{/if}

<p>{text.pay} <a href="#terms">{text.terms}</a></p>
{#each products as product (product.id)}
	<form method="POST" action={pages.shop[language].path} aria-labelledby="product-{product.id}">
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
