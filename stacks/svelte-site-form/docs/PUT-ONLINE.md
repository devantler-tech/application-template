# Læg hjemmesiden online

**[In English](#put-the-website-online)**

Din hjemmeside har en kontaktformular, så den kan ikke nøjes med filer hos en udbyder. Et lille program tager imod
beskederne og sender dem til dig. Programmet er lavet til Devantler Techs hosting, og mailen kan kun sendes derfra.
Prøv at sende en besked på hvert sprog. Tjek svaret på siden, og se, om mailen kommer frem.

Vil du selv stå for hosting, er der to veje:

- **Uden formular, det nemmeste.** Bed den, der har lavet hjemmesiden, om en udgave uden formular. Kontaktsiden viser
  så din mailadresse, og du får en vejledning til at lægge filerne op hos en almindelig udbyder.
- **Med formular.** Det kræver en udbyder, der kan køre et Node-program hele tiden, og en webudvikler, der skifter
  den del ud, som sender mailen. Vis dem afsnittet nederst.

---

<!-- markdownlint-disable-next-line MD025 -->
# Put the website online

Your website has a contact form, so files at a provider aren't enough. A small program takes the messages and sends
them to you. It is made for Devantler Tech's hosting, and email can only be sent from there.
Send a message in each language. Check the reply on the page and look for the email.

If you want to take care of the hosting yourself, there are two ways:

- **Without the form, the easiest.** Ask the person who made the website for a version without the form. The contact
  page then shows your email address, and you get a guide to uploading the files to an ordinary provider.
- **With the form.** You need a provider that can keep a Node program running, and a web developer who replaces the
  part that sends the email. Show them the section below.

## For a technical person

- `npm ci && npm run build`, then `node server.js`. Or build the image from the `Dockerfile`. It listens on port 3000,
  or on `PORT`, and expects HTTPS in front of it.
- `ORIGIN` must be the address that visitors use, such as `https://example.com`. The form is refused when it is wrong.
- `CONTACT_TO` is the mailbox that gets the messages.
- `src/lib/server/contact.ts` sends through Amazon SES with a token that only our platform hands out. Replace it with
  your own mail provider, and keep its limits: one mailbox, no line breaks in names and addresses, and a
  maximum per hour.
- Say on the privacy page who sends the email now.
