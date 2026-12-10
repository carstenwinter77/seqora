<img src="mascot/seq-begruesst.png" alt="Seq, das Maskottchen von Seqora" width="120" align="right">

# Seqora – ACMG-Klassifizierung genetischer Varianten

**Aufruf der App:** https://carstenwinter77.github.io/seqora/

Kein Konto, keine Installation. Läuft im Browser (Chrome, Firefox, Safari, Edge), auch am Handy.

> Testversion. Die App liefert einen Vorschlag; die abschließende Bewertung erfolgt durch die Fachperson. Bitte keine Patientendaten eingeben.

---

## Was die App tut

Die App hilft, eine einzelne Sequenzvariante nach den ACMG/AMP-Leitlinien einzustufen:
pathogen, wahrscheinlich pathogen, VUS, wahrscheinlich benigne, benigne.

1. **Variante eingeben** – in gängiger Schreibweise (siehe unten) und auf „Variante auflösen“ drücken (oder Enter). Oben erscheint die bestätigte Identität: Gen, c./p., Transkript mit Version, GRCh38-Position. Darunter Erkrankung, Erbgang und Regelprofil.
2. **Datenabruf**
   - **Ensembl VEP** (GRCh38, MANE-Select-Transkript): Gen, HGVS c./p., Art der Variante, REVEL, SpliceAI, AlphaMissense, ClinVar-Einstufung (nur zur Information).
   - **gnomAD v4** (Exome + Genome zusammen): höchste Gruppenfrequenz (grpmax), Filter-Allelfrequenz **FAF95**, Allelzahlen, Homozygote. Oder: Variante fehlt in gnomAD.
3. **Kriterien prüfen** – im Tab „ACMG-Evidenz“ als kompakte Tabelle nach Bereichen (Population, Vorhersagen, Funktion, bekannte Varianten, Fall/Familie) mit Vorschlag, Kurationsstatus und gewerteter Stärke. Ein Klick auf eine Zeile öffnet Beleg, Vorschlag, Entscheidung und Begründung. Filter: Alle, Zu prüfen, Angerechnet, Konflikte. Was sich nach einer belegten allgemeinen Regel aus den Daten ergibt, ist vorausgewählt („Vorschlag aus den Daten“). Was nur ein Anhaltspunkt ist, steht als „Hinweis (nicht gewertet)“ dabei. Jede Antwort lässt sich ändern.
4. **Ergebnis** – rechts in der Ergebnisleiste, immer sichtbar, mit offenen Prüfpunkten und „Nächsten offenen Punkt öffnen“. Punkte (Tavtigian 2020), Vergleich mit den Kombinationsregeln (Richards 2015) und der Bericht zum Kopieren. Eine Klasse erscheint erst, wenn die Variante über den Datenabruf bestätigt ist, der Erbgang angegeben ist und kein Konflikt offen ist. Sonst steht dort „Ausstehend“ mit den Gründen.

**Ein Fall = eine Variante.** Jede Änderung der Eingabe, „Neue Variante“, Beispiel, Testvariante oder Öffnen aus dem Verlauf beginnt einen neuen Fall. Werte, Antworten und Grenzwerte des alten Falls werden verworfen, laufende Abrufe abgebrochen.

### Was automatisch vorgeschlagen wird

| Kriterium | Regel in der App | Art |
|---|---|---|
| BA1 | FAF95 > 0,05 aus bestätigtem gnomAD-Abruf, Gruppe mit ≥ 2.000 Allelen, Allel nicht auf der BA1-Ausnahmeliste (Ghosh 2018) | Vorschlag |
| BS1 | FAF95 über einem **selbst gesetzten** krankheitsspezifischen Grenzwert, Erkrankung angegeben | Vorschlag |
| PP3 / BP4 | REVEL nach Pejaver 2022: ≥ 0,932 stark, ≥ 0,773 moderat, ≥ 0,644 unterstützend; ≤ 0,290 / 0,183 / 0,016 für BP4 | Vorschlag |
| PP3 / BP4 / BP7 | SpliceAI nach Walker 2023 (nur mit allen vier Δ-Werten): ≥ 0,2 PP3; ≤ 0,1 BP4 bzw. BP7. Widersprechen sich REVEL und SpliceAI, wird nichts vorgeschlagen | Vorschlag |
| PM2 | unter 0,002 % in gnomAD oder fehlt (mit Abdeckungsdaten); entfällt bei zwei benignen Kriterien | Vorschlag (unterstützend) |
| PVS1 | Nullvariante laut VEP – Stärke aus den beantworteten Fragen des PVS1-Entscheidungsbaums | Vorschlag nach Entscheidungsbaum, sonst Hinweis |
| PM4 | In-frame-Indel, Stop-Verlust | nur Hinweis |
| BS2 | Homozygote in gnomAD | nur Hinweis |

