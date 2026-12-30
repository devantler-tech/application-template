# Visitor statistics

Leave `visitorStatistics` in `src/lib/site.ts` empty unless the site uses the visitor statistics add-on.
To turn it on, set the HTTPS origin of the project's Umami service, the website ID, the operator name
and the actual retention period in each published language. Use the origin alone, without a path.
The website ID is public. Do not copy a login or API key into the website.

Build and try the site with the setting enabled. Choose No, reload, open **Visitor statistics
settings** in the footer and choose Yes. Check that the project receives a page view only after Yes.
Choose No again and reload to check that the choice persists. Then check the privacy page in every
published language. The build inserts the operator and retention details and limits the browser to the
single configured collector. Keep any additional privacy text consistent with what the project does.

On Apache, edit the deployed [`.htaccess`](PUT-ONLINE.md#for-a-technical-person). Before the closing
double quote of the existing `Content-Security-Policy` header value, append
`script-src` with the exact single-quoted hash and `connect-src` with the single HTTPS origin, with a
semicolon before each directive. Copy both directives from the CSP meta tag's `content` attribute in
the enabled `build/index.html` or from `.svelte-kit/site-nginx.conf`. Use one response header with all
its other directives intact. Repeat when the script or origin changes. Omit both directives for a
disabled build.

The default website remains usable with JavaScript off or if the collector is unavailable. To turn
the feature off, empty the setting and rebuild. The consent controls, scripts and collector permission
are left out of that build.
