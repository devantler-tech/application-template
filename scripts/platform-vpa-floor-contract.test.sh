#!/usr/bin/env sh
# Pin the Platform VPA-floor validation into the scaffold workflow and tenant
# ownership boundary so a generated-policy drift cannot pass silently.
set -eu

script_dir=$(CDPATH='' cd -P -- "$(dirname -- "$0")" && pwd)
repo_root=${script_dir%/*}
runtime=$repo_root/scripts/platform-vpa-floor.test.sh
workflow=$repo_root/.github/workflows/validate-scaffold.yaml
reference=$repo_root/docs/REFERENCE.md
template_sync_ignore=$repo_root/.templatesyncignore

# shellcheck source=scripts/scaffold-contract-helpers.sh
. "$script_dir/scaffold-contract-helpers.sh"

# Validate the workflow, runtime, documentation, and ownership markers as one contract.
validate_contract() {
	workflow_file=$1
	runtime_file=$2
	reference_file=$3
	ignore_file=$4

	[ -f "$runtime_file" ] || fail "Platform VPA-floor runtime is missing"

	# Consume live Platform main read-only, limited to the policy catalogue that
	# supplies the generated VPA floor.
	require_platform_checkout "$workflow_file" '
				and (.with | has("ref") | not)
				and ((.with."sparse-checkout" | split("\n") | map(select(. != "")))
					| contains(["k8s/bases/infrastructure/cluster-policies"]))
	' ||
		fail "Platform VPA-floor checkout is missing or mutable"
	require_admissibility_runtime_step "$workflow_file" 'sh scripts/platform-vpa-floor.test.sh' ||
		fail "Platform VPA-floor runtime step is missing or conditional"
	require_scaffold_contract_step "$workflow_file" 'sh scripts/platform-vpa-floor-contract.test.sh' ||
		fail "Platform VPA-floor contract step is missing or conditional"

	for needle in \
		'GeneratingPolicy' \
		'auto-vpa-deployment' \
		'autoscaling.k8s.io/v1' \
		'VerticalPodAutoscaler' \
		'minAllowed' \
		'resources.requests.cpu' \
		'millicores' \
		'validate_vpa_floor' \
		'run_mutation' \
		'scaffold request lowered below the Platform floor' \
		'Platform Deployment VPA rule removed' \
		'Platform floor raised above the scaffold request' \
		'Platform Deployment VPA rule duplicated' \
		'Platform Deployment VPA policy renamed' \
		'Platform CPU floor removed' \
		'Platform CPU floor changed to a noncanonical quantity' \
		'scaffold application container duplicated' \
		'Platform policy matches no Deployment' \
		'Platform generates a VPA for the wrong workload kind'
	do
		grep -Fq -- "$needle" "$runtime_file" ||
			fail "Platform VPA-floor runtime lacks: $needle"
	done

	require_owned_scaffold_paths "$reference_file" "$ignore_file" \
		'scripts/platform-vpa-floor.test.sh' \
		'scripts/platform-vpa-floor-contract.test.sh'

	# shellcheck disable=SC2016
	grep -Fq '`scripts/platform-vpa-floor*.test.sh`' "$reference_file" ||
		fail "reference ownership table lacks the Platform VPA-floor contract"
	grep -Fq 'sh scripts/platform-vpa-floor-contract.test.sh' "$reference_file" ||
		fail "reference local validation lacks the Platform VPA-floor contract"
}

if [ "${1:-}" = "--validate" ]; then
	[ "$#" -eq 5 ] ||
		fail "usage: $0 --validate <workflow> <runtime> <reference> <ignore>"
	validate_contract "$2" "$3" "$4" "$5"
	exit 0
fi

validate_contract "$workflow" "$runtime" "$reference" "$template_sync_ignore"

mutation_dir=$(mktemp -d)
trap 'rm -rf "$mutation_dir"' EXIT

require_scaffold_mutation_rejected "live VPA-floor invocation removed" \
	'del(.jobs.admissibility.steps[] | select(.run == "sh scripts/platform-vpa-floor.test.sh"))' ''
require_scaffold_mutation_rejected "live VPA-floor invocation made conditional" \
	'(.jobs.admissibility.steps[] | select(.run == "sh scripts/platform-vpa-floor.test.sh")).if = "false"' ''
require_scaffold_mutation_rejected "contract invocation removed" \
	'del(.jobs."validate-scaffold".steps[] | select(.run == "sh scripts/platform-vpa-floor-contract.test.sh"))' ''
require_scaffold_mutation_rejected "Platform policy checkout removed" \
	'(.jobs.admissibility.steps[] | select(.with.repository == "devantler-tech/platform").with."sparse-checkout") |= sub("k8s/bases/infrastructure/cluster-policies\\n"; "")' ''
require_scaffold_mutation_rejected "Platform checkout pinned away from live main" \
	'(.jobs.admissibility.steps[] | select(.with.repository == "devantler-tech/platform").with.ref) = "stale-ref"' ''
require_scaffold_mutation_rejected "runtime comparison removed" '' '/resources.requests.cpu/d'
require_scaffold_mutation_rejected "runtime mutation controls removed" '' '/run_mutation/d'
require_scaffold_mutation_rejected "Platform CPU floor removal control removed" '' \
	'/^run_mutation "Platform CPU floor removed"/{N;d;}'
# shellcheck disable=SC2016
require_scaffold_mutation_rejected "reference ownership marker removed" '' '' \
	'/`scripts\/platform-vpa-floor\*\.test\.sh`/d'
require_scaffold_mutation_rejected "reference local validation marker removed" '' '' \
	'/sh scripts\/platform-vpa-floor-contract\.test\.sh/d'
require_scaffold_mutation_rejected "reference runtime ownership marker removed" '' '' \
	'/^scripts\/platform-vpa-floor\.test\.sh$/d'
require_scaffold_mutation_rejected ".templatesyncignore contract marker removed" '' '' '' \
	'/^scripts\/platform-vpa-floor-contract\.test\.sh$/d'

echo "PASS: Platform VPA-floor structural contract (happy path + 12 safety mutations)"
