import type { DayCondition, MoodEntry } from "./types";

export const DAY_CONDITIONS: { value: DayCondition; label: string }[] = [
  { value: "danger", label: "危険" },
  { value: "wave", label: "きびしい" },
  { value: "coping", label: "耐えてる" },
  { value: "calm", label: "おだやか" },
  { value: "energetic", label: "元気" },
];

export function conditionLabel(condition: DayCondition): string {
  return DAY_CONDITIONS.find((entry) => entry.value === condition)!.label;
}

/** 時刻不明は実際の時刻を持つ投稿より前。同時刻も安定した順番で集計する。 */
export function compareMoodEntries(a: MoodEntry, b: MoodEntry): number {
  return (a.recordedAt ? Date.parse(a.recordedAt) : -Infinity) - (b.recordedAt ? Date.parse(b.recordedAt) : -Infinity) ||
    Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id);
}

/** 最多の調子。同数の場合は、その候補の中で最後に記録した調子。 */
export function representativeCondition(entries: MoodEntry[]): DayCondition | null {
  const counts = new Map<DayCondition, number>();
  for (const entry of entries) counts.set(entry.condition, (counts.get(entry.condition) ?? 0) + 1);
  const max = Math.max(0, ...counts.values());
  return [...entries].sort(compareMoodEntries).reverse()
    .find((entry) => counts.get(entry.condition) === max)?.condition ?? null;
}

export function entriesByDate(entries: MoodEntry[]): Map<string, MoodEntry[]> {
  const days = new Map<string, MoodEntry[]>();
  for (const entry of entries) {
    const day = days.get(entry.date) ?? [];
    day.push(entry);
    days.set(entry.date, day);
  }
  return days;
}

export function localTime(iso: string): string {
  const date = new Date(iso);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** 端末のローカル日付と時刻から保存用の日時を作り、不正な入力は拒否する。 */
export function moodTimestamp(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const value = new Date(`${date}T${time}:00`);
  if (!Number.isFinite(value.getTime()) || dateKey(value) !== date || localTime(value.toISOString()) !== time) return null;
  return value.toISOString();
}

/** 横軸は0〜24時の実時間、縦軸は元気=0〜危険=100%。 */
export function moodPosition(entry: MoodEntry): { x: number; y: number } | null {
  if (!entry.recordedAt) return null;
  const time = new Date(entry.recordedAt);
  return {
    x: (time.getHours() * 60 + time.getMinutes() + time.getSeconds() / 60) / 1440 * 100,
    y: (4 - DAY_CONDITIONS.findIndex((condition) => condition.value === entry.condition)) / 4 * 100,
  };
}

/** ローカル日付を扱い、UTC 変換による日付のずれを避ける。 */
export function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function moveMonth(date: string, offset: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const first = new Date(year, month - 1 + offset, 1);
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  first.setDate(Math.min(day, lastDay));
  return dateKey(first);
}

/** 日曜始まり。月外は空白セルにする。 */
export function monthCells(date: string): (string | null)[] {
  const [year, month] = date.split("-").map(Number);
  const start = new Date(year, month - 1, 1).getDay();
  const count = new Date(year, month, 0).getDate();
  return Array.from({ length: Math.ceil((start + count) / 7) * 7 }, (_, index) => {
    const day = index - start + 1;
    return day < 1 || day > count ? null : dateKey(new Date(year, month - 1, day));
  });
}
