# application-template

Start a new devantler-tech application from one template: pick a **Go**, **.NET**, **SvelteKit**
or bring-your-own stack, and choose whether it runs on the
[devantler-tech platform](https://github.com/devantler-tech/platform) as a **tenant**. One
command lays down the stack and, if you want it, the tenancy; a weekly sync keeps the shared
plumbing current afterwards.

This template replaces three starters that could not be combined: `go-template` and
`dotnet-template` had no platform tenancy, and the tenant starter, formerly called
`platform-tenant-template`, had no language stack. An application could only follow one of
them.

```mermaid
flowchart LR
    template[application-template] --> scaffold["scripts/scaffold.sh &lt;stack&gt; [--tenancy]"]
    scaffold --> go[Go service]
    scaffold --> job[Scheduled Go job]
    scaffold --> invoices[Scheduled e-conomic drafts]
    scaffold --> dotnet[.NET service]
    scaffold --> svelte[SvelteKit app]
    scaffold --> entries[SvelteKit registrations]
    scaffold --> accounts[SvelteKit user accounts]
    scaffold --> site[SvelteKit website]
    scaffold --> form[SvelteKit website with a form]
    scaffold --> shop[Website with Stripe Checkout]
    scaffold --> none[Your own stack]
    scaffold --> manifests[Manifests only]
    go & job & invoices & dotnet & svelte & entries & accounts & site & form & shop & none --> tenancy{--tenancy?}
    tenancy -- yes --> tenant[Platform tenant: deploy/, signed image and manifests, delivery gates]
    tenancy -- no --> app[Application: CI and releases only]
    manifests --> mtenant[Platform tenant: deploy/, signed manifests, delivery gates]
```

## What you get

| Choice | Adds |
|---|---|
| `go` | A Go `net/http` server with OpenFeature feature flags, table-driven tests, golangci-lint v2 and the shared Go validator in CI |
| `go-job` | A one-shot Go integration with retry and duplicate-prevention tests. With `--tenancy`, runs as a Kubernetes CronJob |
| `go-job-economic` | A scheduled Go job that turns Danish orders into draft invoices in e-conomic. It runs locally with a made-up shop and a fake e-conomic |
| `dotnet` | An ASP.NET Core minimal API on .NET 11 with OpenFeature, xUnit v3 tests and warnings-as-errors analyzers, built and tested in CI |
| `svelte` | A SvelteKit 3 and Svelte 5 app on Node 26 with `adapter-node`, OpenFeature, Vitest, svelte-check and ESLint |
| `svelte-entries` | A SvelteKit registration form, password-protected team list, CSV export and PostgreSQL retention |
| `svelte-accounts` | Email codes, personal accounts and a private note in PostgreSQL. The owner can close an account or sign someone out everywhere |
| `svelte-site` | A SvelteKit website in one or more languages (Danish and English by default), built to finished files and served by nginx with security headers. CI checks accessibility, weight, loading time, dead links and leftover placeholders on every page |
| `svelte-site-form` | The same website, served by Node, with a contact form that sends messages to one mailbox and works without scripts. CI tests the form as a visitor uses it |
| `svelte-site-payments` | The website with a contact form and a few fixed-price products. Buyers pay on Stripe’s page and the owner gets an email |
| `none` | A placeholder CI job for a stack you bring yourself; with `--tenancy` also a placeholder Dockerfile, otherwise you add your own build files |
| `manifests` | A platform tenant with no image, such as a set of Crossplane managed resources: an empty `deploy/`, a signed manifests release on every `v*` tag, and CI that renders `deploy/` before merge. It implies `--tenancy` |
| `--tenancy` | `deploy/` Kustomize manifests, a signed image and manifests release on every `v*` tag, and CI that builds the image and renders `deploy/` before merge |

The web starters serve a placeholder page at `GET /` on port 3000, where their probes look.
The `go-job` starter moves one sample record and exits.

## Shared across every application

The weekly template sync keeps one copy of each cross-cutting concern current in every
application. Where an application needs to differ, it changes its own overlay file, which the sync
never touches, rather than the shared file:

| Concern | Shared, kept current by the sync | Yours, to diverge |
|---|---|---|
| Releases | `release.yaml`: Conventional-Commit releases | `.releaserc` |
| Linting | `lint.yaml` and `.github/mega-linter.base.yml`: MegaLinter for workflows, scripts, Dockerfiles, Markdown, YAML, JSON, manifests and secrets; Go applications lint through the shared Go validator instead | `.mega-linter.yml`, which extends the base |
| Markdown and YAML style | `.markdownlint.json`, `.yamllint.yml` | list them in `.templatesyncignore` and own them |
| Code scanning | `codeql.yaml`: advanced CodeQL, with languages detected from your files | `.github/codeql/codeql-config.yml` |
| Code review | `.coderabbit.yaml`, layered over the organization's CodeRabbit settings | list it in `.templatesyncignore` and own it |
| Dependency updates | Renovate for `deploy/` image tags and Helm charts only (tenants), extending the organization preset | `.github/dependabot.yml` for packages, Actions and the Dockerfile |
| Agent instructions | `CLAUDE.md` | `AGENTS.md` |

The organization's required workflows (dependency review, workflow scanning, auto-merge policy
and PR admission) apply to every repository without any file here. Advanced CodeQL stays off
until the repository's default setup is turned off and the `CODEQL_SETUP` variable is set to
`advanced`; [`codeql.yaml`](.github/workflows/codeql.yaml) explains the switch.

