#!/usr/bin/env sh
# Pin the Platform network-floor validation into the scaffold workflow and
# tenant-ownership boundary so a generated-policy drift cannot pass silently.
set -eu

script_dir=$(CDPATH='' cd -P -- "$(dirname -- "$0")" && pwd)
repo_root=${script_dir%/*}
runtime=$repo_root/scripts/platform-network-floor.test.sh
workflow=$repo_root/.github/workflows/validate-scaffold.yaml
reference=$repo_root/docs/REFERENCE.md
template_sync_ignore=$repo_root/.templatesyncignore

# shellcheck source=scripts/scaffold-contract-helpers.sh
. "$script_dir/scaffold-contract-helpers.sh"

validate_contract() {
	workflow_file=$1
	runtime_file=$2
	reference_file=$3
	ignore_file=$4

	[ -f "$runtime_file" ] || fail "Platform network-floor runtime is missing"

	# The Platform source must be live main, read-only, and limited to the policy
	# catalogue that supplies the generated floor.
	require_platform_checkout "$workflow_file" '
				and (.with | has("ref") | not)
				and ((.with."sparse-checkout" | split("\n") | map(select(. != "")))
					| contains([
						"k8s/bases/infrastructure/cluster-policies",
						"k8s/clusters/local/bootstrap/config-map.yaml",
						"k8s/clusters/prod/bootstrap/config-map.yaml"
					]))
	' ||
		fail "Platform network-floor checkout is missing or mutable"
	require_admissibility_runtime_step "$workflow_file" 'sh scripts/platform-network-floor.test.sh' ||
		fail "Platform network-floor runtime step is missing or conditional"
	require_scaffold_contract_step "$workflow_file" 'sh scripts/platform-network-floor-contract.test.sh' ||
		fail "Platform network-floor contract step is missing or conditional"

	for needle in \
		'add-default-deny.yaml' \
		'generate-default-deny' \
		'generate-allow-dns' \
		'generate-default-deny-networkpolicy' \
		'applyRules' \
		'ingressDeny' \
		'egressDeny' \
		'fromEntities' \
		'toEntities' \
		'kube-apiserver' \
		'request.object.metadata.name' \
		'kubectl kustomize' \
		'targetPort' \
		'containerPort' \
		'backendRefs' \
		'validate_platform_network_inventory' \
		'jq -se' \
		'.group // ""' \
		'.kind // "Service"' \
		'UDP' \
		'TCP' \
		'validate_network_floor' \
		'run_platform_mutation' \
		'run_platform_inventory_mutation' \
		'run_additional_platform_policy_mutation' \
		'run_scaffold_mutation' \
		'run_rendered_scaffold_mutation' \
		'run_service_mutation' \
		'run_deployment_mutation' \
		'run_http_route_mutation' \
		'validate_platform_route_hostnames' \
		'run_hostname_mutation' \
		'k8s/clusters/local/bootstrap/config-map.yaml' \
		'k8s/clusters/prod/bootstrap/config-map.yaml'
	do
		grep -Fq -- "$needle" "$runtime_file" ||
			fail "Platform network-floor runtime lacks: $needle"
	done

	# Match the runtime's literal main-path invocation so an unused helper cannot
	# make the structural contract pass while live domain drift is ignored.
	# shellcheck disable=SC2016
	[ "$(grep -Ec '^validate_platform_route_hostnames "\$platform_root" "\$http_route"$' "$runtime_file")" -eq 1 ] ||
		fail "live Platform route-domain validation is not invoked exactly once"
	[ "$(grep -Ec '^run_service_mutation "' "$runtime_file")" -eq 3 ] ||
		fail "Service mutation controls are not invoked exactly three times"
	[ "$(grep -Ec '^run_deployment_mutation "' "$runtime_file")" -eq 1 ] ||
		fail "Deployment mutation control is not invoked exactly once"
	[ "$(grep -Ec '^run_http_route_mutation "' "$runtime_file")" -eq 8 ] ||
		fail "HTTPRoute mutation controls are not invoked exactly eight times"
	# A null lookup and a false verdict need opposite responses, so every
	# assertion routes through assert_yq and both causes stay driven.
	! grep -Fq 'yq eval -e' "$runtime_file" ||
		fail "a network-floor assertion bypasses assert_yq, so a null lookup would print a policy verdict"
	[ "$(grep -Ec '^check_failure_cause "' "$runtime_file")" -eq 2 ] ||
		fail "failure-cause controls are not invoked exactly twice"

	require_owned_scaffold_paths "$reference_file" "$ignore_file" \
		'scripts/platform-network-floor.test.sh' \
		'scripts/platform-network-floor-contract.test.sh'

	# shellcheck disable=SC2016
	grep -Fq '`scripts/platform-network-floor*.test.sh`' "$reference_file" ||
		fail "reference ownership table lacks the Platform network-floor contract"
	grep -Fq 'sh scripts/platform-network-floor-contract.test.sh' "$reference_file" ||
		fail "reference local validation lacks the Platform network-floor contract"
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
mutations_run=0

run_mutation() {
	mutations_run=$((mutations_run + 1))
	require_scaffold_mutation_rejected "$@"
}

run_mutation "live network-floor invocation removed" \
	'del(.jobs.admissibility.steps[] | select(.run == "sh scripts/platform-network-floor.test.sh"))' ''
run_mutation "live network-floor invocation made conditional" \
	'(.jobs.admissibility.steps[] | select(.run == "sh scripts/platform-network-floor.test.sh")).if = "false"' ''
run_mutation "contract invocation removed" \
	'del(.jobs."validate-scaffold".steps[] | select(.run == "sh scripts/platform-network-floor-contract.test.sh"))' ''
run_mutation "Platform policy checkout removed" \
	'(.jobs.admissibility.steps[] | select(.with.repository == "devantler-tech/platform").with."sparse-checkout") |= sub("k8s/bases/infrastructure/cluster-policies\\n"; "")' ''
run_mutation "Platform local domain checkout removed" \
	'(.jobs.admissibility.steps[] | select(.with.repository == "devantler-tech/platform").with."sparse-checkout") |= sub("k8s/clusters/local/bootstrap/config-map.yaml\\n"; "")' ''
run_mutation "Platform production domain checkout removed" \
	'(.jobs.admissibility.steps[] | select(.with.repository == "devantler-tech/platform").with."sparse-checkout") |= sub("k8s/clusters/prod/bootstrap/config-map.yaml\\n"; "")' ''
run_mutation "Platform policy checkout pinned away from live main" \
	'(.jobs.admissibility.steps[] | select(.with.repository == "devantler-tech/platform").with.ref) = "stale-ref"' ''
run_mutation "deny-shape validation removed" '' '/ingressDeny/d'
run_mutation "Platform mutation controls removed" '' '/run_platform_mutation/d'
run_mutation "Platform inventory controls removed" '' '/run_platform_inventory_mutation/d'
run_mutation "complete Platform network inventory validation removed" '' '/validate_platform_network_inventory/d'
run_mutation "additional Platform policy mutation controls removed" '' '/run_additional_platform_policy_mutation/d'
run_mutation "Platform inventory parser removed" '' '/jq -se/d'
run_mutation "all-rules execution validation removed" '' '/applyRules/d'
run_mutation "HTTPRoute backend group validation removed" '' '/\.group \/\/ ""/d'
run_mutation "rendered scaffold validation removed" '' '/kubectl kustomize/d'
run_mutation "live Platform route-domain validation removed" '' \
	"/^validate_platform_route_hostnames \"\$platform_root\" \"\$http_route\"$/d"
run_mutation "route-domain mutation controls removed" '' '/run_hostname_mutation/d'
run_mutation "assertion bypasses the failure-cause split" '' \
	's/assert_yq "Platform generated DNS allowance/yq eval -e "Platform generated DNS allowance/'
run_mutation "failure-cause controls removed" '' '/^check_failure_cause "/d'
run_mutation "Service mutation control invocations removed" '' '/^run_service_mutation "/d'
run_mutation "Deployment mutation control invocation removed" '' '/^run_deployment_mutation "/d'
run_mutation "HTTPRoute mutation control invocations removed" '' '/^run_http_route_mutation "/d'
run_mutation "reference runtime ownership marker removed" '' '' \
	'/^scripts\/platform-network-floor\.test\.sh$/d'
run_mutation ".templatesyncignore runtime marker removed" '' '' '' \
	'/^scripts\/platform-network-floor\.test\.sh$/d'
run_mutation "reference contract ownership marker removed" '' '' \
	'/^scripts\/platform-network-floor-contract\.test\.sh$/d'
run_mutation ".templatesyncignore contract marker removed" '' '' '' \
	'/^scripts\/platform-network-floor-contract\.test\.sh$/d'
# shellcheck disable=SC2016
run_mutation "reference ownership table marker removed" '' '' \
	'/`scripts\/platform-network-floor\*\.test\.sh`/d'
run_mutation "reference local validation marker removed" '' '' \
	'/sh scripts\/platform-network-floor-contract\.test\.sh/d'

echo "PASS: Platform network-floor contract (happy path + ${mutations_run} safety mutations)"
