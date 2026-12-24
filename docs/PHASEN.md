# Umsetzung in Phasen

Grundregel: **Nicht mit der ganzen Insel beginnen.** Erst ein kleiner Ausschnitt, der sich wie ein richtiges Spiel anfühlt, dann schrittweise ausbauen. Jede Phase endet mit einer **spielbaren Version**.

Systeme und Technik: [PLAN.md](PLAN.md) · Warum wir das bauen: [VISION.md](VISION.md)

> **Zeitangaben** sind grobe Schätzungen für eine einzelne Person mit intensiver KI-Unterstützung, keine verlässliche Planung. Animationen, Content-Produktion und das Zusammenspiel der Systeme können den Aufwand deutlich erhöhen.

## Überblick

| Phase | Name                      | Ergebnis                                            | Grobe Dauer |
| ----- | ------------------------- | --------------------------------------------------- | ----------- |
| 0     | Fundament                 | Projekt läuft, leere 3D-Szene mit Debug-Tools       | wenige Tage |
| 1     | Spielbarer Prototyp       | Figur, Steuerung, ein Gegner, eine Truhe            | 3–5 Wochen  |
| 2     | RPG-Grundgerüst           | Inventar, Ausrüstung, 3 Gegner, NPCs, Quests, Level | 4–6 Wochen  |
| 3     | Die Abenteuerwelt         | Insel mit Regionen, Dorf, 2–3 Dungeons, Tag/Nacht   | 6–10 Wochen |
| 4     | Das eigentliche Abenteuer | Magie, Bosse, Fraktionen, Begleiter, Hauptquest     | 8–12 Wochen |
| 5     | Feinschliff & Release     | Balancing, Performance, Audio, Onboarding           | 3–5 Wochen  |
| 6     | Erweiterungen             | Boot, Angeln, Drache, Nebeninseln …                 | offen       |

---

## Phase 0 – Fundament

**Ziel:** Eine saubere technische Basis, auf der alles Weitere aufbaut.

- [x] Vite-Projekt mit ES Modules, Ordnerstruktur laut PLAN.md
- [x] Three.js-Renderer, Resize-Handling, Grundbeleuchtung, Himmel
- [x] Game Loop mit Fixed Timestep
- [x] Rapier eingebunden (WASM-Init), Debug-Renderer schaltbar
- [x] Input-Modul (Tastatur, Maus, Pointer Lock)
- [x] EventBus
- [x] Debug-Overlay: FPS (`stats.js`), `lil-gui`
- [x] Vitest eingerichtet, erster Test
- [x] Linting/Formatting (ESLint, Prettier)
- [x] Git-Repository, README

**Fertig, wenn:** `npm run dev` eine 3D-Szene mit Boden, Licht und einer fallenden Physik-Box zeigt.

---

## Phase 1 – Der spielbare Prototyp

**Ziel:** Es muss sich bereits wie ein richtiges Spiel anfühlen, mit Platzhalter-Grafik.

### Inhalte

- [x] Kleine Landschaft (ca. 100 × 100 m): Hügel, ein paar Bäume, Steine, ein Weg
- [x] Spielzeugfigur (zunächst aus Primitiven, dann erstes GLB-Modell) mit Sockets
- [x] Third-Person-Kamera mit Maussteuerung und Kollision (kein Clipping durch Wände)
- [x] Laufen, Sprinten, Springen, Ausweichen (Rolle mit I-Frames)
- [x] Spielzeughafte Animationen: Idle, Laufen, Springen, Rolle, Angriff, Treffer, Tod
- [x] Ein Schwert: leichter Angriff (Kombo), schwerer Angriff (halten), Blocken
- [x] Ein Gegner (Goblin) mit State Machine: idle → chase → attack → dead
- [x] Lebenspunkte und Ausdauer für den Spieler, Lebenspunkte für Gegner (Gegner ohne Ausdauer), Treffererkennung per Hitbox
- [x] Trefferfeedback: Hit-Stop, Kamerawackeln, Partikel, Sound
- [x] Eine Truhe mit Loot (Interaktion mit „E“)
- [x] Minimales HUD: Leben, Ausdauer, Interaktionshinweis
- [x] Tod & Respawn

### Fertig, wenn

- Ein unbeteiligter Testspieler den Goblin besiegt, die Truhe öffnet und **noch einmal spielen möchte**.
- Bewegung und Kampf fühlen sich direkt und reaktionsschnell an.
- Stabile 60 FPS auf dem Entwicklungsrechner.

**Umsetzungsnotizen (Stand Phase 1):**

