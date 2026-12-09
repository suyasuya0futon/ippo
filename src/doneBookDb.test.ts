import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ from: vi.fn(), upsert: vi.fn(), toast: vi.fn() }));
vi.mock("./supabase", () => ({ supabase: { from: mock.from } }));
vi.mock("./toast", () => ({ showToast: mock.toast }));
import { fetchAll, saveDayNote } from "./db";

beforeEach(() => { vi.resetAllMocks(); });

describe("できた帳の Supabase 保存", () => {
  it("以前のメモを調子未記録として読み込み、古い完了ログも保持する", async () => {
    mock.from.mockImplementation((table: string) => ({
      select: () => ({ order: () => ({ range: async () => ({ error: null, data:
        table === "day_notes" ? [{ id: "note", date: "2026-01-02", note: "以前のひとこと" }] :
        table === "done_logs" ? [{ id: "log", date: "2026-01-02", ref_type: "item", ref_id: "deleted-task", title: "以前できたこと", tag: null, done_at: "2026-01-02T00:00:00Z" }] : []
      }) }) })
    }));
    const db = await fetchAll();
    expect(db.dayNotes).toEqual([{ date: "2026-01-02", note: "以前のひとこと", condition: null }]);
    expect(db.doneLogs[0]).toMatchObject({ title: "以前できたこと", refId: "deleted-task", refType: "item" });
  });
  it("日付とユーザーの一意制約で更新し、空欄や解除も保存する", async () => {
    mock.from.mockReturnValue({ upsert: mock.upsert });
    mock.upsert.mockResolvedValue({ error: null });
    const note = { date: "2026-01-02", note: "", condition: null };
    expect(await saveDayNote(note)).toBe(true);
    expect(mock.from).toHaveBeenCalledWith("day_notes");
    expect(mock.upsert).toHaveBeenCalledWith(note, { onConflict: "user_id,date" });
  });
  it("DBエラーや通信例外を通知し、保存成功として返さない", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      mock.from.mockReturnValue({ upsert: mock.upsert });
      mock.upsert.mockResolvedValueOnce({ error: { message: "failed" } }).mockRejectedValueOnce(new Error("network"));
      const note = { date: "2026-01-02", note: "", condition: null };
      expect(await saveDayNote(note)).toBe(false);
      expect(await saveDayNote(note)).toBe(false);
      expect(mock.toast).toHaveBeenCalledTimes(2);
    } finally { consoleError.mockRestore(); }
  });
});
