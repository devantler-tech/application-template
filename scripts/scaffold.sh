#!/usr/bin/env sh
# scaffold.sh — turn a repository created from this template into your application.
#
# Usage: scripts/scaffold.sh <go|go-job|go-job-economic|dotnet|svelte|svelte-entries|svelte-accounts|svelte-site|svelte-site-form|svelte-site-payments|none|manifests> [--tenancy] [name]
#
#   go, dotnet, svelte
#               lay that stack's source, tests, lint config, Dockerfile and CI job
#               over the template, from stacks/<stack>/.
#   go-job      a Go job that runs once; --tenancy schedules it as a CronJob.
#   go-job-economic  the scheduled Go job with draft invoices in e-conomic.
#   svelte-entries  a SvelteKit registration form, team list and CSV export.
#   svelte-accounts  a SvelteKit app with email sign-in and a private page for each user.
#   svelte-site     a SvelteKit website in Danish and English, built to finished files.
#   svelte-site-form  the same website, with a contact form that sends mail.
#   svelte-site-payments  the website with a form and fixed prices paid through Stripe Checkout.
#   none        keep the placeholder CI job and Dockerfile and bring your own stack.
#   manifests   a platform tenant with no image that publishes only deploy/, such as
#               Crossplane managed resources. It implies --tenancy.
#   --tenancy   make the application a devantler-tech platform tenant: keep deploy/,
#               the signed CD publish and the CI gates that guard it, renamed to the
#               application. Without it, all of them are removed.
#   name        the application and repository name, a DNS-1123 label. Defaults to
#               the name of the directory this script's repository is in.
#
# It runs once: it removes stacks/ and the template's own validation, so a second
# run refuses. Review the result with `git status` and `git diff`.
set -eu

# Resolve the repository that owns this script, never the caller's working directory.
script_dir=$(CDPATH='' cd -P -- "$(dirname -- "$0")" && pwd)
repo_root=$(dirname -- "$script_dir")

fail() {
	echo "error: $*" >&2
	exit 1
}

usage() {
	sed -n '4,23p' "$script_dir/scaffold.sh" | sed 's/^# \{0,1\}//'
}

stack=''
tenancy=0
name=''
for arg in "$@"; do
	case $arg in
	--tenancy) tenancy=1 ;;
	-h | --help)
		usage
		exit 0
		;;
	-*) fail "unknown option '$arg' (see --help)" ;;
	*)
		if [ -z "$stack" ]; then
			stack=$arg
		elif [ -z "$name" ]; then
			name=$arg
		else
			fail "unexpected argument '$arg' (see --help)"
		fi
		;;
	esac
done

if [ -z "$stack" ]; then
	usage >&2
	exit 1
fi
case $stack in
go | go-job | go-job-economic | dotnet | svelte | svelte-entries | svelte-accounts | svelte-site | svelte-site-form | svelte-site-payments | none) ;;
manifests) tenancy=1 ;;
*) fail "unknown stack '$stack': choose go, go-job, go-job-economic, dotnet, svelte, svelte-entries, svelte-accounts, svelte-site, svelte-site-form, svelte-site-payments, none or manifests" ;;
esac

name=${name:-$(basename -- "$repo_root")}
# A DNS-1123 label is one line of at most 63 characters; grep alone accepts a name
# when any one of its lines matches.
newline='
'
case $name in
*"$newline"*) one_line=0 ;;
*) one_line=1 ;;
esac
if [ "$one_line" -eq 0 ] || [ "${#name}" -gt 63 ] ||
	! printf '%s' "$name" | grep -Eq '^[a-z0-9]([-a-z0-9]*[a-z0-9])?$'; then
	fail "'$name' is not a valid DNS-1123 label (at most 63 lower-case alphanumerics and '-', starting and ending alphanumeric); pass a name, e.g. scripts/scaffold.sh $stack my-app"
