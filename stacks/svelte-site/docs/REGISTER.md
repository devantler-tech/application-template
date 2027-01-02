# Din hjemmeside hos Google og Bing

[In English](#your-website-on-google-and-bing)

Vi sender sidernes adresser til Bing og de andre søgemaskiner i IndexNow. Hos Google registrerer vi
dig som ejer og sender et kort over siderne. Det kan tage flere uger. Hver søgemaskine bestemmer selv,
om og hvor din hjemmeside vises.

## Sådan får du adgang

1. Åbn [Google Search Console](https://search.google.com/search-console/) med den Google-konto,
   du har oplyst. Vælg din hjemmesides adresse med `https://`.
2. Mangler den, så tilføj adressen som **webadressepræfiks**. Vælg HTML-fil, og bed den, der udgiver
   siden, lægge filen øverst på hjemmesiden. Klik på **Bekræft**.
3. Under **Sitemaps** kan du se, om Google har fået `sitemap.xml`. Send det her, hvis det mangler.

Behold filerne. Google tjekker igen. Skal vi ikke længere have adgang, så bekræft først selv dit
ejerskab med din egen fil under **Indstillinger**. Så beholder du adgangen.

## Til den, der udgiver siden

1. Slå Google Site Verification API og Google Search Console API til én gang i Google Cloud.
   Brug en tjenestekonto, der kun har adgang til denne hjemmeside. Lad din adgangskodehåndtering give
   kommandoen kontoens JSON-nøgle i `GOOGLE_SERVICE_ACCOUNT`. Opbevar nøglen i adgangskodehåndteringen.
   Sæt `GOOGLE_OWNER` til den
   mailadresse, kunden bruger hos Google.
2. Udgiv siden på dens egen `siteUrl` med `draft` sat til `false` og `searchable` til `true`.
   Kør `npm run register` fra projektmappen. Uden login får Bing adresserne, og kunden kan følge trinene ovenfor.
3. Når kommandoen venter, så gem den nye Google-fil i `static/` i Git sammen med nøglefilen til IndexNow.
   Byg og udgiv siden igen. Tryk Enter, når filen er online. Behold begge filer ved hver udgivelse.

Kommandoen stopper efter syv minutter. Kør den igen, hvis udgivelsen tager længere tid.
Mappen `.registered/` husker lokalt, hvad der er sendt.

### Tjek den fælles Google-konto

Kør kommandoen fra roden af en gennemgået checkout af `devantler-tech/application-template`.
Lad din adgangskodehåndtering give den fælles kontos JSON-nøgle i `GOOGLE_SHARED_SERVICE_ACCOUNT`
udelukkende til denne kommando.

```sh
node stacks/svelte-site/scripts/check-google-registration-auth.mjs
```

Kommandoen tjekker, om Google udsteder et adgangstoken, og viser kun resultatet.
Registrering med den fælles konto følges i [sag #486](https://github.com/devantler-tech/application-template/issues/486).

## Your website on Google and Bing

We send your page addresses to Bing and the other search engines in IndexNow. We register you as an
owner with Google and send it a map of your pages. It can take weeks. Each search engine decides
whether to show your site and where it appears.

### Open Search Console

1. Sign in to [Google Search Console](https://search.google.com/search-console/) with the Google account
   you gave us. Select your website's address starting with `https://`.
2. If it's missing, add the address as a **URL prefix**. Choose HTML file and ask your publisher to put
   the file at the top of the website. Click **Verify**.
3. Look under **Sitemaps** for `sitemap.xml`. Submit it there if it's missing.

Keep the files. Google checks again. Before removing our access, verify ownership with your own file
under **Settings** so you keep access.

### For the publisher

1. Once in Google Cloud, enable the Google Site Verification API and Google Search Console API.
   Use a service account with access limited to this site. Have your secret manager supply its JSON key
   to the command in `GOOGLE_SERVICE_ACCOUNT`. Keep the key in your secret manager. Set `GOOGLE_OWNER`
   to the customer's Google email.
2. Publish at the site's own `siteUrl` with `draft` set to `false` and `searchable` to `true`.
   Run `npm run register` in the project folder. Without a login, Bing gets the addresses and the customer
   can follow the steps above.
3. When prompted, keep the new Google file in `static/` in Git alongside the IndexNow key file.
   Rebuild and publish. Press Enter when the file is live. Keep both files in every release.

The command stops after seven minutes. Run it again if publishing takes longer.
The local `.registered/` folder remembers successful submissions.

### Check the shared Google account

Run the command from the root of a reviewed checkout of `devantler-tech/application-template`.
Have your secret manager supply the shared account's JSON key in `GOOGLE_SHARED_SERVICE_ACCOUNT`
only to this command.

```sh
node stacks/svelte-site/scripts/check-google-registration-auth.mjs
```

The command checks whether Google issues an access token and shows only the result.
Registration with the shared account is tracked in [issue #486](https://github.com/devantler-tech/application-template/issues/486).
