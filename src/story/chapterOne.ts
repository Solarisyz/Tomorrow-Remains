export const speakers = {
  rin: "朝雾凛",
  maho: "七濑真帆",
} as const;

export type StoryLine =
  | { kind: "narration"; text: string }
  | { kind: "thought" | "dialogue" | "comms"; speaker: keyof typeof speakers; text: string };

export type StoryEvent =
  | { type: "background"; image: "opening" | "city" | "clubroom"; transition: "fadeIn" | "crossfade" | "fadeThrough" }
  | { type: "line"; line: StoryLine }
  | { type: "hold"; durationMs: number; caption?: string }
  | { type: "connect" }
  | { type: "end"; destination: "mission" };

export const chapterOne: readonly StoryEvent[] = [
  { type: "background", image: "opening", transition: "fadeIn" },
  { type: "line", line: { kind: "narration", text: "四十七年前，天空的另一侧出现了一个世界。" } },
  { type: "line", line: { kind: "narration", text: "如今，我们称两个世界之间的裂缝为界隙。" } },
  { type: "line", line: { kind: "narration", text: "而处理这些麻烦，是我的课外活动之一。" } },
  { type: "background", image: "city", transition: "crossfade" },
  { type: "hold", durationMs: 2000, caption: "晴海市　星见学园" },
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
