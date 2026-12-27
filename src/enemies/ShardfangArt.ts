import { paw, project, type BeastPose } from "./ShardfangMotion";
import type { Point } from "../core/contracts";

type Brush = CanvasRenderingContext2D;
const deep = "#075766", rim = "#e3fff3", jade = "#22c6a9";
const size = 128, density = 2;
export const beastAnchor = 80 / size;
export const beastScale = 1 / density;
export const beastPixels = size * density;

function band(c: Brush, y: number, h: number, ...colors: string[]) {
  const g = c.createLinearGradient(0, y, 0, y + h);
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
  return g;
}

function paint(c: Brush, path: Path2D, fill: string | CanvasGradient, edge = deep, width = 0.85) {
  c.fillStyle = fill;
  c.fill(path);
  c.strokeStyle = edge;
  c.lineWidth = width;
  c.stroke(path);
}

function oval(c: Brush, x: number, y: number, w: number, h: number, angle = 0) {
  const path = new Path2D();
  path.ellipse(x, y, w, h, angle, 0, Math.PI * 2);
  return path;
}

function crystal(c: Brush, at: Point, w: number, h: number, angle: number, hot: boolean) {
  c.save();
  c.translate(at.x, at.y);
  c.rotate(angle);
  c.scale(w, h);
  const gem = new Path2D("M-1 0 L0 -1 L1 0 L0 1 Z");
  c.fillStyle = hot ? "#ffc451" : "#70efbf";
  c.fill(gem);
  c.fillStyle = "#ffffea";
  c.fill(new Path2D("M-1 0 L0 -1 L1 0 L0 -0.2 L0 1 Z"));
  c.fillStyle = hot ? "#ff8428" : "#0ab198";
  c.fill(new Path2D("M0 1 L1 0 L0 0.2 Z"));
  c.scale(1/w, 1/h);
  c.strokeStyle = rim;
  c.lineWidth = 0.85;
  c.beginPath();
  c.moveTo(-w,0); c.lineTo(0,-h); c.lineTo(w,0); c.lineTo(0,h); c.closePath();
  c.stroke();
  c.restore();
}

// 大腿和小腿在弯曲的关节处相接，趾尖随真实脚掌抬落。
function leg(c: Brush, p: BeastPose, front: number, side: number, far: boolean) {
  const foot = paw(p, front, side);
  const root = project(p.dir, p.shift + front * (12 + p.reach * 4), side * 11, p.height);
  const knee = project(p.dir, p.shift + front * 16 - 5 + p.reach * front * 6,
    side * (18 + p.crouch * 4), p.height * 0.6 + p.air * 6);
  const joint = (a: Point, b: Point, r: number, end: number) => {
    c.save();
    c.translate(a.x, a.y);
    c.rotate(Math.atan2(a.x-b.x, b.y-a.y));
    const d = Math.hypot(b.x-a.x,b.y-a.y);
    const part = new Path2D();
    part.moveTo(-r,0);
    part.bezierCurveTo(-r,-r*1.3,r,-r*1.3,r,0);
    part.quadraticCurveTo(r,d*0.48,end,d);
    part.quadraticCurveTo(0,d+end*1.35,-end,d);
    part.quadraticCurveTo(-r,d*0.53,-r,0);
    paint(c, part, band(c,-r,d+r,far ? "#27baa4" : "#7ff5c6",jade,"#087782"));
    c.restore();
  };
  joint(root,knee,9.6,5.8);
  joint(knee,foot,6,5);
  const x = foot.x, y = foot.y;
  paint(c,oval(c,x,y,7.8,5.7),far ? "#0f978f" : "#48d9ac");
  paint(c,oval(c,x,y-1.7,5.1,1.6),far ? "#4cd5b0" : "#a2f3c1",jade,0.35);
  if (front > 0 || p.dir.y > -0.4) {
    for (const i of [-1,1,0]) {
      const toe = oval(c,x+i*4.25+p.dir.x*2,y+2-Math.abs(i)*0.65,3,3.65,p.dir.x*0.4);
      paint(c,toe,band(c,y-2,7,"#ffffff","#daffcd",far ? "#56ba9c" : "#95e5bb"),deep,0.58);
    }
  }
}

function armor(c: Brush, p: BeastPose, side: number) {
  const at = project(p.dir, p.shift + 13, side * 15, p.height + 2);
  const lateral = Math.abs(p.dir.x);
  c.save();
  c.translate(at.x,at.y);
  const facing = p.dir.y < -0.4 && lateral < 0.65 ? -side : side;
  c.scale(facing,1);
  // 左右两片镰甲随肩胛错拍。扑出时尖端向锁定方向合拢。
  c.rotate(p.reach * (0.25 + lateral * 0.41) - 0.31 * p.charge + 0.15 * p.landing - 0.1 * p.pace * Math.sin(p.step) * side);
  const blade = new Path2D("M-5 -12 Q8 -9 12 3 Q8 10 -10 15 Q2 6 -5 -12 Z");
  paint(c,blade,band(c,-11,25,"#ffffff","#bcf8d9","#5ad9a2","#fffed8"),deep);
  c.fillStyle = "#fffff2";
  c.fill(new Path2D("M-5 -12 L5 1 L12 3 Q7 -8 -5 -12 M-10 15 L4 4 L12 3 Q6 10 -10 15"));
  c.restore();
}

