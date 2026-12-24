# Fremde Assets

Alle Dateien unter `public/models/` stammen von **Kay Lousberg** (KayKit, [kaylousberg.com](https://www.kaylousberg.com)) und stehen unter [CC0 1.0](http://creativecommons.org/publicdomain/zero/1.0/). Eine Namensnennung ist nicht vorgeschrieben.

| Paket                                                                           | Version     | Verwendet für                                    |
| ------------------------------------------------------------------------------- | ----------- | ------------------------------------------------ |
| [Adventurers](https://kaylousberg.itch.io/kaykit-adventurers)                   | 2.0, gratis | Spieler, Dorfbewohner, Goblin, Troll, Ausrüstung |
| [Skeletons](https://kaylousberg.itch.io/kaykit-skeletons)                       | 1.1, gratis | Skelettkrieger mit Klinge und Schild             |
| [Character Animations](https://kaylousberg.itch.io/kaykit-character-animations) | 1.1, gratis | Alle Bewegungen (`animations.glb`)               |

## Anpassungen

- `animations.glb` enthält nur die genutzten Clips. Weitere Clips in `scripts/build-clips.js` eintragen und neu bauen:

  ```bash
  node scripts/build-clips.js <Ordner mit Rig_Medium_*.glb> public/models/animations.glb
  ```

- Die Figuren bekommen beim Laden einen kleineren Kopf und längere Beine und Arme, die Clips werden passend umgerechnet (`src/characters/Proportions.js`, Faktoren oben in der Datei).
- Haut, Haare und Kleidung färbt das Spiel beim Laden um (`src/characters/CharacterModels.js`). Die Modelldateien selbst sind unverändert.
