/* =====================================================================
 * input.js —— 玩家输入控制（游戏逻辑模块的一部分）
 * 职责：把键盘与鼠标输入统一转换为"玩家蛇的期望朝向角度"。
 * 支持三种控制模式：
 *   - 'keyboard' 仅键盘：方向键/WASD
 *   - 'mouse'    仅鼠标：蛇头朝向鼠标在画布内的位置；移出画布保留最后方向
 *   - 'hybrid'   键鼠混合：最近一次操作的来源优先（互斥，避免指令打架）
 *
 * 防反向冲突：本模块只产出"期望角度"，真正的转向受 snake.turnRate 单帧最大
 * 转角限制（见 snake.js），因此无论键盘还是鼠标都不可能瞬间 180° 反向。
 * AI 蛇不经过本模块，由 ai.js 驱动，二者完全隔离、互不干扰。
 * ===================================================================== */
(function (global) {
  'use strict';

  function InputController(canvas) {
    this.canvas = canvas;
    this.mode = 'keyboard';            // keyboard | mouse | hybrid
    this.enabled = false;              // 仅在对局进行中启用

    // 键盘按键状态
    this.keys = { up: false, down: false, left: false, right: false };

    // 鼠标在画布内的最新位置（画布像素坐标），null 表示尚未进入/已移出
    this.mousePos = null;
    this.lastMouseAngle = null;        // 鼠标移出画布后保留的最后有效角度

    // 混合模式下"最近操作来源"：'key' | 'mouse'
    this.lastSource = 'key';

    // 暂停回调（空格/Esc）
    this.onPauseToggle = null;

    this._bind();
  }

  InputController.prototype.setMode = function (mode) {
    this.mode = mode;
    // 切换模式时清空临时状态，避免残留指令
    this.keys = { up: false, down: false, left: false, right: false };
    this.mousePos = null;
  };

  InputController.prototype.setEnabled = function (v) {
    this.enabled = v;
    if (!v) this.keys = { up: false, down: false, left: false, right: false };
  };

  InputController.prototype._bind = function () {
    var self = this;

    window.addEventListener('keydown', function (e) {
      var k = e.key.toLowerCase();
      // 暂停键全局可用（即使输入未启用）
      if (k === ' ' || k === 'escape' || k === 'spacebar') {
        if (self.onPauseToggle) { self.onPauseToggle(); e.preventDefault(); }
        return;
      }
      if (!self.enabled) return;
      if (self._applyKey(k, true)) { self.lastSource = 'key'; e.preventDefault(); }
    });

    window.addEventListener('keyup', function (e) {
      self._applyKey(e.key.toLowerCase(), false);
    });

    // 鼠标在画布上移动 → 记录位置（CSS 像素坐标，与游戏逻辑坐标一致）
    this.canvas.addEventListener('mousemove', function (e) {
      var rect = self.canvas.getBoundingClientRect();
      self.mousePos = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      };
      self.lastSource = 'mouse';
    });

    // 鼠标移出画布 → 保留最后方向（下次在 computeAngle 中读取 lastMouseAngle）
    this.canvas.addEventListener('mouseleave', function () {
      self.mousePos = null;
    });
  };

  // 返回 true 表示这是一个有效的方向键
  InputController.prototype._applyKey = function (k, down) {
    switch (k) {
      case 'arrowup': case 'w': this.keys.up = down; return true;
      case 'arrowdown': case 's': this.keys.down = down; return true;
      case 'arrowleft': case 'a': this.keys.left = down; return true;
      case 'arrowright': case 'd': this.keys.right = down; return true;
    }
    return false;
  };

  // 是否有任何方向键被按下
  InputController.prototype._anyKey = function () {
    var k = this.keys;
    return k.up || k.down || k.left || k.right;
  };

  /**
   * 根据当前模式计算玩家蛇的期望朝向角度，并写入 snake.targetAngle。
   * 若本帧无有效输入，则保持蛇当前朝向（不改动）。
   * @param {Snake} snake 玩家蛇
   */
  InputController.prototype.applyTo = function (snake) {
    if (!this.enabled || !snake || !snake.alive) return;

    var useMouse = false, useKey = false;
    if (this.mode === 'mouse') useMouse = true;
    else if (this.mode === 'keyboard') useKey = true;
    else { // hybrid：按最近操作来源决定，互斥
      if (this.lastSource === 'mouse') useMouse = true;
      else useKey = true;
    }

    // ---- 鼠标方向 ----
    if (useMouse) {
      var ang = null;
      if (this.mousePos) {
        // 蛇头指向鼠标位置的角度
        ang = Math.atan2(this.mousePos.y - snake.y, this.mousePos.x - snake.x);
        this.lastMouseAngle = ang;
      } else if (this.lastMouseAngle !== null) {
        ang = this.lastMouseAngle; // 移出画布：保留最后有效方向
      }
      if (ang !== null) snake.setTargetAngle(ang);
      return;
    }

    // ---- 键盘方向 ----
    if (useKey) {
      if (!this._anyKey()) return; // 无按键则保持当前方向

      // 用按键合成一个方向向量 → 绝对角度（支持斜向 8 向，配合转角限制即 360° 平滑）
      var vx = 0, vy = 0;
      if (this.keys.up) vy -= 1;
      if (this.keys.down) vy += 1;
      if (this.keys.left) vx -= 1;
      if (this.keys.right) vx += 1;
      if (vx === 0 && vy === 0) return;
      snake.setTargetAngle(Math.atan2(vy, vx));
    }
  };

  global.InputController = InputController;
})(window);
