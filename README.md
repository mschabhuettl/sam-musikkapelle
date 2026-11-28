# SAM Musikkapelle

Angepasste Frontend- und Server-Builds von [SAM](https://github.com/fhm84/sam) für genau fünf auswählbare Schwierigkeitsstufen. Quellstand und Änderungen sind durch `UPSTREAM_COMMIT` und `patches/five-levels.patch` festgelegt. Ein upstream Update erfolgt bewusst, nicht automatisch beim Neubauen.

| Auswahl | Bisherige Bezeichnung | API-Wert beim Speichern |
|---|---|---|
| A | Sehr leicht / Leicht | 2 |
| B | Mittel | 3 |
| C | Fortgeschritten | 4 |
| D | Schwierig | 5 |
| E | Sehr schwierig | 6 |

Bestehende Stufe 1 wird als A angezeigt und erst beim nächsten manuellen Speichern des Notenformulars auf 2 vereinheitlicht. Keine Datenbankmigration. Deutsch und Englisch zeigen die gleichen Buchstaben; die API behält die bisherigen Zahlenwerte. Ohne Einstufung bleibt weiterhin möglich. Dies ist eine lokale Zuordnung, keine offizielle Verbandsklassifizierung.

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

`latest` folgt dem letzten erfolgreichen Build des jeweiligen Images. Zusätzlich gibt es unveränderliche `sha-<vollständiger Commit>`-Tags. Für Deployments beide Images auf denselben geprüften Commit festlegen.

GitHub kann neue Container-Pakete zunächst privat anlegen: Unter dem Paket → Package settings → Change visibility auf Public setzen, damit Docker ohne Registry-Anmeldung laden kann. Ein öffentliches Repository allein garantiert kein öffentliches Paket.

Das bisherige Image `ghcr.io/mschabhuettl/sam-ui-abcde:latest` enthält nur die A–E-Anpassung und wird durch dieses Projekt nicht mehr aktualisiert.

## Lokal bauen

```sh
docker build -t sam-musikkapelle-ui:test .
sh scripts/smoke-test.sh sam-musikkapelle-ui:test
```

Der Build bezieht den festgelegten öffentlichen SAM-Commit, prüft und wendet den Patch an und baut Angular. Es werden keine Zugangsdaten, Domains oder Host-Konfigurationen benötigt. Der Smoke-Test prüft die ausgelieferten Dateien und Übersetzungen; er ersetzt keinen interaktiven Test von Login und Notenbearbeitung mit einem SAM-Server.

## Updates und Rückweg

Frontend und Server müssen aus demselben geprüften Build stammen. Vor einem Upstream-Update `UPSTREAM_COMMIT` und den Patch anpassen, Tests ausführen und Login, Notenformular und Speichern prüfen. Das Backend nicht unabhängig auf eine inkompatible Version aktualisieren.

Zur bisherigen Oberfläche zurückkehren: `image: ghcr.io/fhm84/sam-ui:<bisheriger-tag>` wiederherstellen. Ein zuvor als A gespeicherter Datensatz erscheint dort als Leicht.

## Quellcode und Lizenz

SAM stammt von den Mitwirkenden des [Upstream-Projekts](https://github.com/fhm84/sam) und steht unter EUPL-1.2; siehe [LICENSE](LICENSE). Diese Anpassung wird ebenfalls unter EUPL-1.2 bereitgestellt. Sie verändert die Schwierigkeitenauswahl und ermöglicht authentifizierten Mitgliedern neue Noteneinträge mit initialen PDFs.

Der vollständige zugehörige SAM-Quellcode einschließlich Patch liegt in jedem Image unter `/usr/share/sam/source.tar.gz`, die Lizenz unter `/usr/share/sam/LICENSE`. Zum Extrahieren:

```sh
container=$(docker create ghcr.io/mschabhuettl/sam-musikkapelle-ui:latest)
docker cp "$container:/usr/share/sam/source.tar.gz" ./sam-source.tar.gz
docker rm "$container"
```

Alternativ rekonstruiert `sh scripts/prepare-source.sh` den gepatchten Quellcode im Verzeichnis `upstream`. Das Skript überschreibt kein vorhandenes Verzeichnis.
