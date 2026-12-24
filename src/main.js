import * as THREE from 'three';
import { Game } from './engine/Game.js';
import { Physics } from './engine/Physics.js';
import { ThirdPersonCamera, MOUSE_SENSITIVITY } from './engine/ThirdPersonCamera.js';
import { createEnvironment, applyLighting, applyAmbience, followSun } from './world/Environment.js';
import { windTime } from './world/Wind.js';
import { DayCycle, lightingAt } from './world/DayCycle.js';
import { regionAt, REGIONS, VILLAGE_CENTER, HARBOR_CENTER } from './world/Terrain.js';
import { drawWorldMap } from './ui/WorldMap.js';
import { Level } from './world/Level.js';
import { Dungeon } from './dungeons/Dungeon.js';
import { pullLever, unlockDoor, takeKey } from './dungeons/DungeonRules.js';
import { loadCharacterModels } from './characters/CharacterModels.js';
import { Player, ARROW_SPEED } from './characters/Player.js';
import { CombatSystem } from './combat/CombatSystem.js';
import { Arrows, ARROW_GRAVITY } from './combat/Arrows.js';
import { pickTarget, aimVelocity } from './combat/AutoAim.js';
import { TargetMarker } from './combat/TargetMarker.js';
import { EnemyBars } from './ui/EnemyBars.js';
import { DamageNumbers } from './ui/DamageNumbers.js';
import { Effects } from './effects/Effects.js';
import { Sound } from './audio/Sound.js';
import { speechKey } from './audio/dialogAudio.js';
import { Hud } from './ui/Hud.js';
import { Debug } from './ui/Debug.js';
import { Ui } from './ui/Ui.js';
import { MENU_CODES, menuKey } from './ui/Menu.js';
import { keyHelpHtml } from './ui/KeyHelp.js';
import { loadSettings, saveSettings } from './ui/Settings.js';
import { GameState } from './gameplay/GameState.js';
import { DialogRunner } from './gameplay/Dialog.js';
import { rollLoot } from './gameplay/Loot.js';
import { slotFor } from './gameplay/Inventory.js';
import { combatTotals, compareToEquipped, statText } from './gameplay/ItemStats.js';
import { PALETTES, PALETTE_LABELS, resolveColors, cycleLook } from './gameplay/Appearance.js';
import { buildSave, applySave, savedTime, latestSave } from './save/Save.js';
import { writeSave, readSave, takePendingLoad, requestLoadAfterReload } from './save/SaveStore.js';
import itemsData from './data/items.json';
import enemyData from './data/enemies.json';
import lootData from './data/loot.json';
import questData from './data/quests.json';
import dialogData from './data/dialogs.json';
import voiceData from './data/voices.json';
import shopData from './data/shops.json';
import worldData from './data/world.json';
import dungeonData from './data/dungeons.json';

const RESPAWN_DELAY = 2.5;
const ENEMY_NEAR_RANGE = 6;
const AUTOSAVE_INTERVAL = 120;
/** Dauer der Abblendung beim Betreten und Verlassen eines Dungeons. */
const TRAVEL_TIME = 0.6;
const BUY_MARKUP = 1.5;
const SELL_RATE = 0.5;
const SLOT_IDS = ['slot-1', 'slot-2', 'slot-3', 'auto'];
const LOOK_KEYS = Object.keys(PALETTES);
/** Ladeanforderung für einen frischen Spielbeginn. */
const NEW_GAME = 'new';
const STAGES_READY = ['ready', 'cleared', 'deed'];
const SKILL_NAMES = { oneHanded: 'Einhand', bow: 'Bogen', block: 'Blocken', sneak: 'Schleichen' };
const SLOT_LABELS = {
  melee: 'Nahkampf',
  ranged: 'Fernkampf',
  shield: 'Schild',
  armor: 'Rüstung',
  helm: 'Helm',
  cape: 'Umhang',
};

/**
 * Einstiegspunkt. Phase 2: Dorf mit Dialogen, Handel, Quests, Inventar,
 * Fertigkeiten, Gegner-Arten, Pfeile und Speichern in IndexedDB.
 */
/** Der jüngste Spielstand, falls es einen gibt. */
async function latestSlot() {
  const found = [];
  for (const id of SLOT_IDS) {
    const data = await readSave(id).catch(() => undefined);
    if (data?.savedAt) found.push({ id, savedAt: data.savedAt });
  }
  return latestSave(found)?.id ?? null;
}

