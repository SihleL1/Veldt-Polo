import type { SeasonStatus } from "./types";

/** Returns local calendar date formatted as YYYY-MM-DD. */
export function todayIsoDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Derives the expected Season status from its start and end dates relative to today.
 * "upcoming" applies ONLY when the current date is strictly before start_date.
 */
export function deriveSeasonStatus(
  startDate: string,
  endDate: string,
  today: string = todayIsoDate(),
): SeasonStatus {
  if (startDate && today < startDate) return "upcoming";
  if (endDate && today > endDate) return "completed";
  return "active";
}

/** Returns true only when today is strictly before the season's start date. */
export function canSeasonBeUpcoming(
  startDate: string,
  today: string = todayIsoDate(),
): boolean {
  return Boolean(startDate && today < startDate);
}

/** Validates season fields and enforces the date rule for "upcoming" status. */
export function validateSeasonInput(
  input: {
    name?: string;
    start_date?: string;
    end_date?: string;
    status?: SeasonStatus;
  },
  today: string = todayIsoDate(),
): string | null {
  if (!input.name?.trim()) return "Season name is required.";
  if (!input.start_date || !input.end_date) {
    return "Start date and end date are required.";
  }
  if (input.end_date < input.start_date) {
    return "End date must be on or after the start date.";
  }
  if (input.status === "upcoming" && !canSeasonBeUpcoming(input.start_date, today)) {
    return 'Status cannot be "upcoming" because the start date has already arrived or passed. Set it to "active" or "completed".';
  }
  return null;
}
