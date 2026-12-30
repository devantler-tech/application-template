#!/usr/bin/env sh
# Verify that the template publishes a signed private artifact and Platform main
# still supplies the credential, verification, and Flux envelope that consumes it.
set -eu

script_dir=$(CDPATH='' cd -P -- "$(dirname -- "$0")" && pwd)
repo_root=$(dirname -- "$script_dir")
publish_workflow=$repo_root/.github/workflows/cd.yaml
expected_oidc_issuer='^https://token\.actions\.githubusercontent\.com$'
# Flux follows only stable X.Y.Z releases when a range carries this filter.
stable_semver_filter='^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$'
# A yq predicate over an OCIRepository ref: a stable release range, optionally
# narrowed by exactly that filter, with no digest or tag that would freeze or float it.
# Inlined into each check: yq reads a boolean bound with `as $x` as false after `and`.
stable_stream='((tag == "!!map") and (((keys | sort | join(",")) == "semver") or ((keys | sort | join(",")) == "semver,semverFilter")) and ((.semver | tag) == "!!str") and (.semver | test("^>=(0|[1-9][0-9]*)[.](0|[1-9][0-9]*)[.](0|[1-9][0-9]*)$")) and ((has("semverFilter") | not) or .semverFilter == strenv(stable_semver_filter)))'
# The starter's producer identity, set once its signing frame is validated.
publisher_identity=''
# Platform trusts only a tenant's OWN release workflow on a release tag (ADR 0017,
# platform#6303): the tenant's repository followed by this tail. Since
# platform#6564 that workflow is the tenant's `cd.yaml`, the file this starter
# publishes from. The semver part is the ksail release grammar, pre-releases
# included. Only this exact text is recognised; any other own-release shape is
# rejected, never interpreted.
own_release_prefix='^https://github\.com/devantler-tech/'
own_release_directory='/\.github/workflows/'
own_release_workflow='cd'
own_release_ref_tail='\.yaml@refs/tags/v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-((0|[1-9][0-9]*)|[0-9]*[A-Za-z-][0-9A-Za-z-]*)(\.((0|[1-9][0-9]*)|[0-9]*[A-Za-z-][0-9A-Za-z-]*))*)?'
own_release_tail=$own_release_directory$own_release_workflow$own_release_ref_tail
# Match the existing preview rules until Platform finishes #8102. The tenant
# namespace and the three resource conditions must change together.
# The CEL quotes are compared verbatim as text.
# shellcheck disable=SC2089
not_preview="schema.metadata.name != schema.spec.name + '-dev'"
# shellcheck disable=SC2089
preview_namespace_name="\${schema.metadata.name == schema.spec.name + '-dev' ? schema.metadata.name : schema.spec.name}"
preview_kustomization_when="\${schema.spec.source.reconcileApplication && $not_preview}"
not_preview="\${$not_preview}"
# Platform #9129 adds the hosted domain label only when a domain is set.
# Compare the reviewed scalar in yq so no CEL runs and no trailing data is lost.
expected_kro_namespace_labels=$(cat <<'CEL'
${{
  'app.kubernetes.io/managed-by': 'kro',
  'pod-security.kubernetes.io/enforce': 'restricted',
  'pod-security.kubernetes.io/enforce-version': 'latest'
}.merge(schema.spec.?hostedDomain.?domain.orValue('') == ''
  ? {}
  : {'platform.devantler.tech/hosted-domain': schema.spec.hostedDomain.domain})}
CEL
)
# A fixed sample repository instantiates the generic Tenant's dynamic name.
probe_repository=tenant-envelope-probe
# shellcheck disable=SC2090
export expected_oidc_issuer stable_semver_filter not_preview preview_namespace_name preview_kustomization_when
export expected_kro_namespace_labels

# Report the failed invariant and stop the envelope check with a nonzero status.
fail() {
	echo "FAIL: $*" >&2
	exit 1
}

# Require an RFC 1123 DNS label: a repository name that needs no regex escape.
# The character list is spelled out because a range such as a-z can match
# other characters under some locales.
validate_dns_label() (
	label=$1
	if [ "${#label}" -lt 1 ] || [ "${#label}" -gt 63 ]; then
		exit 1
	fi
	case "$label" in
		*[!abcdefghijklmnopqrstuvwxyz0123456789-]*|-*|*-) exit 1 ;;
	esac
)

# Print the one anchored subject that trusts <repository>'s own release workflow.
own_release_subject() (
	validate_dns_label "$1" || exit 1
	printf '%s%s%s$\n' "$own_release_prefix" "$1" "$own_release_tail"
)

# Decode one CEL string literal as JSON, without evaluating CEL or treating its
# content as shell code. The literal must be exactly one quoted string, and
# controls are checked before the shell can strip a trailing newline or NUL.
decode_cel_string() (
	case "$1" in '"'*'"') ;; *) exit 1 ;; esac
	printf '%s' "$1" | jq -Rser 'fromjson | select(type == "string") | select(test("[[:space:][:cntrl:]]") | not)'
)

# Read the generic Tenant's subject without executing CEL. The only accepted
# expression joins three literals around two exact expressions: the
# organization prefix, the regex-escaped Tenant name, the workflow directory,
# the workflow choice (business-site's `publish-runtime`, every other tenant's
# `cd`, platform#6564), then the release-tag tail and end anchor. Print that
# rule instantiated for the fixed probe repository, which is not business-site
# and so takes the `cd` arm.
# The CEL delimiters below are literal text, never shell expansions.
# shellcheck disable=SC2016
generic_own_release_subject() (
	subject=$1
	name_expression=' + schema.spec.name.replace(".", "\\.").replace("-", "\\-") + '
	workflow_expression=' + (schema.spec.name == "business-site" ? "publish-runtime" : "'"$own_release_workflow"'") + '
	[ "$probe_repository" != business-site ] || exit 1
	case "$subject" in
		'${'*"$name_expression"*"$workflow_expression"*'}') ;;
		*) exit 1 ;;
	esac
	encoded=${subject#'${'}
	encoded=${encoded%'}'}
	before=$(decode_cel_string "${encoded%%"$name_expression"*}") || exit 1
	rest=${encoded#*"$name_expression"}
	directory=$(decode_cel_string "${rest%%"$workflow_expression"*}") || exit 1
	after=$(decode_cel_string "${rest#*"$workflow_expression"}") || exit 1
	[ "$before" = "$own_release_prefix" ] || exit 1
	[ "$directory" = "$own_release_directory" ] || exit 1
	[ "$after" = "$own_release_ref_tail\$" ] || exit 1
	own_release_subject "$probe_repository"
)

# Bind the tag-only publishing job to the minimal, credential-free frame its
# own-release signature relies on: the signer is this repository's cd.yaml on a
# release tag, whatever revision of the publish-app action it runs.
validate_publish_workflow() {
	workflow_file=$1
	[ -f "$workflow_file" ] || fail "tenant publish workflow is missing: $workflow_file"
	yq eval-all -e '[.] | length == 1' "$workflow_file" >/dev/null ||
		fail "tenant publish workflow must contain exactly one YAML document"
	# Workflow-level env and defaults can also change the action's execution.
	# A tenant with a Dockerfile publishes its image pinned into its Deployment; a
	# manifests-only tenant has none and publishes deploy/ alone.
	# shellcheck disable=SC2016
	publish_mode_choice='${{ hashFiles('\''Dockerfile'\'') != '\'''\'' && '\''deployment'\'' || '\''manifests'\'' }}' \
	publish_name_choice='${{ hashFiles('\''Dockerfile'\'') != '\'''\'' && github.event.repository.name || '\'''\'' }}' \
	publish_manifest_choice='${{ hashFiles('\''Dockerfile'\'') != '\'''\'' && (hashFiles('\''deploy/base/deployment.yaml'\'') != '\'''\'' && '\''base/deployment.yaml'\'' || hashFiles('\''deploy/deployment.yaml'\'') != '\'''\'' && '\''deployment.yaml'\'' || hashFiles('\''deploy/cronjob.yaml'\'') != '\'''\'' && '\''cronjob.yaml'\'' || '\''deployment.yaml'\'') || '\'''\'' }}' \
		yq eval -e '
		(keys - ["name", "on", "permissions", "jobs"] | length) == 0
		and (.permissions | length) == 0
		and (.["on"] | keys | join(",")) == "push"
		and (.["on"].push | keys | join(",")) == "tags"
		and (.["on"].push.tags | length) == 1
		and .["on"].push.tags[0] == "v*"
		and (.jobs | keys | join(",")) == "publish"
		and (.jobs.publish | keys | sort | join(",")) == "concurrency,if,name,permissions,runs-on,steps,timeout-minutes"
		and .jobs.publish.if == "github.repository_id != '\''1253884448'\''"
		and .jobs.publish."runs-on" == "ubuntu-latest"
		and .jobs.publish."timeout-minutes" == 60
		and (.jobs.publish.concurrency.group == "publish-${{ github.repository }}"
			or .jobs.publish.concurrency.group == "publish-verified-${{ github.repository }}")
		and .jobs.publish.concurrency."cancel-in-progress" == false
		and (.jobs.publish.permissions | length) == 3
		and .jobs.publish.permissions.contents == "read"
		and .jobs.publish.permissions.packages == "write"
		and .jobs.publish.permissions."id-token" == "write"
		and (.jobs.publish.steps | length) == 2
		and (.jobs.publish.steps[0] | keys | sort | join(",")) == "name,uses"
		and (.jobs.publish.steps[0].uses | test("^devantler-tech/[.]github/actions/prepare-read-only-workspace@[0-9a-f]{40}$"))
		and (.jobs.publish.steps[1] | keys | sort | join(",")) == "id,name,uses,with"
		and .jobs.publish.steps[1].id == "publish"
		and (.jobs.publish.steps[1].uses | test("^devantler-tech/[.]github/actions/publish-app@[0-9a-f]{40}$"))
		and (.jobs.publish.steps[1].with | keys | sort | join(",")) == "app-manifest,app-name,mode"
		and .jobs.publish.steps[1].with.mode == strenv(publish_mode_choice)
		and .jobs.publish.steps[1].with."app-name" == strenv(publish_name_choice)
		and .jobs.publish.steps[1].with."app-manifest" == strenv(publish_manifest_choice)
	' "$workflow_file" >/dev/null ||
		fail "tenant publish workflow no longer has the minimal own-release signing frame"
	# This exercises the decoded matcher with a fixed sample release, without
	# claiming a real release was signed, admitted or reconciled.
	publisher_identity=https://github.com/devantler-tech/$probe_repository/.github/workflows/cd.yaml@refs/tags/v1.2.3
}