function head(c: Brush, p: BeastPose) {
  const d = p.dir;
  const at = project(d,p.shift + 21 + p.reach * 3,0,p.height - 1 - 3 * p.crouch);
  const hot = p.charge > 0.56 || p.reach > 0.25;
  c.save();
  c.translate(at.x,at.y);
  c.scale(d.x < 0 ? -1 : 1,1);
  const side = Math.abs(d.x);
  const nose = 18 * side;
  const jaw = new Path2D();
  jaw.moveTo(-12,0);
  jaw.bezierCurveTo(-12,-17,10,-16,13,side*2);
  jaw.lineTo(nose,10);
  jaw.closePath();
  paint(c,jaw,band(c,-12,22,"#60efc3","#0ebba1","#086378",jade));
  for (const sign of [-1,1]) {
    if (side > 0.54 && sign > 0) continue;
    c.save();
    c.translate(nose*0.78 + sign*6,4.5);
    c.rotate(-sign*0.48);
    c.shadowBlur = 7;
    c.shadowColor = hot ? "#ff9b30" : "#7dffde";
    paint(c,oval(c,0,0,3.7,1.15),hot ? "#ffdf71" : "#eaffcc",rim,0.5);
    c.restore();
  }
  // 额晶随吻部变成楔形，侧视时露出下方的眼缝。
  const brow = new Path2D();
  brow.moveTo(-7, -5);
  brow.lineTo(0,-12);
  brow.lineTo(7 + side*4,-5);
  brow.lineTo(nose, 3+side*5);
  brow.closePath();
  paint(c,brow,band(c,-12,20,"#ffffff",hot ? "#ffc75d" : "#86f4b9",jade),rim);
  const facet = new Path2D();
  facet.moveTo(-7,-5); facet.lineTo(0,-12); facet.lineTo(nose,3+side*5);
  c.fillStyle = "#fffff2"; c.fill(facet);
  crystal(c,{x:nose,y:15 + p.breath},2.75,4.3,0,hot);
  c.restore();
}

export function paintShardfang(c: Brush, p: BeastPose) {
  c.clearRect(0,0,beastPixels,beastPixels);
  c.save();
  c.scale(density,density);
  c.translate(size/2,size * beastAnchor);
  c.lineJoin = "round";
  const d = p.dir, side = Math.abs(d.x);
  const legs = [-1,1].flatMap(front => [-1,1].map(sign => ({
    front, sign, depth: front*d.y - sign*d.x,
  }))).sort((a,b) => a.depth-b.depth);
  const back = d.y < -0.30;
  const tail = () => {
    const base = project(d,p.shift-12,0,p.height);
    c.save();
    c.translate(base.x,base.y);
    c.scale(d.x < 0 ? -1 : 1,1);
    c.rotate(0.15*p.breath + p.pace*0.23*Math.sin(p.step-0.7) - p.reach*0.28);
    const tip = -25*side, rise = -16 + 3*p.breath;
    const fin = new Path2D();
    fin.moveTo(6,-4);
    fin.quadraticCurveTo(-14*side + 6,-5,tip,rise);
    fin.bezierCurveTo(tip-9,rise+16,-6,11,5,3);
    fin.closePath();
    paint(c,fin,band(c,rise,20,rim,jade,"#048085"));
    c.restore();
  };
  // 飞扑沿前爪拉出三道短光痕，和四肢一起落地收回。
  if (p.air > 0) {
    c.save();
    c.globalAlpha = p.air * 0.86;
    c.rotate(Math.atan2(d.y,d.x));
    for (const sign of [-1,1]) {
      const tip = paw(p,1,sign);
      const x = tip.x*d.x + tip.y*d.y, y = tip.y*d.x - tip.x*d.y;
      for (let i = -1; i <= 1; i++) {
        const streak = new Path2D();
        const end = y + 3*i;
        streak.moveTo(x+3,end);
        streak.lineTo(x-6,end-1.2);
        streak.lineTo(x-23+5*Math.abs(i),end+sign*3);
        streak.lineTo(x-6,end+1.2);
        c.fillStyle = i ? "#84ffdc" : "#fffbcd";
        c.fill(streak);
      }
    }
    c.restore();
  }
  for (const l of legs.slice(0,2)) leg(c,p,l.front,l.sign,true);
  if (!back) tail();
  if (back && side > 0.45) head(c,p);
  if (back) for (const sign of [-1,1]) {
    if (side < 0.65 || sign*d.x > 0) armor(c,p,sign);
  }
  const at = project(d,p.shift,0,p.height);
  const body = oval(c,at.x,at.y,22+side*3+5*p.reach,15-p.crouch*2,d.x*d.y*0.38);
  paint(c,body,band(c,at.y-15,30,"#b8ffe3","#2ad9b0","#129e98","#046579"));
  for (const l of legs.slice(2)) leg(c,p,l.front,l.sign,false);
  if (back) tail();
  if (!back) head(c,p);
  for (const sign of [-1,1]) if ((!back || side >= 0.65) && sign*d.x < 0.56) armor(c,p,sign);
  for (const i of [-1,1]) {
    const point = project(d,p.shift + 9*i,0,p.height + 20 + p.breath*i*1.4 + p.charge*3);
    crystal(c,point,9+side,3.3,-i*d.x*0.21,p.charge > 0.7 || p.reach > 0.3);
  }
  c.restore();
}
