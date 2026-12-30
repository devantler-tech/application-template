# Læg hjemmesiden online

**[In English](#put-the-website-online)**

Din hjemmeside har en kontaktformular, så den kan ikke nøjes med filer hos en udbyder. Et lille program tager imod
beskederne og sender dem til dig. På Devantler Techs hosting er afsenderen sat op. Hos din egen udbyder skal
programmet have indstillingerne til din mailtjeneste.
Prøv at sende en besked på hvert sprog. Tjek svaret på siden, og se, om mailen kommer frem.

Vil du selv stå for hosting, er der to veje:

- **Uden formular, det nemmeste.** Bed den, der har lavet hjemmesiden, om en udgave uden formular. Kontaktsiden viser
  så din mailadresse, og du får en vejledning til at lægge filerne op hos en almindelig udbyder.
- **Med formular.** Det kræver en udbyder, der kan køre et Node-program hele tiden. Vis din tekniske hjælper
  [vejledningen til din egen mailtjeneste](CONTACT-FORM.md#set-it-up-on-your-own-host).

---

<!-- markdownlint-disable-next-line MD025 -->
# Put the website online

Your website has a contact form, so files at a provider aren't enough. A small program takes the messages and sends
them to you. Devantler Tech hosting comes with a mail sender. On your own host, connect the program to your mail
provider.
Send a message in each language. Check the reply on the page and look for the email.

If you want to take care of the hosting yourself, there are two ways:

- **Without the form, the easiest.** Ask the person who made the website for a version without the form. The contact
  page then shows your email address, and you get a guide to uploading the files to an ordinary provider.
- **With the form.** You need a provider that can keep a Node program running. Show your technical helper
  the section below.

## For a technical person

- Run `npm ci && npm run build`, then `node server.js`. If your copy includes a `Dockerfile`, you can build the image
  instead. The server listens on port 3000 or on `PORT`, and expects HTTPS in front of it.
- `ORIGIN` must be the address that visitors use, such as `https://example.com`. The form is refused when it is wrong.
- Set `CONTACT_TO` to the mailbox that gets the messages. Set `SMTP_FROM` to a sender approved by your mail provider.
- Set `SMTP_URL` in the host's private settings. Follow the [SMTP setup](CONTACT-FORM.md#set-it-up-on-your-own-host)
  for the server address, encryption and sign-in. Keep the URL and any password out of the repository, handover zip
  and logs.
- Say on the privacy page who sends the email now.
