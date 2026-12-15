import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

export const DEFAULT_TIME_ZONE = "Asia/Kolkata";

export function formatLocalDate(
  value: string,
  pattern = "d MMM yyyy",
  timeZone = DEFAULT_TIME_ZONE,
): string {
  return formatInTimeZone(new Date(value), timeZone, pattern);
}

export function localDateTimeToUtc(value: string, timeZone = DEFAULT_TIME_ZONE): string {
  return fromZonedTime(value, timeZone).toISOString();
}
