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
