/**
 * A draw date is a calendar label, not a UTC instant to convert to local time.
 * Keep the API's calendar day while still allowing locale-specific formatting.
 * Do not use this for genuine timestamps such as generatedAt or frozenAt.
 */
export function formatDrawDate(
  value: string,
  locales?: Intl.LocalesArgument,
  options: Intl.DateTimeFormatOptions = {},
): string {
  const match = /^(\d{4}-\d{2}-\d{2})(?:$|T)/.exec(value);
  if (!match) return value;
  const day = match[1];
  const date = new Date(`${day}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) return value;
  return new Intl.DateTimeFormat(locales, { ...options, timeZone: "UTC" }).format(date);
}
