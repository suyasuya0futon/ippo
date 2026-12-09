import { describe, expect, it } from "vitest";
import { dateKey, entriesByDate, moodPosition, moodTimestamp, monthCells, moveMonth, representativeCondition } from "./doneBook";
import type { DayCondition, MoodEntry } from "./types";

describe("きろく帳のカレンダー", () => {
  it("年をまたぎ、月末は移動先の末日に収める", () => {
    expect(moveMonth("2026-12-31", 1)).toBe("2027-01-31");
    expect(moveMonth("2026-01-31", 1)).toBe("2026-02-28");
    expect(moveMonth("2024-03-31", -1)).toBe("2024-02-29");
    expect(moveMonth("2026-01-10", -1)).toBe("2025-12-10");
  });
  it("うるう年と6週の月を、日曜始まり・重複なしで表示する", () => {
    const leap = monthCells("2024-02-15");
    expect(leap.slice(0, 4)).toEqual([null, null, null, null]);
    expect(leap.filter(Boolean)).toHaveLength(29);
    expect(leap).toContain("2024-02-29");
    const sixWeeks = monthCells("2026-08-01");
    expect(sixWeeks).toHaveLength(42);
    expect(new Set(sixWeeks.filter(Boolean)).size).toBe(31);
    expect(monthCells("2026-02-01")).toHaveLength(28);
  });
  it("ローカル日付をそのままキーにする", () => {
    expect(dateKey(new Date(2026, 11, 8, 0, 1))).toBe("2026-12-08");
  });
});

const entry = (id: string, condition: DayCondition, hour: number | null, date = "2026-12-09"): MoodEntry => ({
  id, condition, date, recordedAt: hour === null ? null : new Date(2026, 11, Number(date.slice(-2)), hour).toISOString(),
  note: "", createdAt: new Date(2026, 11, 9, 23).toISOString(),
});

describe("調子の集計と時間軸", () => {
  it("投稿なしは印なし、1件ならその調子を採用する", () => {
    expect(representativeCondition([])).toBeNull();
    expect(representativeCondition([entry("a", "calm", 10)])).toBe("calm");
  });
  it("最多を優先し、同数の候補だけから最後の投稿を選ぶ", () => {
    const entries = [entry("a", "wave", 8), entry("b", "calm", 9), entry("c", "wave", 10), entry("d", "calm", 15), entry("e", "danger", 22)];
    expect(representativeCondition(entries)).toBe("calm");
    expect(representativeCondition([...entries, entry("f", "wave", 23)])).toBe("wave");
    expect(representativeCondition(entries.filter((value) => value.id !== "d"))).toBe("wave");
    expect(entriesByDate([...entries, entry("other", "energetic", 12, "2026-12-08")]).get("2026-12-09")).toHaveLength(5);
  });
  it("時刻不明を現在の投稿より前にし、同時刻も作成時刻で決める", () => {
    expect(representativeCondition([entry("legacy", "danger", null), entry("now", "calm", 0)])).toBe("calm");
    const early = entry("a", "calm", 10);
    const later = { ...entry("b", "wave", 10), createdAt: new Date(2026, 11, 10).toISOString() };
    expect(representativeCondition([later, early])).toBe("wave");
  });
  it("0〜24時を実時間で配置し、記録のない時間を作らない", () => {
    expect(moodPosition(entry("a", "danger", 0))).toEqual({ x: 0, y: 100 });
    expect(moodPosition(entry("b", "energetic", 12))).toEqual({ x: 50, y: 0 });
    expect(moodPosition(entry("c", "coping", 18))).toEqual({ x: 75, y: 50 });
    expect(moodPosition(entry("d", "calm", null))).toBeNull();
  });
  it("ローカル日時を変換し、存在しない日付・時刻を拒否する", () => {
    expect(moodTimestamp("2026-12-09", "21:15")).toBe(new Date(2026, 11, 9, 21, 15).toISOString());
    expect(moodTimestamp("2026-02-30", "12:00")).toBeNull();
    expect(moodTimestamp("2026-12-09", "25:00")).toBeNull();
    expect(moodTimestamp("", "")).toBeNull();
  });
});