# Require the renamed tenant's exact OpenBao policy and Kubernetes-auth binding.
# Platform declares both as Crossplane resources, a Policy and an
# AuthBackendRole, among the manifests in its OpenBao folder.
validate_openbao_authorization() (
	platform_root=$1
	scaffold_root=$2
	tenant_name=$3
	openbao_root=$platform_root/k8s/providers/hetzner/apps/openbao
	rename_script=$scaffold_root/scripts/rename-placeholders.sh

	[ -d "$openbao_root" ] || fail "OpenBao authorization source is missing: $openbao_root"
	for required_file in \
		"$rename_script" \
		"$scaffold_root/deploy/secretstore.yaml" \
		"$scaffold_root/deploy/externalsecret.yaml"
	do
		[ -f "$required_file" ] || fail "OpenBao authorization source is missing: $required_file"
	done

	renamed_scaffold=$(mktemp -d)
	trap 'rm -rf "$renamed_scaffold"' EXIT
	mkdir -p "$renamed_scaffold/scripts"
	cp -R "$scaffold_root/deploy" "$renamed_scaffold/deploy"
	cp "$rename_script" "$renamed_scaffold/scripts/rename-placeholders.sh"
	sh "$renamed_scaffold/scripts/rename-placeholders.sh" "$tenant_name" >/dev/null

	secret_store=$renamed_scaffold/deploy/secretstore.yaml
	external_secret=$renamed_scaffold/deploy/externalsecret.yaml
	expected_remote_key=apps/$tenant_name/config
	export tenant_name expected_remote_key

	yq eval -e '
		.kind == "SecretStore"
		and .spec.provider.vault.auth.kubernetes.role == strenv(tenant_name)
		and .spec.provider.vault.auth.kubernetes.serviceAccountRef.name == strenv(tenant_name)
	' "$secret_store" >/dev/null ||
		fail "renamed scaffold no longer binds its OpenBao role to the tenant ServiceAccount"

	yq eval -e '
		.kind == "ExternalSecret"
		and (.spec.data | length) == 1
		and .spec.data[0].remoteRef.key == strenv(expected_remote_key)
	' "$external_secret" >/dev/null ||
		fail "renamed scaffold no longer reads the tenant-scoped OpenBao path"

	policy_name=app-$tenant_name
	export policy_name
	set -- "$openbao_root"/*.yaml
	[ -f "$1" ] || fail "OpenBao authorization source has no manifests: $openbao_root"

	tenant_policy='select(.kind == "Policy"
		and ((.apiVersion // "") | test("^vault[.]vault[.]m[.]upbound[.]io/"))
		and .spec.forProvider.name == strenv(policy_name))'
	policy_count=$(yq eval-all "[$tenant_policy] | length" "$@") ||
		fail "Platform OpenBao manifests could not be read"
	[ "$policy_count" = 1 ] ||
		fail "Platform must declare the tenant OpenBao policy exactly once"
	policy_manifest=$(yq eval-all "$tenant_policy | filename" "$@") ||
		fail "Platform tenant OpenBao policy manifest could not be located"
	policy_block=$(yq eval-all "$tenant_policy | .spec.forProvider.policy" "$@" |
		sed 's/^[[:space:]]*//')
	expected_policy_block=$(printf '%s\n' \
		"path \"secret/data/apps/$tenant_name/*\" {" \
		'capabilities = ["create", "update", "read"]' \
		'}' \
		"path \"secret/metadata/apps/$tenant_name/*\" {" \
		'capabilities = ["create", "update", "read"]' \
		'}')
	[ "$policy_block" = "$expected_policy_block" ] ||
		fail "Platform tenant OpenBao policy no longer has the exact data/metadata scope and capabilities"

	tenant_role='select(.kind == "AuthBackendRole"
		and ((.apiVersion // "") | test("^kubernetes[.]vault[.]m[.]upbound[.]io/"))
		and .spec.forProvider.roleName == strenv(tenant_name))'
	role_count=$(yq eval-all "[$tenant_role] | length" "$@") ||
		fail "Platform OpenBao manifests could not be read"
	[ "$role_count" = 1 ] ||
		fail "Platform must declare the tenant OpenBao Kubernetes-auth role exactly once"
	role_manifest=$(yq eval-all "$tenant_role | filename" "$@") ||
		fail "Platform tenant OpenBao role manifest could not be located"
	policy_resource=${policy_manifest##*/}
	role_resource=${role_manifest##*/}
	export policy_resource role_resource
	yq eval -e '
		.kind == "Kustomization"
		and ([.resources[] | select(. == strenv(policy_resource))] | length) == 1
		and ([.resources[] | select(. == strenv(role_resource))] | length) == 1
	' "$openbao_root/kustomization.yaml" >/dev/null ||
		fail "Platform OpenBao inventory must include the tenant policy and role exactly once"
	yq eval-all -e "[$tenant_role"' | select(
		.spec.forProvider.backend == "kubernetes"
		and (.spec.forProvider.boundServiceAccountNames | length) == 1
		and .spec.forProvider.boundServiceAccountNames[0] == strenv(tenant_name)
		and (.spec.forProvider.boundServiceAccountNamespaces | length) == 1
		and .spec.forProvider.boundServiceAccountNamespaces[0] == strenv(tenant_name)
		and (.spec.forProvider.tokenPolicies | length) == 1
		and .spec.forProvider.tokenPolicies[0] == strenv(policy_name)
		and .spec.forProvider.tokenTtl == 3600
	)] | length == 1' "$@" >/dev/null ||
		fail "Platform tenant OpenBao role no longer binds the exact policy, ServiceAccount, namespace, and token lifetime"
)


# Check the real Platform envelope, including every source consumer's safeguards.
validate_platform() {
	platform_root=$1
	scaffold_root=${2:-$repo_root}
	rgd=$platform_root/k8s/bases/infrastructure/resource-graph-definitions/tenant/resource-graph-definition.yaml
	manual_root=$platform_root/k8s/bases/apps/tenants/ascoachingogvaner
	manual_namespace=$manual_root/namespace.yaml
	manual_service_account=$manual_root/service-account.yaml
	manual_oci_repository=$manual_root/oci-repository.yaml
	manual_role_binding=$manual_root/role-binding-ascoachingogvaner.yaml
	manual_kustomization=$manual_root/flux-kustomization.yaml
	manual_inventory=$manual_root/kustomization.yaml

	for required_file in \
		"$rgd" \
		"$manual_namespace" \
		"$manual_service_account" \
		"$manual_oci_repository" \
		"$manual_role_binding" \
		"$manual_kustomization" \
		"$manual_inventory"
	do
		[ -f "$required_file" ] || fail "Platform tenant-envelope source is missing: $required_file"
	done

	yq eval-all -e '[.] | length == 1' "$rgd" >/dev/null ||
		fail "Platform KRO Tenant must contain exactly one YAML document"
	# shellcheck disable=SC2016
	yq eval -e '
		(.spec.resources[] | select(.id == "tenantNamespace").template) as $namespace
		| (.spec.resources[] | select(.id == "serviceAccount")) as $serviceAccountResource
		| $serviceAccountResource.template as $serviceAccount
		| (.spec.resources[] | select(.id == "ociRepository").template) as $ociRepository
		| (.spec.resources[] | select(.id == "roleBinding")) as $roleBindingResource
		| $roleBindingResource.template as $roleBinding
		| (.spec.resources[] | select(.id == "kustomization")) as $kustomizationResource
		| $kustomizationResource.template as $kustomization
		| (([.spec.resources[] | select(.id == "ghcrAuth")] | length) == 0
		and ([.spec.resources[] | select(.id == "ociRepository")] | length) == 1
		and $namespace.kind == "Namespace"
		and ($namespace.metadata.name | tag == "!!str")
		and (
			($namespace.metadata.name == "${schema.spec.name}"
				and ($serviceAccountResource | has("includeWhen") | not)
				and ($roleBindingResource | has("includeWhen") | not)
				and ($kustomizationResource.includeWhen | tag == "!!seq")
				and ($kustomizationResource.includeWhen | join("|")) == "${schema.spec.source.reconcileApplication}")
			or ($namespace.metadata.name == strenv(preview_namespace_name)
				and ($serviceAccountResource.includeWhen | tag == "!!seq")
				and ($serviceAccountResource.includeWhen | join("|")) == strenv(not_preview)
				and ($roleBindingResource.includeWhen | tag == "!!seq")
				and ($roleBindingResource.includeWhen | join("|")) == strenv(not_preview)
				and ($kustomizationResource.includeWhen | tag == "!!seq")
				and ($kustomizationResource.includeWhen | join("|")) == strenv(preview_kustomization_when))
		)
		and ($namespace.metadata.labels | (
			(tag == "!!map"
				and ."app.kubernetes.io/managed-by" == "kro"
				and ."pod-security.kubernetes.io/enforce" == "restricted"
				and ."pod-security.kubernetes.io/enforce-version" == "latest")
			or (tag == "!!str" and . == strenv(expected_kro_namespace_labels))
		))
		and $serviceAccount.kind == "ServiceAccount"
		and $serviceAccount.metadata.name == "${schema.spec.name}"
		and $serviceAccount.metadata.namespace == "${tenantNamespace.metadata.name}"
		and $serviceAccount.metadata.labels."app.kubernetes.io/managed-by" == "kro"
		and $serviceAccount.automountServiceAccountToken == false
		and ($serviceAccount | has("imagePullSecrets") | not)
		and $ociRepository.kind == "OCIRepository"
		and $ociRepository.metadata.name == "${schema.spec.name}"
		and $ociRepository.metadata.namespace == "${tenantNamespace.metadata.name}"
		and ($ociRepository.spec.ref | '"$stable_stream"')
		and $ociRepository.spec.url == "oci://ghcr.io/devantler-tech/${schema.spec.name}/manifests"
		and ($ociRepository.spec | has("secretRef") | not)
		and ($ociRepository.spec | has("serviceAccountName") | not)
		and (($ociRepository.spec.suspend // false) == false)
		and $ociRepository.spec.verify.provider == "cosign"
		and ($ociRepository.spec.verify | has("secretRef") | not)
		and ($ociRepository.spec.verify.matchOIDCIdentity | length) == 1
		and $ociRepository.spec.verify.matchOIDCIdentity[0].issuer == strenv(expected_oidc_issuer)
		and ($ociRepository.spec.verify.matchOIDCIdentity[0].subject | tag == "!!str")
		and ($ociRepository.spec.verify.matchOIDCIdentity[0].subject | test("[[:cntrl:]]") | not)
		and $roleBinding.kind == "RoleBinding"
		and $roleBinding.metadata.name == "${schema.spec.name}"
		and $roleBinding.metadata.namespace == "${tenantNamespace.metadata.name}"
		and $roleBinding.roleRef.apiGroup == "rbac.authorization.k8s.io"
		and $roleBinding.roleRef.kind == "ClusterRole"
		and $roleBinding.roleRef.name == "tenant-edit"
		and ($roleBinding.subjects | length) == 1
		and $roleBinding.subjects[0].kind == "ServiceAccount"
		and $roleBinding.subjects[0].name == "${serviceAccount.metadata.name}"
		and $roleBinding.subjects[0].namespace == "${tenantNamespace.metadata.name}"
		and ([.spec.resources[] | select(.id == "kustomization")] | length) == 1
		and ([.spec.resources[] | select(.template.kind == "Kustomization")] | length) == 1
		and .spec.schema.types.TenantSource.reconcileApplication == "boolean | default=true validation=\"self || !oldSelf\""
		and $kustomization.kind == "Kustomization"
		and $kustomization.metadata.namespace == "${tenantNamespace.metadata.name}"
		and $kustomization.spec.serviceAccountName == "${serviceAccount.metadata.name}"
		and $kustomization.spec.sourceRef.kind == "OCIRepository"
		and $kustomization.spec.sourceRef.name == "${ociRepository.metadata.name}"
		and ($kustomization.spec.sourceRef | has("namespace") | not)
		and $kustomization.spec.targetNamespace == "${tenantNamespace.metadata.name}"
		and ($kustomization.spec | has("decryption") | not))
	' "$rgd" >/dev/null || fail "Platform KRO Tenant no longer provides the required namespace, RBAC, and Flux envelope"
	generic_subject=$(yq eval -r '.spec.resources[] | select(.id == "ociRepository").template.spec.verify.matchOIDCIdentity[0].subject' "$rgd")
	generic_subject=$(generic_own_release_subject "$generic_subject") ||
		fail "Platform KRO Tenant OCI subject is not the anchored own-release rule"
	[ -n "$publisher_identity" ] || fail "starter publisher must be validated before its Platform consumer"
	printf '%s\n' "$publisher_identity" | grep -Eq -- "$generic_subject" ||
		fail "Platform KRO Tenant does not accept the starter's exact pinned publisher"

	tenant_name=$(yq eval -r '.metadata.name // ""' "$manual_namespace")
	[ -n "$tenant_name" ] || fail "manual Platform tenant namespace has no name"
	expected_manual_oci_url=oci://ghcr.io/devantler-tech/$tenant_name/manifests
	export tenant_name expected_manual_oci_url
	validate_openbao_authorization "$platform_root" "$scaffold_root" "$tenant_name" || return 1

	# shellcheck disable=SC2016
	yq eval -e '
		.kind == "Namespace"
		and .metadata.name == strenv(tenant_name)
		and .metadata.labels."app.kubernetes.io/managed-by" == "ksail"
		and .metadata.labels."pod-security.kubernetes.io/enforce" == "restricted"
		and .metadata.labels."pod-security.kubernetes.io/enforce-version" == "latest"
	' "$manual_namespace" >/dev/null || fail "manual Platform tenant namespace lacks the managed restricted envelope"

	# shellcheck disable=SC2016
	yq eval -e '
		.kind == "ServiceAccount"
		and .metadata.name == strenv(tenant_name)
		and .metadata.namespace == strenv(tenant_name)
		and .metadata.labels."app.kubernetes.io/managed-by" == "ksail"
		and .automountServiceAccountToken == false
		and (has("imagePullSecrets") | not)
	' "$manual_service_account" >/dev/null || fail "manual Platform tenant ServiceAccount no longer matches its namespace"

	# shellcheck disable=SC2016
	yq eval -e '
		.kind == "OCIRepository"
		and .metadata.name == strenv(tenant_name)
		and .metadata.namespace == strenv(tenant_name)
		and (.spec.ref | '"$stable_stream"')
		and .spec.url == strenv(expected_manual_oci_url)
		and (.spec | has("secretRef") | not)
		and (.spec | has("serviceAccountName") | not)
		and ((.spec.suspend // false) == false)
		and .spec.verify.provider == "cosign"
		and (.spec.verify | has("secretRef") | not)
		and (.spec.verify.matchOIDCIdentity | length) == 1
		and .spec.verify.matchOIDCIdentity[0].issuer == strenv(expected_oidc_issuer)
		and (.spec.verify.matchOIDCIdentity[0].subject | tag == "!!str")
		and (.spec.verify.matchOIDCIdentity[0].subject | test("[[:space:][:cntrl:]]") | not)
	' "$manual_oci_repository" >/dev/null || fail "manual Platform tenant OCI source no longer requires the signed artifact"
	manual_subject=$(yq eval -r '.spec.verify.matchOIDCIdentity[0].subject' "$manual_oci_repository")
	# The manual source trusts only its own repository's release workflow, and
	# that repository is the tenant whose artifact path was bound above.
	[ "$manual_subject" = "$(own_release_subject "$tenant_name")" ] ||
		fail "manual Platform tenant OCI subject is not the anchored own-release rule for $tenant_name"

	# shellcheck disable=SC2016
	yq eval -e '
		.kind == "RoleBinding"
		and .metadata.name == strenv(tenant_name)
		and .metadata.namespace == strenv(tenant_name)
		and .roleRef.apiGroup == "rbac.authorization.k8s.io"
		and .roleRef.kind == "ClusterRole"
		and .roleRef.name == "tenant-edit"
		and (.subjects | length) == 1
		and .subjects[0].kind == "ServiceAccount"
		and .subjects[0].name == strenv(tenant_name)
		and .subjects[0].namespace == strenv(tenant_name)
	' "$manual_role_binding" >/dev/null || fail "manual Platform tenant RoleBinding no longer grants tenant-edit to its reconciler"

	# shellcheck disable=SC2016
	yq eval -e '
		.kind == "Kustomization"
		and .metadata.name == strenv(tenant_name)
		and .metadata.namespace == strenv(tenant_name)
		and .metadata.labels."app.kubernetes.io/managed-by" == "ksail"
		and .spec.serviceAccountName == strenv(tenant_name)
		and .spec.sourceRef.kind == "OCIRepository"
		and .spec.sourceRef.name == strenv(tenant_name)
		and (.spec.sourceRef | has("namespace") | not)
		and .spec.targetNamespace == strenv(tenant_name)
	' "$manual_kustomization" >/dev/null || fail "manual Platform tenant Flux Kustomization no longer impersonates and targets its namespace"

	yq eval -e '
		.kind == "Kustomization"
		and ([.resources[] | select(. == "namespace.yaml")] | length) == 1
		and ([.resources[] | select(. == "service-account.yaml")] | length) == 1
		and ([.resources[] | select(. == "external-secret.yaml")] | length) == 0
		and ([.resources[] | select(. == "oci-repository.yaml")] | length) == 1
		and ([.resources[] | select(. == "role-binding-ascoachingogvaner.yaml")] | length) == 1
		and ([.resources[] | select(. == "flux-kustomization.yaml")] | length) == 1
	' "$manual_inventory" >/dev/null || fail "manual Platform tenant inventory no longer applies every validated envelope resource"
}

if [ "${1:-}" = "--validate" ]; then
	[ "$#" -eq 2 ] || fail "usage: $0 --validate <platform-root>"
	validate_publish_workflow "$publish_workflow"
	validate_platform "$2"
	exit 0
fi

platform_root=${PLATFORM_ROOT:-$repo_root/.platform}
validate_publish_workflow "$publish_workflow"
validate_platform "$platform_root"

mutation_dir=$(mktemp -d)
trap 'rm -rf "$mutation_dir"' EXIT
baseline=$mutation_dir/baseline
openbao_manifests=k8s/providers/hetzner/apps/openbao
mkdir -p \
	"$baseline/k8s/bases/infrastructure/resource-graph-definitions" \
	"$baseline/${openbao_manifests%/*}" \
	"$baseline/k8s/bases/apps/tenants"
cp -R \
	"$platform_root/k8s/bases/infrastructure/resource-graph-definitions/tenant" \
	"$baseline/k8s/bases/infrastructure/resource-graph-definitions/tenant"
cp -R \
	"$platform_root/k8s/bases/apps/tenants/ascoachingogvaner" \
	"$baseline/k8s/bases/apps/tenants/ascoachingogvaner"
cp -R \
	"$platform_root/$openbao_manifests" \
	"$baseline/$openbao_manifests"

# Counted, not hand-written — so that adding a mutation cannot leave the PASS
# line overstating or understating coverage.
#
# Increment in every helper that REJECTS a mutant (fails when validation accepts
# it). That is five helpers, not the three obvious ones: run_vault_duplicate and
# run_scaffold_mutation do the same job under different names, and a count that
# skips them under-reports by five. run_vault_prefixed_role_control is
# deliberately excluded — it asserts the opposite direction (it fails when
# validation REJECTS), so it is a compatibility control, not a safety mutation.
#
# `+ 1` rather than ((n++)): under `set -e` the latter returns 1 on the increment
# from zero and would abort the suite on its very first mutation.
mutations_run=0

# Check a mutated Platform envelope, normally expecting it to be rejected.
run_mutation() {
	description=$1
	relative_file=$2
	mutation=$3
	expected_result=${4:-reject}
	mutant=$mutation_dir/mutant
	rm -rf "$mutant"
	cp -R "$baseline" "$mutant"
	yq eval "$mutation" "$mutant/$relative_file" > "$mutation_dir/mutant.yaml"
	mv "$mutation_dir/mutant.yaml" "$mutant/$relative_file"
	result=reject
	if (validate_platform "$mutant") >/dev/null 2>&1; then
		result=accept
	fi
	[ "$result" = "$expected_result" ] || fail "Platform envelope control failed: $description ($result)"
	if [ "$expected_result" = reject ]; then
		mutations_run=$((mutations_run + 1))
	fi
}

# Reject a mutated publisher workflow without changing the baseline caller.
run_publish_mutation() {
	mutations_run=$((mutations_run + 1))
	description=$1
	mutation=$2
	mutant_workflow=$mutation_dir/cd-mutant.yaml
	yq eval "$mutation" "$publish_workflow" > "$mutant_workflow"
	if (validate_publish_workflow "$mutant_workflow") >/dev/null 2>&1; then
		fail "publish mutation passed: $description"
	fi
}

# Reject a changed OpenBao authorization manifest in a disposable Platform copy.
run_vault_mutation() {
	mutations_run=$((mutations_run + 1))
	description=$1
	relative_file=$2
	mutation=$3
	mutant=$mutation_dir/vault-mutant
	rm -rf "$mutant"
	cp -R "$baseline" "$mutant"
	vault_mutant=$mutant/$relative_file
	sed "$mutation" "$vault_mutant" > "$mutation_dir/vault-mutant.yaml"
	mv "$mutation_dir/vault-mutant.yaml" "$vault_mutant"
	if (validate_platform "$mutant") >/dev/null 2>&1; then
		fail "OpenBao authorization mutation passed: $description"
	fi
}

# Reject an OpenBao authorization manifest declared a second time in another file.
run_vault_duplicate() {
	mutations_run=$((mutations_run + 1))
	description=$1
	relative_file=$2
	mutant=$mutation_dir/vault-duplicate
	rm -rf "$mutant"
	cp -R "$baseline" "$mutant"
	cp "$mutant/$relative_file" "$mutant/${relative_file%.yaml}-duplicate.yaml"
	if (validate_platform "$mutant") >/dev/null 2>&1; then
		fail "duplicate OpenBao authorization mutation passed: $description"
	fi
}

# Preserve acceptance of an unrelated role whose name shares the tenant prefix.
run_vault_prefixed_role_control() {
	description=$1
	mutant=$mutation_dir/vault-prefixed-role
	rm -rf "$mutant"
	cp -R "$baseline" "$mutant"
	vault_mutant=$mutant/$openbao_manifests/auth-backend-role-wedding-app.yaml
	sed 's/roleName: wedding-app$/roleName: ascoachingogvaner-legacy/' \
		"$vault_mutant" > "$mutation_dir/vault-prefixed-role.yaml"
	if cmp -s "$vault_mutant" "$mutation_dir/vault-prefixed-role.yaml"; then
		fail "OpenBao prefixed-role control did not mutate the baseline: $description"
	fi
	mv "$mutation_dir/vault-prefixed-role.yaml" "$vault_mutant"
	if ! (validate_platform "$mutant") >/dev/null 2>&1; then
		fail "OpenBao authorization compatibility control failed: $description"
	fi
}

# Reject a changed renamed-tenant manifest against the unchanged Platform source.
run_scaffold_mutation() {
	mutations_run=$((mutations_run + 1))
	description=$1
	relative_file=$2
	mutation=$3
	mutant=$mutation_dir/scaffold-mutant
	rm -rf "$mutant"
	mkdir -p "$mutant/scripts"
	cp -R "$repo_root/deploy" "$mutant/deploy"
	cp "$repo_root/scripts/rename-placeholders.sh" "$mutant/scripts/rename-placeholders.sh"
	yq eval "$mutation" "$mutant/$relative_file" > "$mutation_dir/scaffold-mutant.yaml"
	mv "$mutation_dir/scaffold-mutant.yaml" "$mutant/$relative_file"
	if (validate_platform "$platform_root" "$mutant") >/dev/null 2>&1; then
		fail "renamed scaffold authorization mutation passed: $description"
	fi
}


subject_controls_run=0
# Compare a manual tenant's literal signer subject with its expected verdict.
run_manual_subject_control() {
	description=$1
	control_subject=$2
	expected_result=$3
	control=$mutation_dir/subject-control
	rm -rf "$control"
	cp -R "$baseline" "$control"
	SUBJECT_CONTROL=$control_subject yq eval \
		'.spec.verify.matchOIDCIdentity[0].subject = strenv(SUBJECT_CONTROL)' \
		"$control/k8s/bases/apps/tenants/ascoachingogvaner/oci-repository.yaml" > "$mutation_dir/subject-control.yaml"
	mv "$mutation_dir/subject-control.yaml" "$control/k8s/bases/apps/tenants/ascoachingogvaner/oci-repository.yaml"
	result=reject
	if (validate_platform "$control") >/dev/null 2>&1; then
		result=accept
	fi
	[ "$result" = "$expected_result" ] || fail "manual subject control failed: $description ($result)"
	subject_controls_run=$((subject_controls_run + 1))
}

# The tenant's own release workflow on a release tag, written in its literal
# parts so each loosened variant changes exactly one of them. These exercise
# copies of the real Platform envelope, not examples searched for in the code.
control_prefix='^https://github\.com/devantler-tech/'
control_own_directory='/\.github/workflows/'
control_own_file='cd\.yaml'
control_any_file='[^/]+\.ya?ml'
control_own_ref='@refs/tags/v'
control_own_semver='(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-((0|[1-9][0-9]*)|[0-9]*[A-Za-z-][0-9A-Za-z-]*)(\.((0|[1-9][0-9]*)|[0-9]*[A-Za-z-][0-9A-Za-z-]*))*)?'
control_own_tail=$control_own_directory$control_own_file$control_own_ref$control_own_semver
control_shared='\.github/\.github/workflows/publish-app\.yaml@aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
# Preserve the literal newline: command substitution would otherwise strip it.
control_newline='
'
run_manual_subject_control 'the tenant own release' \
	"${control_prefix}ascoachingogvaner${control_own_tail}\$" accept
run_manual_subject_control 'own release of another repository' \
	"${control_prefix}wedding-app${control_own_tail}\$" reject
run_manual_subject_control 'own release of a repository sharing the tenant prefix' \
	"${control_prefix}ascoachingogvaner-x${control_own_tail}\$" reject
run_manual_subject_control 'own release from any workflow file' \
	"${control_prefix}ascoachingogvaner${control_own_directory}${control_any_file}${control_own_ref}${control_own_semver}\$" reject
run_manual_subject_control 'own release from another fixed workflow' \
	"${control_prefix}ascoachingogvaner${control_own_directory}release\\.yaml${control_own_ref}${control_own_semver}\$" reject
run_manual_subject_control 'own release in any workflow path' \
	"${control_prefix}ascoachingogvaner${control_own_directory}.+\\.ya?ml${control_own_ref}${control_own_semver}\$" reject
run_manual_subject_control 'own release on a branch' \
	"${control_prefix}ascoachingogvaner${control_own_directory}${control_own_file}@refs/heads/${control_own_semver}\$" reject
run_manual_subject_control 'own release on any tag' \
	"${control_prefix}ascoachingogvaner${control_own_directory}${control_own_file}${control_own_ref}.+\$" reject
run_manual_subject_control 'own release in another organization' \
	"^https://github\\.com/evil-tech/ascoachingogvaner${control_own_tail}\$" reject
run_manual_subject_control 'missing start anchor' \
	"https://github\\.com/devantler-tech/ascoachingogvaner${control_own_tail}\$" reject
run_manual_subject_control 'missing end anchor' \
	"${control_prefix}ascoachingogvaner${control_own_tail}" reject
run_manual_subject_control 'suffix after the end anchor' \
	"${control_prefix}ascoachingogvaner${control_own_tail}\$junk" reject
run_manual_subject_control 'trailing newline after the end anchor' \
	"${control_prefix}ascoachingogvaner${control_own_tail}\$${control_newline}" reject
run_manual_subject_control 'own release beside the retired shared publisher' \
	"${control_prefix}(${control_shared}|ascoachingogvaner${control_own_tail})\$" reject
run_manual_subject_control 'retired shared publisher alone' \
	"${control_prefix}${control_shared}\$" reject

# Exercise the starter's producer identity and the KRO consumer together. A
# well-formed rule still fails if it does not accept the starter's identity.
producer_controls_run=0
rgd_path=k8s/bases/infrastructure/resource-graph-definitions/tenant/resource-graph-definition.yaml
manual_path=k8s/bases/apps/tenants/ascoachingogvaner
run_producer_control() {
	description=$1
	control_subject=$2
	expected_result=$3
	control=$mutation_dir/producer-control
	rm -rf "$control"
	cp -R "$baseline" "$control"
	SUBJECT_CONTROL=$control_subject yq eval \
		'(.spec.resources[] | select(.id == "ociRepository").template.spec.verify.matchOIDCIdentity[0].subject) = strenv(SUBJECT_CONTROL)' \
		"$control/$rgd_path" > "$mutation_dir/producer-control.yaml"
	mv "$mutation_dir/producer-control.yaml" "$control/$rgd_path"
	case "${4:-}" in
		platform-document) printf '\n---\n{}\n' >> "$control/$rgd_path" ;;
		null-subject|nul-subject)
			if [ "$4" = null-subject ]; then
				expression='(.spec.resources[] | select(.id == "ociRepository").template.spec.verify.matchOIDCIdentity[0].subject) = null'
			else
				expression='(.spec.resources[] | select(.id == "ociRepository").template.spec.verify.matchOIDCIdentity[0].subject) += "\u0000"'
			fi
			yq eval "$expression" "$control/$rgd_path" > "$mutation_dir/producer-control.yaml"
			mv "$mutation_dir/producer-control.yaml" "$control/$rgd_path"
			;;
		'') ;;
		*) fail "unknown producer-control mutation" ;;
	esac
	result=reject
	if (validate_platform "$control") >/dev/null 2>&1; then
		result=accept
	fi
	[ "$result" = "$expected_result" ] || fail "producer control failed: $description ($result)"
	producer_controls_run=$((producer_controls_run + 1))
}

# Literal CEL serialization of Platform's generic own-release rule: three string
# literals around the regex-escaped Tenant name and the workflow choice.
# Each rejected variant changes one part.
# shellcheck disable=SC2016
control_name_expression=' + schema.spec.name.replace(".", "\\.").replace("-", "\\-") + '
# shellcheck disable=SC2016
control_workflow_expression=' + (schema.spec.name == "business-site" ? "publish-runtime" : "cd") + '
control_ref_tail="\\.yaml${control_own_ref}${control_own_semver}"
# Encode one CEL string literal as JSON.
cel_literal() { printf '%s' "$1" | jq -Rs .; }
control_before=$(cel_literal "$control_prefix")
control_after="$(cel_literal "$control_own_directory")${control_workflow_expression}$(cel_literal "${control_ref_tail}\$")"
control_generic="\${${control_before}${control_name_expression}${control_after}}"
run_producer_control 'own-release rule accepts the starter' \
	"$control_generic" accept
run_producer_control 'loosened tenant tail' \
	"\${${control_before}${control_name_expression}$(cel_literal '.+$')}" reject
run_producer_control 'missing end anchor' \
	"\${${control_before}${control_name_expression}$(cel_literal "$control_own_directory")${control_workflow_expression}$(cel_literal "$control_ref_tail")}" reject
run_producer_control 'branch instead of a release tag' \
	"\${${control_before}${control_name_expression}$(cel_literal "$control_own_directory")${control_workflow_expression}$(cel_literal "\\.yaml@refs/heads/${control_own_semver}\$")}" reject
run_producer_control 'retired any-workflow tail' \
	"\${${control_before}${control_name_expression}$(cel_literal "${control_own_directory}${control_any_file}${control_own_ref}${control_own_semver}\$")}" reject
run_producer_control 'workflow choice inverted' \
	"\${${control_before}${control_name_expression}$(cel_literal "$control_own_directory") + (schema.spec.name == \"business-site\" ? \"cd\" : \"publish-runtime\") + $(cel_literal "${control_ref_tail}\$")}" reject
run_producer_control 'any workflow directory' \
	"\${${control_before}${control_name_expression}$(cel_literal '/.+/')${control_workflow_expression}$(cel_literal "${control_ref_tail}\$")}" reject
run_producer_control 'another organization' \
	"\${$(cel_literal '^https://github\.com/evil-tech/')${control_name_expression}${control_after}}" reject
run_producer_control 'missing start anchor' \
	"\${$(cel_literal 'https://github\.com/devantler-tech/')${control_name_expression}${control_after}}" reject
run_producer_control 'names the tenant namespace' \
	"\${${control_before} + schema.spec.namespace.replace(\".\", \"\\\\.\").replace(\"-\", \"\\\\-\") + ${control_after}}" reject
run_producer_control 'without the name escapes' \
	"\${${control_before} + schema.spec.name + ${control_after}}" reject
run_producer_control 'own release beside the retired shared publisher' \
	"\${$(cel_literal "${control_prefix}(${control_shared}|")${control_name_expression}$(cel_literal "${control_own_tail})\$")}" reject
run_producer_control 'retired conditional shared-publisher arm' \
	"\${schema.spec.source.publisherRevision == \"\" ? ${control_before}${control_name_expression}${control_after} : \"^https://github\\\\.com/devantler-tech/\\\\.github/\\\\.github/workflows/publish-app\\\\.yaml@\" + schema.spec.source.publisherRevision + \"\$\"}" reject
run_producer_control 'retired static shared publisher' \
	"${control_prefix}${control_shared}\$" reject
run_producer_control 'trailing newline in the rule' \
	"${control_generic}${control_newline}" reject
run_producer_control 'second KRO document' \
	"$control_generic" reject platform-document
run_producer_control 'null rule' \
	"$control_generic" reject null-subject
run_producer_control 'NUL in the rule' \
	"$control_generic" reject nul-subject

# Flux resolves a digest ahead of a semver range, so a digest silently freezes
# the stream; a floating tag or a widened range admits artifacts no stable
# release produced.
run_mutation "KRO OCI stream replaced by a floating tag" "$rgd_path" \
	'(.spec.resources[] | select(.id == "ociRepository").template.spec.ref) = {"tag": "latest"}'
run_mutation "KRO OCI stream overridden by a digest" "$rgd_path" \
	'(.spec.resources[] | select(.id == "ociRepository").template.spec.ref.digest) = "sha256:0000000000000000000000000000000000000000000000000000000000000000"'
run_mutation "KRO OCI stream widened to pre-releases" "$rgd_path" \
	'(.spec.resources[] | select(.id == "ociRepository").template.spec.ref.semver) = ">=0.0.0-0"'
run_mutation "KRO OCI stream filter widened" "$rgd_path" \
	'(.spec.resources[] | select(.id == "ociRepository").template.spec.ref.semverFilter) = ".*"'
# Check the production tenant envelope after all preview rules are removed.
# shellcheck disable=SC2016
production_envelope='
	(.spec.resources[] | select(.id == "tenantNamespace").template.metadata.name) = "${schema.spec.name}" |
	del(.spec.resources[] | select(.id == "serviceAccount" or .id == "roleBinding").includeWhen) |
	(.spec.resources[] | select(.id == "kustomization").includeWhen) = ["${schema.spec.source.reconcileApplication}"]
'
run_mutation "KRO envelope after preview retirement" "$rgd_path" "$production_envelope" accept
run_mutation "KRO envelope retains only the legacy reconciler guard" "$rgd_path" \
	"$production_envelope"' | (.spec.resources[] | select(.id == "kustomization").includeWhen) = [strenv(preview_kustomization_when)]'
run_mutation "KRO envelope retains only the legacy namespace selector" "$rgd_path" \
	"$production_envelope"' | (.spec.resources[] | select(.id == "tenantNamespace").template.metadata.name) = strenv(preview_namespace_name)'
run_mutation "ServiceAccount gated by another condition" "$rgd_path" \
	"(.spec.resources[] | select(.id == \"serviceAccount\").includeWhen) = [\"\${schema.spec.webApp}\"]"
run_mutation "RoleBinding gated by another condition" "$rgd_path" \
	"(.spec.resources[] | select(.id == \"roleBinding\").includeWhen) = [\"\${schema.spec.webApp}\"]"
run_mutation "namespace named after the Tenant object" "$rgd_path" \
	"(.spec.resources[] | select(.id == \"tenantNamespace\").template.metadata.name) = \"\${schema.metadata.name}\""
run_mutation "application reconciliation excluded for every tenant" "$rgd_path" \
	"(.spec.resources[] | select(.id == \"kustomization\").includeWhen) = [\"\${false}\"]"
run_mutation "application reconciliation defaults off" "$rgd_path" \
	'.spec.schema.types.TenantSource.reconcileApplication = "boolean | default=false"'
run_mutation "application reconciliation deletion guard removed" "$rgd_path" \
	'.spec.schema.types.TenantSource.reconcileApplication = "boolean | default=true"'
tenant_policy_manifest=$openbao_manifests/policy-app-ascoachingogvaner.yaml
tenant_role_manifest=$openbao_manifests/auth-backend-role-ascoachingogvaner.yaml
run_vault_mutation "tenant data path widened" "$tenant_policy_manifest" \
	's|secret/data/apps/ascoachingogvaner/\*|secret/data/apps/*|'
run_vault_mutation "tenant metadata path crossed into another tenant" "$tenant_policy_manifest" \
	's|secret/metadata/apps/ascoachingogvaner/\*|secret/metadata/apps/wedding-app/*|'
run_vault_mutation "tenant read capability removed" "$tenant_policy_manifest" \
	's/"create", "update", "read"/"create", "update"/'
run_vault_mutation "tenant write capabilities removed" "$tenant_policy_manifest" \
	's/"create", "update", "read"/"read"/'
run_vault_mutation "tenant role policy changed" "$tenant_role_manifest" \
	's/- app-ascoachingogvaner$/- app-wedding-app/'
run_vault_mutation "tenant role ServiceAccount changed" "$tenant_role_manifest" \
	'/boundServiceAccountNames:/{n;s/- ascoachingogvaner$/- another-tenant/;}'
run_vault_mutation "tenant role namespace changed" "$tenant_role_manifest" \
	'/boundServiceAccountNamespaces:/{n;s/- ascoachingogvaner$/- another-tenant/;}'
run_vault_mutation "tenant Kubernetes-auth role renamed" "$tenant_role_manifest" \
	's/roleName: ascoachingogvaner$/roleName: another-tenant/'
run_vault_mutation "tenant role moved to another auth backend" "$tenant_role_manifest" \
	's/backend: kubernetes$/backend: approle/'
run_vault_mutation "tenant role token lifetime changed" "$tenant_role_manifest" \
	's/tokenTtl: 3600$/tokenTtl: 86400/'
run_vault_duplicate "tenant policy declared twice" "$tenant_policy_manifest"
run_vault_duplicate "tenant Kubernetes-auth role declared twice" "$tenant_role_manifest"
run_vault_mutation "tenant policy left out of the OpenBao inventory" "$openbao_manifests/kustomization.yaml" \
	'/^[[:space:]]*-[[:space:]]*policy-app-ascoachingogvaner\.yaml$/d'
run_vault_mutation "tenant Kubernetes-auth role left out of the OpenBao inventory" "$openbao_manifests/kustomization.yaml" \
	'/^[[:space:]]*-[[:space:]]*auth-backend-role-ascoachingogvaner\.yaml$/d'
run_vault_prefixed_role_control "another tenant role starts with this tenant name"
run_scaffold_mutation "scaffold OpenBao role changed" deploy/secretstore.yaml \
	'.spec.provider.vault.auth.kubernetes.role = "another-tenant"'
run_scaffold_mutation "scaffold OpenBao ServiceAccount changed" deploy/secretstore.yaml \
	'.spec.provider.vault.auth.kubernetes.serviceAccountRef.name = "another-tenant"'
run_scaffold_mutation "scaffold OpenBao path crossed into another tenant" deploy/externalsecret.yaml \
	'.spec.data[0].remoteRef.key = "apps/another-tenant/config"'
# Exercise both supported label representations regardless of the live baseline.
namespace_labels='(.spec.resources[] | select(.id == "tenantNamespace").template.metadata.labels)'
static_labels_fixture="$namespace_labels"' = {
	"app.kubernetes.io/managed-by": "kro",
	"pod-security.kubernetes.io/enforce": "restricted",
	"pod-security.kubernetes.io/enforce-version": "latest"
}'
run_mutation "KRO legacy namespace labels" "$rgd_path" "$static_labels_fixture" accept
run_mutation "KRO static managed-by label removed" "$rgd_path" \
	"$static_labels_fixture | del($namespace_labels.\"app.kubernetes.io/managed-by\")"
