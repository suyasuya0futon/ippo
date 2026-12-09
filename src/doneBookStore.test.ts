import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("react", () => ({ useSyncExternalStore: (_subscribe: unknown, getSnapshot: () => unknown) => getSnapshot() }));
vi.mock("./db", () => ({ insertMoodEntry: vi.fn(), updateMoodEntry: vi.fn(), deleteMoodEntry: vi.fn(), fetchAll: vi.fn(), bulkInsert: vi.fn() }));
import * as remote from "./db";
import { clearStore, editMood, hydrate, postMood, removeMood, seedIfEmpty, useStore } from "./store";
import { emptyDB, type DayCondition } from "./types";
import { representativeCondition } from "./doneBook";

beforeEach(() => {
  clearStore();
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 9, 12));
  vi.mocked(remote.insertMoodEntry).mockResolvedValue(true);
  vi.mocked(remote.updateMoodEntry).mockResolvedValue(true);
  vi.mocked(remote.deleteMoodEntry).mockResolvedValue(true);
});
afterEach(() => vi.useRealTimers());

describe("時刻付きの調子投稿", () => {
  it("過去の日は時刻指定が必須で、指定した時刻と文章を保存する", async () => {
    expect(await postMood("calm", "2026-12-08")).toBeNull();
    expect(await postMood("calm", "2026-12-08", { time: "" })).toBeNull();
    expect(remote.insertMoodEntry).not.toHaveBeenCalled();
    expect(await postMood("calm", "2026-12-08", { time: "23:10", note: "その時の気持ち" })).toBeTruthy();
    expect(useStore().moodEntries[0]).toMatchObject({
      date: "2026-12-08", condition: "calm", note: "その時の気持ち", recordedAt: new Date(2026, 11, 8, 23, 10).toISOString(),
    });
  });
  it.each<DayCondition>(["danger", "wave", "coping", "calm", "energetic"])("%s を時刻付きで投稿でき、同じボタンも別件になる", async (condition) => {
    const first = await postMood(condition, "2026-12-09");
    const second = await postMood(condition, "2026-12-09");
    expect(first).toBeTruthy();
    expect(second).not.toBe(first);
    expect(useStore().moodEntries).toHaveLength(2);
    expect(useStore().moodEntries[0]).toMatchObject({ date: "2026-12-09", condition, note: "" });
    expect(useStore().moodEntries[0].recordedAt).toBeTruthy();
  });
  it("編集で日時を勝手に変えず、調子と文章だけ修正する", async () => {
    const id = (await postMood("wave"))!;
    const original = useStore().moodEntries[0];
    expect(await editMood(id, { condition: "calm", note: "少し落ち着いた" })).toBe(true);
    expect(useStore().moodEntries[0]).toEqual({ ...original, condition: "calm", note: "少し落ち着いた" });
  });
  it("記録日時を別日に移動でき、集計対象の日も変わる", async () => {
    const id = (await postMood("wave"))!;
    const recordedAt = new Date(2026, 11, 8, 21, 15).toISOString();
    expect(await editMood(id, { date: "2026-12-08", recordedAt, condition: "danger", note: "夜につらかった" })).toBe(true);
    expect(useStore().moodEntries[0]).toMatchObject({ date: "2026-12-08", recordedAt, condition: "danger" });
    expect(await editMood(id, { date: "2026-12-07", recordedAt, condition: "calm", note: "" })).toBe(false);
    expect(await editMood(id, { recordedAt: null, condition: "calm", note: "" })).toBe(false);
  });
  it("保存・修正・削除の失敗で記録を失わない", async () => {
    vi.mocked(remote.insertMoodEntry).mockResolvedValueOnce(false);
    expect(await postMood("danger")).toBeNull();
    expect(useStore().moodEntries).toHaveLength(0);
    const id = (await postMood("wave"))!;
    const original = structuredClone(useStore().moodEntries);
    vi.mocked(remote.updateMoodEntry).mockResolvedValueOnce(false);
    expect(await editMood(id, { condition: "energetic", note: "失敗" })).toBe(false);
    vi.mocked(remote.deleteMoodEntry).mockResolvedValueOnce(false);
    expect(await removeMood(id)).toBe(false);
    expect(useStore().moodEntries).toEqual(original);
    expect(await removeMood(id)).toBe(true);
    expect(representativeCondition(useStore().moodEntries)).toBeNull();
  });
  it("ログアウト後に保留中の投稿を戻さない", async () => {
    let finish!: (ok: boolean) => void;
    vi.mocked(remote.insertMoodEntry).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const saving = postMood("wave");
    clearStore();
    finish(true);
    expect(await saving).toBeNull();
    expect(useStore().moodEntries).toHaveLength(0);
  });
  it("移行済みの時刻不明の投稿と旧メモ・完了履歴を保持し、再読込する", async () => {
    const saved = structuredClone(emptyDB);
    saved.dayNotes.push({ date: "2026-12-08", note: "メモのみ", condition: null });
    saved.moodEntries.push({ id: "old", date: "2026-12-08", condition: "wave", note: "以前のメモ", recordedAt: null, createdAt: "2026-12-09T00:00:00Z" });
    saved.doneLogs.push({ id: "done", refId: "deleted", refType: "item", date: "2026-12-08", title: "以前の完了", tag: null, doneAt: "2026-12-08T00:00:00Z" });
    vi.mocked(remote.fetchAll).mockResolvedValue(saved);
    await hydrate();
    await seedIfEmpty();
    expect(remote.bulkInsert).not.toHaveBeenCalled();
    expect(await editMood("old", { condition: "coping", note: "修正" })).toBe(true);
    expect(useStore().moodEntries[0].recordedAt).toBeNull();
    expect(useStore().dayNotes).toEqual(saved.dayNotes);
    expect(useStore().doneLogs).toEqual(saved.doneLogs);
    vi.mocked(remote.fetchAll).mockResolvedValue(structuredClone(useStore()));
    clearStore();
    await hydrate();
    expect(useStore().moodEntries[0].condition).toBe("coping");
  });
  it("同じ投稿の編集と削除を並行送信しない", async () => {
    const id = (await postMood("wave"))!;
    let finish!: (ok: boolean) => void;
    vi.mocked(remote.updateMoodEntry).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const editing = editMood(id, { condition: "calm", note: "編集中" });
    expect(await removeMood(id)).toBe(false);
    expect(remote.deleteMoodEntry).not.toHaveBeenCalled();
    finish(true);
    expect(await editing).toBe(true);
  });
});
