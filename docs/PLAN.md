# Plan – Spieldesign & technische Architektur

Dieses Dokument beschreibt, **was** wir bauen (Spielsysteme) und **wie** (Technik). Die zeitliche Reihenfolge steht in [PHASEN.md](PHASEN.md), das Warum in [VISION.md](VISION.md).

**Grundsatzentscheidung:** Variante A, „Open-World-Abenteuer light“ (zusammenhängende Insel, freie Erkundung, Kampf, Magie, Dungeons, Ausrüstung, Quests), ergänzt um Rätsel- und Entdeckungselemente (Variante B) sowie ein paar ruhige Nebenbeschäftigungen (Variante C: Angeln, Schmieden, Taverne).

---

## Teil 1 – Spieldesign

### 1.1 Steuerung

| Aktion                      | Eingabe                                                               |
| --------------------------- | --------------------------------------------------------------------- |
| Bewegen                     | W A S D                                                               |
| Kamera                      | Maus (Pointer Lock)                                                   |
| Springen                    | Leertaste (im Stand / Lauf)                                           |
| Ausweichen (Dodge-Roll)     | Leertaste + Richtung oder Shift doppelt (final im Playtest festlegen) |
| Sprinten                    | Shift gedrückt                                                        |
| Leichter Angriff            | Linke Maustaste                                                       |
| Schwerer Angriff            | Linke Maustaste gedrückt halten                                       |
| Blocken / Zielen (Bogen)    | Rechte Maustaste                                                      |
| Spezialfähigkeit / Zauber   | Q                                                                     |
| Interagieren                | E                                                                     |
| Schleichen                  | C oder Strg                                                           |
| Schnellwahl Waffen/Zauber   | 1–4                                                                   |
| Inventar / Karte / Questlog | I / M / J                                                             |
| Pause / Menü                | Esc                                                                   |

> Konflikt Springen/Ausweichen: Die Spezifikation legt Ausweichen auf die Leertaste. Vorschlag: Leertaste = Ausweichen im Kampf (Gegner fokussiert), sonst Springen. Im Prototyp testen.

### 1.2 Charakter & Fortschritt

**Keine Klassenwahl beim Start.** Der Charakter entwickelt sich durch Nutzung, die Klassen sind nur _Spielstile_, die sich ergeben:

| Spielstil  | Getriebene Fertigkeiten                                    |
| ---------- | ---------------------------------------------------------- |
| Ritter     | Einhand, Blocken, Schwere Rüstung                          |
| Waldläufer | Bogen, Fallen, Tarnung                                     |
| Magier     | Zerstörung (Feuer, Eis, Blitz), Veränderung                |
| Dieb       | Schleichen, Schlösser knacken, Taschendiebstahl (optional) |
| Paladin    | Einhand, Wiederherstellung (Heilung, Schutz)               |

**Mechanik:**

- Jede Fertigkeit hat eigene Erfahrung (z. B. Bogentreffer → Bogen-XP).
- Fertigkeitsstufen erhöhen Werte (Schaden, Ausdauerverbrauch, Zaubereffekt).
- Fertigkeits-XP fließt in ein **Gesamtlevel**; pro Level gibt es einen Punkt für Leben/Ausdauer/Magie und einen **Talentpunkt**.
- Kleine Talentbäume pro Fertigkeit (je 4–6 Talente, kein riesiges Perk-Netz).

**Grundwerte:** Leben, Ausdauer (Sprint, Ausweichen, schwere Angriffe, Blocken), Magie (Zauber).

### 1.3 Modulare Spielfiguren

Jede Figur (Spieler, NPC, humanoider Gegner) basiert auf **einem gemeinsamen Skelett** mit festen Befestigungspunkten (_Sockets_):

| Slot                 | Socket / Knochen                       |
| -------------------- | -------------------------------------- |
| Kopf (Gesicht)       | `head`                                 |
| Frisur               | `head`                                 |
| Helm / Kopfbedeckung | `head` (ersetzt bzw. versteckt Frisur) |
| Oberkörper / Rüstung | `torso`                                |
| Arme / Handschuhe    | `arm_l`, `arm_r`                       |
| Beine / Stiefel      | `leg_l`, `leg_r`, `hip`                |
| Waffe rechte Hand    | `hand_r`                               |
| Schild / Nebenhand   | `hand_l`                               |
| Umhang               | `back`                                 |
| Accessoires          | `belt`, `back`                         |