fi
if { [ "$stack" = go-job ] || [ "$stack" = go-job-economic ]; } &&
	[ "$tenancy" -eq 1 ] && [ "${#name}" -gt 52 ]; then
	fail "'$name' is too long for a CronJob name (at most 52 characters)"
fi

# A .NET project name is the PascalCase form of the application name. Check it
# before changing anything, so a refused name never leaves a half-made scaffold.
if [ "$stack" = dotnet ]; then
	project=$(printf '%s' "$name" | awk 'BEGIN { RS = "-"; ORS = "" } length($0) > 0 { print toupper(substr($0, 1, 1)) substr($0, 2) }')
	printf '%s' "$project" | grep -Eq '^[A-Z][A-Za-z0-9]*$' ||
		fail "'$name' gives the .NET project name '$project', which must start with a letter"
fi

[ -d "$repo_root/stacks" ] ||
	fail "$repo_root/stacks not found: this repository is already scaffolded"

origin=$(git -C "$repo_root" remote get-url origin 2>/dev/null || true)
case $origin in
*devantler-tech/application-template | *devantler-tech/application-template.git | \
	*devantler-tech/platform-tenant-template | *devantler-tech/platform-tenant-template.git)
	fail "this is the upstream template; run the scaffold in a repository created from it"
	;;
esac

# rewrite <file> <awk program> [awk assignments...] — run awk over a file in place.
rewrite() {
	file=$1
	program=$2
	shift 2
	awk "$@" "$program" "$file" >"$file.scaffold.$$"
	mv "$file.scaffold.$$" "$file"
}

# A block marker uses `#`, `//`, or HTML comments around the block.
# A single-line marker is a `# <tag>` suffix.

# drop <tag> <file> — delete every block and line marked <tag>, and squeeze the
# blank lines left behind: one at most between lines, none at the start or end.
drop() {
	# shellcheck disable=SC2016
	rewrite "$2" '
		$0 ~ "(#|//|<!--) " tag ":begin" { skip = 1; next }
		$0 ~ "(#|//|<!--) " tag ":end" { skip = 0; next }
		skip { next }
		$0 ~ " # " tag "$" { next }
		/^$/ { blank = 1; next }
		{ if (blank && printed) print ""; blank = 0; printed = 1; print }
	' -v tag="$1"
}

# keep <tag> <file> — keep what is marked <tag> and delete only its markers.
keep() {
	# shellcheck disable=SC2016
	rewrite "$2" '
		$0 ~ "(#|//|<!--) " tag ":(begin|end)" { next }
		{ sub(" # " tag "$", ""); print }
	' -v tag="$1"
}

# replace <tag> <file> <content-file> — replace the block marked <tag> with the
# content of <content-file>, markers included.
replace() {
	[ -s "$3" ] || fail "$3 is empty"
	# shellcheck disable=SC2016
	rewrite "$2" '
		$0 ~ "(#|<!--) " tag ":begin" {
			while ((getline line < content) > 0) print line
			skip = 1
			next
		}
		$0 ~ "(#|<!--) " tag ":end" { skip = 0; next }
		skip { next }
		{ print }
	' -v tag="$1" -v content="$3"
}

# substitute <sed script> <file...> — apply a sed script to files in place.
substitute() {
	script=$1
	shift
	for file in "$@"; do
		sed "$script" "$file" >"$file.scaffold.$$"
		mv "$file.scaffold.$$" "$file"
	done
}

cd "$repo_root"
ci=.github/workflows/ci.yaml
dependabot=.github/dependabot.yml
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# --- 1. The stack -----------------------------------------------------------
package_stack=$stack
case "$stack" in
go-job | go-job-economic)
	package_stack=go
	rm -r deploy
	;;
svelte-entries | svelte-accounts | svelte-site | svelte-site-form | svelte-site-payments) package_stack=svelte ;;
esac

