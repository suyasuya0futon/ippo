import type { DayCondition } from "../types";

/** 色や文字に頼らず、線の形でその日の調子を表す。 */
export function DayConditionIcon({ condition }: { condition: DayCondition }) {
  return (
    <svg className="day-condition-icon" viewBox="0 0 40 28" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" focusable="false">
      {condition === "danger" && <path d="M20 2 23 9 30 4 28 12 38 12 31 17 35 24 26 21 23 27 18 21 10 26 12 18 2 16 11 12 7 5 16 9Z" />}
      {condition === "wave" && <path d="M2 16 7 5 13 23 20 5 27 23 33 5 38 16" />}
      {condition === "coping" && <path d="M2 14 Q5 6 8 14 T14 14 T20 14 T26 14 T32 14 T38 14" />}
      {condition === "calm" && <path d="M3 16H37" />}
      {condition === "energetic" && <>
        <path d="M3 20H37" />
        <path d="M28 2 30 7 35 9 30 11 28 16 26 11 21 9 26 7Z" />
        <path d="M10 5V11M7 8H13" />
      </>}
    </svg>
  );
}
