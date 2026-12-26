export const speakers = {
  rin: "朝雾凛",
  maho: "七濑真帆",
} as const;

export type StoryLine =
  | { kind: "narration"; text: string }
  | { kind: "thought" | "dialogue" | "comms"; speaker: keyof typeof speakers; text: string };

export type StoryEvent =
  | { type: "background"; image: "opening" | "city" | "clubroom" | "schoolEntrance" | "stableNode"; transition: "fadeIn" | "crossfade" | "fadeThrough"; sound?: "air" | "campus" }
  | { type: "line"; line: StoryLine; layout?: "compact" }
  | { type: "hold"; durationMs: number; caption?: string }
  | { type: "connect"; leadInMs?: number }
  | { type: "endingShot"; image: "notice" | "pickup" | "answer" | "return"; durationMs: number }
  | { type: "end"; destination: "skyGarden" | "gardenBattle" | "floatingSchool" | "stableNode" | "chapterComplete" };

export const chapterOne: readonly StoryEvent[] = [
  { type: "background", image: "opening", transition: "fadeIn", sound: "air" },
  { type: "line", line: { kind: "narration", text: "四十七年前，天空的另一侧出现了一个世界。" } },
  { type: "line", line: { kind: "narration", text: "如今，我们称两个世界之间的裂缝为界隙。" } },
  { type: "line", line: { kind: "narration", text: "而处理这些麻烦，是我的课外活动之一。" } },
  { type: "background", image: "city", transition: "crossfade", sound: "campus" },
  { type: "hold", durationMs: 4400, caption: "晴海市　星见学园" },
  { type: "background", image: "clubroom", transition: "fadeThrough" },
  { type: "line", line: { kind: "thought", speaker: "rin", text: "终于下课了！接下来可是宝贵的周末……" } },
  { type: "line", line: { kind: "thought", speaker: "rin", text: "先去买杯冰饮，然后回宿舍好好休息一下吧。" } },
  { type: "line", line: { kind: "thought", speaker: "rin", text: "至于还差的那点实践学分……就交给下周的我好了！" } },
  { type: "connect" },
  { type: "line", line: { kind: "comms", speaker: "maho", text: "凛，还没走吧？" } },
  { type: "line", line: { kind: "dialogue", speaker: "rin", text: "……老师，我现在说已经走了还来得及吗？" } },
  { type: "line", line: { kind: "comms", speaker: "maho", text: "东侧空中庭院出现了小型界隙。低危险等级，预计十分钟就能解决。" } },
  { type: "line", line: { kind: "dialogue", speaker: "rin", text: "有额外学分吗？" } },
  { type: "line", line: { kind: "comms", speaker: "maho", text: "双倍。" } },
  { type: "line", line: { kind: "dialogue", speaker: "rin", text: "马上出发！" } },
  { type: "end", destination: "skyGarden" },
];

export const skyGardenDialogue = {
  entry: { kind: "comms", speaker: "maho", text: "返航锚连接正常。前面有几只浮游体，注意安全。" },
  echo: { kind: "dialogue", speaker: "rin", text: "共鸣残响？这里的以太浓度还挺高嘛。" },
  exit: { kind: "dialogue", speaker: "rin", text: "老师，庭院后面什么时候多了一栋楼？" },
} as const satisfies Record<string, StoryLine>;

export const skyGardenArrival: readonly StoryEvent[] = [
  { type: "connect" },
  { type: "line", line: skyGardenDialogue.entry },
  { type: "line", line: skyGardenDialogue.echo },
  { type: "end", destination: "gardenBattle" },
];