copy_stack_files() (
	source_dir=$1
	# Fragments are merged into their owning files below; local build output stays behind.
	(cd "$source_dir" && find . -type f) | while IFS= read -r file; do
		case $file in
		./AGENTS.fragment.md | ./.gitignore | ./.github/workflows/ci-job.yaml | ./browser-steps.yaml | ./registration-env.yaml | ./account-env.yaml | \
			*/bin/* | */obj/* | */TestResults/* | */node_modules/* | */.svelte-kit/* | ./build/* | \
			./move/* | ./test-results/* | ./playwright-report/* | ./.env | ./.env.*)
			continue
			;;
		esac
		if [ "$source_dir" = stacks/svelte-site ] && [ "$stack" != svelte-site ]; then
			case $file in
			./visitor-statistics/* | ./docs/VISITOR-STATISTICS.md | \
				./e2e/visitor-statistics.spec.ts | ./scripts/prepare-visitor-statistics.test.mjs)
				continue
				;;
			esac
		fi
		mkdir -p "$(dirname -- "$file")"
		cp "$source_dir/$file" "$file"
	done
)
if [ "$stack" = none ]; then
	keep stack "$ci"
	keep stack AGENTS.md
elif [ "$stack" = manifests ]; then
	# No source to build: the placeholder `stack` job is where the tenant validates its
	# manifests against the schemas of whatever reconciles them.
	keep stack "$ci"
	cat >"$work/agents-stack.md" <<'EOF'
- Kubernetes manifests rendered with Kustomize, such as Crossplane managed resources
- <the Crossplane provider or controller that reconciles them, and the version the platform pins>

## Validation

<Mirror CI (`.github/workflows/ci.yaml`): `kubectl kustomize deploy/` and the schema check that
replaces the placeholder `stack` job.>
EOF
	replace stack AGENTS.md "$work/agents-stack.md"
else
	source_dir=stacks/$stack
	# Payments use the form's packages, browser steps, instructions and ignore list.
	if [ "$stack" = svelte-site-payments ]; then source_dir=stacks/svelte-site-form; fi
	stack_ignore=$source_dir/.gitignore
	case $stack in
	go-job-economic) cp -R stacks/go-job/Dockerfile stacks/go-job/deploy . ;;
	svelte-entries) copy_stack_files stacks/svelte ;;
	svelte-accounts)
		copy_stack_files stacks/svelte
		# Take only the parts that both apps use. No team key or registration pages.
		entries=stacks/svelte-entries
		form=stacks/svelte-site-form
		stack_ignore=$entries/.gitignore
		cp "$entries/.dockerignore" "$entries/compose.yaml" .
		cp "$entries/src/routes/+layout.svelte" "$entries/src/routes/+layout.ts" src/routes/
		cp "$entries/src/lib/server/database.ts" "$form/src/lib/server/mail.ts" src/lib/server/
		mkdir -p e2e
		cp "$entries/e2e/screens.ts" "$form/e2e/mail-server.ts" e2e/
		;;
	svelte-site | svelte-site-form | svelte-site-payments)
		copy_stack_files stacks/svelte
		rm -r src/routes src/lib/server
		if [ "$source_dir" = stacks/svelte-site-form ]; then
			copy_stack_files stacks/svelte-site
			drop visitor-statistics src/lib/site.ts
			rm nginx.conf
			cp stacks/svelte/Dockerfile Dockerfile
			substitute 's#/app/package.json ./#/app/package.json /app/server.js ./#; s#"build/index.js"#"server.js"#' Dockerfile
			substitute 's#adapter-static#adapter-node#' vite.config.ts
		fi
		;;
	esac
	copy_stack_files "$source_dir"
	case $stack in
	svelte-site*)
		# Each website carries its own public IndexNow key from its first build.
		key=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')
		[ "${#key}" = 32 ] || fail "could not make the IndexNow key"
		printf %s "$key" >"static/$key.txt"
		;;
	esac
	if [ "$stack" = svelte-site-payments ]; then
		copy_stack_files stacks/svelte-site-payments
		# Register the extra page with the menu, sitemap and tests. Both forms run on the server.
		substitute "1i\\
import { shop } from './shop.ts';
s/'contact' | 'privacy'/'shop' | 'contact' | 'privacy'/
s/'contact', 'privacy'/'shop', 'contact', 'privacy'/
s/^	front: page/	shop,\\
	front: page/" src/lib/site.ts
		substitute "1a\\
	import Shop from '#lib/pages/Shop.svelte';
s/{ front: Front,/{ shop: Shop, front: Front,/" 'src/routes/[...path]/+page.svelte'
		substitute "s/^\/\/ The contact page.*/\/\/ Both forms answer on the server./; s/id !== 'contact'/id !== 'contact' \\&\\& id !== 'shop'/" 'src/routes/[...path]/+page.ts'
		cp 'src/routes/[...path=contact]/+page.svelte' 'src/routes/[...path=shop]/+page.svelte'
		substitute 's/"build": "vite build/"build": "node check-shop.mjs \&\& vite build/; s/PORT=4173 /STRIPE_KEY=rk_test_local STRIPE_WEBHOOK_SECRET=whsec_local PORT=4173 /' package.json
		printf '\n.env\n.env.*\n' >>.dockerignore
	fi

	# The stack's CI job is everything after `jobs:` in its ci-job.yaml.
	awk 'found { print } /^jobs:$/ { found = 1 }' "stacks/$package_stack/.github/workflows/ci-job.yaml" >"$work/job.yaml"
	[ ! -f "$source_dir/browser-steps.yaml" ] || sed 's/^/      /' "$source_dir/browser-steps.yaml" >>"$work/job.yaml"
	replace stack "$ci" "$work/job.yaml"
	# Insert the fragment body under the existing Stack heading.
	tail -n +3 "$source_dir/AGENTS.fragment.md" >"$work/agents-stack.md"
	if [ "$stack" = svelte-site-payments ]; then
		substitute 's/except the contact page/except the contact and shop pages/' "$work/agents-stack.md"
		echo 'See [payments](docs/PAYMENTS.md) before building the shop or changing its prices.' >>"$work/agents-stack.md"
	fi
	replace stack AGENTS.md "$work/agents-stack.md"
	if [ -f "$stack_ignore" ]; then
		{
			echo
			cat "$stack_ignore"
		} >>.gitignore
	fi

	case $stack in
	go)
		substitute "s#github\\.com/devantler-tech/app\\([/\"]\\)#github.com/devantler-tech/$name\\1#g; s#github\\.com/devantler-tech/app\$#github.com/devantler-tech/$name#; s#pageTitle = \"app\"#pageTitle = \"$name\"#; s#flagDomain = \"app\"#flagDomain = \"$name\"#" \
			go.mod main.go .golangci.yml internal/server/server.go internal/server/server_test.go \
			internal/featureflag/featureflag.go internal/featureflag/featureflag_test.go
		;;
	go-job | go-job-economic)
		cp stacks/go/.golangci.yml .golangci.yml
		substitute "s#github\\.com/devantler-tech/app\$#github.com/devantler-tech/$name#" go.mod .golangci.yml
		;;
	dotnet)
		# An application named `example` already has the placeholder's project name.
		if [ "$project" != Example ]; then
			mv src/Example "src/$project"
			mv "src/$project/Example.csproj" "src/$project/$project.csproj"
			mv tests/Example.Tests "tests/$project.Tests"
			mv "tests/$project.Tests/Example.Tests.csproj" "tests/$project.Tests/$project.Tests.csproj"
			mv Example.slnx "$project.slnx"
		fi
		# Rename `Example` only where it stands alone (namespaces, paths, assembly
		# names), never inside a longer identifier such as ExampleFeature.
		find "src/$project" "tests/$project.Tests" -type f \( -name '*.cs' -o -name '*.csproj' \) >"$work/dotnet-files"
		# The file list holds only paths this script created, none with spaces.
		# shellcheck disable=SC2046
		substitute "s/Example\\([^A-Za-z0-9_]\\)/$project\\1/g; s/Example\$/$project/; s#<title>app</title>#<title>$name</title>#" \
			"$project.slnx" Dockerfile AGENTS.md $(cat "$work/dotnet-files")
		;;
	svelte)
		substitute "s#\"name\": \"app\"#\"name\": \"$name\"#; s#<title>app</title>#<title>$name</title>#; s#flagDomain = 'app'#flagDomain = '$name'#" \
			package.json package-lock.json src/routes/+page.svelte src/lib/server/flags.ts
		;;
	svelte-entries | svelte-accounts | svelte-site | svelte-site-form | svelte-site-payments)
		rm -f src/lib/server/flags.ts src/lib/server/flags.test.ts
		substitute "s#\"name\": \"app\"#\"name\": \"$name\"#" package.json package-lock.json
		;;
	esac
