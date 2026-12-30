#!/usr/bin/env sh
# Validate Stacks has already built the plain scaffold and the tenant image.
# cspell:words dage mktemp
set -eu
fixture=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
cd "$1"
test ! -d stacks

# The deployed image serves the adapter output, including files added after Vite builds.
serve_built_site() {
	container=$(docker run --detach --read-only --tmpfs /tmp --user 1000:1000 --cap-drop ALL \
		--security-opt no-new-privileges --network host --volume "$PWD/build:/usr/share/nginx/html:ro" \
		--volume "$PWD/.svelte-kit/redirects.conf:/etc/nginx/redirects.conf:ro" "$@" demo-app)
	trap 'docker rm --force "$container"' EXIT
	export SITE_BASE_URL=http://127.0.0.1:3000
	curl --retry 10 --retry-connrefused --fail --silent --show-error "$SITE_BASE_URL/" >/dev/null
}

if [ ! -f src/lib/shop.ts ]; then
	cp static/pladsholder.png static/bageri.png
	sed -i 's/^export const draft: boolean = true;$/export const draft: boolean = false;/;
		s/pladsholder/bageri/g; s/Pladsholder/Bageri/g; s/Placeholder/Bakery/g; s/example\.invalid/bageri.test/g' \
		src/lib/site.ts src/lib/text/*/*.json
fi
if [ ! -f server.js ]; then
	(
		test ! -e nginx.conf
		site=src/lib/site.ts
		before=$(mktemp "$site.XXXXXX")
		cp -p "$site" "$before"
		trap 'mv "$before" "$site"; rm -f nginx.conf .svelte-kit/site-nginx.conf' EXIT
		# The plain scaffold omits nginx.conf. Use the tenant policy for the enabled build.
		cp "$fixture/../svelte-site/nginx.conf" nginx.conf
		statistics_origin=https://stats.example.test
		statistics="{ origin: '$statistics_origin', websiteId: '44ec3110-26c2-4977-bdfd-a77c5d97487a',"
		statistics="$statistics operator: 'Corner Bakery', retention: { en: '30 days', da: '30 dage' } }"
		sed -i "s~^} | undefined = undefined;\$~} | undefined = $statistics;~" "$site"
		npm run build
		for page in build/index.html build/en/index.html; do
			grep -qF 'data-statistics-panel' "$page" || {
				printf 'No visitor statistics panel in %s\n' "$page" >&2
				exit 1
			}
		done
		policy="$PWD/.svelte-kit/site-nginx.conf"
		grep -qF "$statistics_origin" "$policy"
		(
			serve_built_site --volume "$policy:/etc/nginx/conf.d/default.conf:ro"
			VISITOR_STATISTICS_BUDGET_ORIGIN="$statistics_origin" \
				npm run test:browser -- e2e/site.spec.ts --grep 'works for everyone|is light, fast and keeps to this site'
		)
	)
fi
mkdir -p static/nyheder move
cp static/bageri.png static/nyheder/bread.png
echo '[{"from":"/alt.html","to":"/de/kontakt/"}]' >move/redirects.json
cp "$fixture/languages.spec.ts" e2e/
sh "$fixture/add-language.sh" .
npm run lint
npm run check
npm test
if [ ! -f server.js ]; then
	serve_built_site
fi
npm run test:browser
sh "$fixture/missing.sh" .