run_mutation "KRO static Pod Security level weakened" "$rgd_path" \
	"$static_labels_fixture | $namespace_labels.\"pod-security.kubernetes.io/enforce\" = \"baseline\""
run_mutation "KRO static Pod Security version removed" "$rgd_path" \
	"$static_labels_fixture | del($namespace_labels.\"pod-security.kubernetes.io/enforce-version\")"
cel_labels_fixture="$namespace_labels = strenv(expected_kro_namespace_labels)"
run_mutation "KRO reviewed hosted domain label expression" "$rgd_path" "$cel_labels_fixture" accept
run_mutation "KRO label expression weakens the Pod Security level" "$rgd_path" \
	"$cel_labels_fixture | $namespace_labels"' |= sub("restricted"; "baseline")'
run_mutation "KRO label expression changes the hosted domain key" "$rgd_path" \
	"$cel_labels_fixture | $namespace_labels"' |= sub("hosted-domain"; "other-domain")'
run_mutation "KRO label expression has trailing data" "$rgd_path" \
	"$cel_labels_fixture | $namespace_labels"' += "\n"'
run_mutation "KRO namespace labels have the wrong YAML type" "$rgd_path" \
	"$namespace_labels"' = ["app.kubernetes.io/managed-by", "kro"]'
run_mutation "KRO tenant-edit binding changed" "$rgd_path" \
	'(.spec.resources[] | select(.id == "roleBinding").template.roleRef.name) = "edit"'