fi

if [ "$stack" = svelte-site ]; then
	keep visitor-statistics src/lib/site.ts
fi

# The shared Go validator already runs MegaLinter, so a Go application does not
# call the template's lint job as well.
if [ "$package_stack" = go ]; then
	drop lint "$ci"
else
	keep lint "$ci"
fi

# --- 2. Tenancy ---------------------------------------------------------------
if [ "$tenancy" -eq 1 ]; then
	keep tenancy "$ci"
	keep tenancy "$dependabot"
	keep tenancy AGENTS.md
	if [ "$stack" = manifests ]; then
		# No image: CD publishes deploy/ alone while there is no Dockerfile, so drop the
		# image, its CI build and its Dependabot entry, and start deploy/ empty.
		for file in "$ci" "$dependabot" AGENTS.md; do
			drop image "$file"
			keep manifests "$file"
		done
		rm -rf deploy Dockerfile .dockerignore
		mkdir deploy
		cat >deploy/kustomization.yaml <<'EOF'
# What the platform applies for this tenant, such as Crossplane managed resources.
# Each release publishes this directory, and only this directory, as the signed
# manifests artifact, and the platform's Flux Kustomization builds this file at the
# artifact root. List each manifest file under `resources`.
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources: []
EOF
	else
		for file in "$ci" "$dependabot" AGENTS.md; do
			keep image "$file"
			drop manifests "$file"
		done
		if [ "$stack" = svelte-entries ] || [ "$stack" = svelte-accounts ]; then
			sed 's/^/            /' "$source_dir"/*-env.yaml >"$work/env.yaml"
			replace registrations deploy/deployment.yaml "$work/env.yaml"
		elif [ -f deploy/deployment.yaml ]; then
			drop registrations deploy/deployment.yaml
		fi
		# A website of finished files needs no database and no secrets, and a form sends its mail without a password.
		backing=keep
		case $stack in
		svelte-site | svelte-site-form | svelte-site-payments)
			backing=drop
			rm deploy/cluster.yaml
			if [ "$stack" = svelte-site-payments ]; then
				printf '  - secretstore.yaml\n  - externalsecret.yaml\n' >>deploy/kustomization.yaml
			else
				rm deploy/secretstore.yaml deploy/externalsecret.yaml
			fi
			;;
		esac
		if [ "$stack" = svelte-site-form ] || [ "$stack" = svelte-site-payments ] || [ "$stack" = svelte-accounts ]; then
			mail_patch=contact-form-patch.yaml
			if [ "$stack" = svelte-accounts ]; then
				mail_patch=mail-patch.yaml
				cp "$form/deploy/serviceaccount.yaml" deploy/
				sed 's/the contact form adds/user accounts add/; s/CONTACT-FORM.md/ACCOUNTS.md/; s/CONTACT_TO/OWNER_EMAIL/; s/hej@example.invalid/owner@example.invalid/' \
					"$form/deploy/contact-form-patch.yaml" >"deploy/$mail_patch"
				substitute 's/EXAMPLE_KEY/better-auth-secret/; s/example_key/better_auth_secret/' deploy/externalsecret.yaml
			fi
			cat >>deploy/kustomization.yaml <<EOF
  - serviceaccount.yaml # signs in to send mail
patches:
  - path: $mail_patch
    target:
      kind: Deployment
EOF
		fi
		if [ "$stack" = svelte-site-payments ]; then
			cat >>deploy/kustomization.yaml <<'EOF'
  - path: payments-patch.yaml
    target:
      kind: Deployment
EOF
			# The mail sender's platform rule already lets Cilium see this pod's DNS lookups.
			cat >>deploy/networkpolicy.yaml <<'EOF'
  egress:
    - toFQDNs:
        - matchName: api.stripe.com
      toPorts:
        - ports:
            - port: "443"
              protocol: TCP
EOF
		fi
		for file in deploy/kustomization.yaml deploy/networkpolicy.yaml deploy/deployment.yaml; do
			[ ! -f "$file" ] || "$backing" backing-services "$file"
		done
		sh scripts/rename-placeholders.sh "$name"
	fi
else
	drop tenancy "$ci"
	drop tenancy "$dependabot"
	drop tenancy AGENTS.md
	rm -rf deploy Dockerfile .dockerignore nginx.conf renovate.json .github/workflows/cd.yaml
	# Keep template-sync from bringing the removed tenant plumbing back.
	cat >>.templatesyncignore <<'EOF'

# --- Not a platform tenant (scaffolded without --tenancy) ---
# Remove these lines, and copy the files back from the template, to become one.
.github/workflows/cd.yaml
renovate.json
EOF
fi

# --- 3. The template's own machinery -------------------------------------------
# Reuse the chosen stack's Dependabot policy with its dependencies at the root.
for policy_stack in go dotnet svelte; do
	if [ "$package_stack" = "$policy_stack" ]; then
		keep "dependabot-$policy_stack" "$dependabot"
		substitute "s|^    directory: /stacks/$policy_stack\$|    directory: /|" "$dependabot"
		if [ "$policy_stack" = svelte ]; then
			substitute 's|^    directories: # npm-template-directories$|    directory: /|' "$dependabot"
		fi
	else
		drop "dependabot-$policy_stack" "$dependabot"
	fi
done
# Only this template uses these. .templatesyncignore lists each of them, so
# template-sync never brings them back.
drop template "$ci"
drop template "$dependabot"
drop template AGENTS.md
rm -rf stacks .github/workflows/validate-scaffold.yaml .github/workflows/validate-stacks.yaml \
	.github/workflows/megalinter-on-main.yaml \
	scripts/scaffold.sh scripts/scaffold.test.sh \
	scripts/rename-placeholders.sh scripts/rename-placeholders.test.sh \
	scripts/agent-instructions.test.sh scripts/workflow-caller-contract.test.sh \
	scripts/scaffold-contract-helpers.sh \
	scripts/tenant-ci-contract.test.sh \
	scripts/pod-security-admission.test.sh scripts/pod-security-admission-contract.test.sh \
	scripts/tenant-rbac.test.sh scripts/tenant-rbac-contract.test.sh \
	scripts/platform-tenant-envelope.test.sh scripts/platform-tenant-envelope-contract.test.sh \
	scripts/platform-network-floor.test.sh scripts/platform-network-floor-contract.test.sh \
	scripts/platform-vpa-floor.test.sh scripts/platform-vpa-floor-contract.test.sh \
	scripts/validate-workflow-queues.test.sh \
	scripts/propose-news.test.sh
rmdir scripts 2>/dev/null || true

tenant=no
[ "$tenancy" -eq 0 ] || tenant=yes
[ "$stack" != manifests ] || tenant="yes, manifests only"
echo "Scaffolded '$name' (stack: $stack, platform tenant: $tenant)."
echo "Next: review 'git status' and 'git diff', replace README.md and CONTRIBUTING.md with your own,"
echo "and fill in the remaining placeholders in AGENTS.md."
