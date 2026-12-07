# Vorschlags-Relay (optional)

Nur nötig, wenn Vorschläge **ohne GitHub-Konto** abgeschickt werden sollen.
Ohne Relay öffnet „Absenden“ ein vorausgefülltes GitHub-Issue (Konto nötig).

Warum ein Relay? Eine öffentliche Seite kann kein geheimes Token enthalten: jeder könnte es aus dem
Quelltext lesen und missbrauchen. Der Relay hält das Token geheim und darf nur eines: Issues im Repo
`seqora` anlegen, mit Zugangswort und Mengenbegrenzung.

## Einrichten (ca. 15 Minuten)
1. GitHub → Settings → Developer settings → Fine-grained tokens → *Generate new token*:
   nur Repository `seqora`, Berechtigung **Issues: Read and write**, Ablauf z. B. 1 Jahr.
2. Kostenloses Cloudflare-Konto → Workers & Pages → *Create Worker* → Inhalt von `worker.js` einfügen → Deploy.
3. Im Worker unter *Settings → Variables and Secrets* zwei **Secrets** anlegen: `GITHUB_TOKEN` (Token aus 1.) und `PASSWORT`.
4. Die Worker-Adresse (…workers.dev) in `vorschlag.js` bei `RELAY_URL` eintragen.
5. Im Repo das Label `vorschlag` anlegen (optional).