## Try it locally

You need Git and a POSIX shell. To build the result you also need the stack's toolchain (a Go
toolchain meeting its `go.mod`, or the .NET SDK its `global.json` names) or Docker. No GitHub
token, cloud account or cluster is needed. This scaffolds a Go tenant in a throwaway copy:

```sh
git clone --depth 1 https://github.com/devantler-tech/application-template.git demo-app
cd demo-app
rm -rf .git
scripts/scaffold.sh go --tenancy
go test ./...
```

Success is the scaffold printing `Scaffolded 'demo-app' (stack: go, platform tenant: yes).`
and the tests passing. `kubectl kustomize deploy/` then renders the tenant's manifests and
`docker build .` builds its image. The scaffold refuses to run in a checkout of this template
itself, which is why the copy drops `.git`.

To try a scheduled integration, run `scripts/scaffold.sh go-job`, `go test ./...` and `go run .`
in a fresh copy. The demo logs `transfer complete` with `records=1` and exits.
Add `--tenancy` to the scaffold command to render the CronJob with
`kubectl kustomize deploy/`. The scaffolded copy includes a guide in
`docs/SCHEDULED-JOBS.md`.

To try draft invoices in another fresh copy, leave both keys unset.
Run `sh scripts/scaffold.sh go-job-economic`, then `go test ./...` and `go run .`.
The job makes one draft in memory. Read `docs/SCHEDULED-JOBS.md` before connecting
an agreement. Both job starters accept `--tenancy`.

To start a registration app, choose `scripts/scaffold.sh svelte-entries`. The
[registration guide](stacks/svelte-entries/docs/REGISTRATIONS.md) covers local setup,
team sign-in, retention and exporting registrations after hosting ends.

For individual accounts, choose `scripts/scaffold.sh svelte-accounts`. See
`docs/ACCOUNTS.md` in the app for the owner, mail setup and local tests.
Check mail delivery first. The platform's contact form can write to only one mailbox.

Choose a website starter for the hosting and features you need.

- `scripts/scaffold.sh svelte-site` produces static files. The [website guide](stacks/svelte-site/docs/WEBSITE.md)
  shows what to replace first.
- `scripts/scaffold.sh svelte-site-form` runs a Node server so visitors can write to the owner. The
  [contact form guide](stacks/svelte-site-form/docs/CONTACT-FORM.md) covers setup and adding the form to an existing site.
