#!/usr/bin/env sh
# Exercise scripts/scaffold.sh for every stack, with and without tenancy, in
# disposable copies of this template, and check what each one leaves behind.
# Building and running the results is .github/workflows/validate-stacks.yaml's job.
set -eu

script_dir=$(CDPATH='' cd -P -- "$(dirname -- "$0")" && pwd)
repo_root=$(dirname -- "$script_dir")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

fail() {
	echo "FAIL: $*" >&2
	exit 1
}

# copy_template <dir> — copy the template's tracked and untracked, non-ignored files.
copy_template() {
	mkdir -p "$1"
	if git -C "$repo_root" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
		(cd "$repo_root" && git ls-files -z --cached --others --exclude-standard |
			xargs -0 tar -cf - 2>/dev/null) | tar -xf - -C "$1"
	else
		(cd "$repo_root" && tar -cf - --exclude=.git .) | tar -xf - -C "$1"
	fi
	[ -f "$1/scripts/scaffold.sh" ] || fail "could not copy the template into $1"
}

# Paths the scaffold always removes, and the tenant plumbing it removes without --tenancy.
template_only='stacks .github/workflows/validate-scaffold.yaml .github/workflows/validate-stacks.yaml
.github/workflows/megalinter-on-main.yaml
scripts/scaffold.sh scripts/scaffold.test.sh scripts/rename-placeholders.sh
scripts/rename-placeholders.test.sh scripts/agent-instructions.test.sh
scripts/workflow-caller-contract.test.sh scripts/tenant-ci-contract.test.sh scripts/scaffold-contract-helpers.sh
scripts/pod-security-admission.test.sh scripts/pod-security-admission-contract.test.sh
scripts/tenant-rbac.test.sh scripts/tenant-rbac-contract.test.sh
scripts/platform-tenant-envelope.test.sh scripts/platform-tenant-envelope-contract.test.sh
scripts/platform-network-floor.test.sh scripts/platform-network-floor-contract.test.sh
scripts/platform-vpa-floor.test.sh scripts/platform-vpa-floor-contract.test.sh
scripts/validate-workflow-queues.test.sh
scripts/propose-news.test.sh'
tenant_only='deploy Dockerfile renovate.json .github/workflows/cd.yaml'

# ignored <ignore-file> <path> — the path, or its directory form, is a line of the ignore file.
ignored() {
	grep -Fxq -- "$2" "$1" || grep -Fxq -- "$2/" "$1"
}

# markers_in <file> — print every scaffold marker left in a file.
markers_in() {
	grep -nE '(#|<!--) (stack|tenancy|template|lint|image|manifests|backing-services|dependabot-(go|dotnet|svelte)):(begin|end)| # (tenancy|template|lint|image|manifests)$' "$1" || true
}

printf '# Project instructions\n\n@AGENTS.md\n' | cmp -s - "$repo_root/CLAUDE.md" ||
	fail "CLAUDE.md must import only AGENTS.md below the project instructions heading"

# The marker check must see the markers the unscaffolded template carries.
for file in .github/workflows/ci.yaml .github/dependabot.yml AGENTS.md; do
	[ -n "$(markers_in "$repo_root/$file")" ] || fail "negative control: no scaffold markers found in the template's $file"
done

# Everything the scaffold removes must stay removed: template-sync skips ignored paths.
for path in $template_only; do
	ignored "$repo_root/.templatesyncignore" "$path" ||
		fail ".templatesyncignore does not list $path, so template-sync would bring it back"
done

