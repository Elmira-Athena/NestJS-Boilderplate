import { ValidateBy } from 'class-validator';

export const isValidIsoDate = (value: unknown): boolean => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  if (Number(value.slice(0, 4)) < 1) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // round trip rejects overflowing days such as 2026-02-30
  return !isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export const isValidYearMonth = (value: unknown): boolean =>
  typeof value === 'string' &&
  /^\d{4}-(0[1-9]|1[0-2])$/.test(value) &&
  Number(value.slice(0, 4)) >= 1;

export const monthToDateRange = (
  month: string,
): { from: string; to: string } => {
  const [year, monthNumber] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return {
    from: `${month}-01`,
    to: `${month}-${String(lastDay).padStart(2, '0')}`,
  };
};

export const todayUtcIsoDate = (): string =>
  new Date().toISOString().slice(0, 10);

export const IsIsoDate = (message: string) =>
  ValidateBy(
    { name: 'isIsoDate', validator: { validate: isValidIsoDate } },
    { message },
  );

export const IsYearMonth = (message: string) =>
  ValidateBy(
    { name: 'isYearMonth', validator: { validate: isValidYearMonth } },
    { message },
  );
