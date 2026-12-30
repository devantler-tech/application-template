# User accounts

Anyone who can receive a code can open an account. Each person can see their email,
edit their name and private note, sign out or delete their account. The email is the
sign-in address and stays fixed. Replace the note with the first thing the customer
wants to keep private. Keep the check in both the read and the save action.

## Before taking the order

Ask who will own the app and who can join. For staff who already sign in through work,
use the platform's sign-in so their employer can grant and remove access in one place.

**Check mail first.** The [platform's contact form sender](https://github.com/devantler-tech/platform/blob/main/docs/TENANTS.md)
can write to just one mailbox. Codes need a sender on the customer's domain that can
write to users. [Platform issue 8949](https://github.com/devantler-tech/platform/issues/8949)
tracks this work. Keep the app off the public site until that service or an approved
Amazon SES setup is ready. Keep the contact form's restriction in place.

## Try it locally

In a new copy of the template, run `scripts/scaffold.sh svelte-accounts --tenancy my-app`.
Use the project's name. Leave out `--tenancy` to run it elsewhere.
Use Node 26 and Docker. Install the tools once, then run the checks.

```sh
npm ci
docker pull postgres:18-alpine
npm exec -- playwright install chromium
npm run lint
npm run check
npm test
npm run build
npm run test:browser
```

The tests start a fresh PostgreSQL container and a local stand-in for SES.
They use ports 3917 and 3918 and discard the data afterwards. To see the sign-in
flow, add `-- --headed` to the last command. Run `npm run test:safety` after the build
to see which test catches each missing safeguard in a throwaway copy.

One local rehearsal took **23.3 seconds** from the scaffold command through
`npm ci`, build and the Danish desktop journey without scripts. It included
sign-in, the private note, owner controls and deletion. The package cache,
browser and database image were ready. It did not include live mail approval,
DNS or a deployment.

For a local app with your development sender, put the settings below in `.env`.
Use `ORIGIN=http://127.0.0.1:5173`, `PGHOST=127.0.0.1`, `PGPORT=55432` and
`registrations` for both `PGUSER` and `PGDATABASE`. Give `REGISTRATIONS_DB_PASSWORD`
and `PGPASSWORD` the same local password. Run `npm run local`.

## Go live

1. Set `OWNER_EMAIL` in `deploy/mail-patch.yaml` to the agreed mailbox. Set `ORIGIN`
   in `deploy/deployment.yaml` to the exact public HTTPS address without a trailing
   slash. Only a verified sign-in with the owner's address gets owner rights, even
   if a customer joins first.
2. Set `ACCOUNT_FROM` in `deploy/deployment.yaml` to the verified sender. Confirm
   the role, SES tenant (`CONTACT_PROJECT`), configuration set, bounce address,
   region and network access with the mail operator. The pod uses a short-lived
   token. Elsewhere, supply the same settings, AWS role and `DATABASE_URL`.
3. Generate 32 random bytes in a password manager and encode them as base64url
   without padding (43 characters). Put this in OpenBao under
   `apps/<project>/config`, property `better_auth_secret`. The app reads
   `BETTER_AUTH_SECRET`. Keep it out of Git and logs.
4. On the platform each visitor already has their own sign-in limit: the gateway
   adds their address last, and `ADDRESS_HEADER` and `XFF_DEPTH` in
   `deploy/deployment.yaml` read it. Set the same two elsewhere when a proxy stands
   in front, with `XFF_DEPTH` as the number of proxies you run. Leave both out
   without a proxy, or a visitor could make up an address. Keep request bodies
   and cookies out of logs.
5. Agree on retention and backups. Deploy the image and manifests. The first
   start creates the tables in the app's own PostgreSQL. Try a code in a second
   mailbox. As owner, open **All accounts** and sign that user out everywhere.
   Check the user can sign in again. Then close the test account and check they cannot.

Closing blocks access and keeps the record. Deleting your account removes the
profile, note, pending code and sessions. To change owners, set the new address
and restart all copies. Confirm that the new owner can open **All accounts**.

## Why email codes

A code works without scripts. A link can end up in a log or be opened by a mail
scanner. Passkeys need browser scripting and a recovery plan. Passwords add
storage and resets. Anyone with access to the mailbox can sign in.

[Better Auth](https://www.better-auth.com/docs/plugins/email-otp) 1.7.32
([MIT](https://github.com/better-auth/better-auth/blob/v1.7.32/LICENSE))
generates and consumes codes, checks expiry and manages signed sessions.
Node's crypto tools alone would leave us to maintain each of those steps.
Only the app's form actions call the library. SvelteKit checks the form origin.

An eight-digit code works once for five minutes. Three mistakes use it up.
In five minutes one address may request three codes and try six times.
One sender may request twelve and try twenty times across addresses.
PostgreSQL holds keyed hashes for codes and counters. Sessions last eight
hours. The cookie is private to the host, HTTP-only, SameSite Strict and secure
on HTTPS. The app allows HTTP only on the local machine.
