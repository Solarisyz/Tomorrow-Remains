// 巡空鳐的矢量原画。局部坐标朝下，翼根固定，腕部、翼尖和触须沿各自的曲线运动。
export type RayPose = {
  time: number;
  gold: number;
  lift: number; // 负值抬画面左翼，正值抬右翼
  sweep: number;
  fold: number;
  glide: number;
  flare: number;
};

type Brush = CanvasRenderingContext2D;
const white = "#fffefa";
const star = new Path2D("M0 -9 Q1 -1 6 0 Q1 1 0 9 Q-1 1 -6 0 Q-1 -1 0 -9");

export function sparkle(c: Brush, x: number, y: number, size: number) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.fillStyle = white;
  c.fill(star);
  c.restore();
}

function mix(blue: number, gold: number, t: number) {
  const channel = (n: number) => ((blue >> n) & 255) * (1 - t) + ((gold >> n) & 255) * t;
  return "rgb(" + [16, 8, 0].map(channel).join(",") + ")";
}

function band(c: Brush, top: number, bottom: number, colors: string[]) {
  const g = c.createLinearGradient(0, top, 0, bottom);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function tendrils(c: Brush, p: RayPose) {
  c.save();
  c.lineCap = "round";
  c.shadowColor = mix(0xffbe56, 0xff392f, p.gold);
  c.shadowBlur = 6;
  for (let i = -3; i <= 3; i++) {
    const x = i * 12;
    const flow = Math.sin(p.time * 4 + i) * 9;
    const y = 86 - Math.abs(i) * 6 - p.glide * 152;
    const line = new Path2D();
    line.moveTo(x, 9);
    line.bezierCurveTo(x - flow, 45, 1.85*x + flow, y * 0.52, x * 1.72 - flow, y);
    c.lineWidth = i % 2 ? 2.7 : 3.6;
    c.strokeStyle = mix(0xe99c3e, 0x8b0d32, p.gold);
    c.stroke(line);
    c.lineWidth *= 0.49;
    c.strokeStyle = mix(0xfffada, 0xff4427, p.gold);
    c.stroke(line);
    sparkle(c, x * 1.72 - flow, y, 0.32);
  }
  c.restore();
}

function wing(c: Brush, side: number, p: RayPose, deep: string, sea: string, glow: string) {
  c.save();
  c.scale(side, 1);
  const raise = Math.max(0, side * p.lift);
  const cut = Math.max(0, side * p.sweep);
  const wave = Math.sin(p.time * 3.2 - 0.8);
  // 抬翼时腕部折起，翼尖收向躯干上方，外缘沿扬起的晶脊呈折面。
  const tip = 129 - 83*p.fold - 28*p.glide - 62*raise + 8*p.flare;
  const y = -34 + 11*wave*(1-raise) - 100*raise + 89*cut - 56*p.glide - 48*p.fold;
  const wrist = 80 - 42*p.fold - 21*raise;
  const bend = 0.37*y + 9 + 5*Math.sin(p.time * 3.2) - 25*raise;
  const web = new Path2D();
  web.moveTo(0, -23);
  web.bezierCurveTo(46-21*raise, -40-22*raise, wrist-20*raise, bend+24-28*raise, tip, y);
  web.bezierCurveTo(tip-10+32*raise, y+45, wrist+12+15*raise, bend+24, wrist-9, bend+22);
  web.bezierCurveTo(47, bend+16+12*raise, 23, 25, 0, 38);
  web.closePath();
  c.fillStyle = band(c, -35 - 82*raise, 39, [white, glow, deep, sea, glow, white]);
  c.strokeStyle = white;
  c.lineWidth = raise || p.fold ? 3.5 : 1.7;
  c.shadowBlur = 8 + 15 * (raise + p.fold);
  c.shadowColor = raise ? "#ffb14f" : p.fold ? mix(0x007dff, 0xff3218, p.gold) : sea;
  c.stroke(web);
  c.shadowBlur = 0;
  c.fill(web);
  c.clip(web);
  for (let i = 0; i < 6; i++) {
    const path = new Path2D();
    path.moveTo(2, 32 - 3*i);
    path.bezierCurveTo(36, -53 + 11*i, wrist + 5, bend + 30 - 8*i, tip, y);
    path.quadraticCurveTo(wrist, bend + 44 - 8*i, 2, 32 - 3*i);
    c.globalAlpha = i % 2 ? 0.27 : 0.52;
    c.fillStyle = [glow, white, deep][i % 3];
    c.fill(path);
  }
  c.globalAlpha = 0.74;
  const rim = new Path2D();
  rim.moveTo(tip, y);
  rim.lineTo(wrist - 6, bend + 7);
  rim.lineTo(tip - 13, y + 34);
  rim.lineTo(wrist, bend + 21);
  rim.lineTo(tip, y + 45);
  rim.closePath();
  c.fillStyle = white;
  c.fill(rim);
  c.globalAlpha = 1;
  for (let i = 0; i < 19; i++) {
    sparkle(c, 24 + i * 29 % 81, (i*13 % 32) - 14 + bend*0.45, 0.21 + 0.13*Math.sin(p.time*5+i));
  }
  if (raise > 0) {
    const ridge = new Path2D();
    ridge.moveTo(12, 13);
    ridge.quadraticCurveTo(wrist - 14, bend + 18, tip, y);
    c.globalAlpha = raise;
    c.strokeStyle = white;
    c.lineWidth = 2.4;
    c.stroke(ridge);
    c.globalAlpha = 1;
  }
  sparkle(c, wrist - 11, bend + 5, 0.58 + raise);
  c.restore();
}

const mantle = new Path2D("M0 39 C-5 16 -56 1 -34 -21 Q-21 -28 -10 -30 Q0 -36 10 -30 Q21 -28 34 -21 C56 1 5 16 0 39");
const horn = new Path2D("M20 -21 C53 -29 28 -57 15 -47 C11 -43 23 -41 31 -37 Q39 -27 20 -21");
const keel = new Path2D("M0 37 Q-3 12 -29 -4 Q-5 6 0 17 Q5 6 29 -4 Q3 12 0 37");

export function paintRay(c: Brush, p: RayPose) {
  const deep = mix(0x10398c, 0xaf4215, p.gold);
  const sea = mix(0x0297d4, 0xffac07, p.gold);
  const glow = mix(0x85f6ff, 0xffef81, p.gold);
  tendrils(c, p);
  for (const side of [-1, 1]) wing(c, side, p, deep, sea, glow);
  c.strokeStyle = white;
  c.lineWidth = 1.5;
  c.fillStyle = band(c, -34, 37, [glow, sea, deep, sea, glow, white]);
  c.fill(mantle);
  c.fillStyle = band(c, -7, 37, [glow, white, "#ffc953"]);
  c.fill(keel);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    c.fillStyle = band(c, -47, -20, [white, glow, sea]);
    c.fill(horn);
    c.stroke(horn);
    c.fillStyle = "#ffdd69";
    c.strokeStyle = deep;
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(22, 7, 5, 2.4, -0.49, 0, Math.PI*2);
    c.stroke();
    c.fill();
    c.restore();
  }
  c.save();
  c.shadowColor = glow;
  c.shadowBlur = 9;
  sparkle(c, 0, -11, 1.3 + Math.sin(p.time * 4) * 0.22);
  sparkle(c, -9, -4, 0.46);
  sparkle(c, 10, -17, 0.38);
  c.restore();
}

