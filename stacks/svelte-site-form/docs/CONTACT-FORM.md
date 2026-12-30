# Contact form

The form sends messages to one mailbox. It works without scripts in every language on the site.
Edit labels and replies in `src/lib/text/<language>/contact.json`. If sending fails, visitors see why and keep their text.

On Devantler Tech hosting, mail goes through Amazon SES from `<project>@send.devantler.tech`. The platform
signs in automatically. On your own Node host, you can connect the form to your mail provider using SMTP.

## Set it up on Devantler Tech hosting

1. **Declare the sender.** Follow [Sending email](https://github.com/devantler-tech/platform/blob/main/docs/TENANTS.md)
   in the platform's guide. It takes two short files, and they name the mailbox that gets the messages.
2. **Set the mailbox here.** Write the same address as `CONTACT_TO` in `deploy/contact-form-patch.yaml`.
   Amazon refuses mail to any other address.
3. **Send a message** from the finished site, and check that it arrives.

The form works at every address that shows the site: the preview, the customer's own domain and its `www` name.
Nothing here changes when the domain is connected. A site with a form alone needs no `ORIGIN`. With it, the form is
refused at every other address.

The other values follow from the project's name, and the scaffold fills them in. `CONTACT_PROJECT` is that name.

## Set it up on your own host

Scaffold without `--tenancy` and follow the [Node instructions](PUT-ONLINE.md#for-a-technical-person).
The standalone scaffold starts without `deploy/` or a Dockerfile.

Use the private environment settings on the host that runs the site. These apply to the contact form and the
order emails from the shop starter.

| Setting | What to enter |
| --- | --- |
| `CONTACT_TO` | The single mailbox that should receive messages from the site. |
| `SMTP_FROM` | A sender address your mail provider has approved. |
| `SMTP_URL` | Your provider's SMTP endpoint, such as `smtp://smtp.example.com:587` for STARTTLS or `smtps://smtp.example.com:465` for TLS on connection. |

If the provider requires sign-in, put `username:password@` before the host in the private URL. Percent-encode
special characters in the username and password. Keep the URL on the host and out of the repository, the handover
zip and diagnostic logs. Set `ORIGIN` to the public HTTPS address, then send a message in every language and check
its arrival. The visitor's address appears only as the reply address.

## When nothing arrives

The visitor sees that the message wasn't sent, and the site logs the name of the error:

| Error | Likely reason |
|---|---|
| `AccessDenied` | The sender isn't declared yet, or it is declared for another project |
| `AccessDeniedException` | `CONTACT_TO` isn't the mailbox in the declaration |
| `TimeoutError` | The site can't reach Amazon. The declaration opens the network too, so check that it is applied |
| `SMTP` | Check that the host can reach the mail provider, the sign-in works, and the sender is approved |
| `Invalid SMTP mailbox` | Enter one approved sender address and one recipient address |

## What it protects

- The form can only write to the declared mailbox, also if somebody takes over the site. Line breaks in a name
  or an address are refused.
- At most 30 messages an hour are sent, whoever writes them, so nobody can fill the mailbox. Change
  `hourlyLimit` in `src/lib/server/contact.ts` if the site is busier. The count starts again when the site
  restarts, and each copy of the site counts for itself.
- Other websites can't send the form, and a field that people don't see stops simple spam programs.
- Nothing a visitor writes is stored or logged. A failure is logged without any of it.

## Try it

`npm run build && npm run test:browser` fills in the form as a visitor. A stand-in for Amazon in
`e2e/mail-server.ts` receives the mail, so nothing leaves your machine.

With a built site, `CONTACT_TEST_SMTP=1 npm run test:browser -- e2e/contact.spec.ts` uses a local SMTP relay
to exercise delivery and refusal through the form in every language.

## The privacy page

Say what happens to a message. Adapt this text to the site. Fill in `message` in
`src/lib/text/<language>/privacy.json` for each language.
If you use SMTP, replace Amazon and the sending region below with your provider and the actual region.

> Når du bruger formularen, får vi dit navn, din mailadresse og din besked som en mail. Mailen sendes gennem
> Amazon i EU. Vi bruger oplysningerne kun til at svare dig. Hjemmesiden gemmer dem ikke, og vi sletter mailen,
> når der er gået [antal] måneder, medmindre du bliver kunde.
>
> When you use the form, we get your name, your email address and your message as an email. The email is sent
> through Amazon in the EU. We use the information only to answer you. The website doesn't store it, and we
> delete the email after [number] months, unless you become a customer.

## Add it to a site made from `svelte-site`

Make a fresh site with a form beside your own, with the same name, and take the form from it:

```sh
git clone https://github.com/devantler-tech/application-template my-site-with-form
cd my-site-with-form
git remote remove origin
scripts/scaffold.sh svelte-site-form --tenancy <name of the site>
```

1. Copy these over the site's own: `Dockerfile`, `server.js`, `vite.config.ts`, `src/env.ts`, `src/params.ts`,
   `src/lib/server/`, `src/routes/`, `src/lib/pages/Contact.svelte`, `src/lib/contact.ts`, `src/lib/redirects.ts`, `e2e/` and this page.
   Use the new `contact.json` in each language. Keep the old address, menu label, title and description.
2. Delete `nginx.conf`. A header the site has changed there must be moved to `server.js`.
3. Copy `dependencies`, the packages the site doesn't have, and the `build`, `start` and `serve:test` scripts from
   `package.json`. Use `serve:test` as the command in `playwright.config.ts`. Then run
   `npm uninstall @sveltejs/adapter-static`.
4. Copy `deploy/serviceaccount.yaml` and `deploy/contact-form-patch.yaml`, and list them in
   `deploy/kustomization.yaml` as the fresh site does.
5. Follow the setup for your host and run the checks.
