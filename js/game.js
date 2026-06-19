/* =====================================================================
 * game.js —— 游戏主控逻辑
 * 负责：页面状态机、菜单设置、主循环、输入接入、AI、碰撞、得分、最高分、结算。
 * 运行方式：纯离线，直接双击 index.html 即可。
 * ===================================================================== */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var dom = {
    menu: $('menu'), play: $('play'), result: $('result'),
    canvas: $('game'), score: $('score'), bestInGame: $('bestInGame'),
    bestSurvival: $('bestSurvival'), bestBattle: $('bestBattle'),
    modeLabel: $('modeLabel'), powerBar: $('powerBar'), countdown: $('countdown'),
    pauseOverlay: $('pauseOverlay'), pauseControlTip: $('pauseControlTip'),
    resultTitle: $('resultTitle'), resultReason: $('resultReason'),
    finalScore: $('finalScore'), finalBest: $('finalBest'),
    btnSurvival: $('btnSurvival'), btnBattle: $('btnBattle'), btnPause: $('btnPause'),
    btnResume: $('btnResume'), btnQuit: $('btnQuit'), btnRestart: $('btnRestart'), btnHome: $('btnHome'),
    segDifficulty: $('segDifficulty'), segSkin: $('segSkin'), segControl: $('segControl'), segSound: $('segSound')
  };

  var renderer = new Renderer(dom.canvas);
  var input = new InputController(dom.canvas);

  var settings = {
    difficulty: 'easy',
    skin: 'neon',
    control: 'keyboard',
    sound: 'on'
  };

  var game = {
    state: 'menu',
    mode: 'survival',
    worldW: 900,
    worldH: 560,
    margin: 18,
    player: null,
    ai: null,
    fooder: null,
    obstacles: [],
    score: 0,
    lastTime: 0,
    countdownLeft: 0,
    activePowers: {},
    basePlayerSpeed: 160,
    raf: 0
  };

  var DIFFICULTY = {
    easy:   { playerSpeed: 150, aiSpeed: 130, turnRate: Math.PI * 1.9, obstacles: 6, grow: 3, score: 10 },
    normal: { playerSpeed: 170, aiSpeed: 155, turnRate: Math.PI * 1.75, obstacles: 9, grow: 3, score: 12 },
    hard:   { playerSpeed: 190, aiSpeed: 175, turnRate: Math.PI * 1.6, obstacles: 13, grow: 2, score: 15 }
  };

  var audio = {
    ctx: null,
    bgm: null,
    gain: null,
    init: function () {
      if (this.ctx) return;
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0.04;
      this.gain.connect(this.ctx.destination);
    },
    resume: function () {
      this.init();
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    },
    playTone: function (freq, time, type) {
      if (settings.sound !== 'on') return;
      this.resume();
      if (!this.ctx) return;
      var osc = this.ctx.createOscillator();
      var gain = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.08, this.ctx.currentTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + time);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + time + 0.02);
    },
    startBgm: function () {
      if (settings.sound !== 'on' || this.bgm) return;
      this.resume();
      if (!this.ctx || !this.gain) return;
      var osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 88;
      osc.connect(this.gain);
      osc.start();
      this.bgm = osc;
    },
    stopBgm: function () {
      if (!this.bgm) return;
      try { this.bgm.stop(); } catch (e) {}
      this.bgm = null;
    }
  };

  function showScreen(name) {
    dom.menu.classList.toggle('is-active', name === 'menu');
    dom.play.classList.toggle('is-active', name === 'play');
    dom.result.classList.toggle('is-active', name === 'result');
  }

  function bestKey(mode) { return 'snake360_best_' + mode; }
  function getBest(mode) { return Number(localStorage.getItem(bestKey(mode)) || 0); }
  function setBest(mode, score) {
    if (score > getBest(mode)) localStorage.setItem(bestKey(mode), String(score));
  }
  function refreshBestPanel() {
    dom.bestSurvival.textContent = getBest('survival');
    dom.bestBattle.textContent = getBest('battle');
  }

  function selectInSeg(seg, val) {
    Array.prototype.forEach.call(seg.querySelectorAll('.seg-btn'), function (btn) {
      btn.classList.toggle('is-on', btn.dataset.val === val);
    });
  }

  function bindSeg(seg, key, onChange) {
    seg.addEventListener('click', function (e) {
      var btn = e.target.closest('.seg-btn');
      if (!btn) return;
      settings[key] = btn.dataset.val;
      selectInSeg(seg, settings[key]);
      if (onChange) onChange(settings[key]);
    });
  }

  function fitCanvas() {
    var maxW = Math.min(window.innerWidth * 0.96, 900);
    var maxH = Math.min(window.innerHeight - 86, 560);
    var ratio = 900 / 560;
    var w = maxW;
    var h = w / ratio;
    if (h > maxH) { h = maxH; w = h * ratio; }
    game.worldW = Math.round(w);
    game.worldH = Math.round(h);
    renderer.resize(game.worldW, game.worldH);
  }

  function newSnake(x, y, angle, color, speed) {
    var cfg = DIFFICULTY[settings.difficulty];
    return new Snake({
      x: x, y: y, angle: angle,
      speed: speed,
      turnRate: cfg.turnRate,
      radius: 9,
      segGap: 8,
      initLength: 18,
      color: color
    });
  }

  function start(mode) {
    fitCanvas();
    game.mode = mode;
    game.state = 'countdown';
    game.score = 0;
    game.activePowers = {};
    game.lastTime = performance.now();
    game.countdownLeft = 3;

    var cfg = DIFFICULTY[settings.difficulty];
    game.basePlayerSpeed = cfg.playerSpeed;
    renderer.setSkin(settings.skin);
    input.setMode(settings.control);
    input.setEnabled(false);

    game.player = newSnake(game.worldW * 0.28, game.worldH * 0.5, 0, '#2de2e6', cfg.playerSpeed);
    game.ai = mode === 'battle'
      ? newSnake(game.worldW * 0.72, game.worldH * 0.5, Math.PI, '#ff2e97', cfg.aiSpeed)
      : null;

    var spawns = [
      { x: game.player.x, y: game.player.y, r: 90 }
    ];
    if (game.ai) spawns.push({ x: game.ai.x, y: game.ai.y, r: 90 });

    game.obstacles = generateObstacles(game.worldW, game.worldH, game.margin, cfg.obstacles, spawns);
    game.fooder = new FoodManager({ w: game.worldW, h: game.worldH, margin: game.margin, powerInterval: 7 });
    game.fooder.ensureFood(activeSnakes(), game.obstacles);

    dom.score.textContent = '0';
    dom.bestInGame.textContent = getBest(mode);
    dom.modeLabel.textContent = mode === 'battle' ? '人机对战' : '单人生存';
    dom.powerBar.innerHTML = '';
    dom.pauseOverlay.classList.remove('is-active');
    dom.countdown.classList.add('is-active');
    audio.startBgm();
    updateControlTip();
    showScreen('play');
  }

  function activeSnakes() {
    var list = [game.player];
    if (game.ai) list.push(game.ai);
    return list;
  }

  function setRunning() {
    game.state = 'running';
    input.setEnabled(true);
    dom.countdown.classList.remove('is-active');
  }

  function togglePause() {
    if (game.state === 'running') {
      game.state = 'paused';
      input.setEnabled(false);
      updateControlTip();
      dom.pauseOverlay.classList.add('is-active');
    } else if (game.state === 'paused') {
      game.state = 'running';
      input.setEnabled(true);
      dom.pauseOverlay.classList.remove('is-active');
      game.lastTime = performance.now();
    }
  }

  function updateControlTip() {
    var text = settings.control === 'keyboard'
      ? '当前：仅键盘。方向键 / WASD 控制方向，空格或 Esc 暂停。'
      : settings.control === 'mouse'
        ? '当前：仅鼠标。鼠标悬停画布即可指引蛇头方向，移出画布保留最后方向。'
        : '当前：键鼠混合。最近一次键盘或鼠标操作优先生效。';
    dom.pauseControlTip.textContent = text;
  }

  function addScore(n) {
    game.score += n;
    dom.score.textContent = game.score;
  }

  function applyPower(type) {
    if (type.key === 'speed') {
      game.activePowers.speed = type.duration;
      game.player.speed = game.basePlayerSpeed * 1.35;
    } else if (type.key === 'slow') {
      game.activePowers.slow = type.duration;
      game.player.speed = game.basePlayerSpeed * 0.75;
    } else if (type.key === 'shield') {
      game.activePowers.shield = type.duration;
    }
    renderPowerBar();
  }

  function updatePowers(dt) {
    var changed = false;
    Object.keys(game.activePowers).forEach(function (k) {
      game.activePowers[k] -= dt;
      if (game.activePowers[k] <= 0) {
        delete game.activePowers[k];
        changed = true;
      }
    });

    if (!game.activePowers.speed && !game.activePowers.slow) {
      game.player.speed = game.basePlayerSpeed;
    } else if (game.activePowers.speed) {
      game.player.speed = game.basePlayerSpeed * 1.35;
    } else if (game.activePowers.slow) {
      game.player.speed = game.basePlayerSpeed * 0.75;
    }
    if (changed) renderPowerBar();
  }

  function renderPowerBar() {
    var html = '';
    if (game.activePowers.speed) html += '<span class="power-chip">⚡ 加速 ' + Math.ceil(game.activePowers.speed) + 's</span>';
    if (game.activePowers.slow) html += '<span class="power-chip">🐌 减速 ' + Math.ceil(game.activePowers.slow) + 's</span>';
    if (game.activePowers.shield) html += '<span class="power-chip">🛡 护盾 ' + Math.ceil(game.activePowers.shield) + 's</span>';
    dom.powerBar.innerHTML = html;
  }

  function hitWall(s) {
    return s.x < game.margin || s.x > game.worldW - game.margin || s.y < game.margin || s.y > game.worldH - game.margin;
  }

  function hitObstacles(s) {
    for (var i = 0; i < game.obstacles.length; i++) {
      var o = game.obstacles[i];
      var dx = s.x - o.x, dy = s.y - o.y;
      var rr = s.radius + o.r;
      if (dx * dx + dy * dy < rr * rr) return true;
    }
    return false;
  }

  function hitSelf(s) {
    for (var i = 12; i < s.body.length; i++) {
      var b = s.body[i];
      var dx = s.x - b.x, dy = s.y - b.y;
      var rr = s.radius * 1.35;
      if (dx * dx + dy * dy < rr * rr) return true;
    }
    return false;
  }

  function hitBody(headSnake, bodySnake) {
    for (var i = 0; i < bodySnake.body.length; i++) {
      var b = bodySnake.body[i];
      var dx = headSnake.x - b.x, dy = headSnake.y - b.y;
      var rr = headSnake.radius + bodySnake.radius;
      if (dx * dx + dy * dy < rr * rr) return true;
    }
    return false;
  }

  function useShieldIfAny() {
    if (game.activePowers.shield) {
      delete game.activePowers.shield;
      renderPowerBar();
      return true;
    }
    return false;
  }

  function checkCollisions() {
    var p = game.player;
    if (hitWall(p)) { audio.playTone(160, 0.2, 'sawtooth'); return useShieldIfAny() ? null : end(false, '你撞到了边界'); }
    if (hitObstacles(p)) { audio.playTone(160, 0.2, 'sawtooth'); return useShieldIfAny() ? null : end(false, '你撞到了障碍物'); }
    if (hitSelf(p)) { audio.playTone(160, 0.2, 'sawtooth'); return useShieldIfAny() ? null : end(false, '你撞到了自己的身体'); }

    if (game.ai) {
      var ai = game.ai;
      if (hitWall(ai) || hitObstacles(ai) || hitSelf(ai)) return end(true, 'AI 蛇发生碰撞，你获胜');
      if (hitBody(p, ai)) return useShieldIfAny() ? null : end(false, '你撞到了 AI 蛇身');
      if (hitBody(ai, p)) return end(true, 'AI 撞到了你的蛇身，你获胜');
      var dx = p.x - ai.x, dy = p.y - ai.y;
      var rr = p.radius + ai.radius;
      if (dx * dx + dy * dy < rr * rr) return end(false, '你和 AI 正面相撞');
    }
    return null;
  }

  function end(win, reason) {
    game.state = 'ended';
    input.setEnabled(false);
    audio.stopBgm();
    setBest(game.mode, game.score);
    refreshBestPanel();
    dom.finalScore.textContent = game.score;
    dom.finalBest.textContent = getBest(game.mode);
    dom.resultTitle.textContent = win ? '你赢了！' : '游戏结束';
    dom.resultTitle.className = win ? 'win' : 'lose';
    dom.resultReason.textContent = reason;
    showScreen('result');
  }

  function update(dt) {
    if (game.state === 'countdown') {
      game.countdownLeft -= dt;
      var num = Math.max(1, Math.ceil(game.countdownLeft));
      dom.countdown.querySelector('.count-num').textContent = num;
      if (game.countdownLeft <= 0) setRunning();
      return;
    }
    if (game.state !== 'running') return;

    input.applyTo(game.player);
    if (game.ai) updateAI(game.ai, {
      w: game.worldW, h: game.worldH, margin: game.margin,
      food: game.fooder.food, obstacles: game.obstacles,
      enemy: game.player, level: settings.difficulty
    });

    game.player.update(dt);
    if (game.ai) game.ai.update(dt);

    game.fooder.ensureFood(activeSnakes(), game.obstacles);
    game.fooder.updatePower(dt, activeSnakes(), game.obstacles, true);

    if (game.fooder.tryEatFood(game.player)) {
      var cfg = DIFFICULTY[settings.difficulty];
      game.player.grow(cfg.grow);
      addScore(cfg.score);
      audio.playTone(660, 0.08, 'square');
      game.fooder.ensureFood(activeSnakes(), game.obstacles);
    }
    if (game.ai && game.fooder.tryEatFood(game.ai)) {
      game.ai.grow(2);
      game.fooder.ensureFood(activeSnakes(), game.obstacles);
    }

    var power = game.fooder.tryEatPower(game.player);
    if (power) applyPower(power);
    updatePowers(dt);
    renderPowerBar();
    checkCollisions();
  }

  function render(t) {
    if (game.player) {
      renderer.render({
        worldW: game.worldW,
        worldH: game.worldH,
        player: game.player,
        ai: game.ai,
        food: game.fooder ? game.fooder.food : null,
        power: game.fooder ? game.fooder.power : null,
        obstacles: game.obstacles,
        playerShield: !!game.activePowers.shield
      }, t);
    }
  }

  function loop(t) {
    var dt = Math.min((t - game.lastTime) / 1000 || 0, 0.033);
    game.lastTime = t;
    update(dt);
    render(t);
    game.raf = requestAnimationFrame(loop);
  }

  function restart() { start(game.mode); }
  function home() {
    game.state = 'menu';
    input.setEnabled(false);
    audio.stopBgm();
    refreshBestPanel();
    showScreen('menu');
  }

  function bindUI() {
    bindSeg(dom.segDifficulty, 'difficulty');
    bindSeg(dom.segSkin, 'skin', function (v) { renderer.setSkin(v); });
    bindSeg(dom.segControl, 'control', function (v) { input.setMode(v); updateControlTip(); });
    bindSeg(dom.segSound, 'sound', function (v) {
      if (v === 'off') audio.stopBgm();
      else if (game.state === 'running' || game.state === 'countdown') audio.startBgm();
    });

    dom.btnSurvival.addEventListener('click', function () { audio.resume(); start('survival'); });
    dom.btnBattle.addEventListener('click', function () { audio.resume(); start('battle'); });
    dom.btnPause.addEventListener('click', togglePause);
    dom.btnResume.addEventListener('click', togglePause);
    dom.btnQuit.addEventListener('click', home);
    dom.btnRestart.addEventListener('click', restart);
    dom.btnHome.addEventListener('click', home);
    input.onPauseToggle = togglePause;

    window.addEventListener('resize', function () {
      if (game.state !== 'menu') {
        fitCanvas();
        if (game.fooder) { game.fooder.w = game.worldW; game.fooder.h = game.worldH; }
      }
    });
  }

  function init() {
    bindUI();
    refreshBestPanel();
    fitCanvas();
    game.lastTime = performance.now();
    requestAnimationFrame(loop);
  }

  init();
})();
