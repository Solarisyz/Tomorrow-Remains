// 一个完整的左右脚循环，距离单位为世界像素。
const stride = 104;
const framesPerStride = 6;
// Arcade Physics 以固定频率步进，高刷新率下相邻两次渲染可能共用一次物理更新。
const stopDelayMs = 40;

export class RunCycle {
  private distance = 0;
  private lastMotionMs = -Infinity;

  // 每个循环有两次腾空。每只脚支撑时，阴影恢复到待机大小。
  get lift(): number {
    if (this.lastMotionMs === -Infinity) return 0;
    return (1 + Math.cos(4 * Math.PI * this.distance / stride)) / 2;
  }

  advance(travel: number, moving: boolean, nowMs: number): number | undefined {
    if (moving && travel > 0) {
      this.distance = (this.distance + travel) % stride;
      this.lastMotionMs = nowMs;
    }
    if (!moving || nowMs - this.lastMotionMs >= stopDelayMs) {
      this.distance = 0;
      this.lastMotionMs = -Infinity;
      return undefined;
    }
    return Math.floor(this.distance * framesPerStride / stride);
  }
}