- Teile sind **starre Meshes**, die an Knochen gehängt werden. Kein Skinning nötig, das passt perfekt zum Spielzeug-Look.
- Farben über Material-Parameter → viele Varianten aus wenigen Modellen.
- NPCs werden aus denselben Teilen per Zufall oder Definition zusammengestellt.
- **Charaktereditor** beim Spielstart: Kopf, Frisur, Haar-/Hautfarbe.

### 1.4 Kampfsystem

**Ziel:** zugänglich, wenige Aktionen, taktische Tiefe durch Gegnervielfalt.

- **Leichter Angriff:** schnell, kombinierbar (3er-Kette).
- **Schwerer Angriff:** aufladbar, durchbricht Block, kostet Ausdauer.
- **Blocken:** reduziert Schaden, kostet Ausdauer; **Parieren** bei perfektem Timing (kurzes Fenster) betäubt den Gegner.
- **Ausweichen:** Rolle mit kurzen Unverwundbarkeits-Frames.
- **Fernkampf:** Bogen mit Aufladen und Fadenkreuz; Pfeile als Projektile.
- **Zielerfassung:** Die Figur richtet sich beim Schlagen, Blocken und Zielen selbst auf den aktuellen Gegner aus; die Kamera wählt ihn. Ein Lock-on der Kamera (Mittelklick oder Tab) bleibt optional.
- **Trefferfeedback:** Hit-Stop (wenige Frames Pause), Kamerawackeln, Partikel, Sound, Schadenszahlen optional.

**Technik:** Treffer über Hitboxen (Waffen-Sweep oder Sphere-Cast in einem Zeitfenster der Angriffsanimation) gegen Hurtboxes, nicht über Physik-Kollisionen.

### 1.5 Gegner

Jeder Gegner ist ein **Zustandsautomat** (State Machine), keine „echte“ KI.

| Gegner                            | Verhalten                           | Besonderheit                                 |
| --------------------------------- | ----------------------------------- | -------------------------------------------- |
| **Goblin**                        | Schnell, Nahkampf, weicht aus       | Flieht bei < 25 % Leben und holt Verstärkung |
| **Skelettkrieger**                | Langsam, blockt Angriffe            | Nur mit schwerem Angriff/Magie zu knacken    |
| **Troll**                         | Langsam, viel Leben, starke Schläge | Telegrafierte Angriffe, Ausweichen belohnt   |
| **Dunkler Magier**                | Hält Abstand, Fernangriffe          | Teleportiert sich weg, wenn bedrängt         |
| **Eisgolem**                      | Tank, Flächenangriff                | Schwach gegen Feuer                          |
| **Pirat**                         | Mischtyp, Gruppen                   | Wirft Bomben                                 |
| **Wildtiere** (Wolf, Wildschwein) | Rudel/Flucht                        | Neutral, bis provoziert                      |

**Grundzustände:** `idle → patrol → alert → chase → attack → (block / dodge / flee) → dead`
**Wahrnehmung:** Sichtkegel + Hörradius (beeinflusst durch Schleichen, Licht, Lärm).
**Gruppenlogik:** einfache „Token“-Regel: max. 2 Gegner greifen gleichzeitig an, der Rest kreist.

**Bosse** (z. B. Wachturm-Boss, Burgherr, Drache) haben Phasen mit eigenen Angriffsmustern und Arena-Mechaniken.

### 1.6 Magie & Fähigkeiten

| Zauber     | Kampf                             | Welt / Rätsel                                                |
| ---------- | --------------------------------- | ------------------------------------------------------------ |
| Feuerball  | Schaden + Brennen                 | Fässer entzünden, Ranken/Dornen wegbrennen, Fackeln anzünden |
| Eiszauber  | Gegner kurz einfrieren            | Wasser gefrieren → Brücke/Plattform                          |
| Blitz      | Springt zwischen mehreren Gegnern | Mechanismen mit Energie versorgen                            |
| Heilung    | Leben wiederherstellen            | NPCs/Tiere heilen (Quests)                                   |
| Telekinese | Objekte auf Gegner werfen         | Kisten, Schalter, Hebel aus der Distanz                      |
| Licht      | Untote blenden                    | Dunkle Höhlen/Tempel erhellen                                |
| Windstoß   | Gegner zurückschleudern           | Windmühlen antreiben, Plattformen bewegen, Segel             |

