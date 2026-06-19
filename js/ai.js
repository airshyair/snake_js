/* =====================================================================
 * ai.js —— AI 蛇路径算法（游戏逻辑模块的一部分，适配人机对战）
 * 360° 连续地图下用「目标导向 + 危险规避」的轻量转向决策（非格子 BFS）：
 *  1) 目标方向：朝最近食物的角度
 *  2) 危险规避：向若干候选朝向各「前探」一段距离，过滤会撞墙/障碍/对手身体的方向
 *  3) 在安全候选中，选与目标方向最接近的；难度越高前探越远、转向越准
 * 输出：给 AI 蛇设置 targetAngle，由 snake.update 平滑执行。
 * ===================================================================== */
(function (global) {
  'use strict';

  function angleTo(ax, ay, bx, by) {
    return Math.atan2(by - ay, bx - ax);
  }

  // 在 (x,y) 沿 angle 前探 lookAhead，检测是否危险
  function isDangerous(x, y, angle, lookAhead, ctx) {
    var steps = 6;
    for (var i = 1; i <= steps; i++) {
      var t = (i / steps) * lookAhead;
      var px = x + Math.cos(angle) * t;
      var py = y + Math.sin(angle) * t;

      // 撞墙
      if (px < ctx.margin || px > ctx.w - ctx.margin ||
          py < ctx.margin || py > ctx.h - ctx.margin) return true;

      // 撞障碍
      for (var o = 0; o < ctx.obstacles.length; o++) {
        var ob = ctx.obstacles[o];
        var dx = px - ob.x, dy = py - ob.y;
        var rr = ob.r + ctx.selfRadius + 4;
        if (dx * dx + dy * dy < rr * rr) return true;
      }

      // 撞对手身体
      if (ctx.enemyBody) {
        for (var b = 0; b < ctx.enemyBody.length; b++) {
          var seg = ctx.enemyBody[b];
          var ex = px - seg.x, ey = py - seg.y;
          var er = ctx.enemyRadius + ctx.selfRadius;
          if (ex * ex + ey * ey < er * er) return true;
        }
      }
    }
    return false;
  }

  /**
   * 计算并设置 AI 蛇的期望朝向
   * @param {Snake} ai
   * @param {Object} world { w,h,margin, food, obstacles, enemy, level }
   */
  function updateAI(ai, world) {
    if (!ai.alive) return;

    var level = world.level || 'normal';
    var lookAhead = level === 'hard' ? ai.radius * 9
                  : level === 'normal' ? ai.radius * 7
                  : ai.radius * 5;

    // 目标方向：朝食物；无食物则保持直行
    var goalAngle = ai.angle;
    if (world.food) goalAngle = angleTo(ai.x, ai.y, world.food.x, world.food.y);

    var ctx = {
      w: world.w, h: world.h, margin: world.margin,
      obstacles: world.obstacles,
      selfRadius: ai.radius,
      enemyBody: world.enemy ? world.enemy.body : null,
      enemyRadius: world.enemy ? world.enemy.radius : 0
    };

    // 候选朝向：以目标方向为中心，左右扇形扫描
    var offsets = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, 1.9, -1.9, 2.6, -2.6, Math.PI];
    var chosen = null;
    for (var i = 0; i < offsets.length; i++) {
      var cand = goalAngle + offsets[i];
      if (!isDangerous(ai.x, ai.y, cand, lookAhead, ctx)) { chosen = cand; break; }
    }

    // 全部危险则保持当前（听天由命，但至少不抖）
    if (chosen === null) chosen = ai.angle;

    // 困难难度直接给精确目标；简单难度加一点随机抖动模拟"笨"
    if (level === 'easy' && Math.random() < 0.04) {
      chosen += (Math.random() - 0.5) * 0.8;
    }

    ai.setTargetAngle(chosen);
  }

  global.updateAI = updateAI;
})(window);
