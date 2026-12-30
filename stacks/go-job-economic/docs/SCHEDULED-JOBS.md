# Turn orders into e-conomic drafts

The job makes one draft per order. The owner checks and books it in e-conomic.
The job never books, sends, edits or deletes invoices. It does not handle credit
notes, payments, other countries or Dinero.

## Try it offline

From the generated project, run this in a shell with Go installed.

```sh
(
  unset ECONOMIC_APP_SECRET_TOKEN ECONOMIC_AGREEMENT_GRANT_TOKEN
  go test -race -count=1 ./... && go run .
)
```

Look for `using fake e-conomic` and `made=1 existing=0 refused=0`. The tests
and example use the same fake. It forgets all drafts when the program exits.
One key alone stops the job. **Both keys enable real writes.**

## Try one order on an empty agreement

An agreement holds one company's accounts. Use a separate [empty test agreement][test]
first. The shared public demo only allows reads.

1. In your [developer agreement][grant], choose **Apps → New app**. Choose
   **External** for another company's books. For the empty trial choose
   [Superuser][roles]. The job needs both sales and bookkeeping access.
   Sales alone cannot read VAT codes. Store the AppSecretToken in a secret
   manager now. It is shown only once.
2. In the test agreement, use Denmark and DKK. Turn off invoice rounding.
   Create a made-up customer numbered `42` with country `DK`, currency `DKK`,
   domestic VAT zone 1, a layout and net payment terms. Create product
   `SAMPLE`. Its [product group][sales] must use a domestic sales account
   with an active 25% VAT code. Set `sampleAgreement` in `shop.go` to the **test**
   agreement number. The job checks it against `/self`.
3. Under the app's **Tokens**, copy the Installation URL. Have the accounting
   user sign in to the test agreement in a single tab. Accountants must click
   **Administer** first. Open the link, check the agreement number and choose
   **Add app**. Have the user share the AgreementGrantToken through the
   secret manager. Keep the app secret private.
4. Put the keys in a secret manager. Have it supply the environment variables
   below to one run of `go run .`. Keep the schedule off. Check the draft for
   order `1001` in e-conomic. Compare the customer, reference, lines, VAT and
   total with the order. Run again. Expect `existing=1` and just one draft.
   Unset both keys and restore `sampleAgreement` to `12345` for offline tests.

For Kubernetes, have the secret manager create a Secret called
`economic-keys` in the job's namespace. Use `ECONOMIC_APP_SECRET_TOKEN` for
AppSecretToken and `ECONOMIC_AGREEMENT_GRANT_TOKEN` for AgreementGrantToken.
Add this to the container in `deploy/cronjob.yaml`. Never put key values in
the repository, shell history or logs.

```yaml
envFrom:
  - secretRef:
      name: economic-keys
```

## Connect a shop

In `shop.go`, implement `shop` and return your reader from `connectedShop`.
Keep `sampleShop` for tests and offline runs. Return orders for one agreement.
Keep each positive order number unique across all its shops. Never reuse one.
Use a number without personal details. Keep its lines and date stable on retries.
Use one product per order with one or more lines. Use up to 25 letters
(A–Z or a–z), digits, underscores or hyphens for the product number.
Use positive whole quantities and prices above zero. Give net
unit prices and the order total including VAT in whole øre. The job
[rounds VAT][round] once on the subtotal, half up. It accepts only Danish
orders in DKK with 25% VAT. The lines plus VAT must match the order total.

For live writes the customer needs [Plus, Smart or Komplet][plans]. Basis and
[internal accountant agreements][self] are read-only. [Verify your company][verify]
and submit the app description before going live. Review the broad access
with the owner first. Repeat step 3 with the customer
on their own agreement. Keep the app secret and use the new grant in a separate
Secret. Allow outbound HTTPS to `restapi.e-conomic.com` and `apis.e-conomic.com`.
Never use the sample reader with a live agreement.

## Prevent duplicates