Zauber werden über Zauberbücher, Lehrer oder Schreine gelernt. Jedes Weltobjekt mit Reaktion bekommt ein Tag (`flammable`, `freezable`, `windDriven`, `conductive`, `liftable`, `dark`), über das das Zauber-System generisch mit der Welt interagiert.

### 1.7 Quests

**Fünf Quest-Arten:** Kampf, Erkundung, Rätsel, Sammeln, Entscheidung.
**Grundprinzip:** Wo möglich mehrere Lösungswege.

**Datengetrieben** (JSON), Beispiel:

```json
{
  "id": "goblin_threat",
  "title": "Die Goblin-Bedrohung",
  "giver": "npc_village_elder",
  "stages": [
    {
      "id": "start",
      "text": "Der Dorfvorsteher bittet um Hilfe gegen die Goblins.",
      "next": ["investigate", "attack_camp", "sneak_in", "bribe"]
    },
    {
      "id": "attack_camp",
      "objective": { "type": "kill_group", "target": "goblin_camp_east" },
      "onComplete": { "setFlag": "goblins_defeated", "next": "report" }
    },
    {
      "id": "sneak_in",
      "objective": { "type": "reach_undetected", "target": "goblin_chief_tent" },
      "onComplete": { "next": "chief_talk" }
    },
    {
      "id": "bribe",
      "objective": { "type": "give_item", "item": "gold", "amount": 200, "to": "npc_goblin_chief" },
      "onComplete": { "setFlag": "goblins_bribed", "next": "report" }
    },
    {
      "id": "investigate",
      "objective": { "type": "find_item", "item": "old_land_deed" },
      "onComplete": { "setFlag": "elder_exposed", "next": "decision" }
    },
    {
      "id": "decision",
      "choices": [
        {
          "text": "Den Goblins ihr Land zurückgeben",
          "setFlag": "goblins_peace",
          "next": "end_peace"
        },
        { "text": "Den Vorsteher decken", "setFlag": "elder_covered", "next": "report" }
      ]
    }
  ],
  "rewards": { "xp": 300, "gold": 150, "items": ["goblin_amulet"] }
}
```

**Objective-Typen:** `kill`, `kill_group`, `talk`, `reach`, `reach_undetected`, `collect`, `give_item`, `find_item`, `use_spell_on`, `activate`, `escort`, `choice`.

Das Quest-System hört nur auf **Events** (`enemy:killed`, `item:picked`, `area:entered`, `dialog:choice` …). Es weiß nichts über Animationen, Rendering oder Physik.

### 1.8 Dialoge

- Kleine Dialogbäume in JSON, Knoten mit Bedingungen (`requiresFlag`, `requiresItem`, `requiresSkill`) und Effekten (`setFlag`, `startQuest`, `giveItem`, `changeReputation`).
- Ton: humorvoll, kurz, skurril. Lieber drei pointierte Zeilen als zehn erklärende.
- Darstellung: Sprechblase / Dialogfenster mit Antwortoptionen, Kamera auf die Figuren.

### 1.9 Dynamische Weltzustände

Weltzustand = Menge von **Flags** (`goblins_defeated`, `castle_liberated`, `forest_cleansed` …).

Jedes Weltobjekt, jeder NPC und jeder Spawn kann Bedingungen haben:

```json
{ "id": "village_market_stall_2", "visibleIf": "goblins_defeated" }
{ "id": "npc_druid", "visibleIf": "forest_cleansed && !night" }
{ "id": "spawn_goblin_raiders", "activeIf": "!goblins_defeated && !goblins_peace" }
```

Beispiele: Dorf befreit → Händler kehren zurück, neue Geschäfte, neuer Questgeber. Burg erobert → neue Fraktion, neue Händler. Wald gesäubert → Tiere kehren zurück, Druide erscheint.

