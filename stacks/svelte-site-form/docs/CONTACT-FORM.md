# Contact form

The contact page has a form that sends a visitor's message to one mailbox. It works without scripts, in both
languages. When something is missing or the mail server doesn't answer, the visitor sees why and keeps the
text.

## What to set

| Setting | What it is |
|---|---|
| `ORIGIN` | The address of the site, such as `https://example.com`. The form is refused when it is wrong |
| `CONTACT_TO` | The mailbox that gets the messages |
| `CONTACT_FROM` | The sender the mail server accepts. The visitor's own address is only used for the reply |
| `SMTP_HOST`, `SMTP_PORT` | The mail server. The port is 587 when you leave it out, and the connection must be encrypted |
| `SMTP_USER`, `SMTP_PASSWORD` | The sign-in for the mail server |

As a platform tenant, set the first four in `deploy/deployment.yaml` and store the last two at the path that
`deploy/externalsecret.yaml` names.

## What the platform needs

Ask for these in the platform repository before the first release:

1. **A sender.** A sign-in for the mail server that may only send as `CONTACT_FROM`, and the DNS records that
   let that address be trusted.
2. **A network rule.** A tenant can't reach the internet by itself, so the rule must let it reach `SMTP_HOST`
   on port 587.

## What it protects

- The recipient is a setting, so nobody can use the form to write to others. Line breaks in a name or an
  address are refused.
- At most 30 messages an hour are sent, whoever writes them, so nobody can fill the mailbox. Change
  `hourlyLimit` in `src/lib/server/contact.ts` if the site is busier. The count starts again when the site
  restarts, and each copy of the site counts for itself.
- Other websites can't send the form, and a field that people don't see stops simple spam programs.
- Nothing a visitor writes is stored or logged. A failure is logged with a code and no names.

## Try it

Run a mail server that shows what it gets, and point the site at it:

```sh
docker run --rm -p 127.0.0.1:2525:1025 -p 127.0.0.1:8025:8025 axllent/mailpit
npm run build
ORIGIN=http://127.0.0.1:3000 CONTACT_TO=mailbox@example.invalid CONTACT_FROM=website@example.invalid \
  SMTP_HOST=127.0.0.1 SMTP_PORT=2525 npm start
```

Write a message at `http://127.0.0.1:3000/kontakt/`, and read it at `http://127.0.0.1:8025`.

## The privacy page

Say what happens to a message. Adapt this text to what is true for the site, and put it under "Når du skriver
til os" and "When you write to us" in `src/lib/pages/Privacy.svelte`:

> Når du bruger formularen, får vi dit navn, din mailadresse og din besked som en mail. Vi bruger dem kun til
> at svare dig. Hjemmesiden gemmer dem ikke, og vi sletter mailen, når der er gået [antal] måneder, medmindre
> du bliver kunde.
>
> When you use the form, we get your name, your email address and your message as an email. We use them only
> to answer you. The website doesn't store them, and we delete the email after [number] months, unless you
> become a customer.

## Add it to a site made from `svelte-site`

Make a fresh site with a form beside your own, with the same name, and take the form from it. Leave out
`--tenancy` if the site isn't a platform tenant:

```sh
git clone https://github.com/devantler-tech/application-template my-site-with-form
cd my-site-with-form
git remote remove origin
scripts/scaffold.sh svelte-site-form --tenancy <name of the site>
```

1. Copy these over the site's own: `Dockerfile`, `server.js`, `vite.config.ts`, `src/env.ts`, `src/params.ts`,
   `src/lib/server/`, `src/routes/`, `src/lib/pages/Contact.svelte`, `e2e/` and this page.
2. Delete `nginx.conf`. A header the site has changed there must be moved to `server.js`.
3. Copy `dependencies`, the packages the site doesn't have, and the `start` and `serve:test` scripts from
   `package.json`. Use `serve:test` as the command in `playwright.config.ts`. Then run
   `npm uninstall @sveltejs/adapter-static`.
4. For a platform tenant, copy `deploy/secretstore.yaml` and `deploy/externalsecret.yaml`, list both in
   `deploy/kustomization.yaml`, and copy `env` from `deploy/deployment.yaml`.
5. Set the values above, and run the checks.
