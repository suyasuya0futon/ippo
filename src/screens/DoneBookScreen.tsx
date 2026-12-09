import { useState } from "react";
import { todayStr, useStore } from "../store";
import { TagChip } from "../components/TagChip";
import { getTagStyle } from "../tagColors";
import { sortTagsByUsage } from "../tags";
import { conditionLabel, DAY_CONDITIONS, entriesByDate, monthCells, moveMonth, representativeCondition } from "../doneBook";
import { DayConditionIcon } from "../components/DayConditionIcon";
import type { DayNote } from "../types";
import { MoodEntryEditor, MoodPost, MoodTimeline } from "../components/MoodJournal";

const DOW = ["日", "月", "火", "水", "木", "金", "土"];

function formatJpDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${y}年${m}月${d}日（${DOW[new Date(y, m - 1, d).getDay()]}）`;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function DoneBookScreen() {
  const db = useStore();
  const today = todayStr();
  const [selected, setSelected] = useState(today);
  const [tag, setTag] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const itemLogs = db.doneLogs.filter((log) => log.refType === "item");
  const tagCounts = new Map<string, number>();
  for (const log of itemLogs) {
    if (log.tag) tagCounts.set(log.tag, (tagCounts.get(log.tag) ?? 0) + 1);
  }
  const tags = sortTagsByUsage([...tagCounts.keys()], tagCounts);
  const logs = itemLogs.filter((log) => !tag || log.tag === tag);
  const notes = new Map<string, DayNote>(db.dayNotes.map((note) => [note.date, note]));
  const dayNote = notes.get(selected);
  const moods = entriesByDate(db.moodEntries);
  const dayEntries = moods.get(selected) ?? [];
  const editing = db.moodEntries.find((entry) => entry.id === editingId);
  const dayLogs = logs.filter((log) => log.date === selected).sort((a, b) => b.doneAt.localeCompare(a.doneAt));
  const counts = new Map<string, number>();
  for (const log of logs) counts.set(log.date, (counts.get(log.date) ?? 0) + 1);
  const [year, month] = selected.split("-").map(Number);

  return (
    <div className="donebook">
      <section className="donebook-calendar" aria-label="きろく帳の月別カレンダー">
        <div className="donebook-month">
          <button className="btn" aria-label="前の月" onClick={() => setSelected(moveMonth(selected, -1))}>‹</button>
          <h2 aria-live="polite">{year}年{month}月</h2>
          <button className="btn" aria-label="次の月" onClick={() => setSelected(moveMonth(selected, 1))}>›</button>
          <button className="btn btn--small" onClick={() => setSelected(today)}>今日</button>
        </div>
        <p className="donebook-hint">気になった日だけ、印をつけておけます。</p>
        <div className="donebook-grid">
          {DOW.map((day) => <span className="donebook-weekday" key={day}>{day}</span>)}
          {monthCells(selected).map((date, index) => {
            if (!date) return <span key={`blank-${index}`} />;
            const note = notes.get(date);
            const dayMoods = moods.get(date) ?? [];
            const condition = representativeCondition(dayMoods);
            const hasNote = dayMoods.some((entry) => entry.note.trim()) || !!(!note?.condition && note?.note.trim());
            const count = counts.get(date) ?? 0;
            return (
              <button key={date} className={`donebook-cell${date === selected ? " donebook-cell--selected" : ""}${date === today ? " donebook-cell--today" : ""}`}
                aria-pressed={date === selected} aria-current={date === today ? "date" : undefined}
                aria-label={`${formatJpDate(date)}${condition ? `、${conditionLabel(condition)}` : "、調子の記録なし"}${hasNote ? "、ひとことあり" : ""}${count ? `、できたこと${count}件` : ""}`}
                onClick={() => setSelected(date)}>
                <span className={`donebook-day-number${hasNote ? " donebook-day-number--noted" : ""}`}>{Number(date.slice(-2))}</span>
                <span className="donebook-mark" aria-hidden="true">{condition && <DayConditionIcon condition={condition} />}</span>
                <span className="donebook-cell-meta" aria-hidden="true">{count > 0 ? `${count}件` : ""}</span>
              </button>
            );
          })}
        </div>
        <div className="donebook-legend">
          {DAY_CONDITIONS.map(({ value, label }) => <span key={value}>
            <DayConditionIcon condition={value} />{label}
          </span>)}
        </div>
        <p className="donebook-hint">印はその日いちばん多い調子。同数なら最後の投稿を表示します。</p>
      </section>

      <section className="donebook-day" aria-label="選択日の記録">
        <h3 className="donebook-date">{formatJpDate(selected)}</h3>
        <MoodPost key={`post-${selected}`} date={selected} onEdit={setEditingId} />
        <MoodTimeline entries={dayEntries} onEdit={setEditingId} />
        {!dayNote?.condition && dayNote?.note && <div className="mood-legacy-note">
          <h4 className="donebook-label">以前の日別メモ</h4>
          <p>{dayNote.note}</p>
        </div>}
        <h4 className="donebook-label">できたこと</h4>
        {tags.length > 0 && (
          <div className="donebook-tags" role="group" aria-label="できたことのタグ絞り込み">
            <button className={`btn btn--small ${tag === null ? "btn--primary" : ""}`} aria-pressed={tag === null} onClick={() => setTag(null)}>すべて</button>
            {tags.map((t) => <button key={t} className="btn btn--small" style={getTagStyle(t, tag === t)}
              aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)}>#{t}</button>)}
          </div>
        )}
        {dayLogs.length === 0 && <p className="donebook-hint">{tag ? `この日の #${tag} のできたことは、まだありません。` : "この日の記録は、まだありません。タスクの完了もここに残ります。"}</p>}
        {dayLogs.map((log) => <div className="donebook-entry" key={log.id}>
          <span className="donebook-time">{formatTime(log.doneAt)}</span>
          <span className="donebook-entry-title"><TagChip tag={log.tag} />{log.title}</span>
        </div>)}
      </section>
      {editing && <MoodEntryEditor key={editing.id} entry={editing} onClose={() => setEditingId(null)}
        onSaved={(date) => { setSelected(date); setEditingId(null); }} />}
    </div>
  );
}