run_mutation "KRO reconciler identity removed" "$rgd_path" \
	'del(.spec.resources[] | select(.id == "kustomization").template.spec.serviceAccountName)'
run_mutation "KRO target namespace removed" "$rgd_path" \
	'del(.spec.resources[] | select(.id == "kustomization").template.spec.targetNamespace)'
run_mutation "KRO reconciler kind changed" "$rgd_path" \
	'(.spec.resources[] | select(.id == "kustomization").template.kind) = "ConfigMap"'
run_mutation "KRO duplicate application reconciler added" "$rgd_path" \
	'.spec.resources += [.spec.resources[] | select(.id == "kustomization") | .id = "alternateKustomization"]'
run_mutation "KRO application reconciler enables decryption" "$rgd_path" \
	'(.spec.resources[] | select(.id == "kustomization").template.spec.decryption) = {"provider": "sops"}'
run_mutation "KRO GHCR credential resource re-added" "$rgd_path" \
	'.spec.resources += [{"id": "ghcrAuth", "template": {"kind": "ExternalSecret"}}]'
run_mutation "KRO OCI source resource removed" "$rgd_path" \
	'del(.spec.resources[] | select(.id == "ociRepository"))'
run_mutation "KRO image-pull credential re-attached" "$rgd_path" \
	'(.spec.resources[] | select(.id == "serviceAccount").template.imagePullSecrets) = [{"name": "ghcr-auth"}]'