- Gelände ist analytisch (`heightAt`), die Bewegung nutzt einen eigenen Figuren-Controller mit Kreis-Kollision statt Rapier-Character-Controller. Rapier steuert die Kisten. Vorteil: deterministisch und leicht zu testen.
- Die Figur wird rein prozedural animiert (Posen mit weicher Gelenk-Interpolation), es gibt noch keine GLB-Modelle.
- Sound ist synthetisch (Web Audio), keine Audiodateien.
- Steuerung: Leertaste weicht aus, wenn ein Gegner in 6 m Nähe ist, sonst springt sie.
- Offen für den Playtest: ob sich Kampf und Ausweichen „richtig“ anfühlen (Abschnitt „Fertig, wenn“ verlangt einen unbeteiligten Tester).

### Nicht in dieser Phase

Inventar-UI, NPCs, Quests, Magie, Speichern.

---

## Phase 2 – Das RPG-Grundgerüst

**Ziel:** Die Systeme, die aus einem Action-Spiel ein Rollenspiel machen.

### Systeme

- [x] **Inventar** (Datenmodell + UI), Items aus JSON
- [x] **Ausrüstung:** Slots → Sockets, sichtbar an der Figur (Helm, Rüstung, Schild, Waffe, Umhang). Im Spiel geprüft: Helm und Schwert
- [x] **Charaktereditor** (Farben für Haut, Haare, Kleidung, Hose im Menüfenster, Reiter „Aussehen“). Kopfform und Frisur fehlen noch
- [x] **Waffen:** Schwert und Bogen (Pfeile, Schussbahn mit Schwerkraft). Axt ist modelliert, im Spiel nicht geprüft. Schild und Blocken sind umgesetzt, im Spiel nicht geprüft
- [x] **Drei Gegnertypen:** Goblin (flieht bei wenig Leben, alarmiert Kameraden), Skelettkrieger (blockt Schläge von vorn), Troll (schwer, telegrafiert mit rotem Ring). Im Spiel geprüft: Goblin und Skelett. Troll nur per Logik-Test
- [x] **Wahrnehmung** (Sicht/Gehör, Schleichen halbiert die Sicht) und **Gruppenlogik** (höchstens zwei Angriffs-Token)
- [x] **Loot-Tabellen** für Gegner und Truhen (Zufall über injizierten RNG)
- [x] **Fertigkeiten durch Nutzung** (Einhand, Bogen, Blocken, Schleichen) + Gesamtlevel. Schwere Rüstung fehlt noch
- [x] **NPCs** mit Dialogbäumen (JSON), Händler mit Kauf/Verkauf (Kaufen im Spiel geprüft)
- [x] **Quest-System** (datengetrieben, Event-basiert), Questlog-UI (J), Questmarker über den NPCs
- [x] **WorldState-Flags** (Truhen, Gegner, Fundorte, Quest-Stände)
- [x] **Speichern & Laden** (IndexedDB, Versionierung, Slots 1–3 und Autospeicher). Speichern und Laden im Spiel geprüft. Autospeicher nach 120 s ist eingebaut, aber nicht gemessen
- [x] Pausenmenü (Esc), Einstellungen (Mausempfindlichkeit, Lautstärke, Aussehen). Grafikqualität fehlt noch
- [x] Ein Menüfenster mit Reitern (Spielstände, Inventar, Aufgaben, Karte, Aussehen, Einstellungen, Tasten) und Tastenhilfe auf H
- [x] Unit-Tests für Inventar, Quests, Skills, Dialog, Loot, Wahrnehmung, Angriffs-Token, Save, Aussehen (68 Tests)

### Inhalt (Testgebiet)

- Ein Mini-Dorf (3–4 Häuser), 4–5 NPCs, ein Händler, ein Schmied
- 3 kleine Quests, eine davon mit **zwei Lösungswegen**

### Fertig, wenn

- Der Spieler kann eine Quest annehmen, auf zwei Wegen lösen, Belohnung erhalten, neue Ausrüstung **sichtbar** anlegen, speichern und den Stand nach Neuladen fortsetzen.

**Stand:** Annehmen, Belohnung, Ausrüstung anlegen, speichern und nach Neuladen fortsetzen sind im Browser geprüft. Die Quest "Die Goblin-Bedrohung" ist über beide Wege (Kampf im Lager oder Landbrief) durch Tests abgedeckt, aber im Spiel nicht vollständig durchgespielt.

Zusätzlich per Konsole geprüft (Dev-Server, Zustand direkt über `window.__state`): Der Landbrief-Weg wechselt von `start` auf `deed`, das Flag `goblin_camp_cleared` wird gesetzt. Das ersetzt keinen Spieldurchlauf, weil Kampf, Schleichen und Gefühl nur von Hand beurteilt werden können.

### Umsetzungsnotizen

