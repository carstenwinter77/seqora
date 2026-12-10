# Änderungsprotokoll – Seqora

Neueste Version zuerst. **Regel:** Jede Änderung an der App wird hier und im Array `CHANGELOG` in `index.html` eingetragen (gleicher Wortlaut, Versionsnummer erhöhen). Das gilt auch für umgesetzte Vorschläge aus „Änderung vorschlagen“. Die App zeigt die neuesten Einträge nach einer Aktualisierung einmalig als Hinweis an.

Versionsnummern: kleine Korrekturen erhöhen die letzte Stelle (0.5.0 → 0.5.1), neue Funktionen die mittlere (0.5.1 → 0.6.0).

## 0.13.0 · 10.12.2026
- Laborwitz des Tages oben rechts: jeden Tag ein anderer kurzer Witz rund um Variantenkuration, ACMG-Kriterien, Sequenzierung und Laboralltag. Die Sammlung umfasst über 570 eigene Witze, die sich erst wiederholen, wenn alle einmal gezeigt wurden. Bei Fragewitzen erscheint die Pointe auf „Auflösung“.
- „Noch einer“ zeigt sofort einen weiteren Witz, × blendet ihn für heute aus. Im Zahnrad-Menü lässt sich der Laborwitz dauerhaft abschalten. Gespeichert wird nur in diesem Browser.

## 0.12.0 · 10.12.2026
- Genspezifische Regeln der ClinGen-Expertengremien (VCEP): Gibt es für das Gen eine Spezifikation im ClinGen-Register (CSpec), lädt die App sie nach dem Auflösen automatisch. Der Variantenkopf nennt das Profil mit Version und Link.
- Mit Profil gelten die vom VCEP vorgesehenen Stärken: Vorschläge werden darauf begrenzt, nicht anwendbare Kriterien werden nicht vorgeschlagen. Eine Wertung außerhalb des Profils braucht eine Begründung. Die Grenzwerte für BA1, BS1 und PM2 übernimmt die App, wenn sie im VCEP-Text eindeutig stehen. Manuell gesetzte Grenzwerte gehen weiter vor.
- Bei jedem Kriterium steht der Originaltext des VCEP (englisch). Unter „Profil anzeigen“ lässt sich das Profil für einen Fall abschalten oder eine andere Spezifikation desselben Gens wählen. Der Bericht nennt Profil, Version und Link.
- Die Profile werden wöchentlich aus dem CSpec-Register geholt (GitHub Action „VCEP-Profile aktualisieren“) und kommen als Pull Request zur Prüfung. CANVIG-UK folgt in einem nächsten Schritt.

## 0.11.0 · 10.12.2026
- Antworten der Fachperson umgesetzt: PM2 (unterstützend) wird jetzt vorgeschlagen, wenn die Variante in gnomAD unter 0,002 % liegt oder fehlt (bei fehlender Variante nur mit Abdeckungsdaten). Die Abdeckung wird angezeigt; eine Mindestabdeckung ist noch nicht festgelegt.
- Treffen zwei oder mehr benigne Kriterien zu, wird PM2 nicht gewertet. Das steht als Vermerk in der Ergebnisleiste und im Bericht.
- PVS1-Entscheidungsbaum (Abou Tayoun 2018) als geführte Fragen in der Zeile PVS1: Krankheitsmechanismus, NMD, relevantes Transkript, entscheidende Region, Anteil des Proteins, bei Spleißvarianten die Folge für den Leserahmen, bei Start-Verlust alternative Startcodons. Das Ergebnis wird als Vorschlag mit Begründung übernommen, die Antworten stehen im Bericht.
- „Fragen an die Fachperson“ enthält drei Rückfragen zu dem, was noch offen ist (Mindestabdeckung für PM2, Widerspruchsregel 2015, Kennzahl für BA1).

