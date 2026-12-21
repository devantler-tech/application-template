# shellcheck shell=sh
# Shared assertions for contracts that run before scaffolding.

fail() {
	printf 'FAIL: %s\n' "$*" >&2
	exit 1
}

require_owned_scaffold_paths() {
	ownership_reference=$1
	ownership_ignore=$2
	shift 2
	ownership_entries=$(awk '
		/^\*\*Yours \(list these in `\.templatesyncignore`\):\*\*$/ { found = 1; next }
		found && /^```gitignore$/ { inside = 1; next }
		inside && /^```$/ { exit }
		inside { print }
	' "$ownership_reference") || fail "cannot read the reference ignore example"
	for owned_path do
		printf '%s\n' "$ownership_entries" | grep -Fxq -- "$owned_path" ||
			fail "reference ignore example lacks: $owned_path"
		if [ -n "$ownership_ignore" ]; then
			grep -Fxq -- "$owned_path" "$ownership_ignore" ||
				fail ".templatesyncignore lacks: $owned_path"
		fi
	done
}

require_scaffold_contract_step() {
	CONTRACT_RUN=$2 yq eval -e '
		[.jobs."validate-scaffold".steps[] | select(
			(.run // "") == strenv(CONTRACT_RUN)
			and ((has("if") or has("continue-on-error")) | not)
		)] | length == 1
	' "$1" >/dev/null
}

require_admissibility_runtime_step() {
	# A successful shared-policy checkout is the only permitted prerequisite.
	CONTRACT_RUN=$2 CONTRACT_IF="!cancelled() && steps.checkout-shared-policies.outcome == 'success'" yq eval -e '
		[.jobs.admissibility.steps[] | select(
			(.run // "") == strenv(CONTRACT_RUN)
			and (has("continue-on-error") | not)
			and ((has("if") | not) or .if == strenv(CONTRACT_IF))
		)] | length == 1
	' "$1" >/dev/null
}

require_platform_checkout() {
	yq eval -e '
		[.jobs.admissibility.steps[]
			| select(.with.repository == "devantler-tech/platform")
			| select(
				(.uses | test("^actions/checkout@[0-9a-f]{40}$"))
				and .with.path == ".platform"
				and .with."persist-credentials" == false
				'"$2"'
			)
		] | length == 1
	' "$1" >/dev/null
}

copy_yaml_fixture() {
	if [ -n "$3" ]; then
		yq eval "$3" "$1" > "$2"
	else
		cp "$1" "$2"
	fi
}

copy_text_fixture() {
	if [ -n "$3" ]; then
		sed "$3" "$1" > "$2"
	else
		cp "$1" "$2"
	fi
}

# The caller supplies the original fixture paths and its validate_contract function.
require_scaffold_mutation_rejected() {
	: "${mutation_dir:?}" "${workflow:?}" "${runtime:?}" "${reference:?}" "${template_sync_ignore:?}"
	copy_yaml_fixture "$workflow" "$mutation_dir/workflow.yaml" "$2"
	copy_text_fixture "$runtime" "$mutation_dir/runtime.sh" "$3"
	copy_text_fixture "$reference" "$mutation_dir/REFERENCE.md" "${4:-}"
	copy_text_fixture "$template_sync_ignore" "$mutation_dir/templatesyncignore" "${5:-}"

	if (validate_contract \
		"$mutation_dir/workflow.yaml" \
		"$mutation_dir/runtime.sh" \
		"$mutation_dir/REFERENCE.md" \
		"$mutation_dir/templatesyncignore") >/dev/null 2>&1; then
		fail "mutation passed: $1"
	fi
}