run_mutation "KRO OCI tenant path widened" "$rgd_path" \
	'(.spec.resources[] | select(.id == "ociRepository").template.spec.url) = "oci://ghcr.io/devantler-tech/manifests"'
run_mutation "KRO OCI pull credential re-attached" "$rgd_path" \
	'(.spec.resources[] | select(.id == "ociRepository").template.spec.secretRef.name) = "ghcr-auth"'
run_mutation "KRO OCI pull identity attached" "$rgd_path" \
	'(.spec.resources[] | select(.id == "ociRepository").template.spec.serviceAccountName) = "ghcr-puller"'
run_mutation "KRO OCI verification removed" "$rgd_path" \
	'del(.spec.resources[] | select(.id == "ociRepository").template.spec.verify)'
run_mutation "KRO OCI issuer widened" "$rgd_path" \
	'(.spec.resources[] | select(.id == "ociRepository").template.spec.verify.matchOIDCIdentity[0].issuer) = "^https://.*$"'
run_mutation "KRO OCI subject widened" "$rgd_path" \
	'(.spec.resources[] | select(.id == "ociRepository").template.spec.verify.matchOIDCIdentity[0].subject) = "^https://github.com/devantler-tech/.*$"'
run_mutation "KRO OCI key verification override added" "$rgd_path" \
	'(.spec.resources[] | select(.id == "ociRepository").template.spec.verify.secretRef.name) = "alternate-cosign-key"'
