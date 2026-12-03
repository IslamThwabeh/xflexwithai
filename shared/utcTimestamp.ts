/** SQLite datetime('now') values are UTC even when their text has no suffix. */
export function parseStoredUtcTimestamp(value: string): number {
  const text = value.trim();
  return Date.parse(
    /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(text)
      ? text.replace(" ", "T") + "Z"
      : text
  );
}