### 1.10 Inventar, Loot & Wirtschaft

- Grid- oder Listen-Inventar mit Gewichtslimit (einfach gehalten).
- Item-Kategorien: Waffen, Rüstung, Zauberbücher, Tränke, Materialien, Questgegenstände, Schätze, Fische.
- Seltenheitsstufen (Gewöhnlich → Legendär) mit Farbcodierung.
- Loot-Tabellen pro Truhe/Gegnertyp (datengetrieben).
- **Wirtschaft bewusst simpel:** feste Basispreise, Händler mit Ankaufsmultiplikator, kein dynamischer Markt.

### 1.11 Nebenbeschäftigungen (später)

- **Angeln:** Timing-Minispiel, Fischarten je Region/Tageszeit, seltene Arten.
- **Schmieden:** Waffen/Rüstung mit Materialien verbessern.
- **Schatzkarten:** Fragmente sammeln → verborgene Schätze.
- **Taverne:** Gerüchte (Quest-Hinweise), Würfelspiel, Aufträge.
- **Begleiter:** Wolf oder kleiner Drache: ablenken, Schnüffeln (Geheimnisse markieren), Rätselhilfe.
- **Reittier/Boot:** Pferd für die Insel, Boot für Nebeninseln.

### 1.12 Weltaufbau

**Handgebaut + prozedurale Details:**

- **Von Hand:** Höhenkarte der Insel, Wege, Dörfer, Dungeons, Questorte, Sichtachsen.
- **Prozedural (deterministisch, mit Seed):** Bäume, Steine, Gras, Blumen, Pilze, kleine Deko, Variation in Gebäudeteilen.
- **Dungeons:** eigene Szenen (Innenräume), betreten über Eingänge → Ladeübergang.
- **Größe:** Insel ca. 1,5 × 1,5 km (Richtwert; im Prototyp prüfen), in Chunks unterteilt.

---

## Teil 2 – Technische Architektur

### 2.1 Technologie-Stack

| Bereich                  | Technologie / Konzept                                                      |
| ------------------------ | -------------------------------------------------------------------------- |
| 3D-Engine                | Three.js (WebGLRenderer, WebGL 2)                                          |
| Sprache                  | JavaScript, ES Modules (Typen per JSDoc; TypeScript als Option)            |
| Build / Dev-Server       | Vite                                                                       |
| Physik / Kollision       | Rapier (`@dimforge/rapier3d-compat`, WASM): Character Controller, Raycasts |
| Modelle & Animation      | GLTF/GLB, `AnimationMixer`, Draco/Meshopt-Kompression                      |
| 3D-Modellierung          | Blender (Export nach GLB)                                                  |
| Figuren                  | Modulare Teile an einem gemeinsamen Skelett                                |
| Welt                     | Handgebaute Regionen + prozedurale Details                                 |
| NPCs / Gegner            | Zustandsautomaten                                                          |
| Quests / Dialoge / Items | Datengetrieben (JSON)                                                      |
| UI                       | HTML/CSS-Overlay über dem Canvas                                           |
| Speicherung              | IndexedDB (z. B. über `idb`)                                               |
| Audio                    | Web Audio API (ggf. Howler.js)                                             |
| Tests                    | Vitest für Logik (Quests, Inventar, Stats)                                 |
| Debug                    | `lil-gui`, `stats.js`, Rapier-Debug-Renderer                               |

Später: WebGPURenderer (mit WebGL-2-Fallback) evaluieren, wenn der Stand stabil ist. Gestartet wird mit robustem WebGL.

### 2.2 Architekturprinzipien

1. **Systeme sind entkoppelt.** Kommunikation über einen zentralen **EventBus**. Das Quest-System erfährt „Goblin besiegt“, nicht wie der Goblin animiert wird.
2. **Daten statt Code** für Inhalte: Quests, Dialoge, Items, Gegner, Loot und Weltobjekte liegen in JSON.
3. **Fester Simulationstakt** (z. B. 60 Hz Fixed Timestep) für Physik und Gameplay, Rendering mit Interpolation.
4. **Spiellogik ohne Three.js-Abhängigkeit**, wo möglich (Inventar, Quests, Stats) → testbar mit Vitest.
5. **Alles Speicherbare ist serialisierbar** (Spielerzustand, Inventar, Flags, Quest-Stufen, Weltobjekt-Zustände).

