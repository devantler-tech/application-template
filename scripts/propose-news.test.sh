#!/usr/bin/env bash
# branch: what is committed, when nothing is, and that an old proposal never survives a newer list.
set -euo pipefail

stack="$(cd "$(dirname "$0")/../stacks/svelte-site" && pwd)"
helper="$stack/.github/scripts/propose-news.sh"
workflow="$stack/.github/workflows/update-news.yaml"
tmp="$(mktemp -d)"
trap 'rm -r "$tmp"' EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

mkdir -p "$tmp/bin" "$tmp/site/src/lib"
# The fake keeps the proposed commit in $FAKE/branch.json, its pull request in $FAKE/pull, and appends every write to $FAKE/writes.
cat >"$tmp/bin/gh" <<'FAKE_GH'
#!/usr/bin/env bash
set -euo pipefail
case "$*" in
"api repos/example/site/git/matching-refs/heads/chore/website-news")
  [[ -z "${FAKE_DOWN:-}" ]] || exit 1
  # A longer name also matches the prefix, and is not the proposal.
  jq -n --argjson there "$([[ -f "$FAKE/branch.json" ]] && echo true || echo false)" \
    '[{ref: "refs/heads/chore/website-news-old"}] + if $there then [{ref: "refs/heads/chore/website-news"}] else [] end'
  ;;
"api repos/example/site/commits/chore/website-news") cat "$FAKE/branch.json" ;;
"api --method DELETE repos/example/site/git/refs/heads/chore/website-news")
  rm -f "$FAKE/branch.json" "$FAKE/pull"
  echo delete >>"$FAKE/writes"
  ;;
"api --method POST repos/example/site/git/refs -f ref=refs/heads/chore/website-news -f sha="*)
  [[ ! -f "$FAKE/branch.json" ]] || exit 1
  echo branch >>"$FAKE/writes"
  ;;
"api graphql --input "*)
  cp "$4" "$FAKE/commit.json"
  jq -r '.variables.input.fileChanges.additions[0].contents' "$4" | base64 -d >"$FAKE/proposed"
  # GitHub lists the files of a commit by name.
  jq -r '.variables.input.fileChanges.additions[] | [.path, .contents] | @tsv' "$4" | while IFS=$'\t' read -r path contents; do
    jq -n --arg path "$path" --arg sha "$(base64 -d <<<"$contents" | git hash-object --no-filters --stdin)" '{filename: $path, sha: $sha}'
  done >"$FAKE/files"
  jq --slurpfile files "$FAKE/files" '.variables.input | {parents: [{sha: .expectedHeadOid}], files: ($files | sort_by(.filename))}' "$4" >"$FAKE/branch.json"
  echo commit >>"$FAKE/writes"
  ;;
"pr create --repo example/site --head chore/website-news --base main "*)
  [[ -z "${FAKE_NO_PULL:-}" ]] || exit 1
  touch "$FAKE/pull"
  echo pr >>"$FAKE/writes"
  ;;
"api repos/example/site/pulls?state=open&base=main&head=example:chore/website-news --jq length")
  [[ -f "$FAKE/pull" ]] && echo 1 || echo 0
  ;;
*)
  echo "unexpected call: $*" >&2
  exit 96
  ;;
esac
FAKE_GH
chmod +x "$tmp/bin/gh"
export FAKE="$tmp/fake"
mkdir "$FAKE"

site="$tmp/site"
news="$site/src/lib/news.json"
hours="$site/src/lib/hours.json"
in_site() { git -C "$site" -c user.name=t -c user.email=t@example.invalid -c commit.gpgsign=false "$@"; }
commit_all() {
  in_site add -A
  in_site commit -q -m "$1"
  base="$(in_site rev-parse HEAD)"
}
# propose <expected exit> <expected writes, separated by spaces> <case>
propose() {
  local status=0
  : >"$FAKE/writes"
  (cd "$site" && PATH="$tmp/bin:$PATH" GITHUB_REPOSITORY=example/site bash "$helper" "$base") >"$tmp/out" 2>&1 || status=$?
  [[ "$status" == "$1" ]] || {
    cat "$tmp/out" >&2
    fail "$3: exit $status, want $1"
  }
  [[ "$(xargs <"$FAKE/writes")" == "$2" ]] || fail "$3: wrote '$(xargs <"$FAKE/writes")', want '$2'"
}

in_site init -q -b main
printf '[]\n' >"$news"
printf '{"week":[],"days":[]}\n' >"$hours"
printf 'a page\n' >"$site/page.txt"
commit_all start

propose 0 '' 'no new posts'

