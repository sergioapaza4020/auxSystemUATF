import type { ReportScheduleDto } from 'src/dtos/reports/report-draft.dto';

export const REPORT_CLASS_MINUTES = 135;
export const REPORT_DEFAULT_CLASSES = 40;
export const REPORT_DAYS = {
  MON: 'Lunes',
  TUE: 'Martes',
  WED: 'Miércoles',
  THU: 'Jueves',
  FRI: 'Viernes',
  SAT: 'Sábado',
} as const;
export const REPORT_SLOTS = {
  '07:45': '10:00',
  '10:00': '12:15',
  '14:00': '16:15',
  '16:15': '18:30',
  '18:30': '20:45',
} as const;
export const REPORT_STARTS = Object.keys(REPORT_SLOTS);
export const REPORT_ENDS = Object.values(REPORT_SLOTS);

type Day = keyof typeof REPORT_DAYS;
type Start = keyof typeof REPORT_SLOTS;

export function reportScheduleConflict(rows: ReportScheduleDto[] | null | undefined) {
  if (!rows) return false;
  if (rows.some(({ start, end }) => start && end && REPORT_SLOTS[start as Start] !== end))
    return true;
  const [first, second] = rows;
  if (!first?.day || first.day !== second?.day) return false;
  const interval = ({ start, end }: ReportScheduleDto) =>
    Object.entries(REPORT_SLOTS).find(([from, to]) => (start ? from === start : to === end));
  const firstInterval = interval(first);
  const secondInterval = interval(second);
  return !!(
    firstInterval &&
    secondInterval &&
    firstInterval[0] < secondInterval[1] &&
    secondInterval[0] < firstInterval[1]
  );
}

export function normalizeReportSchedules(rows: ReportScheduleDto[] | null | undefined) {
  const needsReview: number[] = [];
  const schedules = (rows ?? []).slice(0, 2).map((row, index) => {
    const legacyDay = row.day?.trim().normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
    const day = Object.entries(REPORT_DAYS).find(
      ([key, label]) =>
        key === legacyDay ||
        label.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase() === legacyDay,
    )?.[0];
    const time = (value?: string) =>
      value
        ?.trim()
        .replace(/^(\d):/, '0$1:')
        .replace(/^(\d{2}:\d{2}):00$/, '$1');
    const start = REPORT_STARTS.find((item) => item === time(row.start));
    const endValue = REPORT_ENDS.find((item) => item === time(row.end));
    const end =
      start && endValue && REPORT_SLOTS[start as Start] !== endValue ? undefined : endValue;
    if (
      (row.day && !day) ||
      (row.start && !start) ||
      (row.end && !end) ||
      (row.modality && row.modality.trim().toUpperCase() !== 'PRESENCIAL')
    )
      needsReview.push(index + 1);
    return { day, start, end, room: row.room };
  });
  return { schedules, needsReview, extraSchedules: Math.max(0, (rows?.length ?? 0) - 2) };
}

export function reportSchedulesComplete(rows: ReportScheduleDto[] | undefined) {
  return (
    rows?.length === 2 &&
    rows.every(
      ({ day, start, end }) =>
        day &&
        Object.hasOwn(REPORT_DAYS, day) &&
        start &&
        end &&
        REPORT_SLOTS[start as Start] === end,
    ) &&
    !reportScheduleConflict(rows)
  );
}

export function reportDayLabel(day?: string) {
  return day && Object.hasOwn(REPORT_DAYS, day) ? REPORT_DAYS[day as Day] : null;
}
