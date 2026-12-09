// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyDB, type DB, type MoodEntry } from "../types";
const state = vi.hoisted(() => ({ db: null as DB | null, post: vi.fn(), edit: vi.fn(), remove: vi.fn() }));
vi.mock("../store", () => ({ useStore: () => state.db, postMood: state.post, editMood: state.edit, removeMood: state.remove }));
import { MoodEntryEditor, MoodPost, MoodTimeline } from "./MoodJournal";

let container: HTMLDivElement;
let root: Root;
const entry: MoodEntry = { id: "entry", date: "2026-12-09", recordedAt: new Date(2026, 11, 9, 21, 15, 30).toISOString(), condition: "wave", note: "つらかった", createdAt: "2026-12-09T12:15:30Z" };
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 9, 12));
  state.db = structuredClone(emptyDB);
  state.edit.mockResolvedValue(true);
  state.remove.mockResolvedValue(true);
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: function(this: HTMLDialogElement) { this.open = true; } });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.useRealTimers(); });
async function click(button: Element | null) {
  expect(button).not.toBeNull();
  await act(async () => { (button as HTMLButtonElement).click(); });
}
async function fill(element: HTMLInputElement | HTMLTextAreaElement | null, value: string) {
  expect(element).not.toBeNull();
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")!.set!.call(element, value);
    element!.dispatchEvent(new Event("input", { bubbles: true }));
    element!.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
function button(text: string) { return [...container.querySelectorAll("button")].find((value) => value.textContent === text) ?? null; }

describe("調子投稿の画面操作", () => {
  it("過去の日は時刻が空欄の入力画面を開き、キャンセルでは投稿しない", async () => {
    await act(async () => root.render(<MoodPost date="2026-12-08" onEdit={vi.fn()} />));
    await click(container.querySelector('[aria-label="耐えてる"]'));
    expect(state.post).not.toHaveBeenCalled();
    expect(container.querySelector("dialog")!.open).toBe(true);
    const time = container.querySelector<HTMLInputElement>('input[type="time"]')!;
    expect(time.value).toBe("");
    expect(time.required).toBe(true);
    expect(time.validity.valueMissing).toBe(true);
    expect(container.querySelector<HTMLInputElement>('input[type="date"]')!.value).toBe("2026-12-08");
    expect(document.activeElement).toBe(container.querySelector('dialog [aria-label="耐えてる"]'));
    expect(button("この投稿を削除")).toBeNull();
    await click(button("保存"));
    expect(state.post).not.toHaveBeenCalled();
    await fill(time, "14:30");
    await fill(container.querySelector("textarea"), "保存しないメモ");
    await click(button("キャンセル"));
    expect(container.querySelector("dialog")).toBeNull();
    expect(state.post).not.toHaveBeenCalled();
    expect(state.edit).not.toHaveBeenCalled();
  });
  it("過去の日は指定した時刻と任意の文章で新規保存する", async () => {
    state.post.mockResolvedValue("new-past");
    await act(async () => root.render(<MoodPost date="2026-12-08" onEdit={vi.fn()} />));
    await click(container.querySelector('[aria-label="穏やか"]'));
    await fill(container.querySelector('input[type="time"]'), "22:10");
    await fill(container.querySelector("textarea"), "落ち着いた");
    await click(button("保存"));
    expect(state.post).toHaveBeenCalledExactlyOnceWith("calm", "2026-12-08", { time: "22:10", note: "落ち着いた" });
    expect(state.edit).not.toHaveBeenCalled();
    expect(container.querySelector("dialog")).toBeNull();
  });
  it("過去の投稿の保存失敗は入力を保持し、同じ内容で再試行できる", async () => {
    state.post.mockResolvedValueOnce(null).mockResolvedValueOnce("retry");
    await act(async () => root.render(<MoodPost date="2026-12-08" onEdit={vi.fn()} />));
    await click(container.querySelector('[aria-label="厳しい"]'));
    await fill(container.querySelector('input[type="time"]'), "09:05");
    await click(button("保存"));
    expect(container.querySelector<HTMLInputElement>('input[type="time"]')!.value).toBe("09:05");
    expect(container.textContent).toContain("入力は残っています");
    await click(button("保存"));
    expect(state.post).toHaveBeenCalledTimes(2);
    expect(state.post).toHaveBeenLastCalledWith("wave", "2026-12-08", { time: "09:05", note: "" });
    expect(container.querySelector("dialog")).toBeNull();
  });
  it("編集画面を開くと、保存済みのステータスにフォーカスする", async () => {
    await act(async () => root.render(<MoodEntryEditor entry={{ ...entry, condition: "coping", recordedAt: null }} onClose={vi.fn()} onSaved={vi.fn()} />));
    const selected = container.querySelector<HTMLButtonElement>('[aria-label="耐えてる"]');
    expect(selected!.getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(selected);
  });
  it("同じボタンを2回押しても投稿し、ひとことは後から開く", async () => {
    const onEdit = vi.fn();
    state.post.mockImplementation(async (condition, date) => {
      const id = `entry-${state.db!.moodEntries.length}`;
      state.db!.moodEntries.push({ ...entry, id, condition, date, note: "" });
      return id;
    });
    await act(async () => root.render(<MoodPost date="2026-12-09" onEdit={onEdit} />));
    expect(container.querySelector("textarea")).toBeNull();
    await click(container.querySelector('[aria-label="厳しい"]'));
    await click(container.querySelector('[aria-label="厳しい"]'));
    expect(state.post).toHaveBeenCalledTimes(2);
    expect(state.post).toHaveBeenLastCalledWith("wave", "2026-12-09");
    await click(button("ひとことを添える・編集"));
    expect(onEdit).toHaveBeenCalledWith("entry-1");
  });
  it("投稿の保存中は重複送信を防ぎ、失敗後は再試行できる", async () => {
    let finish!: (id: string | null) => void;
    state.post.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    await act(async () => root.render(<MoodPost date="2026-12-09" onEdit={vi.fn()} />));
    await click(container.querySelector('[aria-label="元気"]'));
    expect([...container.querySelectorAll("button")].every((value) => value.disabled)).toBe(true);
    await act(async () => finish(null));
    expect(container.textContent).toContain("保存できませんでした");
    expect(container.querySelector<HTMLButtonElement>('[aria-label="元気"]')!.disabled).toBe(false);
  });
  it("時刻を保って調子と文章を編集できる", async () => {
    const onSaved = vi.fn();
    await act(async () => root.render(<MoodEntryEditor entry={entry} onClose={vi.fn()} onSaved={onSaved} />));
    expect(container.querySelector("dialog")!.open).toBe(true);
    await click(container.querySelector('[aria-label="穏やか"]'));
    await fill(container.querySelector("textarea"), "少し落ち着いた");
    await click(button("保存"));
    expect(state.edit).toHaveBeenCalledWith("entry", { condition: "calm", note: "少し落ち着いた", date: entry.date, recordedAt: entry.recordedAt });
    expect(onSaved).toHaveBeenCalledWith(entry.date);
  });
  it("日時変更は明示したときだけ行い、別日に移動できる", async () => {
    await act(async () => root.render(<MoodEntryEditor entry={entry} onClose={vi.fn()} onSaved={vi.fn()} />));
    await fill(container.querySelector('input[type="date"]'), "2026-12-08");
    await fill(container.querySelector('input[type="time"]'), "23:40");
    await click(button("保存"));
    expect(state.edit).toHaveBeenCalledWith("entry", expect.objectContaining({ date: "2026-12-08", recordedAt: new Date(2026, 11, 8, 23, 40).toISOString() }));
  });
  it("キャンセルすると編集を送信しない", async () => {
    const onClose = vi.fn();
    await act(async () => root.render(<MoodEntryEditor entry={entry} onClose={onClose} onSaved={vi.fn()} />));
    await fill(container.querySelector("textarea"), "保存しない変更");
    await click(button("キャンセル"));
    expect(onClose).toHaveBeenCalledOnce();
    expect(state.edit).not.toHaveBeenCalled();
    expect(state.remove).not.toHaveBeenCalled();
  });
  it("保存失敗は入力を保持する", async () => {
    state.edit.mockResolvedValue(false);
    const onSaved = vi.fn();
    await act(async () => root.render(<MoodEntryEditor entry={entry} onClose={vi.fn()} onSaved={onSaved} />));
    await fill(container.querySelector("textarea"), "残す入力");
    await click(button("保存"));
    expect(container.querySelector("textarea")!.value).toBe("残す入力");
    expect(container.textContent).toContain("入力は残っています");
    expect(onSaved).not.toHaveBeenCalled();
  });
  it("削除は確認を経て行う", async () => {
    const onClose = vi.fn();
    await act(async () => root.render(<MoodEntryEditor entry={entry} onClose={onClose} onSaved={vi.fn()} />));
    await click(button("この投稿を削除"));
    expect(state.remove).not.toHaveBeenCalled();
    await act(async () => { container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(state.edit).not.toHaveBeenCalled();
    await click(button("戻る"));
    expect(state.remove).not.toHaveBeenCalled();
    await click(button("この投稿を削除"));
    await click(button("削除する"));
    expect(state.remove).toHaveBeenCalledWith(entry.id);
    expect(onClose).toHaveBeenCalledOnce();
  });
  it("点と履歴から同じ投稿を開き、複数件だけ線を結ぶ", async () => {
    const onEdit = vi.fn();
    const second = { ...entry, id: "second", recordedAt: new Date(2026, 11, 9, 22).toISOString(), condition: "danger" as const };
    await act(async () => root.render(<MoodTimeline entries={[entry, second]} onEdit={onEdit} />));
    expect(container.querySelector("polyline")).not.toBeNull();
    await click(container.querySelector(".mood-chart-point"));
    expect(onEdit).toHaveBeenLastCalledWith(entry.id);
    await click(container.querySelector(".mood-history-entry"));
    expect(onEdit).toHaveBeenLastCalledWith(entry.id);
  });
});