run_mutation "KRO OCI source suspended" "$rgd_path" \
	'(.spec.resources[] | select(.id == "ociRepository").template.spec.suspend) = true'
run_mutation "KRO artifact source disconnected" "$rgd_path" \
	'del(.spec.resources[] | select(.id == "kustomization").template.spec.sourceRef)'
run_mutation "KRO artifact source crosses namespace" "$rgd_path" \
	'(.spec.resources[] | select(.id == "kustomization").template.spec.sourceRef.namespace) = "another-tenant"'
run_mutation "manual managed-by label changed" "$manual_path/namespace.yaml" \
	'.metadata.labels."app.kubernetes.io/managed-by" = "manual"'
run_mutation "manual Pod Security level weakened" "$manual_path/namespace.yaml" \
	'.metadata.labels."pod-security.kubernetes.io/enforce" = "baseline"'
run_mutation "manual Namespace kind changed" "$manual_path/namespace.yaml" \
	'.kind = "ConfigMap"'
run_mutation "manual tenant-edit binding changed" "$manual_path/role-binding-ascoachingogvaner.yaml" \
	'.roleRef.name = "edit"'
run_mutation "manual reconciler identity removed" "$manual_path/flux-kustomization.yaml" \
	'del(.spec.serviceAccountName)'
run_mutation "manual target namespace removed" "$manual_path/flux-kustomization.yaml" \
	'del(.spec.targetNamespace)'
