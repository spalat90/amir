/** A calendar date without time: "2026-12-13". */
export type IsoDate = string & { readonly __brand: "IsoDate" };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isoDate(value: string): IsoDate {
  if (!ISO_DATE.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    throw new Error(`Not a date (YYYY-MM-DD): "${value}"`);
  }
  return value as IsoDate;
}

/** Port: the current time. */
export interface Clock {
  now(): Date;
  /** Today's date in the user's time zone. */
  today(): IsoDate;
}

/** The user's time zone: what "today" means for an as-of date. */
export const TIME_ZONE = "America/Argentina/Buenos_Aires";

export function todayInTimeZone(now: Date): IsoDate {
  // en-CA formats as YYYY-MM-DD.
  return isoDate(now.toLocaleDateString("en-CA", { timeZone: TIME_ZONE }));
}

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
  today(): IsoDate {
    return todayInTimeZone(this.now());
  }
}

export class FixedClock implements Clock {
  constructor(private current: Date) {}
  now(): Date {
    return this.current;
  }
  today(): IsoDate {
    return todayInTimeZone(this.current);
  }
  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}