### 2.3 Modulstruktur

```
src/
├── main.js                 # Einstiegspunkt
├── engine/
│   ├── Game.js             # Game Loop, Systemregistrierung, Zustände (Menü, Spiel, Pause)
│   ├── Renderer.js         # Three.js-Renderer, Post-Processing, Schatten
│   ├── Camera.js           # Third-Person-Kamera mit Kollision & Lock-on
│   ├── Physics.js          # Rapier-Welt, Character Controller, Raycasts
│   ├── Input.js            # Tastatur, Maus, Pointer Lock, (Gamepad)
│   ├── EventBus.js         # Publish/Subscribe
│   ├── AssetLoader.js      # GLTF, Texturen, Audio, Ladefortschritt
│   └── Time.js             # Fixed Timestep, Zeitskala (Hit-Stop)
│
├── world/
│   ├── WorldManager.js     # Regionen, Chunk-Streaming, Szenenwechsel
│   ├── Terrain.js          # Höhenkarte → Mesh + Heightfield-Collider
│   ├── Environment.js      # Himmel, Licht, Nebel, Tag/Nacht, Wasser
│   ├── Vegetation.js       # Prozedurale Verteilung (InstancedMesh)
│   ├── Buildings.js        # Platzierte Gebäude/Props
│   ├── Regions.js          # Regionsdefinitionen
│   └── WorldState.js       # Flags & bedingte Sichtbarkeit
│
├── characters/
│   ├── Player.js
│   ├── CharacterModel.js   # Modulare Figur aus Teilen
│   ├── Outfit.js           # Slots → Sockets und Figurenteile
│   ├── AnimationController.js
│   └── Stats.js            # Leben, Ausdauer, Magie
│
├── combat/
│   ├── CombatSystem.js     # Hitboxes, Schaden, Block, Parieren
│   ├── Weapons.js
│   ├── Projectiles.js
│   ├── Spells.js
│   └── EnemyAI.js          # State Machines, Wahrnehmung, Gruppenlogik
│
├── gameplay/
│   ├── QuestManager.js
│   ├── Inventory.js
│   ├── Loot.js
│   ├── Skills.js           # Fertigkeiten, XP, Talente
│   ├── Interaction.js      # „E“-Interaktionen
│   └── Dialog.js
│
├── npcs/                   # NPC-Definitionen, einfache Tagesroutinen
├── dungeons/               # Dungeon-Szenen, Fallen, Schalter, Rätsel
├── ui/                     # HUD, Inventar, Karte, Questlog, Dialog, Menüs
├── audio/                  # Musik, SFX, Ambience
├── save/                   # SaveManager (IndexedDB), Versionierung
└── data/                   # JSON: items, quests, dialogs, enemies, loot, regions
```

### 2.4 Zentrale Events (Auswahl)

| Event                            | Payload                      | Typische Abnehmer                |
| -------------------------------- | ---------------------------- | -------------------------------- |
| `enemy:killed`                   | `{ enemyId, type, groupId }` | Quests, Skills, Loot, WorldState |
| `item:picked`                    | `{ itemId, amount }`         | Inventar, Quests, UI             |
| `area:entered`                   | `{ areaId }`                 | Quests, Karte, Musik             |
| `dialog:choice`                  | `{ dialogId, choiceId }`     | Quests, WorldState               |
| `flag:set`                       | `{ flag, value }`            | WorldState, Spawner, NPCs        |
| `skill:used`                     | `{ skill, amount }`          | Skills (XP)                      |
| `spell:hit`                      | `{ spell, targetTags }`      | Rätselobjekte, Gegner            |
| `player:damaged` / `player:died` | `{ amount, source }`         | UI, Kamera, Audio                |

### 2.5 Performance-Budget

