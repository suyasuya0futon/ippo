import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyDB, type DB, type DayCondition } from "../types";
const state = vi.hoisted(() => ({ db: null as DB | null }));
vi.mock("../store", () => ({
  useStore: () => state.db, todayStr: () => "2026-12-09",
  postMood: vi.fn(), editMood: vi.fn(), removeMood: vi.fn(),
}));
import DoneBookScreen from "./DoneBookScreen";

beforeEach(() => {
  state.db = structuredClone(emptyDB);
  state.db.doneLogs.push({ id: "old", date: "2026-12-09", refId: "removed-task", refType: "item", title: "以前の完了履歴", tag: null, doneAt: "2026-12-09T00:00:00Z" });
});

describe("きろく帳の表示", () => {
  it.each<[DayCondition, string]>([
    ["danger", "危険"], ["wave", "きびしい"], ["coping", "耐えてる"], ["calm", "おだやか"], ["energetic", "元気"],
  ])("%s の投稿が1件でも、カレンダーと時間軸に表示する", (condition, label) => {
    state.db!.moodEntries.push({ id: "mood", date: "2026-12-09", recordedAt: new Date(2026, 11, 9, 21, 15).toISOString(), condition, note: "そのときの気持ち", createdAt: "2026-12-09T12:15:00Z" });
    const html = renderToStaticMarkup(<DoneBookScreen />);
    expect(html).toContain(`aria-label="2026年12月9日（水）、${label}、ひとことあり、できたこと1件"`);
    expect(html).toMatch(/class="donebook-mark" aria-hidden="true"><svg/);
    expect(html).toContain("mood-chart-point");
    expect(html).not.toContain("<polyline");
    expect(html).toContain("そのときの気持ち");
    expect(html).toContain("以前の完了履歴");
    expect(html).not.toContain("できたことを追加");
    expect(html).not.toContain("同じボタンをもう一度押すと");
    expect(html).not.toContain("<textarea");
  });
  it("時刻不明の引継ぎ記録とメモだけの旧記録を失わず、架空の点を作らない", () => {
    state.db!.dayNotes.push({ date: "2026-12-09", note: "以前のメモだけ", condition: null });
    state.db!.moodEntries.push({ id: "legacy", date: "2026-12-09", recordedAt: null, condition: "calm", note: "以前の調子", createdAt: "2026-12-09T00:00:00Z" });
    const html = renderToStaticMarkup(<DoneBookScreen />);
    expect(html).toContain("時刻未記録");
    expect(html).toContain("以前のメモだけ");
    expect(html).toContain("以前の調子");
    expect(html).not.toContain('class="mood-chart-point"');
  });
  it("未記録日は印なしで、時間軸の枠だけ表示する", () => {
    const html = renderToStaticMarkup(<DoneBookScreen />);
    expect(html.match(/class="donebook-mark" aria-hidden="true"><svg/g)).toBeNull();
    expect(html).toContain("調子の記録なし");
    expect(html).toContain("調子を記録すると、ここに表示されます。");
  });
});