# Something else changed in the checkout too. Only the news is proposed.
printf '[{"id":"første"}]\n' >"$news"
printf 'defaced\n' >"$site/page.txt"
printf 'new\n' >"$site/extra.txt"
propose 0 'branch commit pr' 'the first post'
cmp -s "$news" "$FAKE/proposed" || fail 'the proposed news differs from the fetched news'
committed="$(jq -c '.variables.input | [.branch.repositoryNameWithOwner, .branch.branchName, [.fileChanges.additions[].path], .fileChanges.deletions]' "$FAKE/commit.json")"
[[ "$committed" == '["example/site","chore/website-news",["src/lib/news.json"],[]]' ]] || fail 'the commit holds more than the news'
in_site checkout -q -- page.txt
rm "$site/extra.txt"

propose 0 '' 'the same posts again'

# A run that stopped before its pull request is finished by the next one.
printf '[{"id":"uden"}]\n' >"$news"
FAKE_NO_PULL=1 propose 1 'delete branch commit' 'a commit without its pull request'
propose 0 pr 'the missing pull request'
propose 0 '' 'the finished proposal'

printf '[{"id":"anden"}]\n' >"$news"
propose 0 'delete branch commit pr' 'a newer list'

# The website moved on, so the proposal is made again on top of it.
in_site stash -q
printf 'another page\n' >"$site/page.txt"
commit_all 'another change'
in_site stash pop -q
propose 0 'delete branch commit pr' 'a newer website'

# The customer took the change back before it was merged.
in_site checkout -q -- src/lib/news.json
propose 0 delete 'a change that was taken back'

# The opening hours come the same way, alone or together with a post.
printf '{"week":[[],[],[],[],[],[],[]],"days":[]}\n' >"$hours"
propose 0 'branch commit pr' 'other opening hours'
proposed_files() { jq -c '[.variables.input.fileChanges.additions[].path]' "$FAKE/commit.json"; }
[[ "$(proposed_files)" == '["src/lib/hours.json"]' ]] || fail "the commit holds more than the hours: $(proposed_files)"
propose 0 '' 'the same opening hours again'
printf '[{"id":"fjerde"}]\n' >"$news"
propose 0 'delete branch commit pr' 'a post beside the opening hours'
[[ "$(proposed_files)" == '["src/lib/news.json","src/lib/hours.json"]' ]] || fail "the commit does not hold both: $(proposed_files)"
propose 0 '' 'both again'
in_site checkout -q -- src/lib/news.json
propose 0 'delete branch commit pr' 'the post was taken back'
in_site checkout -q -- src/lib/hours.json
propose 0 delete 'the opening hours were taken back too'

# A post brings its new picture, and takes along the one it had. The website's own pictures stay.
pictures="$site/static/nyheder"
old=vi-aabner-0123456789ab.jpg new=vi-aabner-ba9876543210.jpg
mkdir -p "$pictures"
printf 'old' >"$pictures/$old"
printf 'own' >"$pictures/own.jpg"
printf '[{"id":"vi-aabner","picture":"/nyheder/%s"},{"id":"egen","picture":"/nyheder/own.jpg"}]\n' "$old" >"$news"
commit_all 'a post with a picture'
rm "$pictures/$old"
printf 'new' >"$pictures/$new"
printf 'other' >"$pictures/ukendt-0123456789ab.jpg"
printf '[{"id":"vi-aabner","picture":"/nyheder/%s"},{"id":"egen","picture":"/nyheder/own.jpg"}]\n' "$new" >"$news"
propose 0 'branch commit pr' 'another picture'
committed="$(jq -c '.variables.input.fileChanges | [[.additions[].path], .deletions, (.additions[1].contents | @base64d)]' "$FAKE/commit.json")"
[[ "$committed" == "[[\"src/lib/news.json\",\"static/nyheder/$new\"],[{\"path\":\"static/nyheder/$old\"}],\"new\"]" ]] ||
  fail "the commit does not hold the picture of the post: $committed"
propose 0 '' 'the same picture again'
rm "$pictures/$new"
printf '[{"id":"vi-aabner","date":"2027-01-05","picture":"/nyheder/%s"}]\n' "$new" >"$news"
propose 1 delete 'a post without its picture'

printf '[{"id":"tredje"}]\n' >"$news"
FAKE_DOWN=1 propose 1 '' 'GitHub does not answer'
base=main propose 1 '' 'a base that is not a commit'
rm "$news"
ln -s ../../page.txt "$news"
propose 1 '' 'a link instead of the news'

# The address and the token reach a script through its environment, never as part of its text, and
# only the last step gets the token.
[[ "$(yq -o=json -I=0 '.jobs.update-news.permissions' "$workflow")" == '{"contents":"read","id-token":"write"}' ]] ||
  fail 'the job may only read contents and prove its identity'
[[ "$(yq '[.jobs[].steps[] | select((.run // "") | test("\$\{\{"))] | length' "$workflow")" == 0 ]] ||
  fail 'an expression is written into a script'
[[ "$(yq '[.jobs[].steps[] | select(.env.GH_TOKEN) | .name] | join(",")' "$workflow")" == '📰 Propose the newest posts' ]] ||
  fail 'only the last step may get the token'

echo 'PASS: the news and opening hours of a website are proposed alone, once and never late'