- Die Gegner laufen über eine Konfiguration aus `src/data/enemies.json`. Die Zustandslogik ist eine reine Funktion (`src/combat/EnemyAI.js`), damit sie testbar bleibt.
- Die Quest-Regeln stehen als Daten (`quests.json`, `dialogs.json`) und werden über eine kleine Bedingungs- und Effekt-Sprache ausgewertet (`src/gameplay/Conditions.js`).
- Der Dorfbewohner zeigt einen gelben Marker für eine neue Aufgabe und einen grünen für eine abgeschlossene, die bei ihm abzugeben ist. Welche Stände als "abzugeben" gelten, steht fest im Code (`STAGES_READY` in `src/main.js`).
- Speichern: Der Spielzustand (`GameState.toJSON`) und die Position der Figur liegen in IndexedDB. Laden startet die Seite neu, damit alle Systeme sauber aus dem Stand starten.
- Offen für Phase 2 (blockiert den Abschluss der Phase): eine volle Spielrunde durch beide Quest-Wege und Schild- sowie Troll-Kampf im Spiel. Beides braucht einen Spieldurchlauf von Hand.
- Verschoben, damit Phase 2 abschließbar wird (Vorschlag, bitte bestätigen): Kopfform und Frisur im Editor, schwere Rüstung als Fertigkeit, Grafikqualität in den Einstellungen. Sie gehören nicht zum „Fertig, wenn“ der Phase und landen bei Phase 3 oder 5.
- Git-Tag `v0.2-rpg-grundgeruest` erst setzen, wenn der Spieldurchlauf gemacht ist.

---

## Phase 3 – Die Abenteuerwelt

**Ziel:** Aus dem Testgebiet wird eine zusammenhängende Insel.

### Welt

- [ ] Höhenkarte der Insel Eldoria, Chunk-System mit Streaming (Höhenkarte fertig, 240 × 240 m; Chunk-Streaming offen, bei dieser Größe nicht nötig)
- [x] Prozedurale Vegetation (InstancedMesh, Seed-basiert) (Bäume und Felsen; Gras und Büsche fehlen)
- [x] Wasser, Küste, Nebel, Sichtweite
- [ ] **Tag-Nacht-Wechsel** (Licht, Himmel, NPC-Grundroutinen: arbeiten/schlafen) (Licht und Himmel fertig, mit Uhr im HUD und Speicherung; NPC-Routinen offen)
- [x] Regionen zunächst: **Hafenstadt**, **Zauberwald**, **Nordgebirge** (Rest vorbereitet) (als Zonen mit Name und Färbung, Nordgebirge mit Schnee; Inhalt folgt)
- [x] Weltkarte mit Nebel des Unentdeckten, entdeckte Orte, Schnellreise (optional) (Karte mit M, Schnellreise fehlt)
- [ ] Regionsabhängige Musik und Ambience

### Inhalte

- [ ] **Hafenstadt** mit Händlern, Schmied, Taverne, Wachen (Siedlung, Hafenmeister, Wirtin mit Heiltrank, Wache, Schmied Bjarne mit eigenem Laden „Bjarnes Esse“; Taverne ist bisher nur der Händler-Dialog)
- [x] **2–3 Dungeons** (Höhle, Gruft, Turmruine): Fallen, Schlüssel, Schalter, Truhen, Mini-Boss (drei gebaut, mit Unverwundbarkeit durchgespielt; Schwierigkeit noch nicht von Hand geprüft)
- [ ] Versteckte Schätze und Geheimnisse (mindestens 10 Fundorte)
- [ ] 6–10 Nebenquests aller fünf Quest-Arten
- [ ] Erste sichtbare Weltveränderung (z. B. Dorf nach Goblin-Quest)
- [ ] Fortschritt durch Fähigkeiten: mindestens ein Gebiet, das erst mit einer Fähigkeit/Ausrüstung erreichbar ist (z. B. Kletterhaken → Gebirge)

**Stand:**

- Umgesetzt: Insel auf 240 × 240 m mit Küste und Meer (unbegehbar), drei Regionen, Vegetation als InstancedMesh, Tag-Nacht-Wechsel mit Uhr, Weltkarte mit Nebel des Unentdeckten, Hafenstadt als zweite Siedlung mit Dialogen.
- Dungeons: Innenräume als Zeichenkarten in `src/data/dungeons.json`, Regeln in `src/dungeons/`. Tests prüfen, dass jeder Dungeon lösbar ist. Grenzen: Gegner haben keine Wegfindung (sie können an Wänden hängen bleiben), die Turmruine hat nur eine Ebene, die Mini-Bosse nutzen die vorhandenen Figuren.
- Kampf: Die Figur richtet sich selbst auf den aktuellen Gegner aus (`src/combat/AutoAim.js`). Kein Lock-on der Kamera.
- Schmied in der Hafenstadt: Schmied Bjarne mit eigenem Sortiment und Dialog, vertont (Stimme Enceladus). Im Browser gesichtet, Kauf noch nicht von Hand geprüft.
- Offen in Phase 3: Chunk-Streaming, Gras und Büsche, NPC-Routinen, Regionsmusik, versteckte Schätze, Nebenquests, erste Weltveränderung, Fähigkeiten-Gebiete, Performance-Messung.

