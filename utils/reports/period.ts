export type PeriodPreset = 'month' | 'semester' | 'year';

export interface DateRange {
  start: string; // YYYY-MM-DD
  end: string;   // YYYY-MM-DD
}

export interface DateRangeBounds {
  start: Date;
  end: Date;
}

const MONTH_NAMES_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTH_NAMES_LONG = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
];

const pad2 = (value: number) => String(value).padStart(2, '0');

export const formatDateInput = (date: Date): string => {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
};

const makeLocalDate = (
  year: number,
  month: number,
  day: number,
  hours = 0,
  minutes = 0,
  seconds = 0,
  ms = 0,
): Date | null => {
  const date = new Date(year, month - 1, day, hours, minutes, seconds, ms);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
};

const parseOffsetMinutes = (zone: string): number => {
  if (!zone || zone.toUpperCase() === 'Z') return 0;
  const sign = zone.startsWith('-') ? -1 : 1;
  const digits = zone.slice(1).replace(':', '');
  const hours = parseInt(digits.slice(0, 2), 10) || 0;
  const minutes = parseInt(digits.slice(2, 4), 10) || 0;
  return sign * (hours * 60 + minutes);
};

/**
 * Converte os formatos usados no sistema (ISO com fuso, ISO sem fuso,
 * YYYY-MM-DD, DD/MM/YYYY) em Date. Datas sem horário são interpretadas no
 * fuso local para não sofrer deslocamento de dia.
 */
export const toLocalDate = (value?: string | null): Date | null => {
  if (!value) return null;
  const text = String(value).trim();
  if (!text) return null;

  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (match) {
    return makeLocalDate(Number(match[1]), Number(match[2]), Number(match[3]));
  }

  match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?$/.exec(text);
  if (match) {
    const milliseconds = match[7] ? Number(match[7].slice(0, 3).padEnd(3, '0')) : 0;
    return makeLocalDate(
      Number(match[1]), Number(match[2]), Number(match[3]),
      Number(match[4]), Number(match[5]), Number(match[6] || 0), milliseconds,
    );
  }

  match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|[+-]\d{2}:?\d{2})$/i.exec(text);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const hours = Number(match[4]);
    const minutes = Number(match[5]);
    const seconds = Number(match[6] || 0);
    const milliseconds = match[7] ? Number(match[7].slice(0, 3).padEnd(3, '0')) : 0;

    const asUtc = Date.UTC(year, month - 1, day, hours, minutes, seconds, milliseconds);
    const check = new Date(asUtc);
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day
    ) {
      return null;
    }
    return new Date(asUtc - parseOffsetMinutes(match[8]) * 60 * 1000);
  }

  match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(text);
  if (match) {
    return makeLocalDate(
      Number(match[3]), Number(match[2]), Number(match[1]),
      Number(match[4] || 0), Number(match[5] || 0), Number(match[6] || 0),
    );
  }

  const fallback = new Date(text);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
};

export const getDateKey = (value?: string | null): string | null => {
  const date = toLocalDate(value);
  return date ? formatDateInput(date) : null;
};

export const formatDateBR = (value?: string | Date | null): string => {
  if (!value) return '—';
  const date = value instanceof Date ? value : toLocalDate(value);
  if (!date || Number.isNaN(date.getTime())) return '—';
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
};

export const formatDateTimeBR = (value?: string | Date | null, fallback = '—'): string => {
  if (!value) return fallback;
  const date = value instanceof Date ? value : toLocalDate(value);
  if (!date || Number.isNaN(date.getTime())) return fallback;
  return `${formatDateBR(date)} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
};

export const getMonthKey = (date: Date): string => {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
};

export const getMonthKeyFromValue = (value?: string | null): string | null => {
  const date = toLocalDate(value);
  return date ? getMonthKey(date) : null;
};

export const formatMonthShort = (monthKey: string): string => {
  const [year, month] = monthKey.split('-');
  const index = Number(month) - 1;
  if (!MONTH_NAMES_SHORT[index]) return monthKey;
  return `${MONTH_NAMES_SHORT[index]}/${year.slice(2)}`;
};

export const formatMonthLabel = (monthKey: string): string => {
  const [year, month] = monthKey.split('-');
  const index = Number(month) - 1;
  if (!MONTH_NAMES_SHORT[index]) return monthKey;
  return `${MONTH_NAMES_SHORT[index]}/${year}`;
};

export const formatMonthLong = (monthKey: string): string => {
  const [year, month] = monthKey.split('-');
  const index = Number(month) - 1;
  if (!MONTH_NAMES_LONG[index]) return monthKey;
  return `${MONTH_NAMES_LONG[index]} de ${year}`;
};

export const getPresetRange = (preset: PeriodPreset, reference: Date = new Date()): DateRange => {
  const year = reference.getFullYear();
  const month = reference.getMonth();

  if (preset === 'month') {
    return {
      start: formatDateInput(new Date(year, month, 1)),
      end: formatDateInput(new Date(year, month + 1, 0)),
    };
  }

  if (preset === 'semester') {
    const firstMonth = month < 6 ? 0 : 6;
    return {
      start: formatDateInput(new Date(year, firstMonth, 1)),
      end: formatDateInput(new Date(year, firstMonth + 6, 0)),
    };
  }

  return {
    start: formatDateInput(new Date(year, 0, 1)),
    end: formatDateInput(new Date(year, 11, 31)),
  };
};

export const validateDateRange = (start: string, end: string): string | null => {
  if (!start || !end) return 'Informe a data inicial e a data final.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    return 'Período inválido. Informe datas válidas.';
  }
  const startDate = toLocalDate(start);
  const endDate = toLocalDate(end);
  if (!startDate || !endDate) return 'Período inválido. Informe datas válidas.';
  if (startDate.getTime() > endDate.getTime()) {
    return 'A data inicial não pode ser posterior à data final.';
  }
  return null;
};

export const getRangeBounds = (range: DateRange): DateRangeBounds | null => {
  const start = toLocalDate(range.start);
  const end = toLocalDate(range.end);
  if (!start || !end) return null;
  start.setHours(0, 0, 0, 0);
  end.setHours(23, 59, 59, 999);
  return { start, end };
};

export const isWithinRange = (date: Date | null, range: DateRange): boolean => {
  if (!date) return false;
  const bounds = getRangeBounds(range);
  if (!bounds) return false;
  const time = date.getTime();
  return time >= bounds.start.getTime() && time <= bounds.end.getTime();
};

export const getMonthKeysInRange = (range: DateRange): string[] => {
  const start = toLocalDate(range.start);
  const end = toLocalDate(range.end);
  if (!start || !end || start.getTime() > end.getTime()) return [];

  const result: string[] = [];
  let year = start.getFullYear();
  let month = start.getMonth();
  const endYear = end.getFullYear();
  const endMonth = end.getMonth();
  let guard = 0;

  while ((year < endYear || (year === endYear && month <= endMonth)) && guard < 1200) {
    result.push(`${year}-${pad2(month + 1)}`);
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
    guard += 1;
  }

  return result;
};

export const formatPeriodLabel = (range: DateRange): string => {
  return `${formatDateBR(range.start)} a ${formatDateBR(range.end)}`;
};

export const formatMonthRangeLabel = (startKey: string, endKey: string): string => {
  return `${formatMonthLabel(startKey)} a ${formatMonthLabel(endKey)}`;
};
