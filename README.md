# SAM Musikkapelle

Angepasste Frontend- und Server-Builds von [SAM](https://github.com/fhm84/sam) für genau fünf auswählbare Schwierigkeitsstufen. Quellstand und Änderungen sind durch `UPSTREAM_COMMIT` und `patches/five-levels.patch` festgelegt. Das Repository speichert den Anpassungs-Patch und den festgelegten Originalstand, keine vollständige Kopie von SAM. Der Originalstand wird automatisch nachgeführt, sobald die Prüfungen erfolgreich sind.

| Auswahl | Bisherige Bezeichnung | API-Wert beim Speichern |
|---|---|---|
| A | Sehr leicht / Leicht | 2 |
| B | Mittel | 3 |
| C | Fortgeschritten | 4 |
| D | Schwierig | 5 |
| E | Sehr schwierig | 6 |

Bestehende Stufe 1 wird als A angezeigt und erst beim nächsten manuellen Speichern des Notenformulars auf 2 vereinheitlicht. Keine Datenbankmigration. Deutsch und Englisch zeigen die gleichen Buchstaben; die API behält die bisherigen Zahlenwerte. Ohne Einstufung bleibt weiterhin möglich. Dies ist eine lokale Zuordnung, keine offizielle Verbandsklassifizierung.

In der Tabellenansicht der Notenübersicht stehen Arrangeur und Schwierigkeitsgrad als eigene Spalten neben dem Komponisten. Der Schwierigkeitsgrad verwendet A–E; fehlende Angaben erscheinen als „—“.

Die Stückliste innerhalb einer Sammlung zeigt dieselben Notenangaben: Titel, Komponist, Arrangeur, Schwierigkeitsgrad A–E, Genre, Stil, Jahr und Anzahl der Anhänge. Nummerierung, Typ und Sammlungsaktionen bleiben erhalten; bestehende Spalten werden nicht doppelt angezeigt. Die Angaben stammen direkt vom verknüpften Notenblatt und müssen nur dort gepflegt werden. Textblöcke bleiben verfügbar. Auf schmalen Bildschirmen lässt sich die Tabelle seitlich verschieben. Für die zusätzlichen Daten müssen UI und Server aus demselben neuen Build aktualisiert werden; eine Datenbankmigration ist nicht nötig.

Formulare geben den Speichern-Knopf nach einer fehlgeschlagenen Anfrage wieder frei, auch in der OnPush-Mitgliederansicht. Ein Fehler lässt das Formular mit seinen Eingaben offen; erst ein erfolgreicher Speichervorgang schließt es. Das separat gespeicherte Verknüpfen oder Trennen eines Benutzerkontos aktualisiert das Symbol in der Mitgliederliste sofort, ohne andere ungespeicherte Formularwerte zurückzusetzen. Ein Browser-Test prüft Verknüpfen, fehlgeschlagenes Speichern, Wiederholen mit erfolgreichem Abschluss und Trennen auf Desktop und Mobilgerät.

## Noten hinzufügen für alle angemeldeten Mitglieder

Frontend **und** Backend gehören zusammen. Beide Images einsetzen:

```yaml
  sam-ui:
    image: ghcr.io/mschabhuettl/sam-musikkapelle-ui:latest
    pull_policy: always
  sam-server:
    image: ghcr.io/mschabhuettl/sam-musikkapelle-server:latest
    pull_policy: always
```

Alle übrigen Einstellungen des vorhandenen Stacks behalten. Keine zusätzlichen Keycloak-Rollen und keine neue Datenbankmigration nötig. Für reproduzierbare Deployments die `sha-<vollständiger Commit>`-Tags beider Images aus demselben erfolgreichen Actions-Lauf verwenden.

Alle angemeldeten Nutzer können unter **Noten → Notenblatt hinzufügen** neue Einträge anlegen und bis zu 20 PDFs gleich im Formular auswählen. Komponist/Arrangeur können ausgewählt oder als neuer Name eingegeben werden. Vorhandene Noten, spätere Uploads und Zuordnungen zu Konzertlisten bleiben Notenwarten/Admins vorbehalten. Die PDFs werden zunächst ohne Stimmentyp am neuen Noteneintrag abgelegt; die Stimmenzuordnung übernimmt der Notenwart.

Das Backend prüft diese Grenzen selbst. PDF-Upload und Anlage des Noteneintrags werden gemeinsam gespeichert oder bei Fehler zurückgerollt. Die Berechtigung gilt für jeden gültig angemeldeten SAM-Nutzer; eine zusätzliche Ensemble-Zuordnung ist nicht erforderlich.

CI führt Backend-Tests auf PostgreSQL, die Frontend-Tests sowie Chromium-Prüfungen des echten Notenformulars mit simuliertem Mitglied und API auf Desktop/Mobil aus. Der Browser-Test ersetzt keinen Test der produktiven Keycloak-Anmeldung. Java-Quellen werden beim Backend-Build mit dem Upstream-Formatter formatiert; der zugehörige Quellcode wird auch im Server-Image mitgeliefert.

## Automatische Builds

GitHub Actions prüft bei Push auf `main` und bei manueller Ausführung Backend, Frontend und Browser-Verhalten. Anschließend werden beide Images für `linux/amd64` und `linux/arm64` veröffentlicht. Der UI-Build wartet auf erfolgreiche Server- und Browser-Prüfungen. Erst nach vollständig erfolgreichem Workflow beide Images gemeinsam aktualisieren.

Die Build-Jobs veröffentlichen zunächst nur `sha-<vollständiger Commit>`. Erst wenn Server, Oberfläche und alle Tests erfolgreich sind, setzt ein abschließender Job die beiden `latest`-Tags. Registry-Tags können nicht atomar gemeinsam geändert werden: Für reproduzierbare Deployments beide Images auf denselben geprüften SHA-Tag festlegen. Ein Fehler beim zweiten Tag kann durch erneutes Ausführen des abschließenden Jobs behoben werden.

GitHub kann neue Container-Pakete zunächst privat anlegen: Unter dem Paket → Package settings → Change visibility auf Public setzen, damit Docker ohne Registry-Anmeldung laden kann. Ein öffentliches Repository allein garantiert kein öffentliches Paket.

Das bisherige Image `ghcr.io/mschabhuettl/sam-ui-abcde:latest` enthält nur die A–E-Anpassung und wird durch dieses Projekt nicht mehr aktualisiert.

## Lokal bauen

```sh
docker build -t sam-musikkapelle-ui:test .
sh scripts/smoke-test.sh sam-musikkapelle-ui:test
```

Der Build bezieht den festgelegten öffentlichen SAM-Commit, prüft und wendet den Patch an und baut Angular. Es werden keine Zugangsdaten, Domains oder Host-Konfigurationen benötigt. Der Smoke-Test prüft die ausgelieferten Dateien und Übersetzungen; er ersetzt keinen interaktiven Test von Login und Notenbearbeitung mit einem SAM-Server.

## Automatische Original-Updates

Der Workflow [Follow published upstream Docker images](https://github.com/mschabhuettl/sam-musikkapelle/actions/workflows/upstream.yml) läuft täglich um **04:23 UTC** und kann unter Actions auch manuell gestartet werden. GitHub kann geplante Ausführungen verzögern.

Er liest die Quellstand-Labels der veröffentlichten Original-Images `ghcr.io/fhm84/sam:latest` und `ghcr.io/fhm84/sam-ui:latest`. Server und UI müssen für Linux amd64 und arm64 denselben vollständigen Commit aus dem Original-Repository nennen. Werden die Images gerade nacheinander veröffentlicht, wartet die Automatik bis zum nächsten Lauf.

Bei einem neuen Stand aktualisiert sie `UPSTREAM_COMMIT` und überträgt unseren Patch. Wenn direktes Anwenden nicht möglich ist, versucht Git einen Drei-Wege-Merge mit den ursprünglichen Dateien. Echte Konflikte werden nicht automatisch geraten oder verworfen.

Der Kandidat landet auf `automation/upstream`. Dort laufen sämtliche Backend-, Frontend-, Browser- und Container-Prüfungen. Erst nach erfolgreichem Build beider Images wird der Kandidat nach `main` übernommen und werden die `latest`-Tags freigegeben. Hat sich `main` zwischenzeitlich geändert, bricht die Übernahme ab; der nächste Tageslauf beginnt vom neuen Stand. Ein Kandidat darf nur Quellstand und Patch ändern.

Bei Konflikten oder fehlgeschlagenen Tests bleiben `main` und die bisher freigegebenen Images unverändert. Der Fehler steht im jeweiligen Actions-Lauf; E-Mail-Benachrichtigungen hängen von den persönlichen GitHub-Notification-Einstellungen ab. Fehler werden am nächsten Tag erneut geprüft, benötigen bei einer inkompatiblen Originaländerung aber eine Anpassung des Patches.

In ruhigen Phasen schreibt die Automatik nach 30 Tagen einen Prüfvermerk nach `.github/upstream-status.json`. Dadurch bleibt Repository-Aktivität bestehen, damit GitHub den Zeitplan nicht wegen 60 Tagen Inaktivität deaktiviert. Es werden keine persönlichen Zugangsschlüssel benötigt; die Workflows verwenden das kurzlebige `GITHUB_TOKEN`. Branch-Regeln, die direkte Bot-Pushes auf `main` sperren, würden die automatische Übernahme blockieren.

Die Automatik aktualisiert ausschließlich dieses Repository und dessen Docker-Images. Ein laufender Docker-/Portainer-Stack mit festem SHA-Tag wird dadurch **nicht** verändert.

## Rückweg

Für einen Rückweg beide Images aus demselben früheren erfolgreichen Build einsetzen. Bei Original-Updates können Datenbankmigrationen auftreten; ein älteres Image allein ist deshalb kein garantierter Datenbank-Rollback. Das zuletzt ausgegebene Stack-YAML bleibt auf seinem festen Stand.

## Quellcode und Lizenz

SAM stammt von den Mitwirkenden des [Upstream-Projekts](https://github.com/fhm84/sam) und steht unter EUPL-1.2; siehe [LICENSE](LICENSE). Diese Anpassung wird ebenfalls unter EUPL-1.2 bereitgestellt. Sie verändert die Schwierigkeitenauswahl und ermöglicht authentifizierten Mitgliedern neue Noteneinträge mit initialen PDFs.

Der vollständige zugehörige SAM-Quellcode einschließlich Patch liegt in jedem Image unter `/usr/share/sam/source.tar.gz`, die Lizenz unter `/usr/share/sam/LICENSE`. Zum Extrahieren:

```sh
container=$(docker create ghcr.io/mschabhuettl/sam-musikkapelle-ui:latest)
docker cp "$container:/usr/share/sam/source.tar.gz" ./sam-source.tar.gz
docker rm "$container"
```

Alternativ rekonstruiert `sh scripts/prepare-source.sh` den gepatchten Quellcode im Verzeichnis `upstream`. Das Skript überschreibt kein vorhandenes Verzeichnis.
