/* Задания, ежедневные цели, открытия и цели мета-прогресса. */
(function () {
  'use strict';
  var G = window.G = window.G || {};
  var Pr = G.progress = {};

  /* Достижения с уровнями. target — порог для tier (0-based). */
  var QUESTS = G.QUESTS = [
    { id: 'kills', targets: [50, 200, 500, 1500, 5000], rewards: [15, 30, 50, 80, 120] },
    { id: 'wave', targets: [5, 10, 15, 20, 30], rewards: [20, 35, 50, 80, 120] },
    { id: 'boss0', targets: [1, 3, 10], rewards: [25, 40, 80] },
    { id: 'boss1', targets: [1, 3, 10], rewards: [30, 50, 90] },
    { id: 'boss2', targets: [1, 3, 10], rewards: [35, 55, 100] },
    { id: 'boss3', targets: [1, 3, 10], rewards: [40, 60, 120] },
    { id: 'level', targets: [5, 10, 15, 20], rewards: [20, 35, 55, 80] },
    { id: 'evo', targets: [1, 3, 6], rewards: [30, 50, 100] },
    { id: 'noHit', targets: [1, 3, 8], rewards: [40, 70, 120] },
    { id: 'runs', targets: [3, 10, 25, 50], rewards: [15, 30, 60, 100] },
    { id: 'pearls', targets: [100, 400, 1000, 3000], rewards: [20, 40, 70, 120] },
    { id: 'combo', targets: [25, 50, 100], rewards: [20, 40, 80] },
    { id: 'heroBronya', targets: [1], rewards: [40] },
    { id: 'heroIskra', targets: [1], rewards: [50] },
    { id: 'zones', targets: [1, 2, 3, 4], rewards: [25, 40, 60, 100] },
    { id: 'chest', targets: [3, 10, 25], rewards: [20, 40, 80] },
    { id: 'dash', targets: [20, 100, 400], rewards: [15, 30, 60] },
    { id: 'revive', targets: [1, 5], rewards: [15, 40] },
    { id: 'endless', targets: [1, 5], rewards: [40, 80] },
    { id: 'allMeta', targets: [1], rewards: [150] }
  ];

  /* Пул ежедневных заданий: type + target + reward. */
  var DAILY_POOL = [
    { type: 'kills', target: 80, reward: 25 },
    { type: 'kills', target: 150, reward: 40 },
    { type: 'wave', target: 5, reward: 25 },
    { type: 'wave', target: 10, reward: 40 },
    { type: 'boss', target: 1, reward: 35 },
    { type: 'level', target: 6, reward: 25 },
    { type: 'level', target: 10, reward: 40 },
    { type: 'pearls', target: 40, reward: 25 },
    { type: 'pearls', target: 80, reward: 40 },
    { type: 'combo', target: 20, reward: 30 },
    { type: 'chest', target: 1, reward: 30 },
    { type: 'dash', target: 15, reward: 20 }
  ];

  var ZONE_BONUS = [0, 0.25, 0.5, 0.75];
  var WEAPON_UNLOCK = { star: 1, beam: 2 }; // после стража зоны N (1-based index of cleared zone)
  var EVO = G.EVO = [
    { id: 'foam', w: 'bubble', p: 'haste' },
    { id: 'crown', w: 'orbs', p: 'armor' },
    { id: 'supernova', w: 'nova', p: 'vital' },
    { id: 'storm', w: 'chain', p: 'crit' },
    { id: 'rain', w: 'star', p: 'might' },
    { id: 'twin', w: 'beam', p: 'swift' }
  ];

  function dayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function hash(s) {
    var h = 2166136261 >>> 0, i;
    for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  Pr.zoneBonus = function (z) { return ZONE_BONUS[z] || 0; };
  Pr.weaponUnlockZone = function (id) { return WEAPON_UNLOCK[id]; };
  Pr.evoList = function () { return EVO; };

  Pr.migrate = function (s) {
    if (!s.stats) {
      s.stats = {
        kills: s.kills || 0, bosses: { 0: 0, 1: 0, 2: 0, 3: 0 },
        maxLevel: 1, evo: 0, noHitBoss: 0, zoneByHero: {},
        pearlsEarned: 0, chests: 0, dashes: 0, revives: 0, endless: 0, maxCombo: 0
      };
    }
    if (s.zone === undefined || s.zone === null) {
      s.zone = Math.min(3, Math.floor((s.best || 0) / 5));
    }
    if (!s.weapons) s.weapons = { bubble: 1, orbs: 1, nova: 1, chain: 1, star: s.zone >= 1 ? 1 : 0, beam: s.zone >= 2 ? 1 : 0 };
    if (!s.quests) s.quests = {};
    if (!s.claimed) s.claimed = {};
    if (!s.daily) s.daily = { day: '', ids: [], prog: [0, 0, 0], claimed: [0, 0, 0], bonus: 0 };
    if (s.tut === undefined) s.tut = s.runs > 0 ? 1 : 0;
    if (s.seenHeroes === undefined) s.seenHeroes = s.runs > 0 ? 1 : 0;
    if (s.seenQuests === undefined) s.seenQuests = s.runs > 0 ? 1 : 0;
    if (s.v < 2) s.v = 2;
    Pr.ensureDaily(s);
    return s;
  };

  Pr.ensureDaily = function (s) {
    var day = dayKey(), d = s.daily, i, pool, used, idx, h;
    if (d.day === day && d.ids && d.ids.length === 3) return d;
    h = hash(day + '|lumi');
    pool = DAILY_POOL.slice();
    used = [];
    for (i = 0; i < 3 && pool.length; i++) {
      idx = h % pool.length;
      used.push(pool[idx]);
      pool.splice(idx, 1);
      h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    }
    s.daily = { day: day, ids: used.map(function (x) { return x.type + ':' + x.target + ':' + x.reward; }), prog: [0, 0, 0], claimed: [0, 0, 0], bonus: 0 };
    return s.daily;
  };

  Pr.parseDaily = function (id) {
    var p = String(id).split(':');
    return { type: p[0], target: +p[1], reward: +p[2] };
  };

  Pr.questValue = function (s, q) {
    var st = s.stats;
    switch (q.id) {
      case 'kills': return st.kills || 0;
      case 'wave': return s.best || 0;
      case 'boss0': return (st.bosses && st.bosses[0]) || 0;
      case 'boss1': return (st.bosses && st.bosses[1]) || 0;
      case 'boss2': return (st.bosses && st.bosses[2]) || 0;
      case 'boss3': return (st.bosses && st.bosses[3]) || 0;
      case 'level': return st.maxLevel || 1;
      case 'evo': return st.evo || 0;
      case 'noHit': return st.noHitBoss || 0;
      case 'runs': return s.runs || 0;
      case 'pearls': return st.pearlsEarned || 0;
      case 'combo': return st.maxCombo || 0;
      case 'heroBronya': return s.heroes && s.heroes.bronya ? 1 : 0;
      case 'heroIskra': return s.heroes && s.heroes.iskra ? 1 : 0;
      case 'zones': return (s.zone || 0) + ((s.best || 0) >= 20 ? 1 : 0);
      case 'chest': return st.chests || 0;
      case 'dash': return st.dashes || 0;
      case 'revive': return st.revives || 0;
      case 'endless': return st.endless || 0;
      case 'allMeta': {
        var m = s.meta || {}, ok = 1, k;
        for (k in m) if ((m[k] || 0) < G.META_COST.length) ok = 0;
        return ok;
      }
      default: return 0;
    }
  };

  Pr.questTier = function (s, q) {
    var v = Pr.questValue(s, q), t = 0, i;
    for (i = 0; i < q.targets.length; i++) if (v >= q.targets[i]) t = i + 1;
    return t;
  };

  Pr.claimableQuests = function (s) {
    var out = [], i, q, tier, claimed;
    for (i = 0; i < QUESTS.length; i++) {
      q = QUESTS[i];
      tier = Pr.questTier(s, q);
      claimed = s.claimed[q.id] || 0;
      if (tier > claimed) out.push({ q: q, from: claimed, to: tier });
    }
    return out;
  };

  Pr.claimQuest = function (s, id) {
    var q, i, tier, claimed, reward = 0;
    for (i = 0; i < QUESTS.length; i++) if (QUESTS[i].id === id) { q = QUESTS[i]; break; }
    if (!q) return 0;
    tier = Pr.questTier(s, q);
    claimed = s.claimed[id] || 0;
    for (i = claimed; i < tier; i++) reward += q.rewards[i] || 0;
    s.claimed[id] = tier;
    s.pearls += reward;
    return reward;
  };

  Pr.claimableDaily = function (s) {
    Pr.ensureDaily(s);
    var d = s.daily, out = [], i, info;
    for (i = 0; i < 3; i++) {
      info = Pr.parseDaily(d.ids[i]);
      if (!d.claimed[i] && (d.prog[i] || 0) >= info.target) out.push(i);
    }
    return out;
  };

  Pr.claimDaily = function (s, idx) {
    Pr.ensureDaily(s);
    var d = s.daily, info, reward = 0, i, all = true;
    if (idx < 0 || idx > 2 || d.claimed[idx]) return 0;
    info = Pr.parseDaily(d.ids[idx]);
    if ((d.prog[idx] || 0) < info.target) return 0;
    d.claimed[idx] = 1;
    reward = info.reward;
    s.pearls += reward;
    for (i = 0; i < 3; i++) if (!d.claimed[i]) all = false;
    if (all && !d.bonus) {
      d.bonus = 1;
      reward += 40;
      s.pearls += 40;
    }
    return reward;
  };

  /* mode: 'add' (по умолчанию) или 'max' — для «дойти до волны/уровня» и серии. */
  Pr.addDailyProg = function (s, type, amount, mode) {
    Pr.ensureDaily(s);
    var d = s.daily, i, info, cur;
    for (i = 0; i < 3; i++) {
      info = Pr.parseDaily(d.ids[i]);
      if (info.type !== type) continue;
      cur = d.prog[i] || 0;
      if (mode === 'max') d.prog[i] = Math.min(info.target, Math.max(cur, amount));
      else d.prog[i] = Math.min(info.target, cur + amount);
    }
  };

  /* Применяет итоги забега к статистике и ежедневным заданиям. Возвращает список открытий. */
  Pr.applyRun = function (s, run) {
    var st = s.stats, unlocks = [], zi, nextZone, hero;
    st.kills += run.kills || 0;
    st.pearlsEarned += run.pearls || 0;
    st.chests += run.chests || 0;
    st.dashes += run.dashes || 0;
    if (run.revived) st.revives++;
    if (run.endless) st.endless++;
    if ((run.maxLevel || 1) > st.maxLevel) st.maxLevel = run.maxLevel;
    if ((run.maxCombo || 0) > st.maxCombo) st.maxCombo = run.maxCombo;
    st.evo += run.evoCount || 0;
    st.noHitBoss += run.noHitBoss || 0;
    if (run.bosses) {
      for (zi = 0; zi < 4; zi++) st.bosses[zi] = (st.bosses[zi] || 0) + (run.bosses[zi] || 0);
    }
    if (run.clearedZone >= 0) {
      nextZone = Math.min(3, run.clearedZone + 1);
      if (nextZone > (s.zone || 0)) {
        s.zone = nextZone;
        unlocks.push({ kind: 'zone', id: nextZone });
      }
      if (!s.weapons.star) { s.weapons.star = 1; unlocks.push({ kind: 'weapon', id: 'star' }); }
      if (run.clearedZone >= 1 && !s.weapons.beam) { s.weapons.beam = 1; unlocks.push({ kind: 'weapon', id: 'beam' }); }
      if (!s.heroes.bronya) { s.heroes.bronya = 1; unlocks.push({ kind: 'hero', id: 'bronya' }); }
      if (run.clearedZone >= 2 && !s.heroes.iskra) { s.heroes.iskra = 1; unlocks.push({ kind: 'hero', id: 'iskra' }); }
      hero = run.hero || s.hero;
      if (!st.zoneByHero[hero]) st.zoneByHero[hero] = 0;
      if (run.clearedZone + 1 > st.zoneByHero[hero]) st.zoneByHero[hero] = run.clearedZone + 1;
    }
    Pr.addDailyProg(s, 'kills', run.kills || 0);
    Pr.addDailyProg(s, 'wave', run.wave || 0, 'max');
    Pr.addDailyProg(s, 'boss', (run.bosses && (run.bosses[0] + run.bosses[1] + run.bosses[2] + run.bosses[3])) || 0);
    Pr.addDailyProg(s, 'level', run.maxLevel || 0, 'max');
    Pr.addDailyProg(s, 'pearls', Math.floor(run.pearls || 0));
    Pr.addDailyProg(s, 'combo', run.maxCombo || 0, 'max');
    Pr.addDailyProg(s, 'chest', run.chests || 0);
    Pr.addDailyProg(s, 'dash', run.dashes || 0);
    return unlocks;
  };

  /* Сила — сумма уровней постоянных улучшений; по ней подсказываем, готов ли игрок к зоне. */
  var ZONE_REC = [0, 6, 15, 25];
  Pr.power = function (s) {
    var i, sum = 0;
    for (i = 0; i < G.META.length; i++) sum += s.meta[G.META[i].id] || 0;
    return sum;
  };
  Pr.zoneRec = function (z) { return ZONE_REC[z] || 0; };

  Pr.nextGoal = function (s) {
    var i, m, lv, cost, best = null, bestLv = 99;
    // самое дешёвое улучшение: игрок видит близкую цель, а не десять уровней одной характеристики подряд
    for (i = 0; i < G.META.length; i++) {
      m = G.META[i];
      lv = s.meta[m.id] || 0;
      if (lv < G.META_COST.length && lv < bestLv) { best = m; bestLv = lv; }
    }
    if (best) {
      cost = G.META_COST[bestLv];
      return { kind: 'meta', id: best.id, cost: cost, need: Math.max(0, cost - Math.floor(s.pearls)), nameKey: 'm_' + best.id, lv: bestLv + 1 };
    }
    if (!s.heroes.bronya) return { kind: 'hero', id: 'bronya', cost: G.HEROES.bronya.price, need: Math.max(0, G.HEROES.bronya.price - Math.floor(s.pearls)), nameKey: 'h_bronya' };
    if (!s.heroes.iskra) return { kind: 'hero', id: 'iskra', cost: G.HEROES.iskra.price, need: Math.max(0, G.HEROES.iskra.price - Math.floor(s.pearls)), nameKey: 'h_iskra' };
    return null;
  };

  Pr.canAffordMeta = function (s) {
    var i, m, lv;
    for (i = 0; i < G.META.length; i++) {
      m = G.META[i];
      lv = s.meta[m.id] || 0;
      if (lv < G.META_COST.length && s.pearls >= G.META_COST[lv]) return true;
    }
    return false;
  };

  Pr.hasClaimable = function (s) {
    return Pr.claimableQuests(s).length > 0 || Pr.claimableDaily(s).length > 0;
  };

  Pr.readyEvo = function (P) {
    var i, e, list = [];
    for (i = 0; i < EVO.length; i++) {
      e = EVO[i];
      if (P.evo[e.id]) continue;
      if (weaponMax(P, e.w) && (P.p[e.p] || 0) > 0) list.push(e);
    }
    return list;
  };

  function weaponMax(P, id) {
    var i, u;
    for (i = 0; i < G.UPGRADES.length; i++) {
      u = G.UPGRADES[i];
      if (u.id === id) return (P.w[id] || 0) >= u.max;
    }
    return false;
  }
  Pr.weaponMax = weaponMax;
})();
