/* Интерфейс: экраны, HUD, магазин, герои, задания, карточки усилений. */
(function () {
  'use strict';
  var G = window.G, t = G.t, A = G.art;
  var ui = G.ui = {};

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined) e.textContent = txt;
    return e;
  }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  var SVG = {
    pause: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>',
    sfx: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.6 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="#cdefff" stroke-width="2" stroke-linecap="round"/></svg>',
    music: '<svg viewBox="0 0 24 24"><path d="M9 18V6l11-2v12" fill="none" stroke="#cdefff" stroke-width="2" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="3"/><circle cx="17.5" cy="16" r="3"/></svg>'
  };

  var SCREENS = {
    boot: ['scr-load'], menu: ['scr-menu'], shop: ['scr-shop'], heroes: ['scr-heroes'], help: ['scr-help'],
    intro: ['scr-intro'], zones: ['scr-zones'], quests: ['scr-quests'], unlock: ['scr-unlock'],
    playing: ['hud'], paused: ['hud', 'scr-pause'], levelup: ['hud', 'scr-levelup'], zone: ['hud', 'scr-zone'],
    revive: ['hud', 'scr-revive'], results: ['scr-results'], victory: ['hud', 'scr-victory'], chest: ['hud', 'scr-levelup']
  };
  var ALL = ['scr-load', 'hud', 'scr-menu', 'scr-shop', 'scr-heroes', 'scr-help', 'scr-intro', 'scr-zones',
    'scr-quests', 'scr-unlock', 'scr-pause', 'scr-levelup', 'scr-zone', 'scr-revive', 'scr-results', 'scr-victory'];

  ui.show = function (state) {
    var on = SCREENS[state] || [], i;
    for (i = 0; i < ALL.length; i++) {
      var node = $(ALL[i]);
      if (!node) continue;
      if (on.indexOf(ALL[i]) >= 0) node.classList.add('on'); else node.classList.remove('on');
    }
    if (state === 'menu') ui.refreshMenu();
    if (state === 'shop') ui.buildShop();
    if (state === 'heroes') ui.buildHeroes();
    if (state === 'quests') ui.buildQuests();
    if (state === 'zones') ui.buildZones();
  };
  ui.topScreen = function () {
    for (var i = ALL.length - 1; i >= 0; i--) if (ALL[i] !== 'hud' && $(ALL[i]) && $(ALL[i]).classList.contains('on')) return $(ALL[i]);
    return null;
  };

  ui.init = function () {
    $('btnPause').innerHTML = SVG.pause;
    $('btnSfx').innerHTML = $('btnSfx2').innerHTML = SVG.sfx;
    $('btnMusic').innerHTML = $('btnMusic2').innerHTML = SVG.music;
    if (G.platform.isMobile) document.body.classList.add('touch');
    ui.applyLang();
  };

  ui.applyLang = function () {
    var nodes = document.querySelectorAll('[data-t]'), i;
    for (i = 0; i < nodes.length; i++) nodes[i].textContent = t(nodes[i].getAttribute('data-t'));
    $('logoA').textContent = t('logoA'); $('logoB').textContent = t('logoB');
    $('btnLang').textContent = G.lang.toUpperCase();
    $('dashTxt').textContent = t('dash');
    document.title = t('title');
    document.documentElement.lang = G.lang;
    hc = {};
    ui.refreshMenu();
  };

  function showDot(id, on) {
    var n = $(id); if (n) n.classList.toggle('on', !!on);
  }

  ui.refreshMenu = function () {
    var s = G.save, i, dots, d, done = 0, reefLit;
    if (G.progress) G.progress.ensureDaily(s);
    $('menuBest').textContent = t('best', s.best);
    $('menuPearls').textContent = $('shopPearls') ? ($('shopPearls').textContent = Math.floor(s.pearls)) : Math.floor(s.pearls);
    if ($('heroPearls')) $('heroPearls').textContent = Math.floor(s.pearls);
    if ($('questPearls')) $('questPearls').textContent = Math.floor(s.pearls);
    $('btnSfx').classList.toggle('off', !s.sfx); $('btnSfx2').classList.toggle('off', !s.sfx);
    $('btnMusic').classList.toggle('off', !s.music); $('btnMusic2').classList.toggle('off', !s.music);

    // сколько зон пройдено: по рекорду волны и по сохранённому чекпоинту
    reefLit = Math.min(4, Math.max(s.zone || 0, Math.floor((s.best || 0) / 5)));
    $('reefLabel').textContent = t('reefLit', reefLit);
    dots = $('reefDots'); dots.innerHTML = '';
    for (i = 0; i < 4; i++) dots.appendChild(el('i', i < reefLit ? 'on' : ''));

    d = s.daily;
    if (d && d.claimed) for (i = 0; i < 3; i++) if (d.claimed[i]) done++;
    $('menuDaily').textContent = t('dailyProg', done);

    var showExtra = s.runs > 0 || s.seenHeroes;
    if ($('btnQuests')) $('btnQuests').style.display = (showExtra || s.seenQuests) ? '' : 'none';
    if ($('btnHeroes')) $('btnHeroes').style.display = showExtra ? '' : 'none';
    if ($('btnInvite')) $('btnInvite').style.display = (G.platform.canSocial && G.platform.canSocial()) ? '' : 'none';

    showDot('dotShop', G.progress && G.progress.canAffordMeta(s));
    showDot('dotQuests', G.progress && G.progress.hasClaimable(s));
    showDot('dotHeroes', !s.seenHeroes && showExtra);
  };

  ui.buildZones = function () {
    var list = $('zoneList'), s = G.save, maxZ = s.zone || 0, i, card, bonus, unlocked, power, rec;
    list.innerHTML = '';
    power = G.progress.power(s);
    for (i = 0; i <= 3; i++) {
      unlocked = i <= maxZ;
      bonus = G.progress ? Math.round(G.progress.zoneBonus(i) * 100) : 0;
      rec = G.progress.zoneRec(i);
      card = el('button', 'zone-card' + (unlocked ? '' : ' locked') + (i === 0 ? ' cur' : ''));
      card.appendChild(A.icon('zone', 96));
      var txt = el('div', 'zt');
      txt.appendChild(el('h3', '', t('zone' + i)));
      txt.appendChild(el('p', '', unlocked ? (bonus ? t('zoneBonus', bonus) : t('zoneBonus0')) : t('zoneLocked')));
      if (rec > 0) txt.appendChild(el('p', 'zpow' + (power < rec ? ' weak' : ''), t('zonePower', power, rec)));
      card.appendChild(txt);
      if (unlocked) {
        (function (z) {
          card.onclick = function () { if (ui.onZone) ui.onZone(z); };
        })(i);
      } else card.disabled = true;
      list.appendChild(card);
    }
  };

  ui.buildShop = function () {
    var list = $('shopList'), s = G.save, keep = list.scrollTop;
    list.innerHTML = '';
    $('shopPower').textContent = t('powerLbl', G.progress.power(s));
    G.META.forEach(function (m) {
      var lv = s.meta[m.id] || 0, max = G.META_COST.length, cost = G.META_COST[lv];
      var row = el('div', 'item'), info = el('div', 'info'), pips = el('div', 'pips'), i, b;
      row.appendChild(A.icon(m.icon, 96));
      info.appendChild(el('h3', '', t('m_' + m.id)));
      info.appendChild(el('p', '', t('md_' + m.id)));
      for (i = 0; i < max; i++) pips.appendChild(el('i', i < lv ? 'on' : ''));
      info.appendChild(pips);
      row.appendChild(info);
      if (lv >= max) b = el('button', 'buy max', t('max'));
      else {
        b = el('button', 'buy' + (s.pearls >= cost ? '' : ' no'));
        b.appendChild(el('i', 'pearl')); b.appendChild(document.createTextNode(cost));
        b.onclick = function () {
          if (s.pearls < cost) { G.audio.sfx('deny'); return; }
          s.pearls -= cost; s.meta[m.id] = lv + 1;
          G.persist(); G.audio.sfx('buy');
          ui.refreshMenu(); ui.buildShop();
        };
      }
      row.appendChild(b);
      list.appendChild(row);
    });
    list.scrollTop = keep;
  };

  ui.buildHeroes = function () {
    var list = $('heroList'), s = G.save;
    s.seenHeroes = 1; G.persist();
    list.innerHTML = '';
    G.HERO_ORDER.forEach(function (id) {
      var h = G.HEROES[id], owned = !!s.heroes[id], cur = s.hero === id;
      var card = el('div', 'hero' + (cur ? ' cur' : '')), txt = el('div', 'ht'), b;
      card.appendChild(A.portrait(id, 160));
      txt.appendChild(el('h3', '', t('h_' + id)));
      txt.appendChild(el('p', '', t('hd_' + id)));
      txt.appendChild(el('div', 'st', t('hp') + ' ' + h.hp + ' · ' + t('speed') + ' ' + h.spd));
      if (!owned && id === 'bronya') txt.appendChild(el('p', '', t('unlockBronya')));
      if (!owned && id === 'iskra') txt.appendChild(el('p', '', t('unlockIskra')));
      card.appendChild(txt);
      if (cur) b = el('button', 'buy cur', t('selected'));
      else if (owned) {
        b = el('button', 'buy sel', t('select'));
        b.onclick = function () { s.hero = id; G.persist(); G.audio.sfx('click'); ui.buildHeroes(); if (ui.onHero) ui.onHero(id); };
      } else {
        b = el('button', 'buy' + (s.pearls >= h.price ? '' : ' no'));
        b.appendChild(el('i', 'pearl')); b.appendChild(document.createTextNode(h.price));
        b.onclick = function () {
          if (s.pearls < h.price) { G.audio.sfx('deny'); return; }
          s.pearls -= h.price; s.heroes[id] = 1; s.hero = id;
          G.persist(); G.audio.sfx('buy');
          ui.refreshMenu(); ui.buildHeroes(); if (ui.onHero) ui.onHero(id);
        };
      }
      card.appendChild(b);
      list.appendChild(card);
    });
  };

  ui.buildQuests = function () {
    var s = G.save, daily = $('dailyList'), list = $('questList'), i, info, row, bar, b, claimable, q, tier, claimed, v, tgt, reward;
    s.seenQuests = 1; G.persist();
    G.progress.ensureDaily(s);
    daily.innerHTML = '';
    for (i = 0; i < 3; i++) {
      info = G.progress.parseDaily(s.daily.ids[i]);
      row = el('div', 'item');
      row.appendChild(A.icon('quest', 72));
      var infoEl = el('div', 'info');
      infoEl.appendChild(el('h3', '', t('dq_' + info.type, info.target)));
      bar = el('div', 'qbar'); bar.appendChild(el('i', ''));
      bar.firstChild.style.transform = 'scaleX(' + clamp01((s.daily.prog[i] || 0) / info.target) + ')';
      infoEl.appendChild(bar);
      infoEl.appendChild(el('p', '', Math.min(info.target, s.daily.prog[i] || 0) + ' / ' + info.target));
      row.appendChild(infoEl);
      if (s.daily.claimed[i]) b = el('button', 'buy max', t('claimed'));
      else if ((s.daily.prog[i] || 0) >= info.target) {
        b = el('button', 'buy', t('claim') + ' ' + info.reward);
        (function (idx) {
          b.onclick = function () {
            var r = G.progress.claimDaily(s, idx);
            if (r) { G.audio.sfx('claim'); G.persist(); ui.refreshMenu(); ui.buildQuests(); }
          };
        })(i);
      } else b = el('button', 'buy no', info.reward);
      row.appendChild(b);
      daily.appendChild(row);
    }
    list.innerHTML = '';
    G.QUESTS.forEach(function (q) {
      tier = G.progress.questTier(s, q);
      claimed = s.claimed[q.id] || 0;
      v = G.progress.questValue(s, q);
      tgt = q.targets[Math.min(tier, q.targets.length - 1)];
      if (tier < q.targets.length) tgt = q.targets[tier] || q.targets[q.targets.length - 1];
      else tgt = q.targets[q.targets.length - 1];
      reward = 0;
      for (i = claimed; i < tier; i++) reward += q.rewards[i] || 0;
      row = el('div', 'item');
      row.appendChild(A.icon('quest', 72));
      var ie = el('div', 'info');
      ie.appendChild(el('h3', '', t('q_' + q.id) + (tier ? ' · ' + tier + '/' + q.targets.length : '')));
      ie.appendChild(el('p', '', Math.min(v, tgt) + ' / ' + tgt));
      row.appendChild(ie);
      if (reward > 0) {
        b = el('button', 'buy', t('claim') + ' ' + reward);
        (function (id) {
          b.onclick = function () {
            var r = G.progress.claimQuest(s, id);
            if (r) { G.audio.sfx('claim'); G.persist(); ui.refreshMenu(); ui.buildQuests(); }
          };
        })(q.id);
      } else if (tier >= q.targets.length) b = el('button', 'buy max', t('claimed'));
      else b = el('button', 'buy no', q.rewards[tier] || q.rewards[0]);
      row.appendChild(b);
      list.appendChild(row);
    });
    $('questPearls').textContent = Math.floor(s.pearls);
  };

  ui.cards = function (choices, onPick, title, sub) {
    var box = $('cards');
    $('lvlTitle').textContent = title || t('levelup');
    $('lvlSub').textContent = sub || t('choose');
    box.innerHTML = '';
    choices.forEach(function (ch, i) {
      var b = el('button', 'card' + (ch.k === 'w' ? ' wpn' : '')), ct = el('div', 'ct');
      b.appendChild(el('span', 'key', i + 1));
      b.appendChild(A.icon(ch.id, 128));
      ct.appendChild(el('h3', '', t('u_' + ch.id)));
      ct.appendChild(el('p', '', t('d_' + ch.id)));
      ct.appendChild(el('span', 'tagl' + (ch.lv === 0 ? ' new' : ''), ch.lv === 0 ? t('isNew') : t('lvl', ch.lv + 1)));
      b.appendChild(ct);
      b.onclick = function () { onPick(ch.id); };
      box.appendChild(b);
    });
  };
  ui.pickCard = function (i) {
    var cards = $('cards').children;
    if (cards[i]) cards[i].click();
  };

  ui.showUnlock = function (kind, id, onOk) {
    var icon = $('unlockIcon');
    icon.innerHTML = '';
    if (kind === 'weapon') {
      $('unlockTitle').textContent = t('unlockWeapon');
      $('unlockText').textContent = t('u_' + id) + ' — ' + t('d_' + id);
      icon.appendChild(A.icon(id, 160));
    } else if (kind === 'hero') {
      $('unlockTitle').textContent = t('unlockHero');
      $('unlockText').textContent = t('h_' + id) + ': ' + t('hd_' + id);
      icon.appendChild(A.portrait(id, 160));
    } else if (kind === 'zone') {
      $('unlockTitle').textContent = t('unlockZone');
      $('unlockText').textContent = t('zone' + id);
      icon.appendChild(A.icon('zone', 160));
    } else if (kind === 'evo') {
      $('unlockTitle').textContent = t('evoTitle');
      $('unlockText').textContent = t('e_' + id) + ' — ' + t('ed_' + id);
      icon.appendChild(A.icon(id, 160));
    }
    $('btnUnlockOk').onclick = function () { G.audio.sfx('click'); if (onOk) onOk(); };
  };

  var bannerT = 0, hintT = 0;
  ui.banner = function (a, b, boss, dur) {
    var n = $('banner');
    $('bannerA').textContent = a; $('bannerB').textContent = b || '';
    n.className = 'banner on' + (boss ? ' boss' : '');
    clearTimeout(bannerT);
    bannerT = setTimeout(function () { n.classList.remove('on'); }, dur || 2000);
  };
  ui.hint = function (text, dur) {
    var n = $('hint');
    n.textContent = text; n.classList.add('on');
    clearTimeout(hintT);
    hintT = setTimeout(function () { n.classList.remove('on'); }, dur || 6000);
  };
  ui.clearHints = function () {
    clearTimeout(bannerT); clearTimeout(hintT);
    $('banner').classList.remove('on'); $('hint').classList.remove('on');
  };

  var hc = {};
  function txt(id, v) { if (hc[id] !== v) { hc[id] = v; $(id).textContent = v; } }
  function fill(id, f) {
    f = Math.round(clamp01(f) * 250) / 250;
    if (hc[id] !== f) { hc[id] = f; $(id).style.transform = 'scaleX(' + f + ')'; }
  }
  function cls(id, name, on) {
    var k = id + '.' + name;
    if (hc[k] !== on) { hc[k] = on; $(id).classList.toggle(name, on); }
  }
  ui.hud = function () {
    var g = G.game, P = g.P, w = g.wave, r = g.run, boss, combo;
    if (!P) return;
    txt('hudLv', P.level);
    fill('hpFill', P.hp / P.maxHp);
    txt('hpTxt', Math.ceil(P.hp) + ' / ' + Math.round(P.maxHp));
    fill('xpFill', P.xp / P.need);
    txt('waveTxt', w.n > 0 ? t('wave', w.n) : (g.tut && g.tut.active ? t('tutTitle') : ''));
    fill('waveFill', w.state === 'active' ? g.waveProgress() : 1);
    txt('hudPearls', Math.floor(r.pearls));
    combo = P.combo || 0;
    txt('comboTxt', combo >= 5 ? 'x' + combo : '');
    cls('comboTxt', 'on', combo >= 5);
    boss = w.boss && !w.boss.dead ? w.boss : null;
    cls('bossBar', 'on', !!boss);
    if (boss) { txt('bossName', t('boss' + boss.type.slice(4))); fill('bossFill', boss.hp / boss.maxHp); }
    cls('btnDash', 'cd', g.dashFrac() < 1);
    cls('btnDash', 'pulse', !!(g.tut && g.tut.active && g.tut.step === 4));
  };

  ui.zone = function (nextZone) { $('zoneNext').textContent = t('zoneNext', t('zone' + nextZone)); };

  function fmtTime(s) {
    s = Math.floor(s);
    var m = Math.floor(s / 60), ss = s % 60;
    return m + ':' + (ss < 10 ? '0' : '') + ss;
  }
  ui.results = function (d) {
    var goal, unlocks = $('resUnlocks'), quests = $('resQuests'), goalEl = $('resGoal'), i, u;
    $('resWave').textContent = d.wave;
    $('resKills').textContent = d.kills;
    $('resTime').textContent = fmtTime(d.time);
    $('resLevel').textContent = d.level;
    $('resPearls').textContent = '+' + d.pearls;
    $('newBest').classList.toggle('on', !!d.best);
    $('btnDouble').style.display = d.pearls > 0 ? '' : 'none';
    $('btnDouble').disabled = false;
    if ($('btnShare')) $('btnShare').style.display = G.platform.canSocial && G.platform.canSocial() ? '' : 'none';

    unlocks.innerHTML = '';
    if (d.unlocks && d.unlocks.length) {
      unlocks.appendChild(el('div', 'res-h', t('unlocked')));
      for (i = 0; i < d.unlocks.length; i++) {
        u = d.unlocks[i];
        if (u.kind === 'zone') unlocks.appendChild(el('div', '', t('zone' + u.id)));
        else if (u.kind === 'weapon') unlocks.appendChild(el('div', '', t('u_' + u.id)));
        else if (u.kind === 'hero') unlocks.appendChild(el('div', '', t('h_' + u.id)));
      }
    }
    quests.innerHTML = '';
    if (d.questNotes && d.questNotes.length) {
      quests.appendChild(el('div', 'res-h', t('questsDone')));
      for (i = 0; i < d.questNotes.length; i++) quests.appendChild(el('div', '', d.questNotes[i]));
    }
    $('resTip').textContent = d.died ? t('tipDeath') : '';
    goalEl.innerHTML = '';
    goal = G.progress && G.progress.nextGoal(G.save);
    if (goal) {
      if (goal.need <= 0) {
        goalEl.textContent = t('goalReady', t(goal.nameKey));
        $('btnResShop').style.display = '';
      } else {
        goalEl.textContent = t('goalNeed', t(goal.nameKey), goal.need);
        $('btnResShop').style.display = '';
      }
    } else $('btnResShop').style.display = 'none';
  };
  ui.doubled = function (pearls) {
    $('resPearls').textContent = '+' + pearls;
    $('btnDouble').style.display = 'none';
  };
  ui.$ = $;
})();