async function boot() {
  const canvas = document.getElementById('game');
  const fpsElement = document.getElementById('fps');
  const ui = new Ui();

  // Ladeanforderung nach einem Neustart: Spielzustand zuerst wiederherstellen.
  const questEvents = [];
  const state = new GameState({
    items: itemsData,
    quests: questData,
    onQuestEvent: (e) => questEvents.push(e),
  });
  // Nach „Laden“ oder „Neu beginnen“ geht es direkt ins Spiel. Sonst wird der jüngste
  // Stand geladen und das Menü liegt als Startbildschirm darüber.
  const request = takePendingLoad();
  const showStartMenu = request === null;
  const pendingSlot = request === NEW_GAME ? null : (request ?? (await latestSlot()));
  let savedPlayer = null;
  let savedElapsed = null;
  let loadFailed = false;
  if (pendingSlot) {
    const data = await readSave(pendingSlot).catch(() => undefined);
    if (data) {
      savedPlayer = applySave(data, state);
      savedElapsed = savedTime(data);
    } else {
      loadFailed = true;
    }
  }

  const [physics] = await Promise.all([Physics.create(), loadCharacterModels()]);
  const game = new Game(canvas);
  const { scene, camera, input, bus } = game;
  const env = createEnvironment(scene);
  const dayCycle = new DayCycle(worldData.time);
  if (savedElapsed !== null) dayCycle.restore(savedElapsed);

  const settings = loadSettings();
  const sound = new Sound(bus);
  sound.setVolume(settings.volume);

  const dungeonDefs = dungeonData.dungeons;
  const level = new Level({
    scene,
    physics,
    world: worldData,
    enemyData,
    state,
    dungeons: dungeonDefs,
  });
  // Aktueller Ort: die Insel oder ein Dungeon. Beide bieten dieselbe Schnittstelle.
  let area = level;
  const dungeons = new Map();
  let travel = null;
  const player = new Player({ scene, input, bus, colors: resolveColors(state.appearance) });
  const arrows = new Arrows(scene);
  const effects = new Effects(scene);
  const marker = new TargetMarker(scene);
  const enemyBars = new EnemyBars(document.getElementById('enemy-bars'));
  /** Aktueller Gegner, auf den sich die Figur ausrichtet. */
  let target = null;
  const damageNumbers = new DamageNumbers(document.getElementById('damage-numbers'));
  const hud = new Hud();
  const keyHelp = document.getElementById('keyhelp');
  keyHelp.insertAdjacentHTML('beforeend', keyHelpHtml());
  let keyHelpOn = false;
  const tpCam = new ThirdPersonCamera(camera);
  tpCam.sensitivity = MOUSE_SENSITIVITY * settings.sensitivity;
  const debug = new Debug(bus, fpsElement);

  // Zustand des Menüs und der Spielfigur.
  let selectRanged = false;
  let activeDialog = null;
  let shopName = null;
  let saveResult = null;
  let saveResultTimer = 0;
  let dead = false;
  let respawnTimer = 0;
  let autosaveTimer = 0;
  let currentRegion = null;
  const slotInfo = SLOT_IDS.map((id) => ({ id, savedAt: null }));

  const toast = (text) => hud.toast(text);

  /** Ausrüstung und Fertigkeiten aus dem Inventar in die Spielfigur übernehmen. */
  const syncLoadout = () => {
    const inv = state.inventory;
    const sk = state.skills;
    player.setLoadout({
      melee: inv.meleeKind(),
      meleeDamage: inv.meleeDamage(),
      ranged: selectRanged && Boolean(inv.equipped.ranged),
      rangedDamage: inv.rangedDamage(),
      hasShield: Boolean(inv.equipped.shield),
      blockValue: inv.blockValue(),
      armor: inv.armorValue(),
      oneHandedMult: sk.oneHandedMult(),
      bowMult: sk.bowMult(),
      blockBonus: sk.blockBonus(),
      sneakSightMult: sk.sneakSightMult(),
    });
    player.outfit.apply(inv.equipped, itemsData);
    player.figure.recolor(resolveColors(state.appearance));
    player.stats.maxHp = sk.maxHp();
  };

  const gainXp = (skill, amount) => {
    if (!amount) return;
    if (state.skills.addXp(skill, amount)) {
      toast(`${SKILL_NAMES[skill]} steigt auf Stufe ${state.skills.level(skill)}`);
      syncLoadout();
    }
  };

  /** Beute würfeln, dem Beutel gutschreiben, Text für die Meldung zurückgeben. */
  const grantLoot = (tableId) => {
    const drop = rollLoot(lootData[tableId], Math.random);
    const inv = state.inventory;
    inv.gold += drop.gold;
    const names = drop.gold ? [`${drop.gold} Gold`] : [];
    for (const it of drop.items) {
      inv.add(it.id, it.count);
      names.push(`${itemsData[it.id].name}${it.count > 1 ? ` ×${it.count}` : ''}`);
    }
    return names;
  };

  const inDungeon = () => area !== level;

  const getDungeon = (id) => {
    if (!dungeons.has(id)) {
      const def = dungeonDefs.find((d) => d.id === id);
      const dungeon = new Dungeon({ scene, def, enemyData, state });
      dungeon.root.visible = false;
      dungeons.set(id, dungeon);
    }
    return dungeons.get(id);
  };

  /** Ort wechseln und die Figur dort hinstellen, Blick in Laufrichtung. */
  const moveTo = (next, to) => {
    area.root.visible = false;
    area = next;
    area.root.visible = true;
    arrows.clear();
    combat.reset();
    target = null;
    player.teleport({ ...to, groundY: area.groundAt(to.x, to.z) });
    tpCam.yaw = to.yaw + Math.PI;
    tpCam.initialized = false;
    currentRegion = null;
  };

  const enterDungeon = (id) => {
    const dungeon = getDungeon(id);
    dungeon.onPlayerRespawn();
    moveTo(dungeon, dungeon.spawn);
    toast(dungeon.name);
  };

  const leaveDungeon = () => {
    const door = level.entrances.find((e) => e.id === area.id);
    moveTo(level, door);
  };

  /** Kurz abblenden, dann wechseln. */
  const startTravel = (go) => {
    travel = { timer: TRAVEL_TIME, go };
    hud.setFade(true);
  };

  const onEnemyKilled = (enemy, { unaware, source }) => {
    state.registerKill(enemy.type);
    state.world.set(`defeated:${enemy.id}`, true);
    const messages = [];
    if (level.campDefeated() && !state.world.get('goblin_camp_cleared')) {
      state.world.set('goblin_camp_cleared', true);
      messages.push('Das Goblin-Lager ist geschlagen.');
    }
    if (inDungeon() && enemy.id === area.layout.bossId) {
      messages.push(`${enemy.name} ist besiegt. Das Siegel der Truhe ist gebrochen.`);
    }
    const names = grantLoot(enemy.config.loot);
    if (names.length) messages.push(`Beute: ${names.join(', ')}`);
    if (messages.length) toast(messages.join(' · '));
    gainXp(source === 'arrow' ? 'bow' : 'oneHanded', enemy.config.xp);
    if (unaware) gainXp('sneak', Math.ceil(enemy.config.xp / 2));
    state.refresh();
  };

  const combat = new CombatSystem({
    player,
    getEnemies: () => area.enemies,
    // Kisten gibt es nur auf der Insel.
    crates: { hitWithin: (...args) => (inDungeon() ? 0 : level.crates.hitWithin(...args)) },
    bus,
    game,
    effects,
    onKill: onEnemyKilled,
    onXp: gainXp,
  });

  bus.on('player:died', () => {
    dead = true;
    respawnTimer = RESPAWN_DELAY;
    hud.setFade(true);
  });
  bus.on('player:blocked', () => gainXp('block', 2));

  // Schadenszahlen: was man austeilt und was man einsteckt.
  const abovePlayer = () => {
    const p = player.position;
    return { x: p.x, y: p.y + 1.6, z: p.z };
  };
  bus.on('combat:hit', ({ at, damage, heavy }) =>
    damageNumbers.spawn(at, damage, heavy ? 'heavy' : 'hit'),
  );
  bus.on('combat:blocked', ({ at }) => damageNumbers.spawn(at, 'Geblockt', 'block'));
  bus.on('combat:evaded', ({ at }) => damageNumbers.spawn(at, 'Ausgewichen', 'block'));
  bus.on('combat:parried', () => damageNumbers.spawn(abovePlayer(), 'Parade!', 'block'));
  bus.on('player:damaged', ({ amount, blocked }) => {
    if (amount <= 0) return;
    const text = `−${Math.max(1, Math.round(amount))}${blocked ? ' (Block)' : ''}`;
    damageNumbers.spawn(abovePlayer(), text, 'hurt');
  });

  bus.on('player:shoot', ({ power }) => {
    const inv = state.inventory;
    if (inv.count('pfeil') < 1) {
      toast('Keine Pfeile dabei');
      return;
    }
    inv.remove('pfeil', 1);
    const dx = -Math.sin(tpCam.yaw);
    const dz = -Math.cos(tpCam.yaw);
    const speed = ARROW_SPEED * (0.55 + 0.45 * power);
    const p = player.position;
    const damage = Math.max(
      1,
      Math.round(inv.rangedDamage() * state.skills.bowMult() * (0.5 + 0.5 * power)),
    );
    // Mit Ziel fliegt der Pfeil zum Gegner, sonst geradeaus in Blickrichtung.
    const aim = target?.alive ? target : null;
    player.yaw = aim ? Math.atan2(aim.x - p.x, aim.z - p.z) : Math.atan2(dx, dz);
    const origin = {
      x: p.x + Math.sin(player.yaw) * 0.6,
      y: p.y + 1.3,
      z: p.z + Math.cos(player.yaw) * 0.6,
    };
    const velocity = aim
      ? aimVelocity(origin, { x: aim.x, y: aim.y + 1, z: aim.z }, speed, ARROW_GRAVITY)
      : { x: dx * speed, y: speed * 0.1, z: dz * speed };
    arrows.shoot(origin, new THREE.Vector3(velocity.x, velocity.y, velocity.z), damage);
  });

  // --- Dialog, Handel, Truhen, Erz und Pilze -------------------------------

  const sealed = (chest) => inDungeon() && chest.afterBoss && !area.bossDefeated;

  const openChest = (chest) => {
    if (sealed(chest)) {
      toast('Die Truhe ist versiegelt, solange der Wächter lebt.');
      return;
    }
    if (!chest.open()) return;
    bus.emit('chest:opened');
    state.world.set(`chest:${chest.id}`, true);
    const names = grantLoot(chest.lootId);
    toast(names.length ? `Beute: ${names.join(', ')}` : 'Die Truhe ist leer.');
    state.refresh();
  };

  const takePickup = (pickup) => {
    state.inventory.add(pickup.item, 1);
    state.world.set(`taken:${pickup.id}`, true);
    level.takePickup(pickup.id);
    toast(`${itemsData[pickup.item].name} aufgenommen`);
    state.refresh();
  };

  const collectKey = (key) => {
    takeKey(key, state);
    area.hideKey(key.id);
    bus.emit('dungeon:key');
    toast(`${itemsData[key.item].name} aufgenommen`);
    state.refresh();
  };

  const useLever = (lever) => {
    const { opened, missing } = pullLever(area.layout, lever, state.world);
    area.setLever(lever.id);
    opened.forEach((i) => area.openGate(i));
    bus.emit(opened.length ? 'dungeon:door' : 'dungeon:lever');
    if (opened.length) toast('Ein Gittertor öffnet sich.');
    else if (missing) toast('Etwas klickt. Noch ein Hebel fehlt.');
  };

  const useDoor = (door) => {
    if (!unlockDoor(door, area.def.keyItem, state)) {
      toast('Verschlossen. Hier fehlt ein Schlüssel.');
      return;
    }
    area.openDoor(door.id);
    bus.emit('dungeon:door');
    toast('Die Tür öffnet sich.');
  };

  const closeUi = () => {
    activeDialog = null;
    shopName = null;
    sound.stopSpeech();
    ui.close();
    input.capture();
  };

  const showDialog = () => {
    const cur = activeDialog.runner.current();
    ui.dialog({ speaker: activeDialog.npc.name, text: cur.text, choices: cur.choices });
    const file = speechKey(voiceData, activeDialog.npc.id, cur.text);
    sound.speak(`${import.meta.env.BASE_URL}audio/dialog/${file}.mp3`);
  };

  const openDialog = (npc) => {
    const dialog = dialogData[npc.id];
    if (!dialog) {
      toast(`${npc.name} hat im Moment nichts zu sagen.`);
      return;
    }
    activeDialog = { npc, runner: new DialogRunner(dialog, state, npc.id) };
    showDialog();
  };

  const chooseDialog = (index) => {
    if (!activeDialog) return;
    const { actions, done } = activeDialog.runner.choose(index);
    const shop = actions.find((a) => a.type === 'shop');
    if (shop) {
      activeDialog = null;
      openShop(shop.name);
      return;
    }
    if (done) closeUi();
    else showDialog();
  };

  const buyPrice = (id) => Math.ceil(itemsData[id].value * BUY_MARKUP);
  const sellPrice = (id) => Math.floor(itemsData[id].value * SELL_RATE);

  const showShop = () => {
    const def = shopData[shopName];
    const inv = state.inventory;
    const sell = [...inv.bag.entries()]
      .filter(([id, n]) => n > 0 && itemsData[id].type !== 'quest')
      .map(([id, n]) => ({ id, name: itemsData[id].name, count: n, price: sellPrice(id) }));
    ui.shop({
      title: def.title,
      gold: inv.gold,
      buy: def.items.map((id) => ({
        id,
        name: itemsData[id].name,
        price: buyPrice(id),
        stat: statText(itemsData[id]),
        compare: compareToEquipped(id, inv),
      })),
      sell,
    });
  };

  const openShop = (name) => {
    shopName = name;
    sound.stopSpeech();
    showShop();
  };

  const buy = (id) => {
    const inv = state.inventory;
    const price = buyPrice(id);
    if (inv.gold < price) {
      toast('Dafür reicht dein Gold nicht.');
      return;
    }
    inv.gold -= price;
    inv.add(id, 1);
    showShop();
  };

  const sell = (id) => {
    const inv = state.inventory;
    if (!inv.remove(id, 1)) return;
    inv.gold += sellPrice(id);
    showShop();
  };

  const showInventory = () => {
    const inv = state.inventory;
    const slots = Object.keys(SLOT_LABELS).map((slot) => {
      const def = inv.equipped[slot] ? itemsData[inv.equipped[slot]] : null;
      return {
        slot,
        label: SLOT_LABELS[slot],
        name: def?.name ?? null,
        stat: def ? statText(def) : '',
        rarity: def?.rarity,
      };
    });
    const bag = [...inv.bag.entries()]
      .filter(([, n]) => n > 0)
      .map(([id, n]) => {
        const def = itemsData[id];
        return {
          id,
          type: def.type,
          name: def.name,
          count: n,
          description: def.description,
          stat: statText(def),
          compare: compareToEquipped(id, inv),
          value: def.value,
          rarity: def.rarity,
          equipable: Boolean(slotFor(def)),
          usable: def.type === 'potion',
        };
      });
    ui.inventory({
      gold: inv.gold,
      hp: Math.ceil(player.stats.hp),
      maxHp: player.stats.maxHp,
      totals: combatTotals(inv, state.skills),
      slots,
      bag,
    });
  };

  const equip = (id) => {
    state.inventory.equip(id);
    syncLoadout();
    showInventory();
  };

  const unequip = (slot) => {
    state.inventory.unequip(slot);
    syncLoadout();
    showInventory();
  };

  const useItem = (id) => {
    const def = itemsData[id];
    if (def.type !== 'potion') return;
    if (player.stats.hp >= player.stats.maxHp) {
      toast('Du bist schon bei vollen Kräften.');
      return;
    }
    state.inventory.remove(id, 1);
    player.stats.heal(def.heal ?? 0);
    toast(`+${def.heal} Leben`);
    showInventory();
  };

  const showMap = () => {
    ui.map();
    // In einem Dungeon zeigt die Karte die Figur am Eingang.
    const at = inDungeon() ? level.entrances.find((e) => e.id === area.id) : player;
    const places = [
      ...level.entrances.map((e) => ({
        x: e.x,
        z: e.z,
        label: dungeonDefs.find((d) => d.id === e.id).name,
      })),
      { x: VILLAGE_CENTER.x, z: VILLAGE_CENTER.z, label: 'Dorf' },
      { x: HARBOR_CENTER.x, z: HARBOR_CENTER.z, label: 'Hafenstadt' },
      { x: worldData.camp.x, z: worldData.camp.z, label: 'Goblin-Lager' },
      ...REGIONS.filter((r) => r.id !== 'hafenstadt').map((r) => ({
        x: r.x,
        z: r.z,
        label: r.name,
      })),
    ];
    drawWorldMap(document.getElementById('map-canvas'), {
      exploration: state.exploration,
      player: { x: at.x, z: at.z },
      places,
    });
  };

  const showQuests = () => {
    const entries = [...state.quests.state.keys()].map((id) => ({
      title: questData[id].title,
      text: state.quests.textOf(id),
      done: state.quests.stageOf(id) === 'done',
    }));
    ui.quests(entries);
  };

  const showPause = () => ui.pause(slotInfo, saveResult);

  const showLook = () => {
    ui.look(
      LOOK_KEYS.map((key) => ({
        key,
        label: PALETTE_LABELS[key],
        color: PALETTES[key][state.appearance[key]],
      })),
    );
  };

  const refreshSlots = async () => {
    for (const slot of slotInfo) {
      const data = await readSave(slot.id).catch(() => undefined);
      slot.savedAt = data?.savedAt ?? null;
    }
    if (ui.current === 'pause') showPause();
  };

  const tabViews = {
    pause: showPause,
    inventory: showInventory,
    quests: showQuests,
    map: showMap,
    look: showLook,
    settings: () => ui.settings(settings),
    keys: () => ui.keys(),
  };

  /** Das Menüfenster auf einem Tab öffnen oder dorthin wechseln. */
  const openTab = (tab) => {
    tabViews[tab]();
    if (tab === 'pause') refreshSlots();
  };

  const saveTo = async (slot, quiet = false) => {
    try {
      const areaId = inDungeon() ? area.id : null;
      await writeSave(slot, buildSave(state, player, undefined, dayCycle.elapsed, areaId));
      if (!quiet) toast('Spielstand gespeichert');
      return true;
    } catch (err) {
      console.warn('Speichern fehlgeschlagen', err);
      if (!quiet) toast('Speichern hat nicht geklappt');
      return false;
    }
  };

  /** Speichern aus dem Menü: Ergebnis kurz am Speicherplatz zeigen. */
  const saveFromMenu = async (slot) => {
    const ok = await saveTo(slot);
    clearTimeout(saveResultTimer);
    saveResult = { slot, ok };
    await refreshSlots();
    saveResultTimer = setTimeout(() => {
      saveResult = null;
      if (ui.current === 'pause') showPause();
    }, 2000);
  };

  ui.onAction = (action, data) => {
    switch (action) {
      case 'choose':
        chooseDialog(Number(data.index));
        break;
      case 'buy':
        buy(data.id);
        break;
      case 'sell':
        sell(data.id);
        break;
      case 'equip':
        equip(data.id);
        break;
      case 'unequip':
        unequip(data.slot);
        break;
      case 'use':
        useItem(data.id);
        break;
      case 'tab':
        openTab(data.tab);
        break;
      case 'close':
        closeUi();
        break;
      case 'save':
        saveFromMenu(data.slot);
        break;
      case 'load':
        requestLoadAfterReload(data.slot);
        location.reload();
        break;
      case 'new':
        if (!window.confirm('Neu beginnen? Nicht gespeicherter Fortschritt geht verloren.')) break;
        requestLoadAfterReload(NEW_GAME);
        location.reload();
        break;
      case 'look':
        state.appearance = cycleLook(state.appearance, data.key, Number(data.step));
        syncLoadout();
        showLook();
        break;
      case 'sens':
        settings.sensitivity = Number(data.value);
        tpCam.sensitivity = MOUSE_SENSITIVITY * settings.sensitivity;
        saveSettings(settings);
        break;
      case 'volume':
        settings.volume = Number(data.value);
        sound.setVolume(settings.volume);
        saveSettings(settings);
        break;
      default:
        break;
    }
  };

  /** Nächstes Ding, mit dem E etwas tut. */
  const nearest = () => {
    const p = player.position;
    let best = null;
    let bestDist = Infinity;
    for (const it of area.interactables()) {
      if (it.kind === 'chest' && it.ref.opened) continue;
      const d = Math.hypot(it.x - p.x, it.z - p.z);
      if (d <= it.reach && d < bestDist) {
        best = it;
        bestDist = d;
      }
    }
    return best;
  };

  const promptFor = (it) => {
    switch (it.kind) {
      case 'npc':
        return `E  Mit ${it.ref.name} sprechen`;
      case 'chest':
        return sealed(it.ref) ? 'E  Versiegelte Truhe' : 'E  Truhe öffnen';
      case 'entrance':
        return `E  ${it.ref.label}`;
      case 'exit':
        return `E  ${it.ref.def.leaveLabel}`;
      case 'lever':
        return 'E  Hebel umlegen';
      case 'door':
        return state.inventory.count(area.def.keyItem)
          ? 'E  Tür aufschließen'
          : 'E  Verschlossene Tür';
      default:
        return `E  ${itemsData[it.ref.item].name} aufnehmen`;
    }
  };

  const interact = (it) => {
    const actions = {
      npc: () => openDialog(it.ref),
      chest: () => openChest(it.ref),
      pickup: () => takePickup(it.ref),
      entrance: () => startTravel(() => enterDungeon(it.id)),
      exit: () => startTravel(leaveDungeon),
      key: () => collectKey(it.ref),
      lever: () => useLever(it.ref),
      door: () => useDoor(it.ref),
    };
    actions[it.kind]();
  };

  /** Tasten für Menüs und Waffenwahl, auch wenn ein Menü offen ist. */
  const controls = () => {
    for (const code of MENU_CODES) {
      if (!input.wasPressed(code)) continue;
      const cmd = menuKey(ui.current, code);
      if (cmd?.type === 'open') openTab(cmd.tab);
      else if (cmd?.type === 'close') closeUi();
      else if (cmd?.type === 'help') keyHelpOn = !keyHelpOn;
    }
    if (ui.current === 'dialog') {
      for (let d = 1; d <= 9; d++) {
        if (!input.wasPressed(`Digit${d}`)) continue;
        const choice = activeDialog.runner.current().choices[d - 1];
        if (choice) chooseDialog(choice.index);
        break;
      }
    } else if (!ui.modal) {
      if (input.wasPressed('Digit1')) setRanged(false);
      if (input.wasPressed('Digit2')) setRanged(true);
      if (input.wasPressed('KeyE') && !travel && !dead) {
        const it = nearest();
        if (it) interact(it);
      }
    }
  };

  const setRanged = (on) => {
    selectRanged = on;
    player.setStowed(false);
    syncLoadout();
  };

  /** Quest-Markierungen über den Dorfbewohnern. */
  const updateMarks = () => {
    for (const npc of level.npcs) {
      let mark = 'none';
      for (const [qid, q] of Object.entries(questData)) {
        if (q.giver !== npc.id) continue;
        const stage = state.quests.stageOf(qid);
        if (stage === undefined) mark = mark === 'ready' ? mark : 'offer';
        else if (STAGES_READY.includes(stage)) mark = 'ready';
      }
      npc.setMark(mark);
    }
  };

  const drainQuestEvents = () => {
    while (questEvents.length) {
      const e = questEvents.shift();
      const title = questData[e.quest].title;
      if (e.type === 'started') toast(`Neue Aufgabe: ${title}`);
      else if (e.type === 'stage') toast(`Aufgabe aktualisiert: ${title}`);
      else if (e.type === 'completed') toast(`Aufgabe erledigt: ${title}`);
    }
  };

  const respawn = () => {
    dead = false;
    area.onPlayerRespawn();
    combat.reset();
    arrows.clear();
    player.respawn(area.spawn, state.skills.maxHp());
    if (inDungeon()) {
      player.yaw = area.spawn.yaw;
      tpCam.yaw = area.spawn.yaw + Math.PI;
      tpCam.initialized = false;
    }
    syncLoadout();
    hud.setFade(false);
    toast(inDungeon() ? 'Du erwachst am Eingang' : 'Du erwachst am Startpunkt');
  };

  // Startzustand: gespeicherte Figur oder Startpunkt.
  if (savedPlayer) {
    if (dungeonDefs.some((d) => d.id === savedPlayer.area)) enterDungeon(savedPlayer.area);
    // Stand aus einem Dungeon, den es nicht mehr gibt: zurück zum Start.
    const at = savedPlayer.area && !inDungeon() ? level.spawn : savedPlayer;
    player.respawn({ x: at.x, z: at.z, groundY: area.groundAt(at.x, at.z) }, state.skills.maxHp());
    player.yaw = savedPlayer.yaw;
    tpCam.yaw = savedPlayer.yaw + Math.PI;
    player.stats.hp = Math.max(1, Math.min(savedPlayer.hp, player.stats.maxHp));
  } else {
    player.respawn(level.spawn, state.skills.maxHp());
  }
  syncLoadout();
  if (savedPlayer) toast('Spielstand geladen');
  else if (loadFailed) toast('Kein Spielstand gefunden');

  // --- Systeme in Reihenfolge ----------------------------------------------

  game.addSystem({
    update(dt) {
      controls();
      if (travel && !ui.modal) {
        travel.timer -= dt;
        if (travel.timer <= 0) {
          travel.go();
          travel = null;
          if (!dead) hud.setFade(false);
        }
      } else if (!ui.modal) {
        const p = player.position;
        const enemyNear = area.enemies.some(
          (e) => e.alive && Math.hypot(e.x - p.x, e.z - p.z) < ENEMY_NEAR_RANGE,
        );
        target = pickTarget({
          from: player.position,
          look: { x: -Math.sin(tpCam.yaw), z: -Math.cos(tpCam.yaw) },
          enemies: area.enemies,
          colliders: area.colliders,
          current: target,
          ranged: player.loadout.ranged,
        });
        player.update(dt, {
          target,
          cameraYaw: tpCam.yaw,
          enemyNear,
          colliders: area.colliders,
          groundAt: area.groundAt,
          isWater: area.isWater,
        });
        if (inDungeon()) {
          const trap = area.update(dt, player.position);
          if (trap) {
            const result = player.takeDamage(trap.damage, trap, { blockable: false });
            if (result.hit) effects.addShake(0.4);
          }
        }
        area.updateEnemies(dt, {
          player: player.position,
          playerDead: player.stats.isDead,
          stealth: { sneaking: player.sneaking, noisy: player.noisy },
          sneakMult: state.skills.sneakSightMult(),
        });
        combat.update(dt);
        arrows.update(dt, {
          targets: () => area.enemies,
          groundAt: area.groundAt,
          colliders: area.colliders,
          onHit: (enemy, damage) =>
            combat.hitEnemy(enemy, damage, { source: 'arrow', from: player.position }),
        });
      }
      for (const npc of area.npcs) npc.update(dt, player.position);
      for (const chest of area.chests) chest.update(dt);
    },
  });

  game.addSystem({
    update(dt) {
      physics.step(dt);
      level.crates.sync();
    },
  });

  game.addSystem({
    update(dt) {
      tpCam.update(dt, {
        focus: player.position,
        colliders: area.colliders,
        groundAt: area.groundAt,
        shake: effects.shakeOffset,
        mouse: { dx: input.mouseDelta.x, dy: input.mouseDelta.y, locked: input.locked },
      });
      effects.update(dt);
      marker.update(target?.alive && !dead ? target : null);
      enemyBars.update({
        // Im Menü und beim Tod bleiben die Anzeigen weg.
        enemies: ui.modal || dead ? [] : area.enemies,
        player: player.position,
        target,
        camera,
      });
      damageNumbers.update(dt, camera, !ui.modal);
      hud.update(player.stats, state.inventory.gold);
      hud.tick(dt);
      // Die Zeit läuft nicht, solange ein Menü offen ist.
      if (!ui.modal) dayCycle.advance(dt);
      // Ruinen unter freiem Himmel folgen der Tageszeit, Höhlen nicht.
      const lighting = lightingAt(dayCycle.hour);
      const cave = inDungeon() && !area.theme.outdoor;
      if (cave) applyAmbience(env, scene, area.theme);
      else applyLighting(env, scene, lighting);
      followSun(env, player.position, lighting.sunPosition);
      windTime.value += dt;
      env.sky.follow(camera, windTime.value);
      if (!inDungeon()) level.updateNature(dt, { focus: player.position, night: lighting.night });
      sound.ambient(dt, {
        night: lighting.night,
        indoors: cave,
        coast: inDungeon() ? 0 : THREE.MathUtils.smoothstep(Math.hypot(player.x, player.z), 55, 90),
      });
      hud.setClock(dayCycle.clockText());
      // Die Umgebung der Figur wird aufgedeckt (Nebel des Unentdeckten).
      if (!dead && !inDungeon()) state.exploration.reveal(player.x, player.z);
      // Beim Betreten einer Region kurz ihren Namen zeigen.
      const region = inDungeon() ? null : regionAt(player.x, player.z);
      if (region?.id !== currentRegion?.id) {
        currentRegion = region;
        if (region) hud.toast(region.name);
      }

      updateMarks();
      drainQuestEvents();
      const near = !ui.modal ? nearest() : null;
      hud.setPrompt(near ? promptFor(near) : null);
      // Im Menü steht die Tastenhilfe im Tab, die Einblendung macht so lange Platz.
      keyHelp.hidden = !keyHelpOn || ui.modal;

      if (dead) {
        respawnTimer -= dt;
        if (respawnTimer <= 0) respawn();
      } else if (!ui.modal) {
        autosaveTimer += dt;
        if (autosaveTimer >= AUTOSAVE_INTERVAL) {
          autosaveTimer = 0;
          saveTo('auto', true);
        }
      }
    },
  });

  // Debug-Panel und Physik-Linien (nur Anzeige, keine Simulation).
  const debugLines = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false }),
  );
  debugLines.frustumCulled = false;
  debugLines.renderOrder = 999;
  debugLines.visible = false;
  scene.add(debugLines);
  game.addSystem({
    update() {},
    render() {
      debug.update();
      debugLines.visible = debug.params.physicsDebug;
      if (debugLines.visible) {
        const { vertices, colors } = physics.debugBuffers();
        debugLines.geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
        debugLines.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
      }
    },
    dispose() {
      debug.dispose();
    },
  });

  game.start();
  if (showStartMenu) openTab('pause');
  window.__game = game; // für Konsole und Tests
  window.__level = level;
  window.__area = () => area;
  window.__enterDungeon = enterDungeon;
  window.__player = player;
  window.__state = state;
  window.__sound = sound;
  window.__cam = tpCam;
}

boot().catch((err) => {
  console.error(err);
  const hint = document.getElementById('hint');
  if (hint) hint.textContent = `Fehler beim Start: ${err.message}`;
});
