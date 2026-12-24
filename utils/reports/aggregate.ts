import { FoundItem, ItemStatus, NotificationType, StudentNotification } from '../../types';
import { Locker, LockerStatus, LoanData } from '../../types-armarios';
import {
  DateRange,
  formatDateInput,
  formatMonthShort,
  getMonthKey,
  getMonthKeysInRange,
  isWithinRange,
  toLocalDate,
} from './period';

export interface MonthlyPoint {
  month: string;
  label: string;
}

export interface DistributionSlice {
  key: string;
  name: string;
  value: number;
  color: string;
}

export interface AchadosMonthlyPoint extends MonthlyPoint {
  registered: number;
  returned: number;
}

export interface AchadosReport {
  totalRegistered: number;
  totalReturned: number;
  statusDistribution: DistributionSlice[];
  monthly: AchadosMonthlyPoint[];
  registeredItems: FoundItem[];
  returnedItems: FoundItem[];
}

export interface ArmariosMonthlyPoint extends MonthlyPoint {
  loans: number;
  returns: number;
}

export interface LockerMovementDetail {
  id: string;
  type: 'Empréstimo' | 'Devolução';
  lockerNumber: string;
  physicalLocation: string;
  studentName: string;
  registrationNumber: string;
  studentClass: string;
  date: string;
  time?: string;
  operator?: string;
  loanType: 'regular' | 'reserve_key';
  observation?: string;
  sortDate: Date;
}

export interface ArmariosReport {
  totalLockers: number;
  occupied: number;
  available: number;
  maintenance: number;
  scheduled: number;
  totalMovements: number;
  loansInPeriod: number;
  returnsInPeriod: number;
  statusDistribution: DistributionSlice[];
  monthly: ArmariosMonthlyPoint[];
  movementsInPeriod: LockerMovementDetail[];
}

export interface ResolvedNotificationType {
  id: string;
  name: string;
  color: string;
}

export interface InspectionEntry {
  id: string;
  date: Date;
  dateKey: string;
  notification: StudentNotification;
  types: ResolvedNotificationType[];
}

export interface InspecoesMonthlyPoint extends MonthlyPoint {
  inspections: number;
}

export interface InspecoesReport {
  totalInspections: number;
  distinctStudents: number;
  excludedDeletedCount: number;
  typeDistribution: DistributionSlice[];
  monthly: InspecoesMonthlyPoint[];
  entries: InspectionEntry[];
}

const ACHADOS_COLORS = {
  returned: '#309B41',
  pending: '#F59E0B',
  discarded: '#94A3B8',
  other: '#64748B',
};

const LOCKER_COLORS = {
  available: '#309B41',
  occupied: '#DC2626',
  maintenance: '#EA580C',
  scheduled: '#F59E0B',
  other: '#64748B',
};

const TYPE_FALLBACK_PALETTE = [
  '#309B41', '#2563EB', '#F59E0B', '#DC2626', '#7C3AED',
  '#0891B2', '#DB2777', '#EA580C', '#4F46E5', '#65A30D',
];

const NEUTRAL_TYPE_COLOR = '#94A3B8';

const NAMED_COLORS: Record<string, string> = {
  red: '#DC2626',
  blue: '#2563EB',
  green: '#309B41',
  yellow: '#EAB308',
  orange: '#EA580C',
  purple: '#7C3AED',
  pink: '#DB2777',
  gray: '#64748B',
  grey: '#64748B',
  black: '#111827',
  white: '#FFFFFF',
  teal: '#0D9488',
  indigo: '#4F46E5',
  amber: '#F59E0B',
  emerald: '#059669',
  rose: '#E11D48',
  cyan: '#0891B2',
  lime: '#65A30D',
  violet: '#7C3AED',
  fuchsia: '#C026D3',
  sky: '#0284C7',
  slate: '#475569',
  brown: '#92400E',
};

export const normalizeNotificationColor = (color: string | undefined | null, fallbackIndex = 0): string => {
  const raw = (color || '').trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(raw)) return raw;
  if (/^(rgb|rgba|hsl|hsla)\(/i.test(raw)) return raw;
  const named = NAMED_COLORS[raw.toLowerCase()];
  if (named) return named;
  return TYPE_FALLBACK_PALETTE[fallbackIndex % TYPE_FALLBACK_PALETTE.length];
};

