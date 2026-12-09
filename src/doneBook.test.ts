import { describe, expect, it } from "vitest";
import { dateKey, monthCells, moveMonth } from "./doneBook";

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