export const featherStyles = [
  { key: "ray-feather-ice", edge: 0x0057c9, core: 0xf4ffff, facet: "#29caff", shade: "#07389d" },
  { key: "ray-feather-sun", edge: 0xd51b16, core: 0xffeb65, facet: "#ff9511", shade: "#a50d24" },
] as const;

export const featherFrame = { width: 112, height: 40, center: 80 };

export function paintFeather(c: Brush, style: typeof featherStyles[number]) {
  const edge = "#" + style.edge.toString(16).padStart(6, "0");
  const core = "#" + style.core.toString(16);
  c.save();
  c.translate(featherFrame.center, featherFrame.height / 2);
  // 在弹体的局部坐标里画拖尾，命中点始终位于晶体中心。
  const trail = c.createLinearGradient(-78, 0, 0, 0);
  trail.addColorStop(0, edge + "00");
  trail.addColorStop(0.76, edge + "db");
  trail.addColorStop(1, style.facet);
  c.fillStyle = trail;
  c.fill(new Path2D("M-78 -2 Q-32 -2 0 -10 L0 10 Q-32 2 -78 2 Z"));
  c.fillStyle = core;
  c.fill(new Path2D("M-60 0 L-8 -2 L-8 2 Z"));
  const shard = new Path2D("M-23 0 L-9 -9 L7 -6 L23 0 L7 6 L-9 9 Z");
  c.shadowBlur = 7;
  c.shadowColor = edge;
  c.lineWidth = 2;
  c.strokeStyle = style.shade;
  c.stroke(shard);
  c.shadowBlur = 0;
  c.fillStyle = band(c, -9, 9, [edge, style.facet, core, edge, style.shade]);
  c.fill(shard);
  c.fillStyle = edge;
  c.fill(new Path2D("M-23 0 L-9 -9 L-4 -3 L10 0 L-8 8 Z"));
  c.fillStyle = core;
  c.fill(new Path2D("M-18 0 L-5 -5 L22 0 L-5 4 Z"));
  c.fillStyle = white;
  c.fill(new Path2D("M-12 0 L-3 -3 L16 0 Z"));
  sparkle(c, -5, -2, 0.8);
  c.restore();
}
