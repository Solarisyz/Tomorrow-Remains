export const speakers = {
  rin: "朝雾凛",
  maho: "七濑真帆",
} as const;

export type StoryLine =
  | { kind: "narration"; text: string }
  | { kind: "thought" | "dialogue" | "comms"; speaker: keyof typeof speakers; text: string };

export type StoryEvent =
  | { type: "background"; image: "opening" | "city" | "clubroom" | "schoolEntrance" | "stableNode"; transition: "fadeIn" | "crossfade" | "fadeThrough"; sound?: "air" | "campus" }
  | { type: "line"; line: StoryLine }
  | { type: "hold"; durationMs: number; caption?: string }
  | { type: "connect" }
  | { type: "end"; destination: "mission" | "floatingSchool" | "stableNode" };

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
  { type: "end", destination: "mission" },
];

export const mission001 = {
  id: "001",
  name: "空中庭院异常调查",
  issuer: "星见学园",
  agent: speakers.rin,
  danger: "E",
  objective: "调查界隙异常信号",
  reward: "双倍实践学分",
} as const;

export const skyGardenDialogue = {
  entry: { kind: "comms", speaker: "maho", text: "返航锚连接正常。前面有几只浮游体，注意安全。" },
  echo: { kind: "dialogue", speaker: "rin", text: "共鸣残响？这里的以太浓度还挺高嘛。" },
  exit: { kind: "dialogue", speaker: "rin", text: "老师，庭院后面什么时候多了一栋楼？" },
} as const satisfies Record<string, StoryLine>;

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
  stabilized: { kind: "comms", speaker: "maho", text: "返航坐标已同步。右边的裂口接着上层天台。" },
} as const satisfies Record<string, StoryLine>;

export const stableNodeComms: readonly StoryEvent[] = [
  { type: "background", image: "stableNode", transition: "fadeIn" },
  { type: "connect" },
  { type: "line", line: { kind: "comms", speaker: "rin", text: "老师，听得见吗？教学楼的三处读数都记下来了。我到稳定节点了。" } },
  { type: "line", line: { kind: "comms", speaker: "maho", text: "听得见，返航坐标已同步。前方监测节点的以太读数在往上跳，源头在天台。" } },
  { type: "line", line: { kind: "comms", speaker: "maho", text: "右边有应急补给。先检查装备。要是信号突然增强，就按返航坐标撤离。" } },
  { type: "line", line: { kind: "comms", speaker: "rin", text: "明白。我沿着信号上去。" } },
  { type: "end", destination: "stableNode" },
];
