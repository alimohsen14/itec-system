import { isValid, parse, parseISO } from "date-fns";

export type DateInput = Date | string | number | null | undefined;

const normalizeToLocalDate = (date: Date): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

const parseWithFormats = (value: string, formats: string[]): Date | null => {
  for (const format of formats) {
    const parsed = parse(value, format, new Date());
    if (isValid(parsed)) {
      return normalizeToLocalDate(parsed);
    }
  }

  return null;
};

export function parseDateValue(value: DateInput): Date | null {
  if (value === null || value === undefined) return null;

  if (value instanceof Date) {
    return isValid(value) ? normalizeToLocalDate(value) : null;
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 1 || value > 2958465) {
      return null;
    }

    const utc = new Date((value - 25569) * 86400 * 1000);
    if (!isValid(utc)) {
      return null;
    }

    return normalizeToLocalDate(
      new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate())
    );
  }

  const stringValue = String(value).trim();
  if (!stringValue) return null;

  const cleaned = stringValue.replace(/^['"]+|['"]+$/g, "");
  if (!cleaned) return null;

  if (/^\d+(\.\d+)?$/.test(cleaned)) {
    const numericValue = Number(cleaned);
    if (Number.isFinite(numericValue) && numericValue >= 1 && numericValue <= 2958465) {
      const utc = new Date((numericValue - 25569) * 86400 * 1000);
      if (isValid(utc)) {
        return normalizeToLocalDate(
          new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate())
        );
      }
    }
  }

  const isoDate = parseISO(cleaned);
  if (isValid(isoDate)) {
    return normalizeToLocalDate(isoDate);
  }

  const slashFormats = [
    "d/M/yyyy H:mm",
    "d/M/yyyy HH:mm",
    "d/M/yyyy",
    "dd/MM/yyyy H:mm",
    "dd/MM/yyyy HH:mm",
    "dd/MM/yyyy",
    "d-M-yyyy H:mm",
    "d-M-yyyy HH:mm",
    "d-M-yyyy",
    "dd-MM-yyyy H:mm",
    "dd-MM-yyyy HH:mm",
    "dd-MM-yyyy",
  ];

  const parsedSlash = parseWithFormats(cleaned, slashFormats);
  if (parsedSlash) {
    return parsedSlash;
  }

  const isoLikeFormats = [
    "yyyy-MM-dd",
    "yyyy/MM/dd",
    "yyyy-MM-dd H:mm",
    "yyyy/MM/dd H:mm",
    "yyyy-MM-dd HH:mm",
    "yyyy/MM/dd HH:mm",
  ];

  return parseWithFormats(cleaned, isoLikeFormats);
}

export function formatDateDisplay(value: DateInput): string {
  const date = parseDateValue(value);
  if (!date) return "-";

  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();

  return `${day}/${month}/${year}`;
}

export function toDateInputValue(value: DateInput): string {
  const date = parseDateValue(value);
  if (!date) return "";

  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${date.getFullYear()}-${month}-${day}`;
}

export function isLikelyDayMonthSwap(existingDate: DateInput, targetDate: DateInput): boolean {
  const currentDate = parseDateValue(existingDate);
  const expectedDate = parseDateValue(targetDate);

  if (!currentDate || !expectedDate) {
    return false;
  }

  const currentDay = currentDate.getDate();
  const currentMonth = currentDate.getMonth() + 1;
  const targetDay = expectedDate.getDate();
  const targetMonth = expectedDate.getMonth() + 1;

  return (
    currentDate.getFullYear() === expectedDate.getFullYear() &&
    currentDay === targetMonth &&
    currentMonth === targetDay &&
    currentDay !== targetDay &&
    currentMonth !== targetMonth
  );
}
