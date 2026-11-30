// The renderer: a bright sunset arena, two fighters drawn in code with distinct
// silhouettes and colours, and a big legible HUD. The canvas is a fixed 1280x720
// logical area, scaled to the window; every drawing decision below is in that space.
import { FIELD, FONT, PALETTE } from './config.js';
import { movePhase, STATE_ATTACK, STATE_BLOCK, STATE_HIT, STATE_JUMP, STATE_KO, STATE_WALK } from './fighters.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    offsetX = (canvas.width - FIELD.width * scale) / 2;
    offsetY = (canvas.height - FIELD.height * scale) / 2;
  }
  resize();
  if (typeof window !== 'undefined') window.addEventListener('resize', resize);

  /** Paint one frame: `world` is the game state, `screen` the screen to draw. */
  function draw(world, screen, best) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1c1420';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    const shake = world.match.shake;
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    drawStage(world.time);
    if (screen === SCREEN_TITLE) {
      drawTitle(world, best);
      return;
    }
    drawFighters(world);
    drawSparks(world);
    drawHud(world);
    if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawMatchOver(world);
    else drawBanners(world);
  }

  function drawStage(time) {
    // Sunset sky.
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.groundY);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, FIELD.groundY + 80);
    // Sun.
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(1060, 150, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 243, 176, 0.35)';
    ctx.beginPath();
    ctx.arc(1060, 150, 84, 0, Math.PI * 2);
    ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255, 247, 230, 0.85)';
    for (const [cx, cy, w] of [[180, 110, 150], [520, 70, 190], [830, 180, 130]]) {
      const x = ((cx + time * 12) % (FIELD.width + 220)) - 110;
      cloud(x, cy, w);
    }
    // Mountains and hills.
    ctx.fillStyle = PALETTE.mountainFar;
    ridge([[0, 430], [180, 330], [360, 430], [560, 320], [760, 430], [980, 350], [1280, 430]], FIELD.groundY);
    ctx.fillStyle = PALETTE.mountainNear;
    ridge([[0, 480], [220, 400], [480, 490], [760, 410], [1020, 490], [1280, 460]], FIELD.groundY);
    ctx.fillStyle = PALETTE.hill;
    ridge([[0, 560], [320, 520], [640, 565], [960, 520], [1280, 560]], FIELD.groundY + 10);
    // The fighting platform.
    ctx.fillStyle = PALETTE.platformEdge;
    ctx.fillRect(28, FIELD.groundY, FIELD.width - 56, 80);
    ctx.fillStyle = PALETTE.platformTop;
    ctx.fillRect(28, FIELD.groundY, FIELD.width - 56, 16);
    ctx.fillStyle = PALETTE.platform;
    ctx.fillRect(28, FIELD.groundY + 16, FIELD.width - 56, 64);
    // Wood planks.
    ctx.strokeStyle = 'rgba(110, 69, 32, 0.6)';
    ctx.lineWidth = 2;
    for (let x = 148; x < FIELD.width - 28; x += 120) {
      ctx.beginPath();
      ctx.moveTo(x, FIELD.groundY + 16);
      ctx.lineTo(x, FIELD.groundY + 80);
      ctx.stroke();
    }
    // Crowd silhouettes behind the platform, feet at its top edge.
    ctx.fillStyle = PALETTE.crowd;
    for (let x = 60; x < FIELD.width; x += 46) {
      const bob = Math.sin(time * 3 + x) * 3;
      ctx.beginPath();
      ctx.arc(x, FIELD.groundY - 30 + bob, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x - 13, FIELD.groundY - 22 + bob, 26, 22);
    }
  }

  function cloud(x, y, w) {
    ctx.beginPath();
    ctx.ellipse(x, y, w / 2, 22, 0, 0, Math.PI * 2);
    ctx.ellipse(x - w / 4, y + 8, w / 3, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(x + w / 4, y + 8, w / 3, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function ridge(points, baseY) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], baseY);
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.lineTo(points[points.length - 1][0], baseY);
    ctx.closePath();
    ctx.fill();
  }

  function drawFighters(world) {
    drawFighter(world.ember, world.time);
    drawFighter(world.frost, world.time);
  }

  /** One fighter, drawn from code: body, limbs, hair and trim in its own colours. */
  function drawFighter(f, time) {
    const t = f.tune;
    const groundY = FIELD.groundY - f.y;
    const cx = f.x;
    const dir = f.facing;
    const h = f.height;
    const w = f.width;
    ctx.save();
    ctx.translate(cx, groundY);
    if (f.state === STATE_KO) {
      // Lying flat, knocked out.
      ctx.rotate(dir * 0.06);
      ctx.fillStyle = t.dark;
      roundRect(-w * 0.7, -26, w * 1.4, 26, 10);
      ctx.fill();
      ctx.fillStyle = t.body;
      roundRect(-w * 0.7, -44, w * 1.4, 20, 8);
      ctx.fill();
      ctx.fillStyle = t.skin;
      ctx.beginPath();
      ctx.arc(dir * w * 0.75, -34, 13, 0, Math.PI * 2);
      ctx.fill();
      // Dizzy stars.
      ctx.fillStyle = PALETTE.spark;
      for (let i = 0; i < 3; i += 1) {
        const a = time * 4 + (i * Math.PI * 2) / 3;
        star(dir * w * 0.75 + Math.cos(a) * 26, -58 + Math.sin(a) * 8, 6);
      }
      ctx.restore();
      return;
    }
    const bob = f.state === STATE_WALK ? Math.sin(f.walkPhase) * 3 : Math.sin(time * 3 + f.x) * 2;
    const lean = f.state === STATE_HIT ? -dir * 0.16 : f.state === STATE_ATTACK ? dir * 0.1 : 0;
    ctx.rotate(lean);
    // Shadow.
    ctx.fillStyle = 'rgba(20, 10, 10, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 2, w * 0.62, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Legs.
    const legSwing = f.state === STATE_WALK ? Math.sin(f.walkPhase) * 14 : 0;
    ctx.fillStyle = t.dark;
    ctx.fillRect(-w * 0.28 - 7 + legSwing * 0.4, -52 + bob * 0.3, 14, 52);
    ctx.fillRect(w * 0.28 - 7 - legSwing * 0.4, -52 + bob * 0.3, 14, 52);
    // Body.
    ctx.fillStyle = t.body;
    roundRect(-w / 2, -h + 18 + bob, w, h - 70, 12);
    ctx.fill();
    // Belt and trim.
    ctx.fillStyle = t.trim;
    ctx.fillRect(-w / 2, -h + 66 + bob, w, 10);
    // Arms: pose depends on the state.
    drawArms(f, bob, dir);
    // Head.
    ctx.fillStyle = t.skin;
    ctx.beginPath();
    ctx.arc(dir * 4, -h + 4 + bob, 17, 0, Math.PI * 2);
    ctx.fill();
    // Hair / crest: Ember's flame, Frost's ice spikes.
    if (f.kind === 'ember') {
      ctx.fillStyle = t.hair;
      flame(0, -h - 8 + bob, dir);
    } else {
      ctx.fillStyle = t.hair;
      iceSpikes(0, -h - 6 + bob);
      // Ice shoulder pads.
      ctx.fillStyle = t.trim;
      roundRect(-w / 2 - 6, -h + 22 + bob, 16, 22, 6);
      ctx.fill();
      roundRect(w / 2 - 10, -h + 22 + bob, 16, 22, 6);
      ctx.fill();
    }
    // Eyes: a determined glare toward the opponent.
    ctx.fillStyle = '#1c1420';
    ctx.fillRect(dir * 8, -h + 2 + bob, 5, 4);
    // Block shield arc.
    if (f.state === STATE_BLOCK) {
      ctx.strokeStyle = 'rgba(159, 216, 255, 0.9)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(dir * (w / 2 + 8), -h / 2 + bob, 46, -Math.PI / 2.4, Math.PI / 2.4);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawArms(f, bob, dir) {
    const t = f.tune;
    const h = f.height;
    const w = f.width;
    ctx.fillStyle = t.skin;
    if (f.state === STATE_ATTACK && f.move) {
      const phase = movePhase(f);
      const extend = phase === 'active' ? 1 : phase === 'startup' ? 0.45 : 0.6;
      const reach = f.move === 'jab' ? 46 : f.move === 'heavy' ? 72 : 58;
      const armY = f.move === 'special' ? -h + 6 : -h + 42;
      // The striking arm, extended toward the opponent.
      ctx.fillRect(dir > 0 ? w / 2 - 6 : -w / 2 - reach * extend, armY + bob, reach * extend + 6, 15);
      ctx.beginPath();
      ctx.arc(dir * (w / 2 + reach * extend), armY + 7 + bob, 10, 0, Math.PI * 2);
      ctx.fill();
      // The guard arm stays tucked.
      ctx.fillRect(dir > 0 ? -w / 2 - 4 : w / 2 - 10, -h + 52 + bob, 14, 26);
      if (f.move === 'special') {
        // Uppercut trail.
        ctx.strokeStyle = 'rgba(255, 179, 71, 0.8)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(dir * w * 0.4, -h + 30 + bob);
        ctx.lineTo(dir * (w / 2 + reach * extend), armY - 30 + bob);
        ctx.stroke();
      }
      return;
    }
    if (f.state === STATE_BLOCK) {
      // Both forearms up in front.
      ctx.fillRect(dir > 0 ? w / 2 - 12 : -w / 2 - 2, -h + 34 + bob, 14, 34);
      ctx.fillRect(dir > 0 ? w / 2 - 26 : -w / 2 + 12, -h + 26 + bob, 14, 34);
      return;
    }
    // Guard: fists up.
    const swing = f.state === STATE_WALK ? Math.sin(f.walkPhase) * 4 : 0;
    ctx.beginPath();
    ctx.arc(dir * (w / 2 - 2) + swing, -h + 52 + bob, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(dir * (w / 2 - 18) - swing, -h + 60 + bob, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  function flame(x, y, dir) {
    ctx.beginPath();
    ctx.moveTo(x - 14, y + 8);
    ctx.quadraticCurveTo(x - 16, y - 14, x - 4, y - 20);
    ctx.quadraticCurveTo(x - 2, y - 34, x + 6, y - 26);
    ctx.quadraticCurveTo(x + 12, y - 36, x + 14, y - 18);
    ctx.quadraticCurveTo(x + 18, y - 6, x + 12, y + 8);
    ctx.closePath();
    ctx.fill();
  }

  function iceSpikes(x, y) {
    for (const [dx, hgt] of [[-12, 18], [-4, 26], [5, 22], [13, 14]]) {
      ctx.beginPath();
      ctx.moveTo(x + dx - 5, y + 6);
      ctx.lineTo(x + dx, y - hgt);
      ctx.lineTo(x + dx + 5, y + 6);
      ctx.closePath();
      ctx.fill();
    }
  }

  function star(x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? r : r / 2.4;
      const px = x + Math.cos(a) * rad;
      const py = y + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawSparks(world) {
    for (const s of world.sparks) {
      const alpha = Math.max(0, s.life / s.maxLife);
      ctx.fillStyle = s.blocked ? `rgba(159, 216, 255, ${alpha})` : `rgba(255, 225, 77, ${alpha})`;
      star(s.x, s.y, s.size * (0.6 + alpha));
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      star(s.x, s.y, s.size * 0.4);
    }
    for (const d of world.dust) {
      const alpha = Math.max(0, d.life / d.maxLife);
      ctx.fillStyle = `rgba(217, 160, 91, ${alpha * 0.7})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHud(world) {
    const { ember, frost, match } = world;
    // Health bars.
    healthBar(40, 28, 520, 34, ember.health, PALETTE.p1Health, false);
    healthBar(720, 28, 520, 34, frost.health, PALETTE.p2Health, true);
    // Names and round pips.
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 26px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText('EMBER', 44, 92);
    ctx.textAlign = 'right';
    ctx.fillText('FROST', 1236, 92);
    drawPips(44, 104, ember.roundsWon);
    drawPips(1236, 104, frost.roundsWon, true);
    // Timer.
    ctx.fillStyle = PALETTE.hudBack;
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 3;
    roundRect(600, 20, 80, 64, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 40px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.ceil(match.timer)), 640, 66);
    // Cooldown meters.
    cooldownBar(40, 128, 200, ember);
    cooldownBar(1040, 128, 200, frost);
    // Controls hint, small, at the bottom.
    ctx.fillStyle = 'rgba(255, 247, 230, 0.75)';
    ctx.font = '600 15px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('P1: A/D move · W jump · S block · F jab · G heavy · H special      P2: ←/→ move · ↑ jump · ↓ block · J jab · K heavy · L special      P pause · M mute · R restart', 640, 706);
  }

  function healthBar(x, y, w, h, health, color, flip) {
    ctx.fillStyle = PALETTE.hudBack;
    roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.save();
    roundRect(x + 3, y + 3, w - 6, h - 6, 6);
    ctx.clip();
    const fillW = (w - 6) * Math.max(0, health) / 100;
    ctx.fillStyle = PALETTE.healthBack;
    ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
    ctx.fillStyle = color;
    if (flip) ctx.fillRect(x + 3 + (w - 6 - fillW), y + 3, fillW, h - 6);
    else ctx.fillRect(x + 3, y + 3, fillW, h - 6);
    // Low-health flash.
    if (health <= 25 && health > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.25 + 0.25 * Math.sin(Date.now() / 120)})`;
      ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
    }
    ctx.restore();
    ctx.strokeStyle = PALETTE.hudBorder;
    ctx.lineWidth = 2;
    roundRect(x, y, w, h, 8);
    ctx.stroke();
  }

  function drawPips(x, y, won, right) {
    for (let i = 0; i < 2; i += 1) {
      const px = right ? x - i * 26 : x + i * 26;
      ctx.beginPath();
      ctx.arc(px, y, 9, 0, Math.PI * 2);
      ctx.fillStyle = i < won ? PALETTE.spark : 'rgba(255, 247, 230, 0.3)';
      ctx.fill();
      ctx.strokeStyle = PALETTE.hudBorder;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function cooldownBar(x, y, w, f) {
    const ready = f.specialTimer <= 0;
    const frac = ready ? 1 : 1 - f.specialTimer / f.tune.specialCooldown;
    ctx.fillStyle = 'rgba(28, 20, 32, 0.7)';
    roundRect(x, y, w, 10, 5);
    ctx.fill();
    ctx.fillStyle = ready ? PALETTE.spark : f.tune.body;
    roundRect(x, y, w * frac, 10, 5);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = '600 13px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText((ready ? 'SPECIAL READY' : 'SPECIAL…') + ` — ${f.name}`, x, y + 26);
  }

  function drawBanners(world) {
    const match = world.match;
    ctx.textAlign = 'center';
    if (match.phase === 'intro') {
      const roundText = `ROUND ${match.round}`;
      ctx.fillStyle = 'rgba(28, 20, 32, 0.55)';
      ctx.fillRect(0, 250, FIELD.width, 150);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '900 64px ' + FONT;
      ctx.fillText(roundText, 640, 320);
      if (match.phaseTime > 0.5) {
        ctx.fillStyle = PALETTE.spark;
        ctx.font = '900 84px ' + FONT;
        ctx.fillText('FIGHT!', 640, 390);
      }
    } else if (match.phase === 'roundEnd') {
      ctx.fillStyle = 'rgba(28, 20, 32, 0.55)';
      ctx.fillRect(0, 250, FIELD.width, 150);
      ctx.fillStyle = PALETTE.spark;
      ctx.font = '900 84px ' + FONT;
      ctx.fillText('K.O.!', 640, 330);
      if (match.roundWinner) {
        ctx.fillStyle = PALETTE.text;
        ctx.font = '700 40px ' + FONT;
        ctx.fillText(`${match.roundWinner} TAKES ROUND ${match.round}`, 640, 384);
      } else {
        ctx.fillStyle = PALETTE.text;
        ctx.font = '700 40px ' + FONT;
        ctx.fillText('TIME UP — DRAW ROUND', 640, 384);
      }
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(28, 20, 32, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '900 72px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', 640, 360);
    ctx.font = '600 26px ' + FONT;
    ctx.fillText('P to resume · R to restart · M to mute', 640, 410);
  }

  function drawMatchOver(world) {
    const winner = world.match.winner;
    const name = winner === 'ember' ? 'EMBER' : 'FROST';
    ctx.fillStyle = 'rgba(28, 20, 32, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.spark;
    ctx.font = '900 84px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(`${name} WINS!`, 640, 330);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 34px ' + FONT;
    ctx.fillText(`Match ${world.ember.roundsWon} — ${world.frost.roundsWon} · Enter to fight again`, 640, 390);
  }

  function drawTitle(world, best) {
    // The title screen shows the two fighters facing off behind the title.
    drawFighter(world.ember, world.time);
    drawFighter(world.frost, world.time);
    ctx.fillStyle = 'rgba(28, 20, 32, 0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.spark;
    ctx.font = '900 110px ' + FONT;
    ctx.fillText('EMBER CLASH', 640, 240);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 34px ' + FONT;
    ctx.fillText('A two-player fighting game — fire versus frost', 640, 296);
    ctx.font = '600 24px ' + FONT;
    ctx.fillText('P1: A/D move · W jump · S block · F jab · G heavy · H special', 640, 380);
    ctx.fillText('P2: ←/→ move · ↑ jump · ↓ block · J jab · K heavy · L special', 640, 416);
    ctx.fillStyle = PALETTE.spark;
    ctx.font = '900 36px ' + FONT;
    ctx.fillText('Press Enter to fight the CPU  ·  V for two players', 640, 480);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 20px ' + FONT;
    ctx.fillText('Best of 3 rounds · 60 seconds a round · First to 2 round wins', 640, 530);
    if (best > 0) {
      ctx.fillText(`Best match score: ${best}`, 640, 562);
    }
  }

  return { draw, resize };
}