const getItemRegistrationDate = (item: FoundItem): Date | null => {
  return toLocalDate(item.dateRegistered) ?? toLocalDate(item.dateFound);
};

export const aggregateAchados = (items: FoundItem[], range: DateRange): AchadosReport => {
  const monthKeys = getMonthKeysInRange(range);
  const monthlyMap = new Map<string, AchadosMonthlyPoint>();
  monthKeys.forEach(month => {
    monthlyMap.set(month, {
      month,
      label: formatMonthShort(month),
      registered: 0,
      returned: 0,
    });
  });

  const registeredItems: Array<{ item: FoundItem; date: Date }> = [];
  const returnedItems: Array<{ item: FoundItem; date: Date }> = [];

  items.forEach(item => {
    const registrationDate = getItemRegistrationDate(item);
    if (isWithinRange(registrationDate, range)) {
      registeredItems.push({ item, date: registrationDate as Date });
      const monthKey = getMonthKey(registrationDate as Date);
      const bucket = monthlyMap.get(monthKey);
      if (bucket) bucket.registered += 1;
    }

    if (item.status === ItemStatus.RETURNED) {
      const returnDate = toLocalDate(item.returnedDate);
      if (isWithinRange(returnDate, range)) {
        returnedItems.push({ item, date: returnDate as Date });
        const monthKey = getMonthKey(returnDate as Date);
        const bucket = monthlyMap.get(monthKey);
        if (bucket) bucket.returned += 1;
      }
    }
  });

  let returnedStatusCount = 0;
  let availableStatusCount = 0;
  let discardedStatusCount = 0;
  let otherStatusCount = 0;

  registeredItems.forEach(({ item }) => {
    switch (item.status) {
      case ItemStatus.RETURNED:
        returnedStatusCount += 1;
        break;
      case ItemStatus.AVAILABLE:
        availableStatusCount += 1;
        break;
      case ItemStatus.DISCARDED:
        discardedStatusCount += 1;
        break;
      default:
        otherStatusCount += 1;
        break;
    }
  });

  const statusDistribution: DistributionSlice[] = [
    { key: 'returned', name: 'Entregues', value: returnedStatusCount, color: ACHADOS_COLORS.returned },
    { key: 'pending', name: 'Pendentes/Guardados', value: availableStatusCount, color: ACHADOS_COLORS.pending },
    { key: 'discarded', name: 'Descartados/Doados', value: discardedStatusCount, color: ACHADOS_COLORS.discarded },
  ];
  if (otherStatusCount > 0) {
    statusDistribution.push({ key: 'other', name: 'Outros', value: otherStatusCount, color: ACHADOS_COLORS.other });
  }

  registeredItems.sort((a, b) => b.date.getTime() - a.date.getTime());
  returnedItems.sort((a, b) => b.date.getTime() - a.date.getTime());

  return {
    totalRegistered: registeredItems.length,
    totalReturned: returnedItems.length,
    statusDistribution,
    monthly: Array.from(monthlyMap.values()),
    registeredItems: registeredItems.map(entry => entry.item),
    returnedItems: returnedItems.map(entry => entry.item),
  };
};

interface DedupedLockerLoan {
  loan: LoanData;
  locker: Locker;
  fromHistory: boolean;
}

const getLoanDedupeKey = (loan: LoanData, locker: Locker): string => {
  if (loan.id) return `id:${loan.id}`;
  return `fallback:${locker.number}|${loan.registrationNumber || ''}|${loan.loanDate || ''}`;
};

const collectDedupedLockerLoans = (lockers: Locker[]): DedupedLockerLoan[] => {
  const map = new Map<string, DedupedLockerLoan>();

  const addLoan = (locker: Locker, loan: LoanData | undefined | null, fromHistory: boolean) => {
    if (!loan) return;
    const key = getLoanDedupeKey(loan, locker);
    const existing = map.get(key);
    if (!existing || (fromHistory && !existing.fromHistory)) {
      map.set(key, { loan, locker, fromHistory });
    }
  };

  lockers.forEach(locker => {
    addLoan(locker, locker.currentLoan, false);
    (locker.loanHistory || []).forEach(loan => addLoan(locker, loan, true));
  });

  return Array.from(map.values());
};