run_mutation "manual image-pull credential re-attached" "$manual_path/service-account.yaml" \
	'.imagePullSecrets = [{"name": "ghcr-auth"}]'
run_mutation "manual OCI tenant path changed" "$manual_path/oci-repository.yaml" \
	'(.spec.url) = "oci://ghcr.io/devantler-tech/another-tenant/manifests"'
run_mutation "manual OCI pull credential re-attached" "$manual_path/oci-repository.yaml" \
	'.spec.secretRef.name = "ghcr-auth"'
run_mutation "manual OCI pull identity attached" "$manual_path/oci-repository.yaml" \
	'.spec.serviceAccountName = "ghcr-puller"'
run_mutation "manual OCI verification removed" "$manual_path/oci-repository.yaml" \
	'del(.spec.verify)'
run_mutation "manual OCI subject widened" "$manual_path/oci-repository.yaml" \
	'(.spec.verify.matchOIDCIdentity[0].subject) = "^https://github.com/devantler-tech/.*$"'
run_mutation "manual OCI subject contains a NUL byte" "$manual_path/oci-repository.yaml" \
	'(.spec.verify.matchOIDCIdentity[0].subject) += "\u0000"'
run_mutation "manual OCI source suspended" "$manual_path/oci-repository.yaml" \
	'.spec.suspend = true'
