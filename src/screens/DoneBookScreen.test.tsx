import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyDB, type DB, type DayCondition } from "../types";
const state = vi.hoisted(() => ({ db: null as DB | null }));
vi.mock("../store", () => ({
  useStore: () => state.db,
  todayStr: () => "2026-12-09",
  toggleDayCondition: vi.fn(),
  updateDayNote: vi.fn(),
}));
import DoneBookScreen from "./DoneBookScreen";

beforeEach(() => {
  state.db = structuredClone(emptyDB);
  state.db.doneLogs.push({ id: "old", date: "2026-12-09", refId: "removed-task", refType: "item", title: "以前の完了履歴", tag: null, doneAt: "2026-12-09T00:00:00Z" });
});

describe("きろく帳の表示", () => {
  it.each<[DayCondition, string]>([
    ["danger", "危険"], ["wave", "波が激しい"], ["coping", "耐えれてる"], ["calm", "おだやか"], ["energetic", "元気"],
  ])("%s をカレンダーのSVGと読み上げラベルで表示する", (condition, label) => {
    state.db!.dayNotes.push({ date: "2026-12-09", note: "以前のひとこと", condition });
    const html = renderToStaticMarkup(<DoneBookScreen />);
    expect(html).toContain(`aria-label="2026年12月9日（水）、${label}、ひとことあり、できたこと1件"`);
    expect(html).toMatch(/class="donebook-mark" aria-hidden="true"><svg/);
    expect(html).toContain(`aria-pressed="true" aria-label="${label}"`);
    expect(html.match(/<textarea/g)).toHaveLength(1);
    expect(html).toContain("以前のひとこと");
    expect(html).toContain("以前の完了履歴");
    expect(html).not.toContain("できたことを追加");
  });
  it("未記録日の調子欄にはSVGを表示しない", () => {
    const html = renderToStaticMarkup(<DoneBookScreen />);
    expect(html.match(/class="donebook-mark" aria-hidden="true"><svg/g)).toBeNull();
    expect(html).toContain("調子の記録なし");
  });
});