Each run searches drafts, then booked invoices, by the order number in
[`references.other`][ref]. Do not change that field or remove a draft while
its order can return. The number can appear on the invoice. The job sends
`draft-<agreement>-<order>` as [Idempotency-Key][key]. e-conomic remembers
the result for only one hour. If a reply is lost, the job searches again.
A draft found then or returned from the cache counts as existing.
If the write is still unclear or the totals differ, it counts as refused.
A draft may still exist. Check both lists before retrying. Never book a
draft whose amounts differ from the order.

Use **one writer per agreement**. With `--tenancy`, [Kubernetes][cron] uses
`concurrencyPolicy: Forbid` to skip a start while the same CronJob is active.
It cannot stop a manual run or another schedule. Kubernetes can also start
the same Job twice in rare cases. Keep the reference and key checks.
Without tenancy, set your scheduler to forbid overlap too. If several
schedulers must share an agreement, use a shared lock around the whole
run. The key alone cannot guarantee that two writes in progress are safe.

## Monitor and stop

The CronJob runs daily at 06:00 UTC. It may start up to ten minutes late.
Each Job allows two retries within 30 minutes. Alert on missed or failed runs.
Exit 0 means success. Exit 1 needs attention. Check the order numbers and
counts in the log. Bad orders do not stop good ones. Access failures, unclear
replies and persistent [rate limits][limits] stop the batch. On HTTP 429 the
job waits the seconds in `Retry-After` and retries at most twice. Without
that header it waits one second, then two. It stops if asked to wait over
30 seconds. The job also stops a search at 100 pages and gives the run
20 minutes. These are job settings. Alert if a live run says it used the fake.

To turn it off, set `spec.suspend: true` in `deploy/cronjob.yaml` and apply
the change, or disable your scheduler. Wait for any active run to finish.
To [withdraw access][revoke], the granting user or superuser opens the orange
gear → **Alle indstillinger → Udvidelser → Apps** and clicks the cross beside
the grant. Remove the Secret too.

## Sources

Links in this guide were read on 30 December 2026. The job uses
[REST drafts][drafts] to create the invoice and its lines in one request.
[Quote to Cash][q2c] creates lines separately. The VAT checks use the newer
[Products][products] and [Accounts][accounts] APIs and [REST VAT codes][vat].

[test]: https://www.e-conomic.dk/support/artikler/sandboxes-test-your-integration-for-free
[grant]: https://www.e-conomic.dk/support/artikler/authentication-and-tokens
[roles]: https://www.e-conomic.com/developer/permissions
[sales]: https://www.e-conomic.dk/support/artikler/products-productgroups-and-sales-accounts-when-invoicing
[round]: https://www.e-conomic.dk/support/artikler/om-afrunding-i-e-conomic
[plans]: https://www.e-conomic.dk/support/artikler/api-adgang-til-integrationer
[self]: https://www.e-conomic.dk/support/artikler/why-get-self-should-be-your-first-api-request
[verify]: https://www.e-conomic.dk/support/artikler/verification-process
[ref]: https://www.e-conomic.dk/support/artikler/using-a-custom-reference-to-identify-sales-documents-via-the-api
[key]: https://restdocs.e-conomic.com/#idempotency-tokens
[cron]: https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/
[limits]: https://www.e-conomic.dk/support/artikler/rate-limiting-on-the-e-conomic-public-api
[revoke]: https://www.e-conomic.dk/support/artikler/om-api-token
[drafts]: https://restdocs.e-conomic.com/#post-invoices-drafts
[q2c]: https://apis.e-conomic.com/#Quote%20to%20Cash..tag/DraftInvoices/operation/CreateDraftInvoice
[products]: https://apis.e-conomic.com/#Products..tag/ProductGroups/operation/GetProductGroupById
[accounts]: https://apis.e-conomic.com/#Accounts..tag/Accounts/operation/GetAccountById
[vat]: https://restdocs.e-conomic.com/#get-vat-accounts