## 0.10.0 · 10.12.2026
- Fehlende ClinVar-Treffer: Findet Ensembl keinen ClinVar-Eintrag, sucht die App jetzt direkt bei ClinVar (NCBI) – mit der eingegebenen Bezeichnung (Gen oder NM-Nummer mit c.-Angabe, auch ohne Transkriptversion), der Bezeichnung laut Ensembl und der GRCh38-Position. Übernommen wird nur ein Eintrag für genau dasselbe Allel (Abgleich über die SPDI von ClinVar); mehrere Einträge werden alle angezeigt, keiner wird ausgewählt.
- Die ClinVar-Karte zeigt Einstufung, VCV-Nummer, Reviewstatus, Datum und Erkrankung mit Link. Lässt sich die Variante nicht bestätigen, werden ClinVar-Einträge mit genau der eingegebenen Bezeichnung nur als Hinweis gelistet. Gesendet wird nur die Variante.

## 0.9.0 · 08.12.2026
- „Fragen an die Fachperson“ oben rechts: offene fachliche Entscheidungen (PM2-Abdeckung, Widerspruch nach Tabelle 5, BA1-Kennzahl, Krankheitsprofile, PVS1) direkt in der App beantworten. Die Antworten werden öffentlich als GitHub-Issue gespeichert, Entwürfe bleiben bis zum Absenden im Browser.

## 0.8.0 · 08.12.2026
- Neue Oberfläche als Kurationsarbeitsplatz: oben die Variante mit bestätigter Identität (Gen, c./p., Transkript, GRCh38-Position) sowie Erkrankung, Erbgang und Regelprofil („Profil anzeigen“).
- Drei Ansichten: Übersicht (Quellenkarten für Ensembl VEP, gnomAD und ClinVar mit Status, Release, Abrufzeit und „Erneut abrufen“), ACMG-Evidenz (Tabelle statt Fragenliste) und Bericht (Vorschau des Kurationsentwurfs mit Notiz und Verlauf).
- Evidenztabelle nach Bereichen mit Filter Alle / Zu prüfen / Angerechnet / Konflikte. Eine Zeile öffnet Beleg, Vorschlag, Entscheidung (Erfüllt mit Stärke, Nicht erfüllt, Nicht anwendbar, Offen) und Begründung. Abweichung vom Vorschlag braucht eine Begründung.
- Ergebnisleiste rechts immer sichtbar: rechnerischer Vorschlag oder „Bewertung ausstehend“ mit Gründen, Kurationsstatus „Entwurf“, offene Prüfpunkte mit „Nächsten offenen Punkt öffnen“ und die tatsächlich gewerteten Kriterien.
- Fällt eine Quelle aus, steht bei den betroffenen Kriterien „Offen, Daten fehlen“ statt einer negativen Aussage. Ändert sich Erkrankung oder Erbgang, werden bisherige Entscheidungen zum erneuten Prüfen markiert.
- Schmales Fenster und Handy: kompakter Status oben, Evidenzzeilen als Karten. Tastatur: Tabs mit Pfeiltasten, Fokus bleibt nach jeder Entscheidung.

## 0.7.1 · 08.12.2026
- Bericht nennt auch bewusst nicht gewertete Kriterien (nicht erfüllt, nicht anwendbar) mit Begründung. Sperrhinweis nennt „Variante auflösen“.

## 0.7.0 · 08.12.2026
- Prüfbericht, Teil 2: gnomAD-Qualitätsfilter (z. B. AS_VQSR, LCR) werden angezeigt und verhindern einen automatischen BA1-Vorschlag; widersprüchliche FAF95/Gruppenfrequenz wird gemeldet.
- Wer ein Kriterium stärker als den Standard wählt, muss eine Begründung angeben; sonst bleibt die Einstufung ausstehend. Zu jeder manuellen Antwort gibt es ein Feld für Begründung/Quelle.
- Tastatur: Der Fokus bleibt nach einer Antwort auf der gewählten Schaltfläche. Der Verlauf aktualisiert sich, wenn in einem anderen Tab gespeichert wird.
- Hinweis unter dem Eingabefeld, welche Daten beim Laden übertragen und was gespeichert wird.

