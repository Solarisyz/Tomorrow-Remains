import { roof, skyRay } from "../../config/skyRay";
import { sparkle } from "./RayArt";

type Brush = CanvasRenderingContext2D;
const { inner: radius, center, projection, perspective } = roof;
const depth = radius * projection;
const baseY = center.y + radius ** 2 * perspective;
const halo = 1.65 * radius;
export const pillarFrame = { width: Math.ceil(halo * 2), height: Math.ceil(baseY + halo * projection) };

function smooth(t: number) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function glow(c: Brush, impact: number) {
  c.save();
  c.scale(1, projection);
  const pool = c.createRadialGradient(0, 0, 0, 0, 0, halo);
  pool.addColorStop(0, "#fff8ad");
  pool.addColorStop(0.48, "#ffbb26cb");
  pool.addColorStop(0.59, "#fffcd8");
  pool.addColorStop(0.64, "#ffc227b8");
  pool.addColorStop(1, "#ffa60000");
  c.fillStyle = pool;
  c.fillRect(-halo, -halo, halo * 2, halo * 2);
  c.beginPath();
  c.arc(0, 0, radius, 0, Math.PI * 2);
  c.fillStyle = "rgba(255,255,226," + impact + ")";
  c.fill();
  c.restore();
}

// 柱面两侧的视线穿过更厚的光层。后壁止于后半弧，前壁越过本体，一直落到近侧弧线。
function curtain(c: Brush, front: boolean, t: number, impact: number) {
  c.save();
  c.beginPath();
  c.moveTo(radius, -baseY);
  c.ellipse(0, 0, radius, depth, 0, 0, Math.PI, !front);
  c.lineTo(-radius, -baseY);
  c.closePath();
  c.clip();
  const wall = c.createLinearGradient(-radius, 0, radius, 0);
  for (const [u, color] of [
    [0, "#fffef4"], [0.016, "#fff69c"], [0.05, "#ffb51ac9"], [0.10, "#ffe5538f"],
    [0.19, "#fff3ac62"], [0.34, "#ffe57543"],
  ] as const) {
    wall.addColorStop(u, color);
    wall.addColorStop(1 - u, color);
  }
  wall.addColorStop(0.5, "#fff5b830");
  c.fillStyle = wall;
  c.fillRect(-radius, -baseY, 2 * radius, baseY + depth);
  const light = c.createLinearGradient(0, -baseY, 0, depth);
  light.addColorStop(0, "#fffedf9e");
  light.addColorStop(0.36, "#ffc9444a");
  light.addColorStop(0.75, "#ffec860b");
  light.addColorStop(1, "#fffcd7cc");
  c.fillStyle = light;
  c.fillRect(-radius, -baseY, 2 * radius, baseY + depth);
  if (front && impact > 0) {
    c.fillStyle = "rgba(255,255,229," + impact * 0.7 + ")";
    c.fillRect(-radius, -baseY, 2 * radius, baseY + depth);
  }
  // 用角度分布光丝，两侧自然变密。光丝从各自的落地点向上流动。
  const alpha = c.globalAlpha;
  for (let i = 0; i < 36; i++) {
    const a = i * 2.4 + t * 0.36;
    const x = radius * Math.cos(a);
    const y = (front ? 1 : -1) * depth * Math.abs(Math.sin(a));
    const h = (t * (86 + i % 5 * 22) + i * 113) % (baseY + depth);
    const w = i % 5 === 0 ? 5 : 0.8 + i % 3;
    c.globalAlpha = alpha * (0.23 + 0.17 * Math.sin(i * 53 + t * 5));
    c.fillStyle = i % 4 ? "#fffff0" : "#ffcf48";
    c.fillRect(x - w / 2, y - h - 98, w, 98 + i % 6 * 16);
    c.globalAlpha = alpha * 0.94;
    if (i % 3 === 0) sparkle(c, x, y - h, 0.52 + i % 5 * 0.19);
    else c.fillRect(x, y - h, 1.4, 4 + i % 8);
  }
  c.restore();
}

function hoops(c: Brush, front: boolean, t: number) {
  c.save();
  const alpha = c.globalAlpha;
  const arc = (y: number, scale: number, w: number, color: string) => {
    c.beginPath();
    c.ellipse(0, y, radius * scale, depth * scale, 0, 0, Math.PI, !front);
    c.strokeStyle = color;
    c.lineWidth = w;
    c.stroke();
  };
  arc(0, 1, 8, "#ffac20b3");
  arc(0, 1, 3, "#fffdea");
  arc(0, 1.09, 1.3, "#fffbd6");
  arc(0, 0.92, 1, "#fff9c8");
  for (let i = 0; i < 2; i++) {
    const u = (t * 0.46 + i / 2) % 1;
    const y = -u * (baseY + depth);
    c.globalAlpha = alpha * 0.68 * Math.sin(Math.PI * u);
    arc(y, 1, 5, "#ffcd4677");
    arc(y, 1, 1.6, "#fffef3");
    arc(y - 6, 1, 0.7, "#fffde0");
  }
  c.restore();
}

export function paintPillar(c: Brush, skin: HTMLCanvasElement, bodyY: number, size: number, p: number) {
  const t = p * skyRay.pillar.duration;
  const opacity = 1 - smooth((p - 0.76) / 0.24);
  const impact = 1 - smooth(p / 0.16);
  c.clearRect(0, 0, c.canvas.width, c.canvas.height);
  c.save();
  c.translate(c.canvas.width / 2, baseY);
  c.globalAlpha = opacity;
  glow(c, impact);
  curtain(c, false, t, impact);
  hoops(c, false, t);

  // 只柔化正在振翅的本体，地面预警、人物与柱壁始终清晰。
  c.save();
  const haze = (1 - smooth((p - 0.51) / 0.46)) * (1 - p * 0.46);
  const float = 32 * Math.sin(p * Math.PI) ** 2;
  c.filter = `blur(${haze * 2.9}px) sepia(${haze * 0.64}) brightness(${1 + haze * 0.11})`;
  c.globalAlpha = 1 - 0.19 * haze;
  c.drawImage(skin, -size / 2, bodyY - baseY - float - size / 2, size, size);
  c.restore();

  curtain(c, true, t, impact);
  hoops(c, true, t);
  for (const side of [-1, 1]) {
    const x = side * radius;
    const rim = c.createLinearGradient(x - 36, 0, x + 36, 0);
    rim.addColorStop(0, "#ffb90000");
    rim.addColorStop(0.5, "#ffaf168c");
    rim.addColorStop(1, "#ffb90000");
    c.fillStyle = rim;
    c.fillRect(x - 36, -baseY, 72, baseY);
    for (let i = 0; i < 12; i++) {
      const u = (i * 0.618 + t * (0.32 + i % 4 * 0.06)) % 1;
      const drift = 7 + 24 * Math.sin(i * 3.4 + t + side) ** 2;
      sparkle(c, x + drift * side, -u * baseY, Math.sin(Math.PI * u) * (0.42 + i % 3 * 0.36));
    }
    c.fillStyle = "#fffde5";
    c.fillRect(x - 1.5, -baseY, 3, baseY);
    sparkle(c, x, -4, 1.8);
  }
  c.restore();
  return opacity;
}
