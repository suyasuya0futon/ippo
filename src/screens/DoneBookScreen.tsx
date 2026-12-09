import { useState } from "react";
import { addDoneLog, todayStr, toggleDayCondition, updateDayNote, useStore } from "../store";
import { TagChip } from "../components/TagChip";
import { getTagStyle } from "../tagColors";
import { sortTagsByUsage } from "../tags";
import { monthCells, moveMonth } from "../doneBook";
import type { DayNote } from "../types";

const DOW = ["日", "月", "火", "水", "木", "金", "土"];

function formatJpDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${y}年${m}月${d}日（${DOW[new Date(y, m - 1, d).getDay()]}）`;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function NoteEditor({ date, note, draft, onDraft }: {
  date: string; note: string; draft: string | undefined; onDraft: (value: string | undefined) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const text = draft ?? note;
  return (
    <form className="donebook-note" onSubmit={async (event) => {
      event.preventDefault();
      setSaving(true);
      const ok = await updateDayNote(date, { note: text });
      setSaving(false);
      setMessage(ok ? "保存しました" : "保存できませんでした。もう一度お試しください");
      if (ok) onDraft(undefined);
    }}>
      <label className="donebook-label" htmlFor="day-note">ひとこと（任意）</label>
      <textarea id="day-note" rows={3} value={text} disabled={saving}
        placeholder="気が向いたときに、ひとこと。空欄でも大丈夫。"
        onChange={(event) => { onDraft(event.target.value); setMessage(""); }} />
      <div className="donebook-actions">
        <span className="donebook-hint" role="status">{saving ? "保存中…" : draft !== undefined && draft !== note ? "未保存" : message}</span>
        <button className="btn btn--small" disabled={saving || draft === undefined} type="submit">ひとことを保存</button>
      </div>
    </form>
  );
}

function DoneInput({ date }: { date: string }) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  return (
    <form className="donebook-add" onSubmit={async (event) => {
      event.preventDefault();
      setSaving(true);
      if (await addDoneLog(date, text)) setText("");
      setSaving(false);
    }}>
      <label className="donebook-label" htmlFor="done-input">できたことを追加</label>
      <div className="donebook-actions">
        <input id="done-input" type="text" value={text} disabled={saving}
          placeholder="小さなことでも。#タグ も使えます"
          onChange={(event) => setText(event.target.value)} />
        <button className="btn btn--primary btn--small" type="submit" disabled={saving || !text.trim()}>{saving ? "保存中…" : "追加"}</button>
      </div>
    </form>
  );
}

export default function DoneBookScreen() {
  const db = useStore();
  const today = todayStr();
  const [selected, setSelected] = useState(today);
  const [tag, setTag] = useState<string | null>(null);
  // 保存前に日付を切り替えても、その日の下書きを残す。
  const [drafts, setDrafts] = useState<Record<string, string | undefined>>({});
  const itemLogs = db.doneLogs.filter((log) => log.refType === "item");
  const tagCounts = new Map<string, number>();
  for (const log of itemLogs) {
    if (log.tag) tagCounts.set(log.tag, (tagCounts.get(log.tag) ?? 0) + 1);
  }
  const tags = sortTagsByUsage([...tagCounts.keys()], tagCounts);
  const logs = itemLogs.filter((log) => !tag || log.tag === tag);
  const notes = new Map<string, DayNote>(db.dayNotes.map((note) => [note.date, note]));
  const dayNote = notes.get(selected);
  const dayLogs = logs.filter((log) => log.date === selected).sort((a, b) => b.doneAt.localeCompare(a.doneAt));
  const counts = new Map<string, number>();
  for (const log of logs) counts.set(log.date, (counts.get(log.date) ?? 0) + 1);
  const [year, month] = selected.split("-").map(Number);

  return (
    <div className="donebook">
      <section className="donebook-calendar" aria-label="できた帳の月別カレンダー">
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
            const condition = note?.condition;
            const count = counts.get(date) ?? 0;
            return (
              <button key={date} className={`donebook-cell${date === selected ? " donebook-cell--selected" : ""}${date === today ? " donebook-cell--today" : ""}`}
                aria-pressed={date === selected} aria-current={date === today ? "date" : undefined}
                aria-label={`${formatJpDate(date)}${condition === "wave" ? "、波が激しい" : condition === "calm" ? "、おだやか" : "、調子の記録なし"}${note?.note ? "、ひとことあり" : ""}${count ? `、できたこと${count}件` : ""}`}
                onClick={() => setSelected(date)}>
                <span>{Number(date.slice(-2))}</span>
                <span className="donebook-mark" aria-hidden="true">{condition === "wave" ? "〜" : condition === "calm" ? "○" : ""}</span>
                <span className="donebook-cell-meta" aria-hidden="true">{note?.note ? "ひとこと" : ""}{note?.note && count > 0 ? " / " : ""}{count > 0 ? `${count}件` : ""}</span>
              </button>
            );
          })}
        </div>
        <p className="donebook-hint">{"〜 波が激しい　 ○ おだやか　 印なし 未記録"}</p>
      </section>

      <section className="donebook-day" aria-label="選択日の記録">
        <h3 className="donebook-date">{formatJpDate(selected)}</h3>
        <div className="donebook-conditions" role="group" aria-label="この日の調子">
          <button className={`btn ${dayNote?.condition === "wave" ? "btn--primary" : ""}`} aria-pressed={dayNote?.condition === "wave"}
            onClick={() => void toggleDayCondition(selected, "wave")}>〜 波が激しい</button>
          <button className={`btn ${dayNote?.condition === "calm" ? "btn--primary" : ""}`} aria-pressed={dayNote?.condition === "calm"}
            onClick={() => void toggleDayCondition(selected, "calm")}>○ おだやか</button>
        </div>
        <p className="donebook-hint">同じボタンをもう一度押すと、印を消せます。</p>
        <NoteEditor key={selected} date={selected} note={dayNote?.note ?? ""} draft={drafts[selected]}
          onDraft={(value) => setDrafts((current) => ({ ...current, [selected]: value }))} />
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
        <DoneInput key={selected} date={selected} />
      </section>
    </div>
  );
}
