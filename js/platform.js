/* Обёртка над SDK Яндекс Игр: инициализация, язык, сохранения, реклама, лидерборд,
   разметка геймплея и события паузы. Вне платформы (локальный запуск) работает
   в режиме заглушки: реклама «показывается» мгновенно, прогресс хранится в localStorage. */
(function () {
  'use strict';
  var G = window.G = window.G || {};

  var LEADERBOARD = 'bestwave';   // техническое название лидерборда в Консоли

  /* ВК и ОК открывают один и тот же билд; ОК узнаём по параметрам запуска (vk_client=ok). */
  var launch = {};
  try { new URLSearchParams(location.search).forEach(function (v, k) { launch[k] = v; }); } catch (e) { /* старый браузер */ }
  var IS_OK = launch.vk_client === 'ok' || /_ok$/.test(launch.vk_platform || '');
  // Прогресс каждой соцсети хранится отдельно (требование ОК).
  var SAVE_KEY = IS_OK ? 'lumi_deep_save_v1_ok' : 'lumi_deep_save_v1';

  /* ---------- Причины блокировки (пауза и звук) ---------- */
  var reasons = {};
  G.sys = {
    block: function (reason, on) {
      var had = !!reasons[reason];
      if (on) reasons[reason] = 1; else delete reasons[reason];
      if (had !== !!on && G.onSysChange) G.onSysChange(reason, !!on);
    },
    blocked: function () { for (var k in reasons) return true; return false; },
    has: function (r) { return !!reasons[r]; }
  };

  /* ---------- Сохранение ---------- */
  function defaults() {
    return {
      v: 2, ts: 0, pearls: 0, best: 0, kills: 0, runs: 0, zone: 0, tut: 0,
      seenHeroes: 0, seenQuests: 0, intro: 0,
      meta: { hp: 0, dmg: 0, spd: 0, mag: 0, greed: 0, xp: 0 },
      heroes: { lumi: 1 }, hero: 'lumi',
      weapons: { bubble: 1, orbs: 1, nova: 1, chain: 1, star: 0, beam: 0 },
      stats: {
        kills: 0, bosses: { 0: 0, 1: 0, 2: 0, 3: 0 },
        maxLevel: 1, evo: 0, noHitBoss: 0, zoneByHero: {},
        pearlsEarned: 0, chests: 0, dashes: 0, revives: 0, endless: 0, maxCombo: 0
      },
      quests: {}, claimed: {},
      daily: { day: '', ids: [], prog: [0, 0, 0], claimed: [0, 0, 0], bonus: 0 },
      sfx: 1, music: 1, lang: ''
    };
  }
  function merge(d) {
    var s = defaults(), k, j;
    if (!d || typeof d !== 'object') return s;
    for (k in s) {
      if (d[k] === undefined || d[k] === null) continue;
      if (typeof s[k] === 'object' && !Array.isArray(s[k])) {
        if (typeof d[k] !== 'object' || !d[k]) continue;
        for (j in d[k]) s[k][j] = d[k][j];
      } else if (typeof d[k] === typeof s[k] || (typeof s[k] === 'number' && typeof d[k] === 'number')) {
        s[k] = d[k];
      }
    }
    // поля, которых не было в defaults старых сейвов, но они лежат в корне
    if (d.v) s.v = d.v;
    if (G.progress && G.progress.migrate) G.progress.migrate(s);
    else s.v = Math.max(s.v || 1, 2);
    return s;
  }
  function readLocal() {
    try { var raw = window.localStorage.getItem(SAVE_KEY); return raw ? JSON.parse(raw) : null; }
    catch (e) { return null; }
  }
  function writeLocal() {
    try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(G.save)); } catch (e) { /* хранилище недоступно */ }
  }

  G.save = merge(readLocal());
  if (G.progress && G.progress.migrate) G.progress.migrate(G.save);

  var cloudTimer = 0;
  G.persist = function () {
    G.save.ts = Date.now();
    writeLocal();
    var p = G.platform.player;
    if (!p || !p.setData) return;
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(function () {
      try { p.setData({ save: G.save }, true).catch(function () {}); } catch (e) { /* нет сети */ }
    }, 1200);
  };

  /* ---------- Платформа ---------- */
  var P = G.platform = {
    ysdk: null, player: null, stub: true, lang: '', isMobile: false,
    gpOn: false, readySent: false, wantReady: false
  };

  function detectTouch() {
    try {
      return ('ontouchstart' in window) || (navigator.maxTouchPoints > 0 && window.matchMedia('(pointer: coarse)').matches);
    } catch (e) { return false; }
  }

  function setup(ysdk) {
    P.ysdk = ysdk; P.stub = false;
    try { P.lang = ysdk.environment.i18n.lang || ''; } catch (e) { /* нет данных */ }
    try {
      var di = ysdk.deviceInfo;
      if (di && (di.isMobile() || di.isTablet())) P.isMobile = true;
    } catch (e) { /* нет данных */ }
    // События паузы от платформы: реклама, окна покупок, уход со вкладки.
    try {
      ysdk.on('game_api_pause', function () { G.sys.block('platform', true); });
      ysdk.on('game_api_resume', function () { G.sys.block('platform', false); });
    } catch (e) { /* старый SDK */ }

    return ysdk.getPlayer().then(function (player) {
      P.player = player;
      return player.getData(['save']);
    }).then(function (data) {
      var cloud = data && data.save;
      if (cloud && typeof cloud === 'object' && (cloud.ts || 0) > (G.save.ts || 0)) {
        G.save = merge(cloud);
        writeLocal();
      }
    }).catch(function () { /* играем с локальным сохранением */ });
  }

  function loadScript() {
    return new Promise(function (resolve) {
      var done = false;
      function fin(ok) { if (done) return false; done = true; resolve(ok); return true; }
      if (location.protocol === 'file:') { fin(false); return; }
      var s = document.createElement('script');
      s.src = 'sdk.js';           // относительный путь — требование для игр на серверах Яндекса
      s.async = true;
      s.onload = function () {
        if (!window.YaGames) { fin(false); return; }
        if (!fin(true)) lateInit();  // SDK догрузился после таймаута
      };
      s.onerror = function () { fin(false); };
      document.head.appendChild(s);
      setTimeout(function () { fin(!!window.YaGames); }, 8000);
    });
  }

  function initSdk() {
    return window.YaGames.init().then(setup).catch(function () { /* заглушка */ });
  }
  function lateInit() {
    initSdk().then(function () {
      if (P.wantReady) P.ready();
      if (G.onLateSdk) G.onLateSdk();
    });
  }

  /* Возвращает промис, который выполняется всегда (с SDK или без него). */
  P.init = function () {
    P.isMobile = detectTouch();
    return loadScript().then(function (ok) {
      if (ok && window.YaGames) return initSdk();
    }).catch(function () {});
  };

  /* Game Ready: игра загружена и доступна для взаимодействия (п. 1.19.2). */
  P.ready = function () {
    P.wantReady = true;
    if (P.readySent || !P.ysdk) return;
    try {
      var f = P.ysdk.features;
      if (f && f.LoadingAPI) { f.LoadingAPI.ready(); P.readySent = true; }
    } catch (e) { /* не критично */ }
  };

  /* Разметка геймплея (п. 1.19.3): вызываем только при смене состояния. */
  P.gameplay = function (on) {
    if (P.gpOn === on) return;
    P.gpOn = on;
    try {
      var f = P.ysdk && P.ysdk.features;
      if (f && f.GameplayAPI) { if (on) f.GameplayAPI.start(); else f.GameplayAPI.stop(); }
    } catch (e) { /* не критично */ }
  };

  /* После рекламы возвращаем фокус игре и снимаем блокировки. */
  function afterAd() {
    try { window.focus(); } catch (e) { /* не критично */ }
    G.sys.block('blur', false);
    G.sys.block('ad', false);
  }

  /* Полноэкранная реклама: только в логических паузах, по действию игрока. */
  P.interstitial = function (done) {
    var called = false;
    function fin() { if (called) return; called = true; afterAd(); if (done) done(); }
    if (!P.ysdk) { if (done) done(); return; }
    G.sys.block('ad', true);
    try {
      P.ysdk.adv.showFullscreenAdv({ callbacks: { onClose: fin, onError: fin, onOffline: fin } });
    } catch (e) { fin(); }
  };

  /* Реклама за вознаграждение: награда выдаётся в onRewarded, продолжение — после onClose. */
  P.rewarded = function (onReward, onDone) {
    var rewarded = false, called = false;
    function fin() {
      if (called) return; called = true;
      afterAd();
      if (rewarded && onReward) onReward();
      if (onDone) onDone(rewarded);
    }
    if (!P.ysdk) {            // локальный запуск: имитируем успешный просмотр
      rewarded = true;
      setTimeout(fin, 250);
      return;
    }
    G.sys.block('ad', true);
    try {
      P.ysdk.adv.showRewardedVideo({
        callbacks: {
          onRewarded: function () { rewarded = true; },
          onClose: fin,
          onError: fin
        }
      });
    } catch (e) { fin(); }
  };

  /* Рекорд в лидерборд (нужен лидерборд с техническим названием LEADERBOARD в Консоли). */
  P.submitScore = function (score) {
    var y = P.ysdk;
    if (!y || !y.leaderboards || !y.isAvailableMethod) return;
    try {
      y.isAvailableMethod('leaderboards.setScore').then(function (ok) {
        if (ok) return y.leaderboards.setScore(LEADERBOARD, score);
      }).catch(function () {});
    } catch (e) { /* лидерборд не настроен */ }
  };

  /* Социальные механики ВК и ОК (без наград — п. 2.6.2). На других площадках — no-op.
     В ОК нет VKWebAppShowWallPostBox, а ссылки не должны вести во ВК или на внешние сайты. */
  P.isOk = IS_OK;
  var OK_GAME_URL = launch.vk_ok_app_id ? 'https://ok.ru/game/' + launch.vk_ok_app_id : '';
  P.canSocial = function () {
    if (!window.vkBridge || (window.__GP__ !== 'vk' && window.__GP__ !== 'ok')) return false;
    return !IS_OK || !!OK_GAME_URL;
  };
  P.share = function (message) {
    if (!P.canSocial()) return Promise.resolve(false);
    var req = IS_OK
      ? window.vkBridge.send('VKWebAppShare', { link: OK_GAME_URL })
      : window.vkBridge.send('VKWebAppShowWallPostBox', { message: message || '' });
    return req.then(function () { return true; }).catch(function () { return false; });
  };
  P.invite = function (message) {
    if (!P.canSocial()) return Promise.resolve(false);
    return window.vkBridge.send('VKWebAppShowInviteBox', IS_OK ? { message: message || '' } : {})
      .then(function () { return true; }).catch(function () { return false; });
  };
})();
