#!/usr/bin/env bash
# Proposes the fetched news of a website as one signed commit and one pull request.
#
# The commit always holds src/lib/news.json and the pictures it names, and removes the fetched
# pictures it no longer names. It holds nothing else, whatever is in the checkout. A
# proposal that is no longer the newest list is closed, so an old post can't be published late.
#
# Usage: propose-news.sh <base sha>   (in the website's checkout, with GH_TOKEN and
#        GITHUB_REPOSITORY set)
set -euo pipefail

readonly file=src/lib/news.json
readonly folder=static/nyheder
# A fetched picture ends with a name of its own that changes with the picture, so news.json
# is different whenever a picture is.
readonly picture='[a-z0-9-]{1,200}-[0-9a-f]{12}\.jpg'
readonly branch=chore/website-news # is-armable-bot-branch.sh lets this branch merge by itself
readonly title='fix(news): show the newest posts'

fail() {
  echo "website news: $*" >&2
  exit 1
}

[[ $# -eq 1 && "$1" =~ ^[0-9a-f]{40}$ ]] || fail 'the base commit must be a full commit ID'
[[ "${GITHUB_REPOSITORY:-}" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || fail 'GITHUB_REPOSITORY is not a repository'
base="$1" repository="repos/$GITHUB_REPOSITORY"
[[ -f "$file" && ! -L "$file" ]] || fail "$file is not a file"
[[ "$(git rev-parse HEAD)" == "$base" ]] || fail 'the checkout is not at the base commit'

wanted="$(git hash-object --no-filters "$file")"
published="$(git rev-parse "HEAD:$file")" || fail "$file is not in the repository"

# The proposal that is already there, as "<parent> <news file>". Empty when there is none.
proposal=''
refs="$(gh api "$repository/git/matching-refs/heads/$branch")" || fail 'could not read the branches'
if jq -e --arg ref "refs/heads/$branch" 'any(.[]; .ref == $ref)' <<<"$refs" >/dev/null; then
  commit="$(gh api "$repository/commits/$branch")" || fail 'could not read the open proposal'
  proposal="$(jq -r --arg file "$file" '"\(.parents[0].sha) \([.files[]? | select(.filename == $file) | .sha] | first)"' <<<"$commit")"
fi

open_pull_request() {
  gh pr create --repo "$GITHUB_REPOSITORY" --head "$branch" --base main --title "$title" \
    --body 'The posts on the website changed where they are written. This brings them to the website. It merges by itself when the checks pass.'
}

if [[ "$wanted" != "$published" && "$proposal" == "$base $wanted" ]]; then
  # An earlier run can have stopped between the commit and its pull request.
  open="$(gh api "$repository/pulls?state=open&base=main&head=${GITHUB_REPOSITORY%/*}:$branch" --jq length)" || fail 'could not read the pull requests'
  if [[ "$open" != 0 ]]; then
    echo 'The newest posts are already proposed.'
    exit 0
  fi
  open_pull_request
  exit 0
fi
if [[ -n "$proposal" ]]; then
  # Deleting the branch closes its pull request.
  gh api --method DELETE "$repository/git/refs/heads/$branch" >/dev/null || fail 'could not close the older proposal'
fi
if [[ "$wanted" == "$published" ]]; then
  echo 'The website already has the newest posts.'
  exit 0
fi

work="$(mktemp -d)"
trap 'rm -r "$work"' EXIT
jq -r '.[].picture // empty' "$file" | sed -nE "s#^/nyheder/($picture)\$#\1#p" | sort -u >"$work/named"
git ls-tree --name-only HEAD "$folder/" | sed -nE "s#^$folder/($picture)\$#\1#p" | sort -u >"$work/there"
: >"$work/additions"
add() {
  [[ -f "$1" && ! -L "$1" ]] || fail "$1 is not a file"
  base64 <"$1" | tr -d '\n' >"$work/contents"
  jq -n --rawfile contents "$work/contents" --arg path "$1" '{path: $path, contents: $contents}' >>"$work/additions"
}
add "$file"
while read -r name; do add "$folder/$name"; done < <(comm -23 "$work/named" "$work/there")
comm -13 "$work/named" "$work/there" | jq -R --arg folder "$folder" '{path: "\($folder)/\(.)"}' >"$work/deletions"
jq -n --slurpfile additions "$work/additions" --slurpfile deletions "$work/deletions" --arg repository "$GITHUB_REPOSITORY" --arg branch "$branch" \
  --arg base "$base" --arg title "$title" '{
  query: "mutation($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { oid } } }",
  variables: {input: {
    branch: {repositoryNameWithOwner: $repository, branchName: $branch},
    expectedHeadOid: $base,
    message: {headline: $title},
    fileChanges: {additions: $additions, deletions: $deletions}
  }}
}' >"$work/commit.json"

gh api --method POST "$repository/git/refs" -f ref="refs/heads/$branch" -f sha="$base" >/dev/null ||
  fail 'could not create the branch'
# GitHub signs this commit for the App whose token asks for it.
gh api graphql --input "$work/commit.json" --jq '.data.createCommitOnBranch.commit.oid' ||
  fail 'could not commit the posts'
open_pull_request
