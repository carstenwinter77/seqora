# ACMG-Klassifizierung – Projektwissen

Stand: 07.12.2026

## Ziel
Eine Web-App, mit der man genetische Sequenzvarianten nach den ACMG/AMP-Leitlinien klassifiziert, mit dem klassischen Punktesystem. Sie soll so intuitiv wie möglich sein und möglichst einfache Eingaben erlauben.

## Entscheidungen
- Grundlage sind die Leitlinien selbst (frei verfügbare PDFs). Daraus wird einmal ein fester Regelkatalog gebaut. Die PDFs werden nicht bei jeder Bewertung neu ausgelesen.
- Plattformen: gnomAD, Franklin (Genoox) und VarSome. Franklin und VarSome erscheinen nur als Vergleich und Links, nicht als Grundlage der Berechnung, weil ihre APIs einen Lizenzschlüssel brauchen.
- Die App schlägt Kriterien vor. Die endgültige Einstufung trifft die Fachperson.
- Datenschutz: An externe Datenbanken geht nur die Variante, nie Patientendaten.

## Aktueller Stand der App
- Veröffentlicht als Artefakt „ACMG-Variantenklassifizierung“: https://claude.ai/artifact/5NxMCBxLg3JwQFAkBjuMsw (in der Seitenleiste angepinnt). Der Quelltext liegt bei als acmg-klassifizierung.html.
- Seit 0.8.0 Kurationsarbeitsplatz: Variantenkopf (Identität, Erkrankung, Erbgang, Regelprofil), Tabs Übersicht / ACMG-Evidenz / Bericht, Ergebnisleiste rechts.
- Ein Eingabefeld für alle gängigen Schreibweisen: HGVS (c./p.), chr:pos ref>alt, 17-43094464-C-T. Gen und Art der Variante werden erkannt (Missense, Stop, Frameshift, Spleißstelle, synonym, intronisch).
- Erbgang und Art der Variante wählt man über Schaltflächen. Sichtbar sind nur drei Zahlen: gnomAD-Häufigkeit, REVEL und SpliceAI. Dazu gibt es die Schaltfläche „fehlt in gnomAD“.
- Die Kriterien stehen als Evidenzmatrix nach Bereichen; je Kriterium Beleg, Vorschlag, Entscheidung (Erfüllt mit Stärke / Nicht erfüllt / Nicht anwendbar / Offen) und Begründung.
- Das Ergebnis aktualisiert sich live. Bei schmalem Fenster steht es als kompakter Status oben.
- Der Bericht lässt sich kopieren. Ein Verlauf wird nur im Browser gespeichert (localStorage).
- Auf veröffentlichten Seiten ist der Abruf externer Daten gesperrt. Lokal geöffnet fragt die HTML-Datei Ensembl VEP (Gen, Konsequenz, REVEL, SpliceAI, AlphaMissense, ClinVar) und die gnomAD-GraphQL-API (v4) ab. Das ist noch nicht getestet.

## Regelwerk in der App
- Punkte (Tavtigian 2020): sehr stark 8, stark 4, moderat 2, unterstützend 1. Benigne Kriterien zählen negativ.
- Klassen: pathogen ≥ 10, wahrscheinlich pathogen 6–9, VUS 0–5, wahrscheinlich benigne −1 bis −6, benigne ≤ −7. BA1 entscheidet allein (benigne).
- Zum Vergleich: Kombinationsregeln Richards 2015 (Tabelle 5). Bei widersprüchlicher Evidenz ergibt sich VUS.
- Häufigkeit: BA1 > 0,05 (einstellbar). BS1 nur ab einem selbst gesetzten krankheitsspezifischen Grenzwert (seit 0.6.0 kein allgemeiner Standard mehr). PM2 nur unterstützend (ClinGen), wenn die Variante in gnomAD fehlt. Bei rezessivem Erbgang zusätzlich ab einer Häufigkeit ≤ 0,0001.
- BS2-Hinweis bei Homozygoten in gnomAD und dominantem Erbgang.
- PVS1 wird bei Nullvarianten vorgeschlagen, mit dem Hinweis auf den PVS1-Entscheidungsbaum (Abou Tayoun 2018).
- PM4 wird bei In-frame-Varianten und Stop-Verlust vorgeschlagen.
- PP3/BP4 mit REVEL (Pejaver 2022): ≥ 0,932 stark, ≥ 0,773 moderat, ≥ 0,644 unterstützend. ≤ 0,290 BP4 unterstützend, ≤ 0,183 moderat, ≤ 0,016 stark. Dazwischen gibt es kein Kriterium.
- SpliceAI (Walker 2023): ≥ 0,2 ergibt PP3. ≤ 0,1 ergibt BP7 bei synonymen oder intronischen Varianten, sonst BP4.
- Ausschlüsse: PP3 und PM1 zusammen höchstens 4 Punkte. PVS1 nicht zusammen mit PP3 oder PM4. PS2 nicht zusammen mit PM6. PP5 und BP6 sind abgeschafft und nicht in der App.

## Quellen
- Richards et al. 2015, ACMG/AMP-Standards: https://pmc.ncbi.nlm.nih.gov/articles/PMC4544753/
- Tavtigian et al. 2020, Punktesystem: https://pubmed.ncbi.nlm.nih.gov/32720330/
- Pejaver et al. 2022, PP3/BP4-Kalibrierung: https://pmc.ncbi.nlm.nih.gov/articles/PMC9748256/
- Walker et al. 2023, Spleißempfehlungen: https://pmc.ncbi.nlm.nih.gov/articles/PMC10357475/
- Abou Tayoun et al. 2018, PVS1-Entscheidungsbaum
- ClinGen SVI: https://clinicalgenome.org/working-groups/sequence-variant-interpretation/
- ACMG/AMP Version 4 (punktebasiert) war im Dezember 2026 noch angekündigt. Das Regelwerk soll austauschbar bleiben.

## Offene Punkte / nächste Schritte
- Die lokale Datenabfrage (VEP, gnomAD) am Mac testen.
- Das Linkformat für Franklin prüfen (aktuell …/clinical-db/variant/snp/chr17-…-hg38).
- Genspezifische Regeln von ClinGen (VCEP) und CANVIG-UK für alle Gene einbinden, wo vorhanden (Wunsch der Fachperson, 10.12.2026).
- Optional: API-Zugang für Franklin und VarSome, Fragen an die Leitlinien mit Zitat.
