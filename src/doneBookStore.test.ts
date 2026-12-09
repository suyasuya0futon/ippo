import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("react", () => ({ useSyncExternalStore: (_subscribe: unknown, getSnapshot: () => unknown) => getSnapshot() }));
vi.mock("./db", () => ({ saveDayNote: vi.fn(), insertLog: vi.fn(), fetchAll: vi.fn(), bulkInsert: vi.fn() }));
import * as remote from "./db";
import { clearStore, hydrate, seedIfEmpty, toggleDayCondition, updateDayNote, useStore } from "./store";
import { emptyDB, type DB, type DayCondition } from "./types";

const date = "2026-01-02";
beforeEach(() => {
  clearStore();
  vi.resetAllMocks();
  vi.mocked(remote.saveDayNote).mockResolvedValue(true);
  vi.mocked(remote.insertLog).mockResolvedValue(true);
});

describe("きろく帳の保存", () => {
  it.each<DayCondition>(["danger", "wave", "coping", "calm", "energetic"])("5段階の %s を記録・解除し、メモを保持する", async (condition) => {
    await updateDayNote(date, { note: "その日のメモ" });
    await toggleDayCondition(date, condition);
    expect(remote.saveDayNote).toHaveBeenLastCalledWith({ date, note: "その日のメモ", condition });
    expect(useStore().dayNotes[0].condition).toBe(condition);
    await toggleDayCondition(date, condition);
    expect(useStore().dayNotes[0]).toEqual({ date, note: "その日のメモ", condition: null });
  });
  it("過去の日の調子を切り替え・解除し、ひとことを保持する", async () => {
    await updateDayNote(date, { note: "ゆっくり休んだ" });
    await toggleDayCondition(date, "wave");
    expect(useStore().dayNotes[0]).toEqual({ date, note: "ゆっくり休んだ", condition: "wave" });
    await toggleDayCondition(date, "calm");
    expect(useStore().dayNotes[0].condition).toBe("calm");
    await toggleDayCondition(date, "calm");
    expect(remote.saveDayNote).toHaveBeenLastCalledWith({ date, note: "ゆっくり休んだ", condition: null });
    await updateDayNote(date, { note: "" });
    expect(useStore().dayNotes[0]).toEqual({ date, note: "", condition: null });
  });
  it("調子だけ・メモだけを独立して保存する", async () => {
    await toggleDayCondition(date, "wave");
    await updateDayNote(date, { note: "ひとこと" });
    await updateDayNote(date, { note: "" });
    expect(useStore().dayNotes[0]).toEqual({ date, note: "", condition: "wave" });
    await toggleDayCondition(date, "wave");
    await updateDayNote(date, { note: "メモだけ" });
    expect(useStore().dayNotes[0].condition).toBeNull();
  });
  it("連続タップを即反映し、保存は順番に送る", async () => {
    let finish!: (ok: boolean) => void;
    vi.mocked(remote.saveDayNote).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const first = toggleDayCondition(date, "wave");
    const second = toggleDayCondition(date, "wave");
    expect(useStore().dayNotes[0].condition).toBeNull();
    await Promise.resolve();
    expect(remote.saveDayNote).toHaveBeenCalledTimes(1);
    finish(true);
    await Promise.all([first, second]);
    expect(remote.saveDayNote).toHaveBeenLastCalledWith({ date, note: "", condition: null });
  });
  it("保存失敗は成功扱いせず、最後に保存できた記録へ戻す", async () => {
    await updateDayNote(date, { note: "保存済み" });
    vi.mocked(remote.saveDayNote).mockResolvedValue(false);
    const first = toggleDayCondition(date, "wave");
    const second = updateDayNote(date, { note: "失敗するメモ" });
    expect(await first).toBe(false);
    expect(await second).toBe(false);
    expect(useStore().dayNotes[0]).toEqual({ date, note: "保存済み", condition: null });
  });
  it("既存メモと完了履歴を再読込し、タスクが空でも初期データで上書きしない", async () => {
    const saved: DB = { ...structuredClone(emptyDB),
      dayNotes: [{ date, note: "以前のメモ", condition: null }],
      doneLogs: [{ id: "old", refId: "deleted", refType: "item", date, title: "以前できたこと", tag: null, doneAt: "2026-01-02T10:00:00Z" }] };
    vi.mocked(remote.fetchAll).mockResolvedValue(saved);
    await hydrate();
    await seedIfEmpty();
    expect(remote.bulkInsert).not.toHaveBeenCalled();
    await toggleDayCondition(date, "wave");
    expect(useStore().doneLogs).toEqual(saved.doneLogs);
    vi.mocked(remote.fetchAll).mockResolvedValue(structuredClone(useStore()));
    clearStore();
    await hydrate();
    expect(useStore().dayNotes[0]).toEqual({ date, note: "以前のメモ", condition: "wave" });
  });
  it("ログアウト後に保留中の記録を復元・送信しない", async () => {
    let finish!: (ok: boolean) => void;
    vi.mocked(remote.saveDayNote).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const first = toggleDayCondition(date, "wave");
    const second = updateDayNote(date, { note: "前のユーザー" });
    await Promise.resolve();
    clearStore();
    finish(false);
    await Promise.all([first, second]);
    expect(useStore().dayNotes).toEqual([]);
    expect(remote.saveDayNote).toHaveBeenCalledTimes(1);
  });
});