- **Ziel:** 60 FPS auf durchschnittlichem Laptop (integrierte GPU), 30 FPS Minimum.
- **Draw Calls:** < 300 im offenen Gelände (InstancedMesh für Vegetation, zusammengeführte Geometrie für statische Props).
- **Dreiecke:** < 500 k sichtbar.
- **Aktive KI-Agenten:** max. ~20 gleichzeitig mit voller Logik; entfernte Gegner schlafen.
- **LOD & Culling:** Chunks außerhalb der Sichtweite entladen/ausblenden, Nebel kaschiert die Sichtgrenze.
- **Schatten:** eine Richtungslichtquelle mit Kaskaden/folgender Shadow Camera, kleine Auflösung.
- **Downloadgröße:** Erster Ladevorgang < 30 MB, Regionen-Assets nachladen.

### 2.6 Speicherung

- IndexedDB, mehrere Speicherslots + Autosave (an Orten, beim Regionswechsel, beim Schlafen).
- Spielstand-Format mit `version`-Feld und Migrationsfunktionen.
- Gespeichert werden: Spieler (Position, Stats, Skills, Ausrüstung, Aussehen), Inventar, Quest-Stufen, Flags, geöffnete Truhen, getötete Einzelgegner/Bosse, entdeckte Orte, Spielzeit, Tageszeit.

### 2.7 Asset-Pipeline

- Blender → GLB (mit Meshopt/Draco), einheitliche Skala (1 Einheit = 1 m), Figuren ca. 1 m groß (Spielzeugmaßstab, Kamera entsprechend).
- Namenskonvention für Sockets im Skelett (`socket_hand_r` …).
- Toon- bzw. Kunststoff-Look über `MeshStandardMaterial` mit hoher Glätte oder eigenes Shader-Material; einheitliche Farbpalette.
- Platzhalter-Geometrie (Primitive) zuerst, echte Modelle später. Das Spiel muss mit Klötzchen schon Spaß machen.
- Lizenzen für fremde Assets (CC0 bevorzugt) in `ASSETS.md` dokumentieren.

---

## Teil 3 – Machbarkeit & Risiken

| Funktion                 | Aufwand        | Einschätzung   |
| ------------------------ | -------------- | -------------- |
| 3D-Inselwelt             | Mittel         | Sehr gut       |
| Third-Person-Bewegung    | Mittel         | Sehr gut       |
| Spielzeugfiguren         | Niedrig–mittel | Sehr gut       |
| Ausrüstungssystem        | Mittel         | Sehr gut       |
| Inventar und Loot        | Niedrig–mittel | Sehr gut       |
| Nahkampf                 | Mittel         | Gut            |
| Magie und Effekte        | Mittel         | Gut            |
| Einfache NPCs            | Mittel         | Gut            |
| Quest-System             | Mittel         | Gut            |
| Gegner-KI                | Mittel–hoch    | Gut, begrenzt  |
| Dungeons                 | Mittel         | Sehr gut       |
| Bosskämpfe               | Hoch           | Machbar        |
| Dynamische Weltzustände  | Mittel         | Gut            |
| Komplexe Dialoge         | Hoch           | Begrenzen      |
| Dynamisches Wettersystem | Mittel–hoch    | Später         |
| Große Menschenmengen     | Hoch           | Vermeiden      |
| Riesige Open World       | Sehr hoch      | Nicht sinnvoll |

**Hauptrisiken und Gegenmaßnahmen:**

| Risiko                                              | Gegenmaßnahme                                                               |
| --------------------------------------------------- | --------------------------------------------------------------------------- |
| Kampf fühlt sich „schwammig“ an                     | Früh im Prototyp iterieren: Hit-Stop, Animation-Canceling, klare Telegrafie |
| Animationen kosten zu viel Zeit                     | Spielzeug-Stil nutzen: wenige, prozedurale/einfache Keyframe-Animationen    |
| Content-Produktion (Modelle, Quests) skaliert nicht | Modulare Teile, datengetriebene Inhalte, Editor-Hilfen                      |
| Feature Creep                                       | Strenge Phasen-Ziele, „Nicht-Ziele“ aus der Vision respektieren             |
| Performance im Browser                              | Budgets von Anfang an messen, Instancing, Chunking                          |
| Systeme verheddern sich                             | EventBus, klare Modulgrenzen, Logik-Tests                                   |
| Markenrechte (Spielzeugfiguren, Spielnamen)         | Eigenständiges Design; keine fremden Namen, Logos, Figuren oder Assets      |
