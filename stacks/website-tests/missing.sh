#!/usr/bin/env sh
# Remove just one paragraph. A build error elsewhere doesn't count.
set -eu
cd "$1"
page=src/lib/text/de/front.json
cp "$page" front.before
trap 'mv front.before "$page"' EXIT
jq 'del(.intro)' front.before >"$page"
if npm run build >missing.log 2>&1; then
	echo 'The site built without the German introduction' >&2
	exit 1
fi
grep -F 'Missing text in front (de): intro' missing.log || { cat missing.log >&2; exit 1; }