export const schoolArrival: readonly StoryEvent[] = [
  { type: "background", image: "schoolEntrance", transition: "fadeIn" },
  { type: "line", line: { kind: "thought", speaker: "rin", text: "这台售货机还亮着……学园的入口怎么会浮在半空？" } },
  { type: "connect" },
  { type: "line", line: { kind: "comms", speaker: "maho", text: "凛，先别离开平台。空间读数又变了。" } },
  { type: "line", line: { kind: "dialogue", speaker: "rin", text: "老师，原来的出口没了。前面只剩下这栋教学楼。" } },
  { type: "line", line: { kind: "comms", speaker: "maho", text: "界隙正在向深层延伸。去实验区找稳定节点，我来重算返航坐标。" } },
  { type: "end", destination: "floatingSchool" },
];

export const schoolDialogue = {
  stabilized: { kind: "thought", speaker: "rin", text: "返航坐标更新了。右边裂口后面的空间好像稳定一些。" },
} as const satisfies Record<string, StoryLine>;

export const stableNodeComms: readonly StoryEvent[] = [
  { type: "background", image: "stableNode", transition: "fadeIn" },
  { type: "connect" },
  { type: "line", line: { kind: "comms", speaker: "maho", text: "凛！终于联系上你了。那边情况怎么样？" } },
  { type: "line", line: { kind: "comms", speaker: "rin", text: "教学楼的三处读数都记下了，我已经到稳定区啦。轻轻松松！" } },
  { type: "line", line: { kind: "comms", speaker: "maho", text: "做得漂亮，凛。返航坐标也同步好了。" } },
  { type: "line", line: { kind: "comms", speaker: "maho", text: "等等……前方探测到异常以太源。这个方向是……天台？" } },
  { type: "line", line: { kind: "comms", speaker: "maho", text: "凛，上去以后一定要小心。要是信号再增强，就立刻撤回来。" } },
  { type: "line", line: { kind: "comms", speaker: "rin", text: "没问题，老师。交给我吧！" } },
  { type: "end", destination: "stableNode" },
];

// 起始时间以毫秒计，缩放相对铺满画布的尺寸，垂直偏移以设计像素计。
export const rooftopIntro = {
  durationMs: 9400,
  titleAtMs: 8800,
  bossName: "巡空鳐",
  shots: [
    { image: "threshold", startMs: 0, zoom: [1.03, 1.12], offsetY: [0, 21] },
    { image: "plaza", startMs: 1600, zoom: [1, 1.045], offsetY: [0, 4] },
    { image: "surfacing", startMs: 3700, zoom: [1.08, 1.14], offsetY: [-20, 26] },
    { image: "reveal", startMs: 6500, zoom: [1.08, 1], offsetY: [10, 0] },
  ],
} as const;

// 保持最后一击和消散的节奏，白场直接切入发现学生证的近景。
export const rooftopDefeat = { freezeMs: 320, durationMs: 3150 };
export const rooftopWhiteout = { color: 0xfffdf4, holdMs: 240, fadeMs: 1500, settleMs: 520 };
export const studentCard = {
  heading: "星见学园 · 学生证",
  name: "姓名：朝雾凛",
};
export const chapterOneTitle = "第一章 · 晴空下的异响　完";

export const rooftopEnding: readonly StoryEvent[] = [
  {
    type: "endingShot",
    image: "notice",
    durationMs: rooftopWhiteout.holdMs + rooftopWhiteout.fadeMs + rooftopWhiteout.settleMs,
  },
  { type: "line", layout: "compact", line: { kind: "dialogue", speaker: "rin", text: "学生证？怎么会掉在这种地方……" } },
  { type: "endingShot", image: "pickup", durationMs: 2900 },
  { type: "endingShot", image: "answer", durationMs: 2250 },
  { type: "connect", leadInMs: 140 },
  { type: "line", line: { kind: "comms", speaker: "maho", text: "凛？听得到吗？界隙要关闭了。" } },
  { type: "endingShot", image: "return", durationMs: 850 },
  { type: "line", line: { kind: "dialogue", speaker: "rin", text: "……嗯，我这就回来。" } },
  { type: "end", destination: "chapterComplete" },
];
