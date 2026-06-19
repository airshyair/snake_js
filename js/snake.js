/* =====================================================================
 * snake.js —— 蛇实体逻辑（游戏逻辑模块的一部分）
 * 360° 连续坐标模型（类 slither.io）：
 *  - 蛇头是一个连续坐标 (x, y) + 朝向角度 angle（弧度）
 *  - 每帧按速度沿 angle 前进，转向受最大转角限制 → 防止瞬间反向自杀
 *  - 蛇身 = 头部移动轨迹按固定间距采样得到的节点，实现平滑跟随
 * 该文件不依赖 DOM / Canvas，只做纯数据与运动学。
 * ===================================================================== */
(function (global) {
  'use strict';

  // 两点距离
  function dist(ax, ay, bx, by) {
    var dx = ax - bx, dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }

  // 把角度差规范到 [-PI, PI]
  function normalizeAngleDiff(d) {
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  /**
   * @param {Object} opt
   *   x, y         起始坐标
   *   angle        初始朝向（弧度）
   *   speed        每秒前进像素
   *   turnRate     每秒最大转向弧度（限制即防反向）
   *   radius       蛇身半径（碰撞/绘制用）
   *   segGap       身体节点采样间距（像素）
   *   initLength   初始身体长度（用于决定节点数）
   *   color        皮肤主色（由渲染层使用）
   */
  function Snake(opt) {
    this.x = opt.x;
    this.y = opt.y;
    this.angle = opt.angle || 0;
    this.targetAngle = this.angle;        // 输入层设定的期望朝向
    this.speed = opt.speed || 150;
    this.turnRate = opt.turnRate || Math.PI * 1.6;
    this.radius = opt.radius || 9;
    this.segGap = opt.segGap || 8;
    this.color = opt.color || '#2de2e6';
    this.alive = true;

    // 目标身体节点数（吃食物增加）；初始按 initLength
    this.targetSegments = Math.max(6, (opt.initLength || 14));

    // path: 头部经过的轨迹点（最新在前），用于按 segGap 重采样出身体
    this.path = [{ x: this.x, y: this.y }];
    // 身体节点（最新在前，body[0] 紧跟头部）
    this.body = [];
    this._rebuildBody();
  }

  // 设置期望朝向（输入层调用）。绝对角度。
  Snake.prototype.setTargetAngle = function (a) {
    this.targetAngle = a;
  };

  // 在当前朝向基础上叠加转向（键盘左右转用）。delta 为弧度增量。
  Snake.prototype.steer = function (delta) {
    this.targetAngle = this.angle + delta;
  };

  // 增长：增加目标节点数
  Snake.prototype.grow = function (n) {
    this.targetSegments += (n || 1);
  };

  // 当前身体物理长度（节点数）
  Snake.prototype.length = function () {
    return this.body.length;
  };

  /**
   * 每帧更新运动学
   * @param {number} dt 秒
   */
  Snake.prototype.update = function (dt) {
    if (!this.alive) return;

    // 1) 平滑转向：朝 targetAngle 旋转，单帧不超过 turnRate*dt（这就是防瞬时反向）
    var diff = normalizeAngleDiff(this.targetAngle - this.angle);
    var maxTurn = this.turnRate * dt;
    if (diff > maxTurn) diff = maxTurn;
    else if (diff < -maxTurn) diff = -maxTurn;
    this.angle += diff;

    // 2) 前进
    this.x += Math.cos(this.angle) * this.speed * dt;
    this.y += Math.sin(this.angle) * this.speed * dt;

    // 3) 记录轨迹（仅在移动了一定距离才记录，避免点过密）
    var head = this.path[0];
    if (dist(this.x, this.y, head.x, head.y) >= 2) {
      this.path.unshift({ x: this.x, y: this.y });
    }

    // 4) 限制轨迹长度（足够采样所有身体节点即可）
    var maxPath = (this.targetSegments + 4) * Math.ceil(this.segGap / 2) + 40;
    if (this.path.length > maxPath) this.path.length = maxPath;

    // 5) 由轨迹重采样身体
    this._rebuildBody();
  };

  // 沿 path 按 segGap 采样出 targetSegments 个身体节点
  Snake.prototype._rebuildBody = function () {
    var body = [];
    var path = this.path;
    if (path.length === 0) { this.body = body; return; }

    var need = this.targetSegments;
    var acc = 0;            // 已累积的路径长度
    var nextAt = this.segGap;
    var idx = 0;

    // 从头开始沿路径累积距离，到达 nextAt 时放一个节点
    for (var i = 1; i < path.length && body.length < need; i++) {
      var a = path[i - 1], b = path[i];
      var segLen = dist(a.x, a.y, b.x, b.y);
      while (acc + segLen >= nextAt && body.length < need) {
        var t = (nextAt - acc) / (segLen || 1);
        body.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
        nextAt += this.segGap;
      }
      acc += segLen;
    }
    this.body = body;
  };

  // 头部圆心
  Snake.prototype.headPoint = function () {
    return { x: this.x, y: this.y };
  };

  // 工具暴露给其他模块
  Snake.dist = dist;
  Snake.normalizeAngleDiff = normalizeAngleDiff;

  global.Snake = Snake;
})(window);