const sortMovementsDesc = (a: LockerMovementDetail, b: LockerMovementDetail): number => {
  const diff = b.sortDate.getTime() - a.sortDate.getTime();
  if (diff !== 0) return diff;
  return (b.time || '').localeCompare(a.time || '');
};

export const aggregateArmarios = (lockers: Locker[], range: DateRange): ArmariosReport => {
  const monthKeys = getMonthKeysInRange(range);
  const monthlyMap = new Map<string, ArmariosMonthlyPoint>();
  monthKeys.forEach(month => {
    monthlyMap.set(month, {
      month,
      label: formatMonthShort(month),
      loans: 0,
      returns: 0,
    });
  });

  let available = 0;
  let occupied = 0;
  let maintenance = 0;
  let scheduled = 0;
  let otherStatus = 0;

  lockers.forEach(locker => {
    switch (locker.status) {
      case LockerStatus.AVAILABLE:
        available += 1;
        break;
      case LockerStatus.OCCUPIED:
        occupied += 1;
        break;
      case LockerStatus.MAINTENANCE:
        maintenance += 1;
        break;
      case LockerStatus.SCHEDULED:
        scheduled += 1;
        break;
      default:
        otherStatus += 1;
        break;
    }
  });

  const statusDistribution: DistributionSlice[] = [
    { key: 'available', name: 'Disponível', value: available, color: LOCKER_COLORS.available },
    { key: 'occupied', name: 'Ocupado', value: occupied, color: LOCKER_COLORS.occupied },
    { key: 'maintenance', name: 'Manutenção', value: maintenance, color: LOCKER_COLORS.maintenance },
    { key: 'scheduled', name: 'Agendado', value: scheduled, color: LOCKER_COLORS.scheduled },
  ];
  if (otherStatus > 0) {
    statusDistribution.push({ key: 'other', name: 'Outros', value: otherStatus, color: LOCKER_COLORS.other });
  }

  const movementsInPeriod: LockerMovementDetail[] = [];

  collectDedupedLockerLoans(lockers).forEach(({ loan, locker }) => {
    const lockerNumber = locker.number || loan.lockerNumber || '—';
    const physicalLocation = loan.physicalLocation || locker.location || '';
    const loanType: 'regular' | 'reserve_key' = loan.loanType === 'reserve_key' ? 'reserve_key' : 'regular';
    const loanDateValue = toLocalDate(loan.loanDate);
    const returnDateValue = toLocalDate(loan.returnDate);

    if (isWithinRange(loanDateValue, range)) {
      const monthKey = getMonthKey(loanDateValue as Date);
      const bucket = monthlyMap.get(monthKey);
      if (bucket) bucket.loans += 1;
      movementsInPeriod.push({
        id: `${loan.id || getLoanDedupeKey(loan, locker)}:loan`,
        type: 'Empréstimo',
        lockerNumber,
        physicalLocation,
        studentName: loan.studentName || '',
        registrationNumber: loan.registrationNumber || '',
        studentClass: loan.studentClass || '',
        date: loan.loanDate,
        time: loan.loanTime,
        operator: loan.loanBy,
        loanType,
        observation: loan.observation,
        sortDate: loanDateValue as Date,
      });
    }

    if (loan.returnDate && isWithinRange(returnDateValue, range)) {
      const monthKey = getMonthKey(returnDateValue as Date);
      const bucket = monthlyMap.get(monthKey);
      if (bucket) bucket.returns += 1;
      movementsInPeriod.push({
        id: `${loan.id || getLoanDedupeKey(loan, locker)}:return`,
        type: 'Devolução',
        lockerNumber,
        physicalLocation,
        studentName: loan.studentName || '',
        registrationNumber: loan.registrationNumber || '',
        studentClass: loan.studentClass || '',
        date: loan.returnDate as string,
        time: loan.returnTime,
        operator: loan.returnedBy,
        loanType,
        observation: loan.observation,
        sortDate: returnDateValue as Date,
      });
    }
  });

  movementsInPeriod.sort(sortMovementsDesc);

  const loansInPeriod = movementsInPeriod.filter(m => m.type === 'Empréstimo').length;
  const returnsInPeriod = movementsInPeriod.filter(m => m.type === 'Devolução').length;

  return {
    totalLockers: lockers.length,
    occupied,
    available,
    maintenance,
    scheduled,
    totalMovements: loansInPeriod + returnsInPeriod,
    loansInPeriod,
    returnsInPeriod,
    statusDistribution,
    monthly: Array.from(monthlyMap.values()),
    movementsInPeriod,
  };
};

