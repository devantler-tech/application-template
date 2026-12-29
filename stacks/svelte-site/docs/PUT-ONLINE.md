# Læg hjemmesiden online

**[In English](#put-the-website-online)**

Du har fået hjemmesiden som én zip-fil. Vejledningen her viser, hvordan du lægger den op hos en udbyder, du
selv vælger. Du behøver ikke at kunne kode.

I zip-filen ligger:

- **`build`**: den færdige hjemmeside. Det er den, du lægger op.
- **Resten**: koden bag. Den skal ikke op, men du får brug for den, når noget skal laves om.

Gem zip-filen et sikkert sted. Den er din egen kopi.

## 1. Vælg en udbyder

Et almindeligt webhotel er nok. Spørg, om de kan det her:

- **HTTPS**, altså hængelåsen i browseren, også når certifikatet skal fornys.
- **Filer, som de er.** Adressen `/kontakt/` skal vise filen `index.html` i mappen `kontakt`.
- **Din egen side, når en adresse ikke findes** (en 404-side). Vælg filen `/404/index.html`. Nogle udbydere bruger
  af sig selv filen `404.html`, og den ligger der også.

Udbyderen kan se dine besøgendes IP-adresser. Spørg efter en databehandleraftale, og hvor længe de gemmer
adresserne. Passer det ikke med hjemmesidens side om privatliv, skal teksten rettes.

## 2. Læg filerne op

1. Pak zip-filen ud, og åbn mappen `build`.
2. Læg **alt, der ligger i mappen**, op i den mappe, udbyderen viser på nettet. Den hedder tit `public_html`,
   `htdocs` eller `www`. Læg ikke selve mappen `build` op.

`index.html` skal ligge øverst hos udbyderen. Virker forsiden, men ingen af de andre sider, er det næsten altid,
fordi mappen `build` selv kom med op.

## 3. Peg dit domæne derhen

Det gør du dér, hvor du har købt domænet.

1. **Skriv de nuværende værdier ned**, så du kan komme tilbage.
2. **Ret kun det, der peger på hjemmesiden:** posterne `A` og `AAAA` for selve domænet, og `www`. Udbyderen siger,
   hvad de skal være.
3. **Rør ikke resten.** `MX` og `TXT` får din mail til at virke.
4. **Skift ikke navneservere uden at tænke dig om.** Så flytter alle poster på én gang, også dem til mail. Beder
   udbyderen om det, så få alle poster skrevet ind hos dem først.

Der kan gå op til et døgn, før alle ser den nye hjemmeside.

Hjemmesiden er bygget til én adresse, enten med eller uden `www`. Lad den anden sende videre til den, og slå
tvungen HTTPS til, når hængelåsen er der. Skifter du domæne, skal hjemmesiden bygges igen. Ellers peger
søgemaskiner og delte links på det gamle.

## 4. Se, om det virker

Prøv på en telefon, uden wifi:

- [ ] Forsiden vises, og der er en hængelås ved adressen.
- [ ] En side længere inde virker, for eksempel `/kontakt/`.
- [ ] `/findes-ikke/` viser hjemmesidens egen side med teksten "Siden findes ikke".
- [ ] Adressen med `www` og adressen med `http://` ender begge samme sted.
- [ ] Du kan både sende og få mail.

## Når noget skal laves om

Ret ikke i filerne i `build`. De bliver lavet af koden, så din rettelse er væk, næste gang hjemmesiden bygges.
Send hele zip-filen til den, der har lavet hjemmesiden, eller til en anden webudvikler. Så får du en ny `build`, og
du lægger den op som i trin 2. Slet de gamle filer hos udbyderen først.

## Til den tekniske

[Se nederst](#for-a-technical-person), hvilke headers hjemmesiden er lavet til, og en færdig fil til Apache.

---

<!-- markdownlint-disable-next-line MD025 -->
# Put the website online

You have the website as one zip file. This guide shows how to put it online with a provider you choose. You don't
need to know how to code.

The zip file holds:

- **`build`**: the finished website. This is what you upload.
- **The rest**: the code behind it. It stays with you, and you need it when something has to change.

Keep the zip file somewhere safe. It is your own copy.

## 1. Choose a provider

Ordinary web hosting is enough. Ask whether they offer this:

- **HTTPS**, the padlock in the browser, and that they renew the certificate.
- **Files as they are.** The address `/kontakt/` must show the file `index.html` in the folder `kontakt`.
- **Your own page when an address doesn't exist** (a 404 page). Choose the file `/404/index.html`. Some providers use
  the file `404.html` by themselves, and it is there too.

The provider can see your visitors' IP addresses. Ask for a data processing agreement, and how long they keep the
addresses. If that doesn't match the website's privacy page, the text has to change.

## 2. Upload the files

1. Unpack the zip file and open the folder `build`.
2. Upload **everything inside the folder** to the folder that the provider shows on the web. It is often called
   `public_html`, `htdocs` or `www`. Don't upload the folder `build` itself.

`index.html` has to be at the top. If the front page works but no other page does, the folder `build` itself was
almost certainly uploaded.

## 3. Point your domain there

You do this where you bought the domain.

1. **Write down the current values**, so that you can go back.
2. **Change only what points to the website:** the `A` and `AAAA` records of the domain itself, and `www`. The provider
   says what they must be.
3. **Leave the rest alone.** `MX` and `TXT` keep your email working.
4. **Think twice before you change name servers.** That moves every record at once, also those for email. If the
   provider asks for it, have every record entered with them first.

It can take up to a day before everybody sees the new website.

The website is built for one address, with or without `www`. Let the other one lead to it, and turn on forced HTTPS
when the padlock is there. If you change to another domain, the website has to be built again. Otherwise search
engines and shared links lead to the old one.

## 4. See that it works

Try on a phone, without wifi:

- [ ] The front page shows, with a padlock at the address.
- [ ] A page further in works, such as `/kontakt/` or `/en/contact/`.
- [ ] `/not-there/` shows the website's own page with a link to the front page, and not the provider's.
- [ ] The address with `www` and the address with `http://` both end in the same place.
- [ ] You can both send and receive email.

## When something has to change

Don't change the files in `build`. They are made from the code, so your change is gone the next time the website is
built. Send the whole zip file to the person who made the website, or to another web developer. You then get a new
`build` and upload it as in step 2. Delete the old files at the provider first.

## For a technical person

The website is plain files and needs no program on the server. It works without these headers, but it was made for
them, and they make it harder to misuse. Turn on the last one only when HTTPS works on the domain.

For Apache, put this in a file called `.htaccess` next to `index.html`. For other servers, take the values from it:

```apache
ErrorDocument 404 /404/index.html
Options -Indexes

<IfModule mod_headers.c>
Header always set Content-Security-Policy "default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
Header always set Permissions-Policy "camera=(), geolocation=(), microphone=()"
Header always set Referrer-Policy "strict-origin-when-cross-origin"
Header always set X-Content-Type-Options "nosniff"
Header always set Strict-Transport-Security "max-age=31536000"
Header always set Cache-Control "no-cache"
<If "%{REQUEST_URI} =~ m#^/_app/immutable/#">
Header always set Cache-Control "public, max-age=31536000, immutable"
</If>
</IfModule>
```
