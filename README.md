# Ritter Wackelhelm

Ein 3D-Fantasy-Abenteuer für den Browser: freie Erkundung, Dungeons, Kämpfe, Magie und Quests auf der Insel **Eldoria**, mit Figuren im Spielzeug-Look und einer Welt, die auf deine Entscheidungen reagiert.

> Inspiriert von den Mechaniken großer Open-World-RPGs, Erkundungs- und Abenteuerspiele, aber ein eigenständiges Spiel und kein Nachbau.

**Status:** Phase 1 (spielbarer Prototyp) umgesetzt. Phase 2 (RPG-Grundgerüst) weitgehend umgesetzt, offene Punkte stehen in [docs/PHASEN.md](docs/PHASEN.md).

---

## Dokumentation

| Dokument                         | Inhalt                                                                       |
| -------------------------------- | ---------------------------------------------------------------------------- |
| [docs/VISION.md](docs/VISION.md) | Leitidee, Designsäulen, Stil, Welt, Nicht-Ziele                              |
| [docs/PLAN.md](docs/PLAN.md)     | Spielsysteme (Kampf, Magie, Quests, Ausrüstung …) und technische Architektur |
| [docs/PHASEN.md](docs/PHASEN.md) | Umsetzung in Phasen mit Checklisten und Abnahmekriterien                     |

## Features (geplant)

- **Third-Person-Abenteuer** auf einer zusammenhängenden Insel mit sechs Regionen
- **Modulare Spielfiguren:** Kopf, Frisur, Helm, Rüstung, Waffe, Schild, Umhang, alles sichtbar
- **Action-Kampf:** leichte/schwere Angriffe, Blocken, Parieren, Ausweichen, Bogen
- **Magie mit Weltwirkung:** Feuer, Eis, Blitz, Heilung, Licht, Wind, Telekinese, auch für Rätsel
- **Charakterentwicklung durch Nutzung** statt starrer Klassenwahl
- **Quests mit mehreren Lösungswegen** und Entscheidungen
- **Dynamische Weltzustände:** befreite Dörfer blühen auf, neue Händler, neue Questgeber
- **Dungeons** mit Fallen, Schaltern, Geheimgängen und Bossen
- Später: Begleiter, Angeln, Schmieden, Boot, Schatzkarten, ein eigener kleiner Drache

## Technologie

| Bereich   | Wahl                                      |
| --------- | ----------------------------------------- |
| 3D        | [Three.js](https://threejs.org) (WebGL 2) |
| Sprache   | JavaScript (ES Modules)                   |
| Build     | [Vite](https://vitejs.dev)                |
| Physik    | [Rapier](https://rapier.rs) (WASM)        |
| Modelle   | GLTF/GLB aus Blender                      |
| UI        | HTML/CSS-Overlay                          |
| Speichern | IndexedDB                                 |
| Audio     | Web Audio API, Dialoge mit Gemini-TTS     |
| Tests     | Vitest                                    |

## Entwicklung

> Wird in Phase 0 eingerichtet. Geplante Befehle:

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run build
```

```bash
npm test
```

### Dialoge vertonen

Die Zeilen der Dorfbewohner liegen als MP3 unter `public/audio/dialog/` und gehören ins Repository. Stimme und Stil je NPC stehen in `src/data/voices.json`. Nach Änderungen an `dialogs.json` oder `voices.json` (ein neuer NPC braucht dort einen Eintrag):

```bash
npm run vertonen
```

Das Skript erzeugt nur fehlende oder geänderte Zeilen und entfernt veraltete. Es ruft Gemini-TTS über Vertex AI auf und kostet Geld; `npm run vertonen -- --dry-run` zeigt vorher den Umfang. Nötig sind `ffmpeg` und eine Anmeldung mit `gcloud auth application-default login`, das Google-Projekt lässt sich mit `GCP_PROJECT` ändern.

### Steuerung

| Aktion                         | Taste                                       |
| ------------------------------ | ------------------------------------------- |
| Bewegen                        | W A S D oder Pfeiltasten                    |
| Kamera                         | Maus (nach Klick ins Spiel)                 |
| Sprinten                       | Umschalt                                    |
| Schleichen ein / aus           | C                                           |
| Springen                       | Leertaste                                   |
| Ausweichen                     | Leertaste, wenn ein Gegner nah ist          |
| Nahkampf / Bogen wählen        | 1 / 2                                       |
| Waffe wegstecken / ziehen      | R                                           |
| Leichter / schwerer Angriff    | F oder linke Maustaste (tippen / halten), G |
| Bogen spannen und schießen     | F oder linke Maustaste (halten / loslassen) |
| Blocken (mit Schild)           | Q oder rechte Maustaste halten              |
| Interagieren                   | E                                           |
| Antworten im Gespräch          | 1 – 9                                       |
| Inventar / Aufgaben / Karte    | I / J / M                                   |
| Menü öffnen, Fenster schließen | Esc                                         |
| Tastenhilfe ein / aus          | H                                           |
| Debug-Panel                    | F1                                          |

**Ausrichtung im Kampf:** Beim Schlagen, Blocken und Bogenspannen dreht sich die Figur selbst zum aktuellen Gegner (Ring am Boden). Bei mehreren Gegnern hat der in Blickrichtung der Kamera Vorrang.

**Dungeons:** Tropfsteinhöhle (Gipfel im Nordgebirge), Gruft (Zauberwald) und Turmruine (im Südosten), jeweils mit Fallen, Schlüssel, Hebeln, Truhen und einem Mini-Boss. Fallen lassen sich abwarten oder überspringen.

Inventar, Aufgaben, Karte, Spielstände, Aussehen, Einstellungen und die Tastenübersicht sind Reiter eines gemeinsamen Fensters. Die Welt steht still, solange es offen ist; die Einblendung mit H hält das Spiel nicht an.

## Projektstruktur (geplant)

```
.
├── docs/            # Vision, Plan, Phasen
├── public/          # Statische Assets (Modelle, Texturen, Audio)
└── src/
    ├── engine/      # Game Loop, Renderer, Kamera, Physik, Input, EventBus
    ├── world/       # Terrain, Regionen, Vegetation, Umgebung, Weltzustand
    ├── characters/  # Spieler, modulare Figuren, Ausrüstung, Animation
    ├── combat/      # Kampf, Waffen, Zauber, Gegner-KI
    ├── gameplay/    # Quests, Inventar, Loot, Skills, Interaktion, Dialoge
    ├── npcs/
    ├── dungeons/
    ├── ui/
    ├── audio/
    ├── save/
    └── data/        # JSON: Items, Quests, Dialoge, Gegner, Loot
```

## Roadmap

1. **Phase 0:** Fundament
2. **Phase 1:** Spielbarer Prototyp (Figur, Schwert, Goblin, Truhe) ✅
3. **Phase 2:** RPG-Grundgerüst (weitgehend umgesetzt)
4. **Phase 3:** Die Abenteuerwelt
5. **Phase 4:** Das eigentliche Abenteuer
6. **Phase 5:** Feinschliff & Release

Details: [docs/PHASEN.md](docs/PHASEN.md)

## Rechtliches

Alle Figuren, Namen und Orte sind eigene Entwürfe. Der Spielzeug-Look ist ein eigener Stil und bildet keine Markenprodukte nach. Fremde Assets werden nur mit passender Lizenz (bevorzugt CC0) verwendet und in `ASSETS.md` dokumentiert.
