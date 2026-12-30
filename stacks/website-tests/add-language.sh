#!/usr/bin/env sh
# Only run in a disposable scaffold. The translated files are ready.
set -eu
fixture=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
cd "$1"
mkdir src/lib/text/de
cp "$fixture"/de/*.json src/lib/text/de/
if [ -f server.js ]; then cp "$fixture/form.json" src/lib/text/de/contact.json; fi
if [ ! -f src/lib/shop.ts ]; then rm src/lib/text/de/shop.json; fi
cp "$fixture/news.json" "$fixture/hours.json" src/lib/
sed -i "s/\['da', 'en'\]/['da', 'en', 'de']/" src/lib/text.ts
npm run build
