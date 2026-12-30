#!/usr/bin/env sh
# Finish only the disposable websites in Validate Stacks. Exercise the real publication check.
set -eu
cd "$1"
test -f src/lib/shop.ts
sed -i 's/^export const draft: boolean = true;$/export const draft: boolean = false;/' src/lib/site.ts
cp static/pladsholder.png static/bageri.png
sed -i 's/pladsholder/bageri/g; s/Pladsholder/Bageri/g; s/Placeholder/Bakery/g; s/example\.invalid/bageri.test/g' \
	src/lib/site.ts src/lib/pages/*.svelte src/lib/text/*/front.json src/lib/text/*/contact.json src/lib/text/*/news.json src/lib/text/*/privacy.json
if npm run build >check.log 2>&1; then
	echo 'A shop with missing terms could be published' >&2
	exit 1
fi
grep -F 'src/lib/shop.ts' check.log || { cat check.log >&2; exit 1; }
sed -i 's/Pladsholder/Bageri/g; s/Placeholder/Bakery/g' src/lib/shop.ts
if npm run build >check.log 2>&1; then
	echo 'A shop with unfinished terms could be published' >&2
	exit 1
fi
grep -F 'shop.json' check.log || { cat check.log >&2; exit 1; }
rm check.log
sed -i 's/Pladsholder/Bageri/g; s/Placeholder/Bakery/g' src/lib/text/*/shop.json