„Vorschlag“ ist vorausgewählt und zählt, solange die Fachperson nichts anderes wählt. „Nur Hinweis“ zählt erst nach eigener Auswahl.
Widersprüchliche Kriterien (PP3 + BP4, PVS1 + PM4, PM2 + BA1/BS1, BA1 + pathogene Evidenz) sperren die Einstufung. Abhängige Paare (PVS1 + PP3, PS2 + PM6, PS3 + BS3, PS1 + PM5) brauchen eine Begründung.
Alle übrigen Kriterien beantwortet die Fachperson.

## Bedienung

- **?** an jedem Abschnitt erklärt, wie der Teil funktioniert und woher die Daten kommen.
- **Zahnrad** oben rechts: Darstellung Hell, Dunkel oder wie das System, und Schriftgröße per A− / A+.

## Testanleitung

1. Link oben öffnen.
2. Unter dem Eingabefeld „Testvarianten“ aufklappen und eine Variante auswählen. Die Daten werden automatisch geladen; unter dem Eingabefeld ist protokolliert, welche Werte abgerufen wurden.
3. Die Werte mit gnomAD, Franklin, VarSome oder ClinVar vergleichen (Links im Tab „Übersicht“ unter „Daten und Werte“ und an den Quellenkarten).
4. Im Tab „ACMG-Evidenz“ Kriterien entscheiden und begründen, Ergebnis rechts ansehen, im Tab „Bericht“ den Entwurf kopieren.
5. Anschließend eigene Varianten in den im Alltag üblichen Schreibweisen prüfen.

### Testvarianten (öffentlich bekannt, kein Befund)

| Eingabe | Variante | Worauf achten |
|---|---|---|
| `BRCA1:c.181T>G` | BRCA1 p.Cys61Gly, Missense | REVEL ≈ 0,95 → PP3 stark; sehr selten in gnomAD |
| `NM_000492.4:c.1521_1523del` | CFTR p.Phe508del, In-frame | gnomAD-Treffer trotz anderer Indel-Schreibweise (wird links ausgerichtet); FAF95 ≈ 0,015 → BS1 nur als Hinweis, bis ein CFTR-Grenzwert gesetzt ist; PM4 als Hinweis |
| `6-26092913-G-A` | HFE p.Cys282Tyr | FAF95 ≈ 0,07, steht auf der BA1-Ausnahmeliste → kein BA1, Hinweis erscheint |
| `rs80357906` | BRCA1 p.Gln1756ProfsTer74, Frameshift | Eingabe per rsID; PVS1 als Hinweis |
| `17-43045712-T-C` | BRCA1 p.Tyr1853Cys, Missense | Eingabe per Position |
| `17-43082453-A-G` | BRCA1 p.Ser1436=, synonym | häufig → BA1; BP7 |

### Erlaubte Schreibweisen

- Gen mit c.: `BRCA1:c.181T>G`
- Transkript mit c.: `NM_007294.4:c.181T>G`, `ENST00000357654.9:c.181T>G`
- Position (GRCh38): `17-43106487-A-C`, `chr17:43106487 A>C`
- rsID: `rs80357906` (nur wenn sie ein einziges Allel hat; sonst Position nehmen)

Ein Zusatz wie `p.Cys61Gly` hinter der c.-Angabe ist erlaubt, wird aber nur angezeigt: Die Art der Variante kommt immer aus Ensembl VEP.

### Rückmeldung