# The release-stream selector keeps the tenant on its signed stable releases. Flux
# resolves a digest ahead of a semver range, so a digest silently freezes the
# stream; a floating tag or a widened range admits artifacts no stable release
# produced.
run_mutation "manual OCI stream widened to pre-releases" "$manual_path/oci-repository.yaml" \
	'(.spec.ref.semver) = ">=1.0.0-0"'
run_mutation "manual OCI stream widened to every version" "$manual_path/oci-repository.yaml" \
	'(.spec.ref.semver) = "*"'
run_mutation "manual OCI stream replaced by a floating tag" "$manual_path/oci-repository.yaml" \
	'.spec.ref = {"tag": "latest"}'
run_mutation "manual OCI stream overridden by a digest" "$manual_path/oci-repository.yaml" \
	'(.spec.ref.digest) = "sha256:0000000000000000000000000000000000000000000000000000000000000000"'
run_mutation "manual Flux artifact source disconnected" "$manual_path/flux-kustomization.yaml" \
	'del(.spec.sourceRef)'
run_mutation "manual Flux artifact source crosses namespace" "$manual_path/flux-kustomization.yaml" \
	'.spec.sourceRef.namespace = "another-tenant"'
run_mutation "manual Namespace removed from inventory" "$manual_path/kustomization.yaml" \
	'.resources -= ["namespace.yaml"]'
run_mutation "manual GHCR credential returned to inventory" "$manual_path/kustomization.yaml" \
	'.resources += ["external-secret.yaml"]'
run_mutation "manual OCI source removed from inventory" "$manual_path/kustomization.yaml" \
	'.resources -= ["oci-repository.yaml"]'

run_mutation "manual OCI stream filter widened" "$manual_path/oci-repository.yaml" \
	'(.spec.ref.semverFilter) = ".*"'

run_publish_mutation "tag trigger removed" 'del(.["on"].push.tags)'
run_publish_mutation "tenant-only guard removed" 'del(.jobs.publish.if)'
run_publish_mutation "package publication permission removed" 'del(.jobs.publish.permissions.packages)'
run_publish_mutation "OIDC signing permission removed" 'del(.jobs.publish.permissions."id-token")'
run_publish_mutation "producer action unpinned" \
	'.jobs.publish.steps[1].uses = "devantler-tech/.github/actions/publish-app@main"'
run_publish_mutation "producer action changed" \
	'.jobs.publish.steps[1].uses = "devantler-tech/.github/actions/other@47f0d9b632581a613963a2d25c243713f24c32a0"'
run_publish_mutation "application identity hard-coded" \
	'.jobs.publish.steps[1].with."app-name" = "app"'
run_publish_mutation "publication mode fixed to manifests" \
	'.jobs.publish.steps[1].with.mode = "manifests"'
run_publish_mutation "publication mode left to the action default" \
	'del(.jobs.publish.steps[1].with.mode)'
run_publish_mutation "unaudited checkout with credentials replaces the shared step" \
	'.jobs.publish.steps[0] = {"name": "Checkout", "uses": "actions/checkout@9c091bb21b7c1c1d1991bb908d89e4e9dddfe3e0"}'
run_publish_mutation "shared workspace step unpinned" \
	'.jobs.publish.steps[0].uses = "devantler-tech/.github/actions/prepare-read-only-workspace@main"'
run_publish_mutation "shared workspace step given an input" \
	'.jobs.publish.steps[0].with."persist-credentials" = true'
run_publish_mutation "shared workspace step moved after publication" \
	'.jobs.publish.steps |= [.[1], .[0]]'
run_publish_mutation "shared and own publisher combined" \
	'.jobs.publish.uses = "devantler-tech/.github/.github/workflows/publish-app.yaml@af042c540ce8db4d64add98c34b5c57691e0e812"'
run_publish_mutation "publisher authority widened" \
	'.jobs.publish.permissions.issues = "write"'
run_publish_mutation "branch publication enabled" \
	'.["on"].push.branches = ["main"]'
run_publish_mutation "second package publisher added" \
	'.jobs.shadow = {"runs-on": "ubuntu-latest", "permissions": {"packages": "write"}, "steps": []}'
run_publish_mutation "execution environment overridden" \
	'.env.PATH = "/untrusted"'

echo "PASS: signed tenant artifact envelope (KRO + manual + OpenBao + publisher + ${mutations_run} safety mutations + ${subject_controls_run} subject controls + ${producer_controls_run} producer controls)"
