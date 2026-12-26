import { describe, expect, it } from "vitest";
import { chapterOneTitle, rooftopDefeat, rooftopEnding, rooftopWhiteout, speakers, studentCard } from "../src/story/chapterOne";

describe("第一章战后演出", () => {
  it("保留最后一击的定格和消散，直接切到发现与拾起", () => {
    expect(rooftopDefeat).toEqual({ freezeMs: 320, durationMs: 3150 });
    const shots = rooftopEnding.filter(event => event.type === "endingShot");
    expect(shots.map(event => event.image)).toEqual(["notice", "pickup", "answer", "return"]);
    const { holdMs, fadeMs, settleMs } = rooftopWhiteout;
    expect(shots[0].durationMs).toBe(holdMs + fadeMs + settleMs);
  });

  it("学生证仅印标题和姓名，拾起后留白再接通通讯", () => {
    expect(studentCard).toEqual({
      heading: "星见学园 · 学生证",
      name: "姓名：" + speakers.rin,
    });
    expect(rooftopEnding.map(event => event.type === "line" ? event.line.kind : event.type)).toEqual([
      "endingShot", "dialogue", "endingShot", "endingShot", "connect", "comms", "endingShot", "dialogue", "end",
    ]);
    expect(rooftopEnding.slice(3, 5)).toEqual([
      { type: "endingShot", image: "answer", durationMs: 2250 },
      { type: "connect", leadInMs: 140 },
    ]);
    expect(rooftopEnding.flatMap(event => event.type === "line" && "speaker" in event.line ? [event.line.speaker] : []))
      .toEqual(["rin", "maho", "rin"]);
    expect(rooftopEnding.at(-1)).toEqual({ type: "end", destination: "chapterComplete" });
    expect(chapterOneTitle).toBe("第一章 · 晴空下的异响　完");
  });
});
