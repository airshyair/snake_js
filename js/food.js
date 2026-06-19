/* =====================================================================
 * food.js —— 食物 / 障碍物 / 道具 生成逻辑（游戏逻辑模块的一部分）
 * 连续坐标地图下，用「随机取点 + 与已有实体距离校验」实现防重叠/防穿模。
 * ===================================================================== */
(function (global) {
  'use strict';

  // 道具类型
  var POWER = {
    SPEED:  { key: 'speed',  icon: '⚡', label: '加速', color: '#ffd166', duration: 5 },
    SLOW:   { key: 'slow',   icon: '🐌', label: '减速', color: '#59b6ff', duration: 5 },
    SHIELD: { key: 'shield', icon: '🛡', label: '护盾', color: '#57ffa8', duration: 8 }
  };

  function rand(min, max) { return min + Math.random() * (max - min); }

  /**
   * 在地图内找一个与所有占用点保持安全距离的随机坐标
   * @param {number} w,h        地图宽高
   * @param {number} margin     离边界距离
   * @param {Array}  occupied   占用点数组 [{x,y,r}]（蛇身/障碍/已有食物）
   * @param {number} clearR     需要的最小空旷半径
   */
  function findFreePoint(w, h, margin, occupied, clearR) {
    for (var attempt = 0; attempt < 80; attempt++) {
      var x = rand(margin, w - margin);
      var y = rand(margin, h - margin);
      var ok = true;
      for (var i = 0; i < occupied.length; i++) {
        var o = occupied[i];
        var dx = x - o.x, dy = y - o.y;
        var minD = clearR + (o.r || 0);
        if (dx * dx + dy * dy < minD * minD) { ok = false; break; }
      }
      if (ok) return { x: x, y: y };
    }
    return null; // 找不到合适点（地图太挤），调用方可忽略本次生成
  }

  /**
   * 食物管理器
   */
  function FoodManager(opt) {
    this.w = opt.w;
    this.h = opt.h;
    this.margin = opt.margin || 20;
    this.food = null;            // {x,y,r}
    this.power = null;           // {x,y,r,type}
    this.powerTimer = 0;         // 距离下次生成道具的倒计时
    this.powerInterval = opt.powerInterval || 8; // 秒
    this.foodR = 7;
    this.powerR = 9;
  }

  // 收集所有需要避让的占用点
  FoodManager.prototype._collectOccupied = function (snakes, obstacles) {
    var occ = [];
    for (var s = 0; s < snakes.length; s++) {
      var snake = snakes[s];
      occ.push({ x: snake.x, y: snake.y, r: snake.radius });
      for (var b = 0; b < snake.body.length; b += 2) { // 隔点采样足够
        occ.push({ x: snake.body[b].x, y: snake.body[b].y, r: snake.radius });
      }
    }
    for (var o = 0; o < obstacles.length; o++) {
      occ.push({ x: obstacles[o].x, y: obstacles[o].y, r: obstacles[o].r });
    }
    if (this.food) occ.push({ x: this.food.x, y: this.food.y, r: this.foodR });
    if (this.power) occ.push({ x: this.power.x, y: this.power.y, r: this.powerR });
    return occ;
  };

  FoodManager.prototype.ensureFood = function (snakes, obstacles) {
    if (this.food) return;
    var occ = this._collectOccupied(snakes, obstacles);
    var p = findFreePoint(this.w, this.h, this.margin, occ, this.foodR + 14);
    if (p) this.food = { x: p.x, y: p.y, r: this.foodR };
  };

  // 道具定时生成；同时只存在一个道具
  FoodManager.prototype.updatePower = function (dt, snakes, obstacles, enablePower) {
    if (!enablePower) return;
    if (this.power) return;
    this.powerTimer -= dt;
    if (this.powerTimer > 0) return;
    this.powerTimer = this.powerInterval;

    var occ = this._collectOccupied(snakes, obstacles);
    var p = findFreePoint(this.w, this.h, this.margin, occ, this.powerR + 16);
    if (!p) return;
    var types = [POWER.SPEED, POWER.SLOW, POWER.SHIELD];
    var t = types[Math.floor(Math.random() * types.length)];
    this.power = { x: p.x, y: p.y, r: this.powerR, type: t };
  };

  // 判断蛇头是否吃到食物，吃到则置空并返回 true
  FoodManager.prototype.tryEatFood = function (snake) {
    if (!this.food) return false;
    var dx = snake.x - this.food.x, dy = snake.y - this.food.y;
    var r = snake.radius + this.food.r;
    if (dx * dx + dy * dy <= r * r) { this.food = null; return true; }
    return false;
  };

  // 判断蛇头是否吃到道具，吃到返回道具类型对象，否则 null
  FoodManager.prototype.tryEatPower = function (snake) {
    if (!this.power) return null;
    var dx = snake.x - this.power.x, dy = snake.y - this.power.y;
    var r = snake.radius + this.power.r;
    if (dx * dx + dy * dy <= r * r) {
      var t = this.power.type;
      this.power = null;
      return t;
    }
    return null;
  };

  /**
   * 生成静态障碍物（圆块）。保证不与出生点重叠。
   * @param {number} count   数量
   * @param {Array}  spawns  出生点 [{x,y,r}] 需避让
   */
  function generateObstacles(w, h, margin, count, spawns) {
    var list = [];
    var occ = spawns.slice();
    for (var i = 0; i < count; i++) {
      var r = rand(14, 26);
      var p = findFreePoint(w, h, margin + r, occ, r + 60); // 给出生点更大空隙
      if (!p) continue;
      var ob = { x: p.x, y: p.y, r: r };
      list.push(ob);
      occ.push(ob);
    }
    return list;
  }

  global.FoodManager = FoodManager;
  global.generateObstacles = generateObstacles;
  global.POWER = POWER;
})(window);
