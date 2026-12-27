// 图集五行分别朝右、右下、下、上、右上。坐标为每帧脚下投影中心。
const anchors = [
  [[131, 260], [398, 254], [704, 249], [1007, 262]],
  [[136, 534], [398, 521], [702, 532], [1000, 540]],
  [[137, 810], [412, 801], [705, 819], [990, 818]],
  [[141, 1084], [405, 1097], [703, 1078], [991, 1090]],
  [[135, 1376], [408, 1377], [701, 1365], [992, 1377]],
];
const columns = [0, 266, 551, 855, 1122];
const rows = [0, 276, 551, 834, 1110, 1402];
const directionRows = [0, 1, 2, 1, 0, 4, 3, 4];

export function dodgeFrame(direction: number, progress: number, perfect?: number) {
  const row = directionRows[direction];
  // 接触时收身定格，随后蹬地腾起、展身落地。按剩余闪避时间重排帧，脚底仍跟随物理中心。
  const column = perfect !== undefined ? (perfect < 0.24 ? 1 : perfect < 0.7 ? 2 : 3)
    : progress < 0.15 ? 0 : progress < 0.44 ? 1 : progress < 0.76 ? 2 : 3;
  const [footX, footY] = anchors[row][column];
  const x = columns[column], y = rows[row];
  const width = columns[column + 1] - x, height = rows[row + 1] - y;
  const lift = perfect === undefined ? Math.sin(Math.PI * progress) ** 2
    : Math.sin(Math.PI * perfect) ** 2;
  const press = perfect === undefined ? 0 : Math.max(0, 1 - perfect / 0.32) ** 2;
  const lean = Math.cos(direction * Math.PI / 4) * (press * 0.21 - lift * 0.10);
  return {
    key: String(row * 4 + column), flip: direction >= 3 && direction <= 5,
    x, y, width, height, lift, lean,
    heightOffset: (perfect === undefined ? 6 : 15) * lift - 4 * press,
    originX: (footX - x) / width, originY: (footY - y) / height,
  };
}