## 0.6.0 · 08.12.2026
- Sicherere Bewertung (Prüfbericht, Teil 1): Ohne über den Datenabruf bestätigte Variante, ohne Erbgang oder bei offenem Konflikt zeigt die App keine Klasse, sondern „Ausstehend“ mit Gründen.
- Jede Änderung der Eingabe, „Neue Variante“, Beispiel, Testvariante und Öffnen aus dem Verlauf beginnen einen neuen Fall. Alte Werte, Antworten und Grenzwerte werden verworfen, laufende Abrufe abgebrochen.
- Daten aus gnomAD, VEP und ClinVar werden nur für genau dieses Allel übernommen. Abruffehler oder unvollständige Daten gelten nie als „fehlt in gnomAD“. Bei fehlender Variante wird die gnomAD-Abdeckung angezeigt.
- PVS1, PM2, PM4 und BS2 werden nicht mehr automatisch gewertet, sondern als Hinweis gezeigt. Eine p.-Angabe in der Eingabe bestimmt nie die Art der Variante.
- BA1-Ausnahmeliste (Ghosh 2018, z. B. HFE p.Cys282Tyr) eingebaut; BA1 erst ab 2.000 Allelen in der Gruppe. BS1 nur mit eigenem, krankheitsspezifischem Grenzwert.
- Widersprüchliche Kriterien (z. B. PP3 + BP4) sperren die Einstufung; abhängige (z. B. PVS1 + PP3) brauchen eine Begründung. „Regeln 2015“ meldet widersprüchliche Evidenz als VUS.
- Bericht mit Allel, Transkript, Datenstand, Versionen, Herkunft jedes Werts und Korrekturen; Entwurf und Beispiel deutlich gekennzeichnet. Neues Feld „Erkrankung“.
- „Änderung vorschlagen“ schickt keine Variante und keine Falldaten mehr mit, zeigt vorher eine Vorschau und speichert das Zugangswort nicht.

## 0.5.0 · 07.12.2026
- Hinweis „Was ist neu“ nach jeder Aktualisierung und vollständiges Änderungsprotokoll (Zahnrad oder Versionsnummer unten).

## 0.4.0 · 07.12.2026
- „Änderung vorschlagen“: Stelle auf der Seite markieren und einen Änderungswunsch absenden.
- Ausführlichere Hilfe zu „Daten automatisch laden“ und „Beispiel ansehen“.
- Schließen-Schaltfläche in Hilfe und Einstellungen oben rechts.
- VarSome-Link auf das dokumentierte Format umgestellt; Franklin-Link für GRCh38 geprüft.
- Maskottchen in der Ergebnisansicht entfernt.

## 0.3.0 · 07.12.2026
- Bericht dauerhaft in der rechten Spalte unter dem Ergebnis.
- Fragezeichen-Hilfe an jedem Abschnitt mit Datenquellen und Grenzwerten.
- Einstellungen: Darstellung Hell/Dunkel/System und Schriftgröße.
- Layout für großen Monitor (drei Spalten), Tablet und Smartphone.
- Aufgelockerte Gestaltung und sachlich formulierte Texte.

## 0.2.0 · 07.12.2026
- Name Seqora, Veröffentlichung über GitHub Pages, Favicon und App-Icon.
- Datenabruf aus Ensembl VEP und gnomAD v4 getestet und abgesichert: Links-Ausrichtung von Indels, rsID-Gegenprobe, FAF95 für BA1/BS1.
- Eingabe per rsID und Testvarianten zum Ausprobieren.

## 0.1.0 · 07.12.2026
- Erste Version: Variante eingeben, Kriterien als Fragen, Punktesystem nach Tavtigian 2020, Vergleich mit den Regeln von 2015, Bericht und Verlauf.