### Fertig, wenn

- Ein Spieler kann 2–3 Stunden frei erkunden, ohne dass ihm die Ziele ausgehen.
- Performance-Budget aus PLAN.md wird in der offenen Welt eingehalten.

---

## Phase 4 – Das eigentliche Abenteuer

**Ziel:** Tiefe, Geschichte und Konsequenzen.

### Systeme

- [ ] **Magie:** Feuerball, Eis, Blitz, Heilung, Licht, Windstoß, Telekinese, mit Tags für Welt-Interaktion
- [ ] **Rätsel**, die Zauber nutzen (Windmühle, gefrorenes Wasser, Ranken wegbrennen, dunkler Tempel)
- [ ] Neue Gegner: Dunkler Magier, Eisgolem, Piraten, Wildtiere
- [ ] **Bosskämpfe** mit Phasen (Wachturm, Burgherr, Drache)
- [ ] **Fraktionen** & einfacher **Ruf** (2–3 Fraktionen, keine dynamischen Kriege)
- [ ] **Begleiter** (Wolf): folgt, kämpft, lenkt ab, erschnüffelt Geheimnisse
- [ ] Talentbäume pro Fertigkeit
- [ ] Schleichen voll ausgebaut (Licht/Schatten, Ablenkung, Hinterhalt)
- [ ] Schmieden (Waffen/Rüstung verbessern)

### Inhalte

- [ ] Regionen **Alte Burg**, **Sumpfland**, **Vergessene Küste**
- [ ] **Hauptquest:** Geheimnis der verschwundenen Zivilisation, erzählt über Funde und Ruinen
- [ ] Größere Questlinien mit Entscheidungen und veränderten Weltzuständen (Burg erobert, Wald gesäubert)
- [ ] **Finales Abenteuer mit mehreren Lösungswegen**

### Fertig, wenn

- Das Spiel hat einen Anfang, eine Mitte und ein Ende.
- Mindestens drei sichtbare, spielrelevante Weltveränderungen durch Spielerentscheidungen.

---

## Phase 5 – Feinschliff & Release

- [ ] Balancing (Schaden, XP-Kurven, Preise, Loot)
- [ ] Onboarding / Tutorial in die Hafenstadt integriert (kein Textwall)
- [ ] Performance-Optimierung, Grafik-Qualitätsstufen, Ladezeiten
- [ ] Audio-Pass: Musik, SFX, Ambience vollständig
- [ ] Barrierefreiheit: Tastenbelegung, Untertitel/Textgröße, Kamerawackeln abschaltbar
- [ ] Browser-Tests (Chrome, Firefox, Safari, Edge)
- [ ] Fehlerbehandlung beim Laden/Speichern, Spielstand-Export
- [ ] Hosting (statisch, z. B. GitHub Pages / Netlify / eigener Server)
- [ ] Externe Playtests, Bugfixing

**Fertig, wenn:** Externe Tester spielen ohne Hilfe von Anfang bis Ende, ohne blockierende Fehler.

---

## Phase 6 – Erweiterungen (Ideen-Pool)

Nur, wenn das Kernspiel steht. Reihenfolge nach Spaß-pro-Aufwand priorisieren.

- Boot und **Nebeninseln** (Schatzinseln, Schiffswracks)
- **Angeln** (Minispiel, Fischarten, Sammelbuch)
- **Schatzkarten** aus Fragmenten
- **Taverne:** Würfelspiel, Gerüchte, Aufträge
- **Reittier** (Pferd)
- **Eigenes Drachenwesen:** finden, aufziehen, reiten
- **Wettersystem** (Regen, Schnee im Gebirge)
- Gamepad-Unterstützung
- Weitere Regionen / Story-Kapitel

---

## Arbeitsweise

- **Vertikal statt horizontal:** Lieber ein Feature komplett (Logik + Animation + Sound + UI) als fünf halbe.
- **Platzhalter zuerst:** Gameplay mit Klötzchen beweisen, dann Grafik verfeinern.
- **Am Ende jeder Phase** spielbaren Build sichern (Git-Tag `v0.1-prototyp` …), kurz reflektieren: Was macht Spaß? Was streichen?
- **Scope-Wächter:** Jedes neue Feature gegen die Nicht-Ziele in VISION.md prüfen.
