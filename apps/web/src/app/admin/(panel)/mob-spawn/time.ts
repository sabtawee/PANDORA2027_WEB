/** "2 ชม. 30 นาที" */
export function timeText(seconds: number): string {
  if (!(seconds > 0)) return "";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h && `${h} ชม.`, m && `${m} นาที`, s && `${s} วินาที`].filter(Boolean).join(" ");
}