**Fachfragen:** Oben rechts unter **„Fragen an die Fachperson“** stehen die fachlichen Entscheidungen, die die App bewusst nicht selbst trifft (Liste in `fragen.js`). Antworten werden wie Vorschläge als öffentliches Issue gespeichert.


Am einfachsten direkt in der App: oben rechts **„Änderung vorschlagen“** drücken, die betroffene Stelle antippen, den Wunsch eintragen und „Absenden“. Jeder Vorschlag wird ein eigenes [Issue](https://github.com/carstenwinter77/seqora/issues) mit der markierten Stelle; nach der Umsetzung wird es mit Verweis auf die Änderung geschlossen. Ohne Relay (siehe `relay/`) öffnet „Absenden“ GitHub mit dem fertigen Text, dort nur noch „Create“ drücken.
Alternativ an Carsten Winter: betroffene Variante, beobachtetes und erwartetes Ergebnis. Ein Screenshot oder der kopierte Bericht erleichtert die Nachverfolgung.
Fragen, die uns besonders interessieren:
- Stimmen die automatisch vorgeschlagenen Kriterien und Stärken?
- Ist FAF95 (grpmax) die richtige Zahl für BA1/BS1, und welche Standardgrenze für BS1 ist sinnvoll?
- Welche Gene bzw. Erkrankungen sind am häufigsten relevant (für genspezifische ClinGen-Regeln)?
- Was fehlt im Bericht?

## Datenschutz

An externe Dienste geht nur die Variante selbst (z. B. `17-43106487-A-C`), nie Patientendaten.
Abgefragt werden `rest.ensembl.org` und `gnomad.broadinstitute.org`. Erkrankung, Notizen und der Verlauf bleiben nur im eigenen Browser (localStorage); auf gemeinsam genutzten Rechnern den Verlauf nach Gebrauch löschen.
„Änderung vorschlagen“ legt ein **öffentlich sichtbares** GitHub-Issue an. Mitgeschickt werden nur der eingegebene Text, die technische Kennung der markierten Stelle und Anzeigeeinstellungen – keine Variante, kein Ergebnis, kein Bericht, keine Notiz. Vor dem Senden zeigt eine Vorschau den vollständigen Text. Das Zugangswort wird nicht gespeichert.

## Bekannte Grenzen

- Nur **GRCh38**. Positionen aus hg19/GRCh37 vorher umrechnen.
- Nur kleine Varianten (SNV, kleine Indels). Keine CNVs, keine Strukturvarianten, keine mitochondrialen Varianten.
- Werte gelten für das **MANE-Select-Transkript**. Wer ein anderes Transkript eingibt, bekommt einen Hinweis.
- PM2-Grenzwert 0,002 % und „PM2 entfällt bei zwei benignen Kriterien“ sind Festlegungen der Fachperson (10.12.2026). Bei „fehlt in gnomAD“ zeigt die App die mittlere Abdeckung an der Position; eine Mindestabdeckung ist noch nicht festgelegt.
- SpliceAI und REVEL stammen aus der Vorberechnung von Ensembl. Bei größeren Indels fehlen sie oft.
- Der PVS1-Entscheidungsbaum (Abou Tayoun 2018) deckt Nonsense, Frameshift, Spleißstellen ±1/2 und Start-Verlust ab, nicht Exon-Deletionen oder -Duplikationen.
- Genspezifische Regeln der ClinGen-Expertengremien (VCEP) werden aus dem CSpec-Register übernommen, soweit sie maschinenlesbar sind: anwendbare Stärken je Kriterium und eindeutig lesbare Grenzwerte für BA1, BS1 und PM2. Alles Weitere (z. B. genspezifische PVS1-Regeln, PM1-Regionen, eigene Vorhersage-Schwellen) zeigt die App nur als Originaltext beim Kriterium. CANVIG-UK-Vorgaben sind noch nicht eingebaut.
- Die App liefert einen Vorschlag und ist nicht klinisch validiert.
- Die öffentlichen Dienste können langsam sein oder kurz ausfallen. Dann zeigt die App einen Fehler, und man kann die Werte von Hand eintragen.
- Franklin und VarSome sind nur als Links eingebunden (ihre Schnittstellen brauchen eine Lizenz).
- Kein Medizinprodukt. Nur zum Testen und zur Unterstützung der Fachperson.

## Offene Punkte

- CANVIG-UK-Vorgaben genspezifisch einbinden (ClinGen-VCEP-Profile sind seit 0.12.0 da).
- Mindestabdeckung für PM2, Widerspruchsregel 2015 und BA1-Kennzahl (Rückfragen an die Fachperson).
- Optional: API-Zugang für Franklin und VarSome; Fragen an die Leitlinien mit Zitat.
- Regelwerk austauschbar halten (ACMG/AMP Version 4 ist angekündigt).

Mehr Hintergrund in [PROJEKTWISSEN.md](PROJEKTWISSEN.md).

## Grundlagen

- Richards et al. 2015, ACMG/AMP-Standards – https://pmc.ncbi.nlm.nih.gov/articles/PMC4544753/
- Tavtigian et al. 2020, Punktesystem – https://pubmed.ncbi.nlm.nih.gov/32720330/
- Pejaver et al. 2022, PP3/BP4-Kalibrierung – https://pmc.ncbi.nlm.nih.gov/articles/PMC9748256/
- Walker et al. 2023, Spleißempfehlungen – https://pmc.ncbi.nlm.nih.gov/articles/PMC10357475/
- Abou Tayoun et al. 2018, PVS1-Entscheidungsbaum
- ClinGen SVI – https://clinicalgenome.org/working-groups/sequence-variant-interpretation/
- ClinGen Criteria Specification Registry (VCEP-Spezifikationen) – https://cspec.clinicalgenome.org/

## Änderungen und Versionen

Was sich geändert hat, steht in [CHANGELOG.md](CHANGELOG.md) und in der App (Versionsnummer unten oder Zahnrad → Änderungsprotokoll). Nach einer Aktualisierung zeigt die App die Neuerungen einmalig oben an.

**Regel für alle Änderungen:** Jede Änderung bekommt einen Eintrag in `CHANGELOG.md` und im Array `CHANGELOG` in `index.html` (neueste zuerst, Versionsnummer erhöhen). Das gilt auch für umgesetzte Vorschläge aus „Änderung vorschlagen“.

## Technik

Maskottchen „Seq“, App-Icons und Farben stammen aus dem Seqora-Web-App-Set (`mascot/`, `icons/`).

- `index.html` – Seite (HTML, CSS, Datenabruf, Fallverwaltung, Verlauf, Hilfe).
- `ui.js` – Oberfläche des Kurationsarbeitsplatzes: Variantenkopf, Quellenkarten, Evidenzmatrix, Ergebnisleiste, Berichtsvorschau. Rechnet nichts Fachliches selbst, sondern zeigt, was `engine.js` liefert.
- `engine.js` – die Fachlogik ohne Oberfläche: Eingabe prüfen, Allel ausrichten, VEP- und gnomAD-Antworten auswerten, Regeln, Konflikte, Punkte, Regeln 2015, Bericht. Jede Ebene ist mit festen Testdaten prüfbar.
- `vcep/` – genspezifische Profile aus dem ClinGen-CSpec-Register (`index.json` plus eine Datei je Spezifikation). Erzeugt von `tools/cspec-import.js`, wöchentlich per GitHub Action `.github/workflows/vcep.yml`.
- `vorschlag.js` – „Änderung vorschlagen“; `relay/` – kleiner Dienst, der daraus GitHub-Issues macht.
- `witze.js` – Sammlung der Laborwitze (Text oder Frage mit Pointe; nichts über Patientinnen, Patienten oder Erkrankungen); `witz.js` – Anzeige „Laborwitz des Tages“ oben rechts, ohne Wiederholung bis alle gezeigt wurden, abschaltbar im Zahnrad-Menü.
- `tests/` – automatische Tests: `node --test tests/*.test.js` (Node 20+; die Browser-Tests brauchen Playwright mit Chromium und simulieren Ensembl und gnomAD, es gehen keine Anfragen nach außen).

Lokal nutzen: ganzes Repository herunterladen (Code → Download ZIP) und `index.html` im Browser öffnen. Veröffentlicht über GitHub Pages.
