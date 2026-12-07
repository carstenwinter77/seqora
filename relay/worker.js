// Seqora-Vorschlags-Relay (Cloudflare Worker)
// Nimmt Vorschläge aus der Seite an und legt sie als GitHub-Issue im Repo seqora an.
// Geheimnisse liegen NUR in Cloudflare (Settings > Variables and Secrets), nie im Code:
//   GITHUB_TOKEN    fein begrenztes Token: nur Repo carstenwinter77/seqora, Berechtigung "Issues: Read and write"
//   PASSWORT        gemeinsames Zugangswort für Frank
// Optional: ALLOWED_ORIGIN (Standard https://carstenwinter77.github.io)
const REPO = 'carstenwinter77/seqora';
const LIMIT_PRO_STUNDE = 30;
const zaehler = new Map(); // grobe Begrenzung je Worker-Instanz

export default {
  async fetch(req, env) {
    const origin = env.ALLOWED_ORIGIN || 'https://carstenwinter77.github.io';
    const cors = { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'vary': 'origin' };
    const antwort = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { ...cors, 'content-type': 'application/json; charset=utf-8' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return antwort(405, { fehler: 'Nur POST' });
    if (req.headers.get('origin') !== origin) return antwort(403, { fehler: 'Herkunft nicht erlaubt' });

    const stunde = Math.floor(Date.now() / 3600e3);
    const n = (zaehler.get(stunde) || 0) + 1; zaehler.clear(); zaehler.set(stunde, n);
    if (n > LIMIT_PRO_STUNDE) return antwort(429, { fehler: 'Zu viele Vorschläge in kurzer Zeit, bitte später erneut' });

    let d; try { d = await req.json(); } catch { return antwort(400, { fehler: 'Ungültige Daten' }); }
    if (!env.PASSWORT || typeof d.passwort !== 'string' || d.passwort !== env.PASSWORT) return antwort(401, { fehler: 'Zugangswort falsch' });
    const title = String(d.title || '').slice(0, 200).trim();
    const body = String(d.body || '').slice(0, 20000);
    if (!title || !body.includes('seqora-vorschlag')) return antwort(400, { fehler: 'Vorschlag unvollständig' });

    const r = await fetch(`https://api.github.com/repos/${REPO}/issues`, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'seqora-relay', 'content-type': 'application/json' },
      body: JSON.stringify({ title, body, labels: ['vorschlag'] }),
    });
    if (!r.ok) return antwort(502, { fehler: 'GitHub hat den Vorschlag nicht angenommen (' + r.status + ')' });
    const j = await r.json();
    return antwort(201, { nummer: j.number });
  },
};
