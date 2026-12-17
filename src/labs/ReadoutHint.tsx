import { hintText, type ReadoutHint as ReadoutHintValue } from "../core/course.ts";

export function ReadoutHint({ hint }: { hint?: ReadoutHintValue }) {
  const text = hintText(hint);
  return text ? <p className="readout-note">{text}</p> : null;
}