const resolveNotificationDate = (notification: StudentNotification): Date | null => {
  return toLocalDate(notification.date) ?? toLocalDate(notification.created_at);
};

const resolveNotificationTypeIds = (notification: StudentNotification): string[] => {
  const ids = Array.isArray(notification.notification_type_ids)
    ? notification.notification_type_ids
    : [];
  const legacyId = (notification as StudentNotification & { notification_type_id?: string | null }).notification_type_id;
  const combined = ids.length > 0 ? ids : (legacyId ? [legacyId] : []);
  return Array.from(new Set(combined.filter((id): id is string => Boolean(id))));
};

export const aggregateInspecoes = (
  notifications: StudentNotification[],
  notificationTypes: NotificationType[],
  range: DateRange,
): InspecoesReport => {
  const monthKeys = getMonthKeysInRange(range);
  const monthlyMap = new Map<string, InspecoesMonthlyPoint>();
  monthKeys.forEach(month => {
    monthlyMap.set(month, {
      month,
      label: formatMonthShort(month),
      inspections: 0,
    });
  });

  const typeMap = new Map<string, NotificationType>();
  const typeColorMap = new Map<string, string>();
  notificationTypes.forEach((type, index) => {
    typeMap.set(type.id, type);
    typeColorMap.set(type.id, normalizeNotificationColor(type.color, index));
  });

  const typeCounter = new Map<string, DistributionSlice>();
  const entries: InspectionEntry[] = [];
  let excludedDeletedCount = 0;

  const addTypeCount = (type: ResolvedNotificationType) => {
    const existing = typeCounter.get(type.id);
    if (existing) {
      existing.value += 1;
    } else {
      typeCounter.set(type.id, {
        key: type.id,
        name: type.name,
        value: 1,
        color: type.color,
      });
    }
  };

  notifications.forEach(notification => {
    const date = resolveNotificationDate(notification);
    if (!isWithinRange(date, range)) return;

    if (notification.deleted_at) {
      excludedDeletedCount += 1;
      return;
    }

    const resolvedTypes: ResolvedNotificationType[] = [];
    const typeIds = resolveNotificationTypeIds(notification);

    if (typeIds.length === 0) {
      resolvedTypes.push({ id: '__untyped__', name: 'Sem tipo', color: NEUTRAL_TYPE_COLOR });
    } else {
      typeIds.forEach(id => {
        const found = typeMap.get(id);
        if (found) {
          resolvedTypes.push({
            id: found.id,
            name: found.name || 'Tipo sem nome',
            color: typeColorMap.get(found.id) || normalizeNotificationColor(found.color, 0),
          });
        } else {
          resolvedTypes.push({ id: '__removed__', name: 'Tipo removido', color: NEUTRAL_TYPE_COLOR });
        }
      });
    }

    resolvedTypes.forEach(addTypeCount);

    const dateKey = formatDateInput(date as Date);
    const monthKey = getMonthKey(date as Date);
    const bucket = monthlyMap.get(monthKey);
    if (bucket) bucket.inspections += 1;

    entries.push({
      id: notification.id,
      date: date as Date,
      dateKey,
      notification,
      types: resolvedTypes,
    });
  });

  entries.sort((a, b) => {
    const diff = b.date.getTime() - a.date.getTime();
    if (diff !== 0) return diff;
    return (b.notification.time || '').localeCompare(a.notification.time || '');
  });

  const typeDistribution = Array.from(typeCounter.values()).sort((a, b) => {
    if (b.value !== a.value) return b.value - a.value;
    return a.name.localeCompare(b.name, 'pt-BR');
  });

  const distinctStudents = new Set(
    entries
      .map(entry => (entry.notification.student_matricula || '').trim())
      .filter(Boolean),
  ).size;

  return {
    totalInspections: entries.length,
    distinctStudents,
    excludedDeletedCount,
    typeDistribution,
    monthly: Array.from(monthlyMap.values()),
    entries,
  };
};