- `scripts/scaffold.sh svelte-site-payments` runs a Node server for the contact form and shop. The
  [payments guide](stacks/svelte-site-payments/docs/PAYMENTS.md) covers cards and MobilePay. The shop needs the
  owner's terms and Stripe account.

To improve this upstream template, follow [CONTRIBUTING.md](CONTRIBUTING.md).

## Create an application

1. **Create the repository from this template.** On GitHub, choose **Use this template**, then
   **Create a new repository**, and clone it. In the devantler-tech organization, open a pull
   request that adds a `Repository` manifest to
   [`deploy/repositories/`](https://github.com/devantler-tech/.github/tree/main/deploy/repositories)
   instead, with this repository as its template.
2. **Scaffold it.** In your new repository's checkout, run
   [`scripts/scaffold.sh`](scripts/scaffold.sh) once with your stack, and `--tenancy` if it will
   run on the platform:

   ```sh
   scripts/scaffold.sh go --tenancy
   ```

   The name defaults to the directory name and must equal the repository name; pass it as the
   last argument to choose it yourself. [What the scaffold changes](docs/REFERENCE.md#what-the-scaffold-changes)
   lists everything it touches. Review `git status` and `git diff`, then commit.
3. **Make it yours.** Replace the placeholder page with your app, fill in the remaining
   placeholders in `AGENTS.md`, and replace `README.md` and `CONTRIBUTING.md` with your own.
4. **Protect your own files from the weekly sync.** Tailor the supplied
   [`.templatesyncignore`](.templatesyncignore). [The ownership reference](docs/REFERENCE.md#what-the-template-owns-vs-what-you-own)
   explains which files sync may replace. Sync needs the configured GitHub App credentials.
   Existing applications must confirm their own ignore file contains `CONTRIBUTING.md` before
   the sync runs. The current workflow merges new ignore entries, but an older consumer
   workflow may not; add and commit the entry yourself if missing. If a sync PR is already
   open, restore your tailored guide and commit the ignore entry before merging it: the entry
   does not undo changes already proposed.
5. **Register a tenant on the platform.** Follow
   [`platform/docs/TENANTS.md`](https://github.com/devantler-tech/platform/blob/main/docs/TENANTS.md).

Default PR CI always builds the tenant image and renders `deploy/` before merge, using no
secrets or write authority. Keep the `delivery-inputs` job and its entry in
`ci-required-checks` when you change the stack job. This catches the same image and manifest
failures in the pull request that introduced them instead of during release or reconciliation.
An application scaffolded without `--tenancy` has no such job. A `manifests` tenant has no
image, so its `delivery-inputs` job only renders `deploy/` and its release publishes `deploy/`
alone.

After authorized App setup and platform registration, eligible Conventional Commits can produce
tags that trigger the signed publishing pipeline. Neither a local render nor the presence of
workflow files proves publication or a live deployment. [How publishing works](docs/REFERENCE.md#how-publishing-works)
explains the handoff and checks. Release and publication intentionally no-op in this upstream
template repository.

When company portal registration is enabled, you can register a running Devantler Tech-owned
application. First confirm that the repository is approved for portal read access under the
`portal-application-files` policy in `devantler-tech/.github`. Then merge
`.github/devantler-tech.yaml` into the repository's default branch. For the file format and
how to verify registration, follow the
[company portal registration instructions](https://github.com/devantler-tech/business-site/blob/main/server/BILLING.md#our-own-applications).

## Reference

[`docs/REFERENCE.md`](docs/REFERENCE.md) covers what the scaffold and the rename change, which
files the template keeps in sync and which are yours, how publishing works, and how to validate
the template locally.

The template is [Apache-2.0 licensed](LICENSE). Upstream community and private
security-reporting routes are in [CONTRIBUTING.md](CONTRIBUTING.md); applications own their own
contribution and disclosure policies.

[Devantler Tech](https://devantler.tech/about/) maintains this template and builds
[fixed-price web apps](https://devantler.tech/web-apps/) and
[systems integrations](https://devantler.tech/integrations/) for businesses.
