<img src="mascot/seq-begruesst.png" alt="Seq, das Maskottchen von Seqora" width="120" align="right">

# Seqora – ACMG-Klassifizierung genetischer Varianten

**Aufruf der App:** https://carstenwinter77.github.io/seqora/

Kein Konto, keine Installation. Läuft im Browser (Chrome, Firefox, Safari, Edge), auch am Handy.

> Testversion. Die App liefert einen Vorschlag; die abschließende Bewertung erfolgt durch die Fachperson. Bitte keine Patientendaten eingeben.

---

## Was die App tut

Die App hilft, eine einzelne Sequenzvariante nach den ACMG/AMP-Leitlinien einzustufen:
pathogen, wahrscheinlich pathogen, VUS, wahrscheinlich benigne, benigne.

1. **Variante eingeben** – in gängiger Schreibweise (siehe unten) und auf „Daten automatisch laden“ drücken.
2. **Datenabruf**
   - **Ensembl VEP** (GRCh38, MANE-Select-Transkript): Gen, HGVS c./p., Art der Variante, REVEL, SpliceAI, AlphaMissense, ClinVar-Einstufung (nur zur Information).
   - **gnomAD v4** (Exome + Genome zusammen): höchste Gruppenfrequenz (grpmax), Filter-Allelfrequenz **FAF95**, Allelzahlen, Homozygote. Oder: Variante fehlt in gnomAD.
3. **Kriterien prüfen** – die Kriterien sind als verständliche Fragen formuliert. Was sich aus den Daten ergibt, ist vorausgewählt und gekennzeichnet („Aus den Daten“). Jede Antwort lässt sich ändern.
4. **Ergebnis** – in der rechten Spalte stehen jederzeit Punkte (Tavtigian 2020), der Vergleich mit den Kombinationsregeln (Richards 2015) und darunter der Bericht zum Kopieren.

### Was automatisch vorgeschlagen wird

| Kriterium | Regel in der App |
|---|---|
| BA1 | FAF95 > 0,05 (einstellbar) – entscheidet allein |
| BS1 | FAF95 > 0,001 (Standard, krankheitsspezifisch anpassen!) |
| PM2 (unterstützend) | fehlt in gnomAD; bei rezessiv auch bei Frequenz ≤ 0,0001 |
| BS2 (Hinweis) | Homozygote in gnomAD bei dominantem Erbgang |
| PVS1 | bei Nullvarianten (Stop, Frameshift, ±1/2-Spleißstelle, Start-Verlust) – Stärke nach PVS1-Entscheidungsbaum selbst prüfen |
| PM4 | In-frame-Indel, Stop-Verlust |
| PP3 / BP4 | REVEL nach Pejaver 2022: ≥ 0,932 stark, ≥ 0,773 moderat, ≥ 0,644 unterstützend; ≤ 0,290 / 0,183 / 0,016 für BP4 |
| PP3 / BP4 / BP7 | SpliceAI nach Walker 2023: ≥ 0,2 PP3; ≤ 0,1 BP4 bzw. BP7 (synonym/intronisch) |

Gibt es keine FAF95 (z. B. bei manueller Eingabe), nimmt die App die höchste Gruppenfrequenz.
Alle übrigen Kriterien (PS1–PS4, PM1, PM3, PM5, PM6, PP1, PP2, PP4, BS3, BS4, BP1–BP3, BP5) beantwortet die Fachperson.

## Bedienung

- **?** an jedem Abschnitt erklärt, wie der Teil funktioniert und woher die Daten kommen.
- **Zahnrad** oben rechts: Darstellung Hell, Dunkel oder wie das System, und Schriftgröße per A− / A+.

## Testanleitung

1. Link oben öffnen.
2. Unter Schritt 1 „Testvarianten zum Ausprobieren“ aufklappen und eine Variante auswählen. Die Daten werden automatisch geladen; unter dem Eingabefeld ist protokolliert, welche Werte abgerufen wurden.
3. Die Werte mit gnomAD, Franklin, VarSome oder ClinVar vergleichen (Links unter Schritt 2).
4. Fragen anpassen, Ergebnis ansehen, Bericht kopieren.
5. Anschließend eigene Varianten in den im Alltag üblichen Schreibweisen prüfen.

### Testvarianten (öffentlich bekannt, kein Befund)

| Eingabe | Variante | Worauf achten |
|---|---|---|
| `BRCA1:c.181T>G` | BRCA1 p.Cys61Gly, Missense | REVEL ≈ 0,95 → PP3 stark; sehr selten in gnomAD |
| `NM_000492.4:c.1521_1523del` | CFTR p.Phe508del, In-frame | gnomAD-Treffer trotz anderer Indel-Schreibweise (wird links ausgerichtet); FAF95 ≈ 0,015 → BS1 bei Standardgrenze, für CFTR anpassen; PM4 |
| `6-26092913-G-A` | HFE p.Cys282Tyr | FAF95 ≈ 0,07 → BA1 (bekannte Ausnahme auf der ClinGen-Liste – gutes Beispiel, dass man prüfen muss) |
| `rs80357906` | BRCA1 p.Gln1756ProfsTer74, Frameshift | Eingabe per rsID; PVS1 |
| `17-43045712-T-C` | BRCA1 p.Tyr1853Cys, Missense | Eingabe per Position |
| `17-43082453-A-G` | BRCA1 p.Ser1436=, synonym | häufig → BA1; BP7 |