# What the copy-paste check may skip: generated files, documents, images and deploy/,
# whose overlays repeat by design.
copy_paste_ignores='**/node_modules/**
**/.git/**
**/report/**
**/megalinter-reports/**
**/*cache*/**
**/deploy/**/*.yaml
**/deploy/**/*.yml
**/pnpm-lock.yaml
**/*.json
**/*.md
**/*.html
**/*.xml
**/*.jpg
**/*.png
**/*.svg
**/*.zip
**/*.bin'

check_common() {
	dir=$1
	cmp -s "$repo_root/CLAUDE.md" "$dir/CLAUDE.md" ||
		fail "$label: CLAUDE.md did not keep its canonical AGENTS.md import"
	if grep -qx '# Stack' "$dir/AGENTS.md"; then
		fail "$label: AGENTS.md contains the standalone fragment heading"
	fi
	for file in .github/workflows/ci.yaml .github/dependabot.yml AGENTS.md; do
		left=$(markers_in "$dir/$file")
		[ -z "$left" ] || fail "$label: scaffold markers left in $file: $left"
		yq eval '.' "$dir/$file" >/dev/null 2>&1 || [ "$file" = AGENTS.md ] ||
			fail "$label: $file is not valid YAML"
	done
	for path in $template_only; do
		[ ! -e "$dir/$path" ] || fail "$label: template-only $path was not removed"
	done
	grep -q 'scripts/scaffold.sh' "$dir/AGENTS.md" &&
		fail "$label: AGENTS.md still describes the scaffold"
	grep -q 'scripts/scaffold.sh' "$dir/.github/workflows/ci.yaml" &&
		fail "$label: ci.yaml still describes the scaffold"
	yq eval -e '
		(.jobs."ci-required-checks".needs | sort | join(","))
		== ([.jobs | keys | .[] | select(. != "ci-required-checks")] | sort | join(","))
	' "$dir/.github/workflows/ci.yaml" >/dev/null ||
		fail "$label: CI - Required Checks does not aggregate exactly the other jobs"
	yq eval -e '.jobs.stack' "$dir/.github/workflows/ci.yaml" >/dev/null ||
		fail "$label: ci.yaml has no stack job"
	for path in .coderabbit.yaml .github/mega-linter.base.yml .github/workflows/codeql.yaml \
		.github/workflows/lint.yaml .github/codeql/codeql-config.yml; do
		[ -f "$dir/$path" ] || fail "$label: shared $path is missing"
	done
	grep -qx 'EXTENDS: .github/mega-linter.base.yml' "$dir/.mega-linter.yml" ||
		fail "$label: .mega-linter.yml does not extend the shared base"
	# MegaLinter's own default skips every YAML file, so copied workflow steps go unseen.
	# Pin the settings whole: a wider ignore or another option could hide workflows again.
	yq eval -e '
		(keys | sort | join(",")) == "ignore,reporters,threshold"
		and .threshold == 0
	' "$dir/.jscpd.json" >/dev/null &&
		[ "$(yq eval -r '.ignore[]' "$dir/.jscpd.json")" = "$copy_paste_ignores" ] ||
		fail "$label: .jscpd.json is missing or may leave workflows out of the copy-paste check"
	# Go is linted by the shared Go validator; every other stack calls the shared lint job.
	if [ "$stack" = go ] || [ "$stack" = go-job ] || [ "$stack" = go-job-economic ]; then
		yq eval -e '.jobs | has("lint") | not' "$dir/.github/workflows/ci.yaml" >/dev/null ||
			fail "$label: a Go application lints twice"
	else
		yq eval -e '.jobs.lint.uses == "./.github/workflows/lint.yaml"' "$dir/.github/workflows/ci.yaml" >/dev/null ||
			fail "$label: ci.yaml does not call the shared lint job"
	fi
	# shellcheck disable=SC2016
	yq eval -e '(.updates | length) as $all | [.updates[] | select(.directory == "/" or (.directories // [] | join(",")) == "/")] | length == $all' \
		"$dir/.github/dependabot.yml" >/dev/null ||
		fail "$label: a Dependabot entry still points into the template's stacks/"
}

check_tenancy() {
	dir=$1
	for path in $tenant_only; do
		[ -e "$dir/$path" ] || fail "$label: tenant $path is missing"
	done
	yq eval -e '.jobs."delivery-inputs" and .jobs."workflow-queues"' \
		"$dir/.github/workflows/ci.yaml" >/dev/null || fail "$label: the tenant CI gates are missing"
	yq eval -e '[.updates[] | select(."package-ecosystem" == "docker")] | length == 1' \
		"$dir/.github/dependabot.yml" >/dev/null || fail "$label: the image's Dependabot entry is missing"
	# shellcheck disable=SC2016
	grep -Fq 'build the tenant image and render `deploy/` before merge' "$dir/AGENTS.md" ||
		fail "$label: AGENTS.md lost the delivery-input invariant"
	if [ "$stack" = go-job ] || [ "$stack" = go-job-economic ]; then
		rendered="$work/job-rendered.yaml"
		kubectl kustomize "$dir/deploy" >"$rendered"
		yq eval-all -o=json '[.]' "$rendered" >"$work/job-rendered.json"
		jq -e 'length == 1 and .[0].kind == "CronJob"' "$work/job-rendered.json" >/dev/null ||
			fail "$label: expected exactly one CronJob"
		jq -e '.[0].spec.concurrencyPolicy == "Forbid"' "$work/job-rendered.json" >/dev/null ||
			fail "$label: the CronJob must forbid overlapping runs"
		jq -e '
			.[0] | .metadata.name == "demo-app" and
			(.spec.jobTemplate.spec.template.spec.containers[0] | .name == "demo-app" and
			.image == "ghcr.io/devantler-tech/demo-app:0.0.0" and
			(has("livenessProbe") or has("readinessProbe") or has("startupProbe") | not))
		' "$work/job-rendered.json" >/dev/null || fail "$label: CronJob has the wrong name, image or probes"
	else
		for file in kustomization networkpolicy deployment; do
			left=$(markers_in "$dir/deploy/$file.yaml")
			[ -z "$left" ] || fail "$label: scaffold markers left in deploy/$file.yaml: $left"
		done
		grep -q "name: demo-app$" "$dir/deploy/deployment.yaml" ||
			fail "$label: deploy/ was not renamed to the application"
		grep -q 'REPLACE_ME' "$dir/deploy/deployment.yaml" &&
			fail "$label: deploy/ still carries a placeholder image"
	fi
	# The scaffolded gate must satisfy the same contract as the template's own.
	sh "$repo_root/scripts/tenant-ci-contract.test.sh" --validate \
		"$dir/.github/workflows/ci.yaml" "$repo_root/.github/workflows/validate-scaffold.yaml" \
		"$repo_root/README.md" "$dir/AGENTS.md" "$repo_root/.templatesyncignore" \
		"$repo_root/docs/REFERENCE.md" || fail "$label: the scaffolded CI breaks the tenant CI contract"
}

check_plain() {
	dir=$1
	for path in $tenant_only .dockerignore nginx.conf; do
		[ ! -e "$dir/$path" ] || fail "$label: tenant $path was not removed"
	done
	for path in .github/workflows/cd.yaml renovate.json; do
		ignored "$dir/.templatesyncignore" "$path" ||
			fail "$label: .templatesyncignore does not keep the removed $path out"
	done
	expected=stack,lint,ci-required-checks
	case $stack in go | go-job | go-job-economic) expected=stack,ci-required-checks ;; esac
	[ "$(yq eval '.jobs | keys | join(",")' "$dir/.github/workflows/ci.yaml")" = "$expected" ] ||
		fail "$label: ci.yaml should hold only $expected"
	yq eval -e '[.updates[] | select(."package-ecosystem" == "docker")] | length == 0' \
		"$dir/.github/dependabot.yml" >/dev/null || fail "$label: Dependabot still updates a removed image"
	grep -q 'deploy/' "$dir/AGENTS.md" && fail "$label: AGENTS.md still describes deploy/"
	true
}

check_dependabot_policy() {
	config=$1/.github/dependabot.yml
	ecosystem=$2
	filter=".updates[] | select(.\"package-ecosystem\" == \"$ecosystem\")"
	expected=$(yq eval -o=json "$filter | .directory = \"/\" | del(.directories) | sort_keys(..)" "$repo_root/.github/dependabot.yml")
	actual=$(yq eval -o=json "$filter | sort_keys(..)" "$config")
	[ -n "$expected" ] && [ "$actual" = "$expected" ] ||
		fail "$label: the $ecosystem policy must match the template and use the application root"
}

check_go() {
	dir=$1
	grep -qx 'module github.com/devantler-tech/demo-app' "$dir/go.mod" || fail "$label: go.mod was not renamed"
	if [ "$stack" = go ]; then
		grep -rq 'github.com/devantler-tech/app' "$dir/main.go" "$dir/internal" &&
			fail "$label: the placeholder module path is left in the Go server"
	fi
	grep -q 'github.com/devantler-tech/demo-app$' "$dir/.golangci.yml" ||
		fail "$label: the depguard allowlist does not name the module"
	yq eval -e '.jobs.stack.uses | test("^devantler-tech/\\.github/\\.github/workflows/validate-go-project\\.yaml@[0-9a-f]{40}$")' \
		"$dir/.github/workflows/ci.yaml" >/dev/null || fail "$label: the Go job does not call the pinned shared validator"
	check_dependabot_policy "$dir" gomod
	grep -q '^- Go, ' "$dir/AGENTS.md" || fail "$label: AGENTS.md does not describe the Go stack"
}

check_go_job() {
	dir=$1
	check_go "$dir"
	for path in main.go main_test.go docs/SCHEDULED-JOBS.md; do
		[ -f "$dir/$path" ] || fail "$label: $path is missing"
	done
	if [ "$stack" = go-job-economic ]; then
		for path in shop.go economic.go invoice.go fake.go; do
			[ -f "$dir/$path" ] || fail "$label: $path is missing"
		done
		grep -q 'e-conomic' "$dir/docs/SCHEDULED-JOBS.md" || fail "$label: wrong job guide"
	elif grep -q 'e-conomic' "$dir"/*.go "$dir/docs/SCHEDULED-JOBS.md" "$dir/AGENTS.md"; then
		fail "$label: the plain job includes e-conomic"
	fi
}

check_dotnet() {
	dir=$1
	for path in DemoApp.slnx src/DemoApp/DemoApp.csproj tests/DemoApp.Tests/DemoApp.Tests.csproj global.json .editorconfig; do
		[ -f "$dir/$path" ] || fail "$label: $path is missing"
	done
	[ ! -e "$dir/src/Example" ] || fail "$label: the placeholder project directory is left"
	grep -rqE 'Example([^A-Za-z0-9_]|$)' "$dir/DemoApp.slnx" "$dir/src" "$dir/tests" &&
		fail "$label: the placeholder project name is left"
	grep -q 'ExampleFeature' "$dir/src/DemoApp/FeatureFlags.cs" ||
		fail "$label: the rename rewrote an identifier that only contains the placeholder"
	grep -q '^namespace DemoApp;' "$dir/src/DemoApp/HomePage.cs" || fail "$label: the namespace was not renamed"
	# shellcheck disable=SC2016
	grep -q '`src/DemoApp`' "$dir/AGENTS.md" || fail "$label: AGENTS.md still names the placeholder project"
	if [ -f "$dir/Dockerfile" ]; then
		grep -q '"DemoApp.dll"' "$dir/Dockerfile" || fail "$label: the Dockerfile runs the placeholder assembly"
	fi
	grep -qx 'bin/' "$dir/.gitignore" || fail "$label: .NET build output is not ignored"
	check_dependabot_policy "$dir" nuget
}

check_svelte() {
	dir=$1
	for file in package.json package-lock.json; do
		[ "$(jq -r .name "$dir/$file")" = demo-app ] || fail "$label: $file was not renamed"
	done
	[ "$(jq -r '.packages[""].name' "$dir/package-lock.json")" = demo-app ] ||
		fail "$label: the lockfile's root package was not renamed"
	if [ "$stack" = svelte ]; then
		grep -q "flagDomain = 'demo-app'" "$dir/src/lib/server/flags.ts" || fail "$label: the flag domain was not renamed"
		grep -q '<title>demo-app</title>' "$dir/src/routes/+page.svelte" || fail "$label: the page title was not renamed"
	fi
	grep -qx 'node_modules/' "$dir/.gitignore" || fail "$label: node_modules is not ignored"
	yq eval -e '.jobs.stack.name == "SvelteKit"' "$dir/.github/workflows/ci.yaml" >/dev/null ||
		fail "$label: ci.yaml does not run the SvelteKit job"
	check_dependabot_policy "$dir" npm
	grep -q '^- TypeScript, SvelteKit' "$dir/AGENTS.md" || fail "$label: AGENTS.md does not describe the SvelteKit stack"
}

check_svelte_entries() {
	dir=$1
	check_svelte "$dir"
	for path in docs/REGISTRATIONS.md src/routes/team/export/+server.ts playwright.config.ts compose.yaml; do
		[ -f "$dir/$path" ] || fail "$label: registration file $path is missing"
	done
	yq -e '.jobs.stack.steps[] | select((.run // "") | contains("npm run test:browser"))' "$dir/.github/workflows/ci.yaml" >/dev/null ||
		fail "$label: the scaffold has no browser tests in CI"
	if [ -d "$dir/deploy" ]; then
		kubectl kustomize "$dir/deploy" >"$work/registration-render.yaml"
		yq eval -e 'select(.kind == "Deployment") | .spec.template.spec.containers[0].env[]
			| select(.name == "ORIGIN") | .value == "https://demo-app.platform.devantler.tech"' \
			"$work/registration-render.yaml" >/dev/null ||
			fail "$label: the registrations origin did not render"
	fi
}

check_svelte_accounts() {
	check_svelte "$1"
	for path in docs/ACCOUNTS.md src/routes/account/+page.svelte src/routes/owner/+page.svelte 'src/routes/note/[id]/+page.svelte'; do
		[ -f "$dir/$path" ] || fail "$label: missing $path"
	done
	for path in src/routes/team src/lib/server/team-session.ts src/lib/server/contact.ts docs/REGISTRATIONS.md; do
		[ ! -e "$dir/$path" ] || fail "$label: unexpected $path"
	done
	for path in compose.yaml src/routes/+layout.ts src/routes/+layout.svelte src/lib/server/database.ts e2e/screens.ts; do
		cmp -s "$repo_root/stacks/svelte-entries/$path" "$dir/$path" || fail "$label: $path differs from the registration starter"
	done
	for path in src/lib/server/mail.ts e2e/mail-server.ts; do
		cmp -s "$repo_root/stacks/svelte-site-form/$path" "$dir/$path" || fail "$label: $path differs from the contact form"
	done
	jq -e '.dependencies["better-auth"] | test("^[0-9]+[.][0-9]+[.][0-9]+$")' "$dir/package.json" >/dev/null ||
		fail "$label: Better Auth needs an exact version"
	yq -e '.jobs.stack.steps[].run | select(. != null and contains("npm run test:browser"))' "$dir/.github/workflows/ci.yaml" >/dev/null ||
		fail "$label: CI must test accounts in a browser"
	[ -d "$dir/deploy" ] || return 0
	kubectl kustomize "$dir/deploy" >"$work/accounts.yaml"
	yq eval-all -o=json '[.]' "$work/accounts.yaml" | jq -e '
		(any(.[]; .kind == "Cluster" and .metadata.name == "demo-app-db")) and
		(any(.[]; .kind == "ExternalSecret" and .spec.target.name == "demo-app-secrets" and
			.spec.data[0].secretKey == "better-auth-secret")) and
		(any(.[]; .kind == "ServiceAccount" and .metadata.name == "mail-sender")) and
		(.[] | select(.kind == "Deployment") | .spec.template.spec |
			.serviceAccountName == "mail-sender" and
			(.containers[0].env | map({key: .name, value: (.value // .valueFrom.secretKeyRef)}) | from_entries |
				.ORIGIN == "https://demo-app.platform.devantler.tech" and .OWNER_EMAIL == "owner@example.invalid" and
				.CONTACT_PROJECT == "demo-app" and .CONTACT_TO == null and .TEAM_ACCESS_KEY == null and
				.ADDRESS_HEADER == "x-forwarded-for" and .XFF_DEPTH == "1" and
				.AWS_ROLE_ARN == "arn:aws:iam::939001610192:role/mail-sender-demo-app" and
				.DATABASE_URL.name == "demo-app-db-app" and
				.BETTER_AUTH_SECRET == {name: "demo-app-secrets", key: "better-auth-secret"}))
	' >/dev/null || fail "$label: check the owner, mail sender, database, sign-in secret and visitor address"
}

check_svelte_site() {
	dir=$1
	check_svelte "$dir"
	for path in pictures.config.ts e2e/look.ts e2e/share.ts docs/WEBSITE.md docs/PUT-ONLINE.md docs/NEWS.md docs/HOURS.md .github/workflows/update-news.yaml .github/scripts/propose-news.sh src/lib/site.ts src/lib/pages/Privacy.svelte static/favicon.svg playwright.config.ts \
		docs/VISITOR-STATISTICS.md visitor-statistics/prepare.mjs e2e/visitor-statistics.spec.ts scripts/prepare-visitor-statistics.test.mjs; do
		[ -f "$dir/$path" ] || fail "$label: website file $path is missing"
	done
	grep -q '^export const visitorStatistics[[:space:]:=]' "$dir/src/lib/site.ts" ||
		fail "$label: src/lib/site.ts is missing the visitor statistics settings"
	if grep -Eq 'visitor-statistics:(begin|end)' "$dir/src/lib/site.ts"; then
		fail "$label: src/lib/site.ts still contains visitor statistics scaffold markers"
	fi
	for path in src/lib/server src/routes/+page.svelte src/routes/+page.server.ts; do
		[ ! -e "$dir/$path" ] || fail "$label: $path belongs to a stack with a server"
	done
	yq -e '.jobs.stack.steps[] | select((.run // "") | contains("npm run test:browser"))' "$dir/.github/workflows/ci.yaml" >/dev/null ||
		fail "$label: the scaffold has no browser tests in CI"
	if [ -d "$dir/deploy" ]; then
		[ -f "$dir/nginx.conf" ] || fail "$label: the image has no server configuration"
		kubectl kustomize "$dir/deploy" >"$work/website-render.yaml"
		kinds=$(yq eval-all '[.kind] | sort | join(",")' "$work/website-render.yaml")
		[ "$kinds" = CiliumNetworkPolicy,Deployment,HTTPRoute,PodDisruptionBudget,Service ] ||
			fail "$label: a website needs no database and no secrets, but deploy/ has $kinds"
		grep -q 'DATABASE_URL\|cnpg' "$work/website-render.yaml" &&
			fail "$label: deploy/ still refers to a database"
	fi
	true
}

check_svelte_site_form() {
	dir=$1
	check_svelte "$dir"
	for path in pictures.config.ts e2e/look.ts e2e/share.ts docs/WEBSITE.md docs/PUT-ONLINE.md docs/NEWS.md docs/HOURS.md .github/workflows/update-news.yaml .github/scripts/propose-news.sh docs/CONTACT-FORM.md src/lib/site.ts src/lib/pages/Privacy.svelte src/lib/server/contact.ts server.js; do
		[ -f "$dir/$path" ] || fail "$label: website file $path is missing"
	done
	for path in nginx.conf src/lib/server/flags.ts src/routes/+page.svelte \
		docs/VISITOR-STATISTICS.md visitor-statistics e2e/visitor-statistics.spec.ts scripts/prepare-visitor-statistics.test.mjs; do
		[ ! -e "$dir/$path" ] || fail "$label: $path does not belong to a website with a form"
	done
	if grep -Eq 'visitorStatistics|visitor-statistics:(begin|end)' "$dir/src/lib/site.ts"; then
		fail "$label: src/lib/site.ts still contains visitor statistics settings or scaffold markers"
	fi
	yq -e '.jobs.stack.steps[] | select((.run // "") | contains("npm run test:browser"))' "$dir/.github/workflows/ci.yaml" >/dev/null ||
		fail "$label: the scaffold has no browser tests in CI"
	if [ -d "$dir/deploy" ]; then
		kubectl kustomize "$dir/deploy" >"$work/form-render.yaml"
		kinds=$(yq eval-all '[.kind] | sort | join(",")' "$work/form-render.yaml")
		[ "$kinds" = CiliumNetworkPolicy,Deployment,HTTPRoute,PodDisruptionBudget,Service,ServiceAccount ] ||
			fail "$label: a website with a form needs its own account, no database and no secrets, but deploy/ has $kinds"
		grep -q 'DATABASE_URL\|cnpg' "$work/form-render.yaml" &&
			fail "$label: deploy/ still refers to a database"
		# The names that the platform's mail sender for this project trusts.
		sender=$(yq eval 'select(.kind == "Deployment") | .spec.template.spec | .serviceAccountName + " " +
			(.containers[0].env[] | select(.name == "CONTACT_PROJECT" or .name == "AWS_ROLE_ARN") | .value)' "$work/form-render.yaml" | sort | tr '\n' ' ')
		[ "$sender" = 'mail-sender arn:aws:iam::939001610192:role/mail-sender-demo-app mail-sender demo-app ' ] ||
			fail "$label: the site sends as $sender"
		# With one address set, the form is refused at the site's other addresses, such as the customer's own domain.
		if grep -q 'name: ORIGIN' "$work/form-render.yaml"; then
			fail "$label: the form works at only one of the site's addresses"
		fi
	fi
	true
}

check_svelte_site_payments() {
	dir=$1
	check_svelte "$dir"
	for path in docs/CONTACT-FORM.md docs/PAYMENTS.md src/lib/shop.ts src/lib/pages/Shop.svelte \
		src/lib/server/contact.ts src/lib/server/payments.ts src/routes/stripe/+server.ts \
		e2e/contact.spec.ts e2e/payments.spec.ts server.js; do
		[ -f "$dir/$path" ] || fail "$label: $path is missing"
	done
	yq -e '.jobs.stack.steps[] | select((.run // "") | contains("npm run test:browser"))' "$dir/.github/workflows/ci.yaml" >/dev/null ||
		fail "$label: CI does not test the shop in a browser"
	jq -e '.scripts.build == "node check-shop.mjs && vite build && node src/lib/redirects.ts"' "$dir/package.json" >/dev/null ||
		fail "$label: the build must check the shop and keep the old addresses"
	if [ -d "$dir/deploy" ]; then
		kubectl kustomize "$dir/deploy" >"$work/shop.yaml"
		kinds=$(yq eval-all '[.kind] | sort | join(",")' "$work/shop.yaml")
		[ "$kinds" = CiliumNetworkPolicy,Deployment,ExternalSecret,HTTPRoute,PodDisruptionBudget,SecretStore,Service,ServiceAccount ] ||
			fail "$label: the shop needs mail and two secrets, no database, but deploy/ has $kinds"
		yq eval-all -o=json '[.]' "$work/shop.yaml" >"$work/shop.json"
		jq -e 'map(select(.kind == "Deployment"))[0].spec.template.spec |
			.serviceAccountName == "mail-sender" and
			([.containers[0].env[].valueFrom.secretKeyRef | select(.name == "demo-app-secrets") | .key] |
			sort) == ["STRIPE_KEY", "STRIPE_WEBHOOK_SECRET"] and
			any(.containers[0].env[]; .name == "SHOP_ADDRESS" and .value == "https://demo-app.platform.devantler.tech") and
			all(.containers[0].env[]; .name != "ORIGIN")' "$work/shop.json" >/dev/null ||
			fail "$label: the shop needs the mail sender, both Stripe secrets and its address, and must take orders at every address"
		jq -e '[.[] | select(.kind == "ExternalSecret") | .spec.data[] | select(.remoteRef.key == "apps/demo-app/config") |
			.secretKey] | sort == ["STRIPE_KEY", "STRIPE_WEBHOOK_SECRET"]' "$work/shop.json" >/dev/null ||
			fail "$label: the keys must come from the tenant"
		jq -e '[.[] | select(.kind == "CiliumNetworkPolicy") | .spec.egress[]] ==
			[{"toFQDNs":[{"matchName":"api.stripe.com"}],"toPorts":[{"ports":[{"port":"443","protocol":"TCP"}]}]}]' \
			"$work/shop.json" >/dev/null || fail "$label: only Stripe HTTPS needs a new outbound rule"
	fi
}

check_none() {
	dir=$1
	[ "$(yq eval '.jobs.stack.name' "$dir/.github/workflows/ci.yaml")" = Stack ] ||
		fail "$label: the placeholder stack job was replaced"
	grep -q '<language / framework>' "$dir/AGENTS.md" || fail "$label: the stack placeholders were removed"
}

# A manifests-only tenant: deploy/ and the signed manifests publish, no image anywhere.
check_manifests() {
	dir=$1
	for path in deploy/kustomization.yaml .github/workflows/cd.yaml renovate.json; do
		[ -e "$dir/$path" ] || fail "$label: tenant $path is missing"
	done
	for path in Dockerfile .dockerignore deploy/deployment.yaml deploy/httproute.yaml; do
		[ ! -e "$dir/$path" ] || fail "$label: a manifests-only tenant still has $path"
	done
	yq eval -e '.kind == "Kustomization" and (.resources | length) == 0' "$dir/deploy/kustomization.yaml" >/dev/null ||
		fail "$label: deploy/ does not start as an empty Kustomization"
	yq eval -e '.jobs."delivery-inputs" and .jobs."workflow-queues"' \
		"$dir/.github/workflows/ci.yaml" >/dev/null || fail "$label: the tenant CI gates are missing"
	yq eval -e '[.jobs."delivery-inputs".steps[] | select((.run // "") | test("docker"))] | length == 0' \
		"$dir/.github/workflows/ci.yaml" >/dev/null || fail "$label: CI still builds an image"
	yq eval -e '[.updates[] | select(."package-ecosystem" == "docker")] | length == 0' \
		"$dir/.github/dependabot.yml" >/dev/null || fail "$label: Dependabot still updates an image"
	[ "$(yq eval '.jobs.stack.name' "$dir/.github/workflows/ci.yaml")" = Stack ] ||
		fail "$label: the placeholder stack job was replaced"
	grep -q 'Crossplane managed resources' "$dir/AGENTS.md" || fail "$label: AGENTS.md does not describe the manifests"
	if grep -q 'image and manifests artifact' "$dir/AGENTS.md"; then
		fail "$label: AGENTS.md still describes an image"
	fi
	sh "$repo_root/scripts/tenant-ci-contract.test.sh" --validate-manifests \
		"$dir/.github/workflows/ci.yaml" "$repo_root/.github/workflows/validate-scaffold.yaml" \
		"$repo_root/README.md" "$dir/AGENTS.md" "$repo_root/.templatesyncignore" \
		"$repo_root/docs/REFERENCE.md" || fail "$label: the scaffolded CI breaks the tenant CI contract"
}

for stack in go go-job go-job-economic dotnet svelte svelte-entries svelte-accounts svelte-site svelte-site-form svelte-site-payments none; do
	for mode in tenancy plain; do
		label="$stack/$mode"
		dir=$work/$stack-$mode/demo-app
		copy_template "$dir"
		if [ "$mode" = tenancy ]; then
			sh "$dir/scripts/scaffold.sh" "$stack" --tenancy >"$work/out" 2>&1 ||
				{ cat "$work/out" >&2; fail "$label: scaffold failed"; }
			check_tenancy "$dir"
		else
			sh "$dir/scripts/scaffold.sh" "$stack" >"$work/out" 2>&1 ||
				{ cat "$work/out" >&2; fail "$label: scaffold failed"; }
			check_plain "$dir"
		fi
		check_common "$dir"
		case $stack in
		go-job | go-job-economic) check_go_job "$dir" ;;
		svelte-entries) check_svelte_entries "$dir" ;;
		svelte-accounts) check_svelte_accounts "$dir" ;;
		svelte-site) check_svelte_site "$dir" ;;
		svelte-site-form) check_svelte_site_form "$dir" ;;
		svelte-site-payments) check_svelte_site_payments "$dir" ;;
		*) "check_$stack" "$dir" ;;
		esac
		echo "ok: $label"
	done
done

# The manifests stack implies --tenancy and needs no other build files.
stack=manifests
label=manifests/tenancy
dir=$work/manifests/demo-app
copy_template "$dir"
sh "$dir/scripts/scaffold.sh" manifests >"$work/out" 2>&1 ||
	{ cat "$work/out" >&2; fail "$label: scaffold failed"; }
check_manifests "$dir"
check_common "$dir"
echo "ok: $label"

# Passing --tenancy as well changes nothing.
dir=$work/manifests-explicit/checkout
copy_template "$dir"
sh "$dir/scripts/scaffold.sh" manifests --tenancy widget >/dev/null
check_manifests "$dir"
echo "ok: manifests with --tenancy and an explicit name"

# An explicit name wins over the directory name.
dir=$work/named/checkout
copy_template "$dir"
sh "$dir/scripts/scaffold.sh" go --tenancy widget >/dev/null
grep -qx 'module github.com/devantler-tech/widget' "$dir/go.mod" || fail "explicit name: go.mod not renamed"
grep -q 'name: widget$' "$dir/deploy/deployment.yaml" || fail "explicit name: deploy/ not renamed"
echo "ok: explicit name"

# The name `example` already matches the .NET placeholder project, so nothing moves.
dir=$work/example-name/checkout
copy_template "$dir"
sh "$dir/scripts/scaffold.sh" dotnet example >"$work/out" 2>&1 ||
	{ cat "$work/out" >&2; fail "a .NET application named example did not scaffold"; }
for path in Example.slnx src/Example/Example.csproj tests/Example.Tests/Example.Tests.csproj; do
	[ -f "$dir/$path" ] || fail "example name: $path is missing"
done
grep -q '<title>example</title>' "$dir/src/Example/HomePage.cs" || fail "example name: the page title was not renamed"
echo "ok: a .NET application named example"

# refuse <description> <expected message> <scaffold arguments...> — the scaffold must
# fail with the message and leave the copy untouched.
refuse() {
	description=$1
	expected=$2
	shift 2
	dir=$work/refuse/demo-app
	rm -rf "$work/refuse"
	copy_template "$dir"
	if [ -n "$origin" ]; then
		git -C "$dir" init -q
		git -C "$dir" remote add origin "$origin"
	fi
	before=$(cd "$dir" && find . -path ./.git -prune -o -type f -print | sort | xargs cat | cksum)
	if sh "$dir/scripts/scaffold.sh" "$@" >"$work/out" 2>&1; then
		fail "refusal not enforced: $description"
	fi
	grep -qF -- "$expected" "$work/out" || {
		cat "$work/out" >&2
		fail "refused for the wrong reason: $description"
	}
	after=$(cd "$dir" && find . -path ./.git -prune -o -type f -print | sort | xargs cat | cksum)
	[ "$before" = "$after" ] || fail "a refused scaffold changed files: $description"
	echo "ok: refuses $description"
}

origin=''
refuse 'a missing stack' 'Usage: scripts/scaffold.sh'
refuse 'an unknown stack' "unknown stack 'rust'" rust
refuse 'an unknown option' "unknown option '--tenant'" go --tenant
refuse 'an extra argument' "unexpected argument 'extra'" go name extra
refuse 'an invalid name' "'My_App' is not a valid DNS-1123 label" go My_App
long_name=$(printf 'a%.0s' $(seq 64))
refuse 'a name longer than 63 characters' "'$long_name' is not a valid DNS-1123 label" go --tenancy "$long_name"
long_job_name=$(printf 'a%.0s' $(seq 53))
refuse 'a CronJob name longer than 52 characters' "'$long_job_name' is too long for a CronJob" go-job --tenancy "$long_job_name"
refuse 'an e-conomic CronJob name longer than 52 characters' "'$long_job_name' is too long for a CronJob" go-job-economic --tenancy "$long_job_name"
refuse 'a name of two lines' 'is not a valid DNS-1123 label' go 'demo
app'
refuse 'a name ending in a newline' 'is not a valid DNS-1123 label' go 'demo-app
'
refuse 'a .NET name that is not an identifier' "must start with a letter" dotnet 1app
origin=https://github.com/devantler-tech/application-template.git
refuse 'the upstream template' 'this is the upstream template' go
origin=git@github.com:devantler-tech/platform-tenant-template.git
refuse 'the upstream template under its former name' 'this is the upstream template' go
origin=''

# A second run finds nothing left to scaffold.
dir=$work/again/demo-app
copy_template "$dir"
sh "$dir/scripts/scaffold.sh" none >/dev/null
mkdir -p "$dir/scripts"
cp "$repo_root/scripts/scaffold.sh" "$dir/scripts/scaffold.sh"
if sh "$dir/scripts/scaffold.sh" none >"$work/out" 2>&1; then
	fail "a second scaffold run was not refused"
fi
grep -q 'already scaffolded' "$work/out" || fail "a second run was refused for the wrong reason"
echo "ok: refuses a second run"

echo "PASS: scaffold (23 combinations, explicit name and refusals)"
