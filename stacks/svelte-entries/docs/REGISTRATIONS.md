# Registration starter

This app collects a name and email address, shows registrations after team sign-in,
and downloads the same records as a UTF-8 CSV. The pages
send no scripts, so a slow connection never loses what a visitor typed. If one of your
pages needs a script, set `csr = true` in its `+page.ts` and give its fields no `value`,
or Svelte replaces what was typed before the script arrived.
Start by replacing the form's wording and fields with those your team actually needs.

## Start locally

Use the Node version from `.node-version` and Docker with Compose. Run `npm ci`.
In a local `.env` file, set `REGISTRATIONS_DB_PASSWORD` to a local database password
and `TEAM_ACCESS_KEY` to a fresh 32-byte random key encoded as 43 base64url characters.
Keep the key in your password manager and your local environment.

Set `PGHOST=127.0.0.1`, `PGPORT=55432`, `PGUSER=registrations`, and
`PGDATABASE=registrations`. Set `PGPASSWORD` to the same value as
`REGISTRATIONS_DB_PASSWORD`. You can also use `DATABASE_URL` for an existing database.
Run `npm run local` to start the database, apply the migrations and serve the app.
Visit the address printed by Vite, submit a test registration and follow **Team area**.

## Configure a tenant

The platform scaffold already supplies PostgreSQL. Set `ORIGIN` in
`deploy/deployment.yaml` to the app's public HTTPS origin and place the
generated team key under `team-access-key` in the tenant Secret named in that patch.
The adapter uses the configured origin to check form submissions.
[SvelteKit Node adapter](https://svelte.dev/docs/kit/adapter-node#origin-protocol-header-host-header-and-port-header)

The starter shares one team key and keeps short-lived sessions in PostgreSQL.
Switch to an identity provider with individual accounts before you need to grant
or revoke access per person. Rotating the shared key revokes active sessions and
requires the team to sign in again.

Set `ENTRY_RETENTION_DAYS` to the retention period you agreed with your team.
The app defaults to 90 days. It deletes expired registrations at startup, hourly
while running, and before the team reads or exports its list.

## Test against an isolated database

Use a dedicated local test database with no real registrations. Set
`DATABASE_URL` and `TEAM_ACCESS_KEY` in the shell, start that database and run
`npm run build`, `npm exec -- playwright install chromium` and `npm run test:browser`.
The browser suite adds synthetic rows to that database.
