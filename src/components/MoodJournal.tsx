import { useEffect, useRef, useState } from "react";
import { compareMoodEntries, conditionLabel, dateKey, DAY_CONDITIONS, localTime, moodPosition, moodTimestamp } from "../doneBook";
import { editMood, postMood, removeMood, useStore } from "../store";
import type { DayCondition, MoodEntry } from "../types";
import { DayConditionIcon } from "./DayConditionIcon";

function ConditionButtons({ value, disabled, onSelect }: {
  value?: DayCondition; disabled?: boolean; onSelect: (condition: DayCondition) => void;
}) {
  return <div className="donebook-conditions" role="group" aria-label="調子を選ぶ">
    {DAY_CONDITIONS.map(({ value: condition, label }) => <button key={condition} type="button"
      className={`btn ${value === condition ? "btn--primary" : ""}`} disabled={disabled}
      aria-label={label} aria-pressed={value === condition} onClick={() => onSelect(condition)}>
      <DayConditionIcon condition={condition} /><span>{label}</span>
    </button>)}
  </div>;
}

export function MoodPost({ date, onEdit }: { date: string; onEdit: (id: string) => void }) {
  const db = useStore();
  const [saving, setSaving] = useState(false);
  const [lastId, setLastId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<MoodEntry | null>(null);
  const latest = db.moodEntries.find((entry) => entry.id === lastId);
  async function post(condition: DayCondition) {
    if (date !== dateKey(new Date())) {
      setDraft({ id: "new-mood", date, condition, note: "", recordedAt: null, createdAt: new Date().toISOString() });
      return;
    }
    setSaving(true);
    setError("");
    const id = await postMood(condition, date);
    setSaving(false);
    if (id) setLastId(id);
    else setError("保存できませんでした。もう一度お試しください。");
  }
  return <div className="mood-post">
    <p className="donebook-label">調子を記録する</p>
    <ConditionButtons disabled={saving} onSelect={(condition) => void post(condition)} />
    <p className="donebook-hint">{date === dateKey(new Date()) ? "押すと1件投稿します。同じ調子も何度でも残せます。" : "調子を選び、時刻を指定して保存します。"}</p>
    <div className="mood-post-result" role="status">
      {saving ? "保存中…" : error || (latest ? `${localTime(latest.recordedAt!)}に「${conditionLabel(latest.condition)}」を記録しました。` : "")}
    </div>
    {latest && !saving && <button type="button" className="btn btn--small" onClick={() => onEdit(latest.id)}>ひとことを添える・編集</button>}
    {draft && <MoodEntryEditor key={draft.id} entry={draft} onClose={() => setDraft(null)}
      onCreated={setLastId} onSaved={() => setDraft(null)} />}
  </div>;
}

export function MoodTimeline({ entries, onEdit }: { entries: MoodEntry[]; onEdit: (id: string) => void }) {
  const sorted = [...entries].sort(compareMoodEntries);
  const timed = sorted.filter((entry) => entry.recordedAt);
  const points = timed.map((entry) => ({ entry, position: moodPosition(entry)! }));
  const levels = [...DAY_CONDITIONS].reverse();
  return <>
    <h4 className="donebook-label">1日のうつりかわり</h4>
    <div className="mood-chart" role="group" aria-label="横軸は0時から24時、縦軸は下から危険、厳しい、耐えてる、穏やか、元気。アイコンを押すと投稿を編集できます。">
      <div className="mood-chart-labels" aria-hidden="true">
        {levels.map(({ value, label }, index) => <span key={value} style={{ top: `${index * 25}%` }}>{label}</span>)}
      </div>
      <div className="mood-chart-plot">
        <svg className="mood-chart-lines" viewBox="0 0 1000 240" preserveAspectRatio="none" aria-hidden="true">
          {levels.map(({ value }, index) => <line key={value} x1="0" x2="1000" y1={index * 60} y2={index * 60} className="mood-chart-grid" vectorEffect="non-scaling-stroke" />)}
          {points.length > 1 && <polyline points={points.map(({ position }) => `${position.x * 10},${position.y * 2.4}`).join(" ")}
            fill="none" className="mood-chart-connection" vectorEffect="non-scaling-stroke" />}
        </svg>
        {points.map(({ entry, position }) => <button key={entry.id} type="button" className="mood-chart-point"
          style={{ left: `${position.x}%`, top: `${position.y}%` }}
          aria-label={`${localTime(entry.recordedAt!)} ${conditionLabel(entry.condition)}${entry.note ? `、${entry.note}` : ""}。編集する`}
          title={`${localTime(entry.recordedAt!)} ${conditionLabel(entry.condition)}`} onClick={() => onEdit(entry.id)}>
          <DayConditionIcon condition={entry.condition} />
        </button>)}
        {[0, 6, 12, 18, 24].map((hour) => <span className="mood-chart-hour" style={{ left: `${hour / 24 * 100}%` }} key={hour}>{hour}時</span>)}
        {points.length === 0 && <p className="mood-chart-empty">{entries.length ? "以前の記録は時刻未記録です。" : "調子を記録すると、ここに表示されます。"}</p>}
      </div>
    </div>
    <p className="donebook-hint">線は投稿の間を結ぶ目安です。記録のない時間の調子は補いません。</p>
    {entries.some((entry) => !entry.recordedAt) && <p className="donebook-hint">以前の日別記録は「時刻未記録」で残しています。編集から時刻を追加できます。</p>}
    {sorted.length > 0 && <div className="mood-history" aria-label="調子の投稿履歴">
      {sorted.map((entry) => <button key={entry.id} className="mood-history-entry" type="button" onClick={() => onEdit(entry.id)}>
        <DayConditionIcon condition={entry.condition} />
        <span className="mood-history-body"><span className="mood-history-heading">{entry.recordedAt ? localTime(entry.recordedAt) : "時刻未記録"}{"　"}{conditionLabel(entry.condition)}</span>
          {entry.note && <span className="mood-history-note">{entry.note}</span>}</span>
        <span className="mood-history-edit">編集</span>
      </button>)}
    </div>}
  </>;
}

export function MoodEntryEditor({ entry, onClose, onSaved, onCreated }: {
  entry: MoodEntry; onClose: () => void; onSaved: (date: string) => void; onCreated?: (id: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [condition, setCondition] = useState(entry.condition);
  const [note, setNote] = useState(entry.note);
  const [date, setDate] = useState(entry.date);
  const [time, setTime] = useState(entry.recordedAt ? localTime(entry.recordedAt) : "");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const isNew = !!onCreated;
  const requiresTime = isNew || !!entry.recordedAt;
  useEffect(() => {
    dialog.current?.showModal();
    dialog.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus();
  }, []);
  async function save() {
    const unchanged = date === entry.date && time === (entry.recordedAt ? localTime(entry.recordedAt) : "");
    const recordedAt = unchanged ? entry.recordedAt : time ? moodTimestamp(date, time) : null;
    if (!moodTimestamp(date, "12:00") || (time && !recordedAt) || (!recordedAt && requiresTime)) {
      setError("記録日時を確認してください。"); return;
    }
    setBusy(true);
    const newId = isNew ? await postMood(condition, date, { time, note }) : null;
    const ok = isNew ? !!newId : await editMood(entry.id, { condition, note, date, recordedAt });
    setBusy(false);
    if (ok) {
      if (newId) onCreated?.(newId);
      onSaved(date);
    }
    else setError("保存できませんでした。入力は残っています。もう一度お試しください。");
  }
  async function remove() {
    setBusy(true);
    const ok = await removeMood(entry.id);
    setBusy(false);
    if (ok) onClose();
    else setError("削除できませんでした。もう一度お試しください。");
  }
  return <dialog ref={dialog} className="mood-editor" aria-labelledby="mood-editor-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <form onSubmit={(event) => { event.preventDefault(); if (!busy && !deleting) void save(); }}>
      <h3 id="mood-editor-title">{isNew ? "調子を記録する" : "そのときの記録"}</h3>
      <fieldset disabled={busy}>
        <legend className="donebook-label">調子（必須）</legend>
        <ConditionButtons value={condition} disabled={busy} onSelect={setCondition} />
        <label className="donebook-label" htmlFor="mood-note">ひとこと（任意）</label>
        <textarea id="mood-note" rows={4} value={note} placeholder="そのときの気持ちを、ここに。" onChange={(event) => setNote(event.target.value)} />
        <div className="mood-editor-datetime">
          <label>記録日<input type="date" required value={date} onChange={(event) => setDate(event.target.value)} /></label>
          <label>時刻{requiresTime ? "（必須）" : "（任意）"}<input type="time" required={requiresTime} value={time} onChange={(event) => setTime(event.target.value)} /></label>
        </div>
      </fieldset>
      <p className="donebook-hint" role="status">{busy ? "処理中…" : error}</p>
      <div className="donebook-actions">
        <button className="btn btn--small" type="button" disabled={busy} onClick={onClose}>キャンセル</button>
        <button className="btn btn--primary" type="submit" disabled={busy || deleting}>保存</button>
      </div>
      {!isNew && (deleting ? <div className="mood-delete-confirm">
        <p>この投稿を削除しますか？</p>
        <button className="btn btn--small" type="button" disabled={busy} onClick={() => setDeleting(false)}>戻る</button>
        <button className="btn btn--small mood-delete" type="button" disabled={busy} onClick={() => void remove()}>削除する</button>
      </div> : <button className="btn btn--small mood-delete" type="button" disabled={busy} onClick={() => setDeleting(true)}>この投稿を削除</button>)}
    </form>
  </dialog>;
}
