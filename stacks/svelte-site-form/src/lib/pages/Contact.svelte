<script lang="ts">
	import { page } from '$app/state';
	import { company, pages, type Language } from '#lib/site.js';

	let { language }: { language: Language } = $props();

	const texts = {
		da: {
			title: 'Kontakt',
			intro: 'Pladsholder: Skriv, hvad en besked gerne må fortælle, og hvor hurtigt I svarer.',
			name: 'Navn',
			email: 'Mailadresse',
			text: 'Besked',
			send: 'Send besked',
			sent: 'Tak for din besked. Den er sendt.',
			check: 'Beskeden er ikke sendt endnu. Ret de markerede felter.',
			failed: 'Beskeden blev ikke sendt. Din tekst står her stadig. Prøv igen om lidt, eller skriv til',
			wrong: { name: 'Skriv dit navn med højst 100 tegn.', email: 'Skriv en mailadresse, vi kan svare på.', text: 'Skriv en besked på højst 5.000 tegn.' },
			byEmail: 'Du kan også skrive til',
			privacy: 'Sådan passer vi på dine oplysninger'
		},
		en: {
			title: 'Contact',
			intro: 'Placeholder: Say what a message should tell you, and how soon you answer.',
			name: 'Name',
			email: 'Email address',
			text: 'Message',
			send: 'Send message',
			sent: 'Thank you for your message. It has been sent.',
			check: 'The message has not been sent yet. Correct the marked fields.',
			failed: 'The message was not sent. Your text is still here. Try again in a moment, or write to',
			wrong: { name: 'Write your name, with 100 characters at most.', email: 'Write an email address we can answer.', text: 'Write a message of 5,000 characters at most.' },
			byEmail: 'You can also write to',
			privacy: 'How we look after your details'
		}
	};
	const fields = [
		{ name: 'name', type: 'text', autocomplete: 'name' },
		{ name: 'email', type: 'email', autocomplete: 'email' }
	] as const;

	let text = $derived(texts[language]);
	let form = $derived(page.form as { message: Record<string, string>; wrong: string[]; failed: boolean } | null);
	const describedBy = (name: string) => (form?.wrong.includes(name) ? `${name}-wrong` : undefined);
</script>

{#snippet wrong(name: 'name' | 'email' | 'text')}
	{#if form?.wrong.includes(name)}<p class="wrong" id="{name}-wrong">{text.wrong[name]}</p>{/if}
{/snippet}

<h1>{text.title}</h1>
{#if page.data.sent}
	<p role="status">{text.sent}</p>
{:else}
	<p>{text.intro}</p>
	{#if form?.failed}
		<p role="alert">{text.failed} <a href="mailto:{company.email}">{company.email}</a>.</p>
	{:else if form}
		<p role="alert">{text.check}</p>
	{/if}
	<!-- The browser doesn't check the fields, so that everybody gets the same messages in the page's language. -->
	<form method="POST" novalidate>
		{#each fields as { name, type, autocomplete } (name)}
			<label for={name}>{text[name]}</label>
			<input id={name} {name} {type} {autocomplete} required value={form?.message[name] ?? ''}
				aria-invalid={form?.wrong.includes(name)} aria-describedby={describedBy(name)} />
			{@render wrong(name)}
		{/each}
		<label for="text">{text.text}</label>
		<textarea id="text" name="text" rows="8" required
			aria-invalid={form?.wrong.includes('text')} aria-describedby={describedBy('text')}>{form?.message.text ?? ''}</textarea>
		{@render wrong('text')}
		<div class="unseen" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off" /></div>
		<button class="action">{text.send}</button>
	</form>
	<p>{text.byEmail} <a href="mailto:{company.email}">{company.email}</a>.</p>
{/if}
<p><a href={pages.privacy[language].path}>{text.privacy}</a></p>

<style>
	label {
		display: block;
		margin-top: 1.25rem;
		font-weight: 650;
	}

	input,
	textarea {
		width: 100%;
		margin-top: 0.3rem;
		padding: 0.6rem;
		border: 1px solid var(--muted);
		border-radius: 0.3rem;
		background: #fff;
		color: inherit;
		font: inherit;
	}

	button {
		margin-top: 1.5rem;
		border: 0;
		font: inherit;
		font-weight: 650;
		cursor: pointer;
	}

	.wrong {
		margin-top: 0.3rem;
		color: #a3210f;
	}

	.unseen {
		position: absolute;
		left: -100rem;
	}
</style>
