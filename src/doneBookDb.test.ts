import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MoodEntry } from "./types";
const mock = vi.hoisted(() => ({ from: vi.fn(), insert: vi.fn(), update: vi.fn(), delete: vi.fn(), eq: vi.fn(), select: vi.fn(), single: vi.fn(), toast: vi.fn() }));
vi.mock("./supabase", () => ({ supabase: { from: mock.from } }));
vi.mock("./toast", () => ({ showToast: mock.toast }));
import { deleteMoodEntry, fetchAll, insertMoodEntry, updateMoodEntry } from "./db";
const entry: MoodEntry = { id: "entry", date: "2026-12-09", recordedAt: "2026-12-09T12:00:00Z", condition: "wave", note: "気持ち", createdAt: "2026-12-09T12:00:00Z" };

beforeEach(() => {
  vi.resetAllMocks();
  const chain = { insert: mock.insert, update: mock.update, delete: mock.delete, eq: mock.eq, select: mock.select, single: mock.single };
  mock.from.mockReturnValue(chain);
  mock.insert.mockReturnValue(chain); mock.update.mockReturnValue(chain); mock.delete.mockReturnValue(chain);
  mock.eq.mockReturnValue(chain); mock.select.mockReturnValue(chain);
  mock.single.mockResolvedValue({ error: null, data: { id: entry.id } });
});

describe("きろく帳の Supabase 保存", () => {
  it("旧メモ・完了履歴・時刻不明の移行投稿をまとめて読み込む", async () => {
    mock.from.mockImplementation((table: string) => ({
      select: () => ({ order: () => ({ range: async () => ({ error: null, data:
        table === "day_notes" ? [{ id: "note", date: "2026-01-02", note: "以前のひとこと" }] :
        table === "mood_entries" ? [{ id: "mood", date: "2026-01-02", condition: "calm", note: "引継ぎ", recorded_at: null, created_at: entry.createdAt }] :
        table === "done_logs" ? [{ id: "log", date: "2026-01-02", ref_type: "item", ref_id: "deleted-task", title: "以前できたこと", tag: null, done_at: "2026-01-02T00:00:00Z" }] : []
      }) }) })
    }));
    const db = await fetchAll();
    expect(db.dayNotes).toEqual([{ date: "2026-01-02", note: "以前のひとこと", condition: null }]);
    expect(db.moodEntries[0]).toMatchObject({ id: "mood", recordedAt: null, condition: "calm", note: "引継ぎ" });
    expect(db.doneLogs[0]).toMatchObject({ title: "以前できたこと", refId: "deleted-task", refType: "item" });
  });
  it("DBの列名へ変換して追加し、編集・削除は投稿IDで行う", async () => {
    expect(await insertMoodEntry(entry)).toBe(true);
    expect(mock.insert).toHaveBeenCalledWith({ id: entry.id, date: entry.date, recorded_at: entry.recordedAt, condition: "wave", note: "気持ち", created_at: entry.createdAt });
    expect(await updateMoodEntry(entry)).toBe(true);
    expect(mock.eq).toHaveBeenCalledWith("id", "entry");
    expect(await deleteMoodEntry("entry")).toBe(true);
    expect(mock.single).toHaveBeenCalledTimes(3);
    expect(mock.from).toHaveBeenCalledWith("mood_entries");
  });
  it("DBエラー・更新対象なし・通信例外を成功扱いしない", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      mock.single.mockResolvedValueOnce({ error: { message: "failed" } })
        .mockResolvedValueOnce({ error: { message: "no rows" } }).mockRejectedValueOnce(new Error("network"));
      expect(await insertMoodEntry(entry)).toBe(false);
      expect(await updateMoodEntry(entry)).toBe(false);
      expect(await deleteMoodEntry(entry.id)).toBe(false);
      expect(mock.toast).toHaveBeenCalledTimes(3);
    } finally { consoleError.mockRestore(); }
  });
});
