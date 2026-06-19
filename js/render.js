/* =====================================================================
 * render.js —— 图形渲染模块（Canvas 2D）
 * 选型说明：连续坐标 + 大量圆形蛇身节点逐帧重绘，Canvas 2D 性能与开发成本
 * 都优于 SVG。本模块只负责"画"，不含任何游戏规则；每帧从 game 读取状态，
 * 单向数据流（逻辑 → 渲染），不反向修改逻辑。
 * ===================================================================== */
(function (global) {
  'use strict';

  // 皮肤色板（与 CSS 主题呼应）
  var SKINS = {
    neon:   { bg: '#0f1733', grid: 'rgba(120,160,255,0.06)', player: '#2de2e6', playerHead: '#7af7fb', ai: '#ff2e97', aiHead: '#ff86c2', food: '#ffd166', obstacle: '#3a4a78', obstacleEdge: '#5a6db0' },
    candy:  { bg: '#231233', grid: 'rgba(255,180,230,0.07)', player: '#ff7eb6', playerHead: '#ffd1e8', ai: '#7af0ff', aiHead: '#c9faff', food: '#fff07a', obstacle: '#5a3a6e', obstacleEdge: '#8a5aa8' },
    forest: { bg: '#0e2018', grid: 'rgba(150,255,200,0.06)', player: '#57ffa8', playerHead: '#c0ffe0', ai: '#ffb347', aiHead: '#ffd699', food: '#ff6b6b', obstacle: '#2a4a38', obstacleEdge: '#3f6e52' }
  };

  function Renderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.skin = SKINS.neon;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
  }

  Renderer.prototype.setSkin = function (name) {
    this.skin = SKINS[name] || SKINS.neon;
  };

  // 根据逻辑地图尺寸设置画布分辨率（适配高分屏 / 不同屏幕尺寸）
  Renderer.prototype.resize = function (cssW, cssH) {
    var c = this.canvas;
    c.style.width = cssW + 'px';
    c.style.height = cssH + 'px';
    c.width = Math.round(cssW * this.dpr);
    c.height = Math.round(cssH * this.dpr);
  };

  // 逻辑坐标 → 画布像素：逻辑用 CSS 像素，绘制时乘 dpr
  Renderer.prototype._s = function (v) { return v * this.dpr; };

  Renderer.prototype.clear = function () {
    var ctx = this.ctx;
    ctx.fillStyle = this.skin.bg;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  };

  Renderer.prototype.drawGrid = function (worldW, worldH, gap) {
    var ctx = this.ctx, d = this.dpr;
    ctx.strokeStyle = this.skin.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var x = 0; x <= worldW; x += gap) {
      ctx.moveTo(x * d, 0); ctx.lineTo(x * d, worldH * d);
    }
    for (var y = 0; y <= worldH; y += gap) {
      ctx.moveTo(0, y * d); ctx.lineTo(worldW * d, y * d);
    }
    ctx.stroke();
  };

  Renderer.prototype.drawObstacles = function (obstacles) {
    var ctx = this.ctx, d = this.dpr;
    for (var i = 0; i < obstacles.length; i++) {
      var o = obstacles[i];
      ctx.beginPath();
      ctx.arc(o.x * d, o.y * d, o.r * d, 0, Math.PI * 2);
      ctx.fillStyle = this.skin.obstacle;
      ctx.fill();
      ctx.lineWidth = 2 * d;
      ctx.strokeStyle = this.skin.obstacleEdge;
      ctx.stroke();
    }
  };

  Renderer.prototype.drawFood = function (food, t) {
    if (!food) return;
    var ctx = this.ctx, d = this.dpr;
    var pulse = 1 + Math.sin(t * 0.006) * 0.12;
    ctx.save();
    ctx.shadowColor = this.skin.food;
    ctx.shadowBlur = 14 * d;
    ctx.beginPath();
    ctx.arc(food.x * d, food.y * d, food.r * d * pulse, 0, Math.PI * 2);
    ctx.fillStyle = this.skin.food;
    ctx.fill();
    ctx.restore();
  };

  Renderer.prototype.drawPower = function (power) {
    if (!power) return;
    var ctx = this.ctx, d = this.dpr;
    ctx.save();
    ctx.shadowColor = power.type.color;
    ctx.shadowBlur = 16 * d;
    ctx.beginPath();
    ctx.arc(power.x * d, power.y * d, power.r * d, 0, Math.PI * 2);
    ctx.fillStyle = power.type.color;
    ctx.fill();
    ctx.restore();
    // 图标
    ctx.font = (power.r * d * 1.1) + 'px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(power.type.icon, power.x * d, power.y * d + d);
  };

  // 绘制一条蛇（尾 → 头，头部更亮 + 眼睛 + 护盾光环）
  Renderer.prototype.drawSnake = function (snake, bodyColor, headColor, hasShield) {
    if (!snake) return;
    var ctx = this.ctx, d = this.dpr;

    // 身体（从尾到头，叠出渐变层次）
    for (var i = snake.body.length - 1; i >= 0; i--) {
      var seg = snake.body[i];
      ctx.beginPath();
      ctx.arc(seg.x * d, seg.y * d, snake.radius * d, 0, Math.PI * 2);
      ctx.fillStyle = bodyColor;
      ctx.fill();
    }

    // 护盾光环
    if (hasShield) {
      ctx.save();
      ctx.strokeStyle = 'rgba(87,255,168,0.85)';
      ctx.lineWidth = 3 * d;
      ctx.shadowColor = '#57ffa8';
      ctx.shadowBlur = 14 * d;
      ctx.beginPath();
      ctx.arc(snake.x * d, snake.y * d, (snake.radius + 5) * d, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 头部
    ctx.save();
    ctx.shadowColor = headColor;
    ctx.shadowBlur = 10 * d;
    ctx.beginPath();
    ctx.arc(snake.x * d, snake.y * d, (snake.radius + 1) * d, 0, Math.PI * 2);
    ctx.fillStyle = headColor;
    ctx.fill();
    ctx.restore();

    // 眼睛（朝向）
    var ang = snake.angle;
    var ex = Math.cos(ang), ey = Math.sin(ang);
    var px = -ey, py = ex; // 垂直方向
    var eyeOff = snake.radius * 0.45, eyeFwd = snake.radius * 0.4, eyeR = snake.radius * 0.28;
    for (var s = -1; s <= 1; s += 2) {
      var exx = snake.x + ex * eyeFwd + px * eyeOff * s;
      var eyy = snake.y + ey * eyeFwd + py * eyeOff * s;
      ctx.beginPath();
      ctx.arc(exx * d, eyy * d, eyeR * d, 0, Math.PI * 2);
      ctx.fillStyle = '#0a0e1a';
      ctx.fill();
    }
  };

  /**
   * 渲染一帧。state 由 game 提供。
   */
  Renderer.prototype.render = function (state, t) {
    this.clear();
    this.drawGrid(state.worldW, state.worldH, 28);
    this.drawObstacles(state.obstacles);
    this.drawFood(state.food, t);
    this.drawPower(state.power);

    if (state.ai) {
      this.drawSnake(state.ai, this.skin.ai, this.skin.aiHead, false);
    }
    this.drawSnake(state.player, this.skin.player, this.skin.playerHead, state.playerShield);
  };

  Renderer.SKINS = SKINS;
  global.Renderer = Renderer;
})(window);
