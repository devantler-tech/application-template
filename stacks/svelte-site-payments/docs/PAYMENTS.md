# Betaling med kort og MobilePay

[In English](#card-and-mobilepay-payments) · [Setup](#setup)

Du sælger én vare ad gangen til en fast pris. Køberen betaler hos Stripe. Pengene går til din egen
Stripe-konto. Stripe tager gebyr og sender kvitteringen. Hjemmesiden gemmer hverken ordre eller køber.

1. Giv os navn og beskrivelse af hver vare på alle sidens sprog og én pris med moms og levering.
   Oplys også firmanavn, adresse, CVR, telefon og mail.
   Sig også, hvilke lande du sender til. Stripe beder så om adressen, og du finder den ved betalingen i Stripe.
2. Beskriv levering, fortrydelsesret, undtagelser, reklamation, klagemuligheder og brug af oplysninger.
   Få vilkårene tjekket. Det her er ikke juridisk rådgivning.
3. Slå kort og MobilePay til i Stripe under **Betalingsmetoder**. Tjek månedsgebyret først. Stripe viser
   MobilePay, når købet kan betales med det. Slå kvitteringer til under **Kundemails**.
4. Prøv et køb i Stripes testmiljø. Tjek beløbet, din mail og betalingen i Stripe, før du åbner.

To kopier af siden kan sende samtidig. Kommer mailen frem, før Stripe får besked om det, kan den også
komme igen. Samme nummer i to mails betyder én ordre. Tjek Stripe, før du udleverer varen.

## Card and MobilePay payments

Sell one item at a time for a fixed total. The buyer pays on Stripe’s page. Your Stripe account receives
the money. Stripe charges its fees and sends the receipt. The site keeps no orders or buyer details.

1. Give each product a name and description in every language on the site and one price including VAT and delivery.
   Give your legal name, street address, CVR, phone and email. Say which countries you send to. Stripe then asks
   for the address, and you find it with the payment in Stripe.
2. Explain delivery, withdrawal, exceptions, faulty goods, complaints and use of personal details.
   Have your terms checked. This guide gives no legal advice.
3. Enable cards and [MobilePay](https://docs.stripe.com/payments/mobilepay/accept-a-payment?payment-ui=checkout)
   in **Payment methods**. Check fees first, including the Danish monthly fee. Stripe shows MobilePay for
   eligible buyers in Denmark. Enable **Successful payments** under **Customer emails**.
4. Try a purchase in a Stripe sandbox. Check the amount, email and Dashboard before going live.

Two copies can send at once. If mail goes out and the site stops or cannot save the mark in Stripe,
a retry can also send again. Two emails with the same Session ID mean one order. Check Stripe before delivery.

## Setup

1. In a fresh copy without the upstream origin, run `scripts/scaffold.sh svelte-site-payments --tenancy my-site`.
   Omit `--tenancy` for your own Node hosting. Use [the contact form’s sender](CONTACT-FORM.md)
   and the same owner mailbox. Set `SHOP_ADDRESS` in `deploy/payments-patch.yaml` to the public HTTPS address without a trailing slash.
   Buyers can order at every address that shows the shop, such as its `www` name, and return to this one. Leave out
   `ORIGIN`: with it, orders and messages are refused at every other address.
   Keep Stripe’s default `checkout.stripe.com` payment page. Allow HTTPS to `api.stripe.com`.
   On the platform the mail sender also enables the required DNS lookups.
2. Follow [Website](WEBSITE.md). Set `shareImage` to your own picture or to `/share.jpg` before running
   `npm run share`. Fill in the seller in `src/lib/site.ts` and the phone and prices in
   `src/lib/shop.ts`. Use a unique id and a whole number of øre, e.g. `4500` for 45 kr. No extras at Checkout.
   Write terms and product details in each `src/lib/text/<language>/shop.json`. For an id of `bread`, use
   `breadName` and `breadDescription`. Check that Stripe Checkout supports the languages you choose.
   List the countries you send to in `deliverTo`, or leave it empty when buyers pick the item up.
   For payouts in DKK the [minimum](https://docs.stripe.com/payments/mobilepay) is 250 øre.
   Keep the id, price and domain stable while payments can still complete. Update the privacy page for
   Stripe, the owner’s mailbox and retention. Keep request bodies and private URLs out of proxy logs.
3. Check that taking payment now is appropriate. State delivery time and limits, the withdrawal deadline,
   steps, form, return costs and exceptions, and the complaints body. Provide online withdrawal where
   required. Send the agreed terms in a form the buyer can keep. A receipt alone may be insufficient.
   See [Net-tjek](https://forbrugerombudsmanden.dk/publikationer/retningslinjer-og-vejledninger/vejledninger-longreads/webshop-guide-nettjek).
4. Preview with Node 26, `npm ci` and `npm run dev`. Finish every language, then set `draft` to `false`.
   The build refuses drafts, empty terms and placeholders. Install Chromium once with
   `npm exec -- playwright install chromium`. Run `npm run lint && npm run check && npm test && npm run build && npm run test:browser`.
   The tests start local Checkout and mail servers. They need no account.
5. In the owner’s Stripe sandbox, make a [restricted key](https://docs.stripe.com/keys/restricted-api-keys).
   Give **Checkout Sessions → Write** only. This includes reads. Leave all other permissions at **None**.
   In Workbench add a snapshot event destination for **Your account** at `https://your-domain/stripe/`.
   Choose API version `2026-12-16.endive`, `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
6. Put the key and the endpoint’s signing secret in OpenBao under `secret/apps/<project>/config` as
   `stripe_key` and `stripe_webhook_secret`. The deployment reads them as `STRIPE_KEY` and
   `STRIPE_WEBHOOK_SECRET`. Elsewhere, supply those private runtime variables through your host’s secret store.
   Keep both out of Git, builds, CI and browser code. Restart after rotation. Start the built site with `npm start`.
7. Open the shop in each language. Cancel once. Then use test card `4242 4242 4242 4242`, a future expiry
   and any three digits. Try MobilePay’s test approval too. Check the paid Session, the owner’s mail and
   `owner_notified=yes` on the completed Session. Resend the event in Workbench and check for one mail.
   [Test receipts](https://docs.stripe.com/receipts) may need sending by hand. Repeat setup in live mode
   with the live restricted key and the live endpoint’s own secret.

The site uses Node’s HTTPS fetch for three calls on one resource, so it shares the form’s dependencies.
Keep the request and event [versions](https://docs.stripe.com/api/versioning) in step. Only a fresh,
[signed](https://docs.stripe.com/webhooks#verify-webhook-signatures-manually) paid event starts mail.
The site reads the Session, skips a marked sale and [marks it](https://docs.stripe.com/api/checkout/sessions/update)
only after the mail service accepts it. A failure returns 503 for retry. Check failed deliveries in Workbench.

## Add it to a finished site

For a plain `svelte-site`, add [the form](CONTACT-FORM.md#add-it-to-a-site-made-from-svelte-site) first.
Scaffold the payments site beside it with the same name. Merge these changes, keeping your own content and settings.

- Copy `check-shop.mjs`, `src/lib/shop.ts`, `src/lib/text/<language>/shop.json` for each language,
  `src/lib/pages/Shop.svelte`, `src/lib/server/payments*.ts`,
  `src/routes/[...path=shop]/`, `src/routes/stripe/`, `e2e/payments.spec.ts`, `e2e/stripe-server.ts` and this page.
- Merge the shop entries from `src/lib/site.ts`, `src/routes/[...path]/`, `src/env.ts`, `src/params.ts`,
  the shared sender from `src/lib/server/contact.ts` and the `build` and `serve:test` scripts from `package.json`.
- For a tenant, copy `deploy/secretstore.yaml`, `deploy/externalsecret.yaml` and `deploy/payments-patch.yaml`.
  Merge `deploy/kustomization.yaml`, the Stripe rule in `deploy/networkpolicy.yaml` and `.dockerignore`.
  Then follow the setup above.

One timed local upgrade from a finished form site took **6.623 seconds**. This covered scaffolding, copying
prepared content, rendering deployment files, building, keyboard checkout on an emulated phone and one
accepted mail with the mark saved. Dependencies were installed. Stripe and mail were local stand-ins.
Writing terms, account setup, deployment and a real sandbox payment were outside the measurement.