### Erlaubte Schreibweisen

- Gen mit c.: `BRCA1:c.181T>G`
- Transkript mit c.: `NM_007294.4:c.181T>G`, `ENST00000357654.9:c.181T>G`
- Position (GRCh38): `17-43106487-A-C`, `chr17:43106487 A>C`
- rsID: `rs80357906` (nur wenn sie ein einziges Allel hat; sonst Position nehmen)

### Rückmeldung

Am einfachsten direkt in der App: oben rechts **„Änderung vorschlagen“** drücken, die betroffene Stelle antippen, den Wunsch eintragen und „Absenden“. Jeder Vorschlag wird ein eigenes [Issue](https://github.com/carstenwinter77/seqora/issues) mit der markierten Stelle; nach der Umsetzung wird es mit Verweis auf die Änderung geschlossen. Ohne Relay (siehe `relay/`) öffnet „Absenden“ GitHub mit dem fertigen Text, dort nur noch „Create“ drücken.
Alternativ an Carsten Winter: betroffene Variante, beobachtetes und erwartetes Ergebnis. Ein Screenshot oder der kopierte Bericht erleichtert die Nachverfolgung.
Fragen, die uns besonders interessieren:
- Stimmen die automatisch vorgeschlagenen Kriterien und Stärken?
- Ist FAF95 (grpmax) die richtige Zahl für BA1/BS1, und welche Standardgrenze für BS1 ist sinnvoll?
- Welche Gene bzw. Erkrankungen sind am häufigsten relevant (für genspezifische ClinGen-Regeln)?
- Was fehlt im Bericht?

## Datenschutz

An externe Dienste geht nur die Variante selbst (z. B. `17-43106487-A-C`), nie Patientendaten.
Abgefragt werden `rest.ensembl.org` und `gnomad.broadinstitute.org`. Notizen und der Verlauf bleiben nur im eigenen Browser (localStorage).

## Bekannte Grenzen

- Nur **GRCh38**. Positionen aus hg19/GRCh37 vorher umrechnen.
- Nur kleine Varianten (SNV, kleine Indels). Keine CNVs, keine Strukturvarianten, keine mitochondrialen Varianten.
- Werte gelten für das **MANE-Select-Transkript**. Wer ein anderes Transkript eingibt, bekommt einen Hinweis.
- „Fehlt in gnomAD“ prüft nicht, ob die Region in gnomAD gut abgedeckt ist. Bitte im gnomAD-Browser nachsehen.
- SpliceAI und REVEL stammen aus der Vorberechnung von Ensembl. Bei größeren Indels fehlen sie oft.
- PVS1 wird nur vorgeschlagen; die Abstufung nach dem Entscheidungsbaum (Abou Tayoun 2018) erfolgt noch manuell.
- Keine genspezifischen Regeln der ClinGen-Expertengremien (VCEP). Grenzwerte wie BS1 sind allgemein und müssen pro Krankheit angepasst werden.
- Die BA1-Ausnahmeliste von ClinGen ist nicht eingebaut (die App weist nur darauf hin).
- Die öffentlichen Dienste können langsam sein oder kurz ausfallen. Dann zeigt die App einen Fehler, und man kann die Werte von Hand eintragen.
- Franklin und VarSome sind nur als Links eingebunden (ihre Schnittstellen brauchen eine Lizenz).
- Kein Medizinprodukt. Nur zum Testen und zur Unterstützung der Fachperson.

## Offene Punkte

- PVS1-Entscheidungsbaum als geführte Fragen.
- Genspezifische ClinGen-Regeln (VCEP) einbinden, inkl. BA1-Ausnahmeliste.
- gnomAD-Abdeckung bei „fehlt in gnomAD“ prüfen.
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

## Änderungen und Versionen

Was sich geändert hat, steht in [CHANGELOG.md](CHANGELOG.md) und in der App (Versionsnummer unten oder Zahnrad → Änderungsprotokoll). Nach einer Aktualisierung zeigt die App die Neuerungen einmalig oben an.

**Regel für alle Änderungen:** Jede Änderung bekommt einen Eintrag in `CHANGELOG.md` und im Array `CHANGELOG` in `index.html` (neueste zuerst, Versionsnummer erhöhen). Das gilt auch für umgesetzte Vorschläge aus „Änderung vorschlagen“.

## Technik

Maskottchen „Seq“, App-Icons und Farben stammen aus dem Seqora-Web-App-Set (`mascot/`, `icons/`).

Eine einzige Datei: `index.html` (HTML, CSS, JavaScript, keine Abhängigkeiten außer einer Webschrift).
Lokal nutzen: Datei herunterladen und im Browser öffnen. Veröffentlicht über GitHub Pages.
