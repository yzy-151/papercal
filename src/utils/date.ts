import { RepeatRule, TaskItem } from '../types';

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getTodayKey(): string {
  return formatDateKey(new Date());
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function addDaysToKey(key: string, days: number): string {
  return formatDateKey(addDays(parseDateKey(key), days));
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Returns the exact number of weeks (4, 5, or 6 rows x 7 cols) needed to display the month, starting from Monday.
 * No trailing week completely outside the month unless `fixedSixWeeks` is true.
 */
export function getMonthGridDays(year: number, month: number, fixedSixWeeks = false): Date[] {
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = (firstDay.getDay() + 6) % 7;
  const totalWeeks = fixedSixWeeks ? 6 : Math.ceil((startOffset + daysInMonth) / 7);
  const totalDays = totalWeeks * 7;
  const gridStart = new Date(year, month, 1 - startOffset);
  const days: Date[] = [];
  for (let i = 0; i < totalDays; i++) {
    days.push(new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i));
  }
  return days;
}

/**
 * Returns N weeks of days starting from Monday of (anchorDate's week + startWeekOffset).
 * startWeekOffset = -1 => Past + Present + Future (for 3 weeks)
 * startWeekOffset = 0  => Present + Future
 */
export function getMultiWeekGridDays(
  anchorDate: Date,
  weeksCount: number,
  startWeekOffset = 0
): Date[] {
  const offset = (anchorDate.getDay() + 6) % 7;
  const monday = new Date(
    anchorDate.getFullYear(),
    anchorDate.getMonth(),
    anchorDate.getDate() - offset + startWeekOffset * 7
  );
  const total = weeksCount * 7;
  return Array.from({ length: total }, (_, i) => addDays(monday, i));
}

/**
 * Returns N weeks of weekdays only (Mon-Fri, 5 columns per row)
 */
export function getWorkdaysGridDays(
  anchorDate: Date,
  weeksCount: number,
  startWeekOffset = 0
): Date[] {
  const offset = (anchorDate.getDay() + 6) % 7;
  const monday = new Date(
    anchorDate.getFullYear(),
    anchorDate.getMonth(),
    anchorDate.getDate() - offset + startWeekOffset * 7
  );
  const result: Date[] = [];
  for (let w = 0; w < weeksCount; w++) {
    for (let d = 0; d < 5; d++) {
      result.push(addDays(monday, w * 7 + d));
    }
  }
  return result;
}

/**
 * Returns 7 days for the week containing `anchorDate`, starting Monday
 */
export function getWeekDays(anchorDate: Date): Date[] {
  return getMultiWeekGridDays(anchorDate, 1);
}

export const WEEKDAY_NAMES_SHORT = ['一', '二', '三', '四', '五', '六', '日'];
export const WEEKDAY_NAMES_FULL = ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];

export function getWeekdayName(date: Date): string {
  const idx = (date.getDay() + 6) % 7;
  return WEEKDAY_NAMES_FULL[idx];
}

export function formatChineseDate(date: Date): string {
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

export function formatShortDate(key: string | null): string {
  if (!key) return '未排期';
  const todayKey = getTodayKey();
  if (key === todayKey) return '今天';
  if (key === addDaysToKey(todayKey, 1)) return '明天';
  if (key === addDaysToKey(todayKey, -1)) return '昨天';
  const d = parseDateKey(key);
  const now = new Date();
  if (d.getFullYear() === now.getFullYear()) {
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  }
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}

export function doesTaskOccurOnDate(task: TaskItem, targetDateKey: string): boolean {
  if (!task.dueDate) return false;
  if (task.dueDate === targetDateKey) return true;
  if (task.repeat === 'none') return false;
  if (targetDateKey < task.dueDate) return false;

  const start = parseDateKey(task.dueDate);
  const target = parseDateKey(targetDateKey);

  switch (task.repeat) {
    case 'daily':
      return true;
    case 'weekdays': {
      const day = target.getDay();
      return day >= 1 && day <= 5;
    }
    case 'weekly':
      return start.getDay() === target.getDay();
    case 'monthly':
      return start.getDate() === target.getDate();
    case 'yearly':
      return start.getMonth() === target.getMonth() && start.getDate() === target.getDate();
    default:
      return false;
  }
}

export function isTaskCompletedOnDate(task: TaskItem, dateKey?: string | null): boolean {
  if (task.repeat === 'none') {
    return task.completed;
  }
  if (!dateKey) return task.completed;
  return Boolean(task.completedDates?.includes(dateKey));
}

export const REPEAT_LABELS: Record<RepeatRule, string> = {
  none: '不重复',
  daily: '每天',
  weekdays: '每个工作日',
  weekly: '每周',
  monthly: '每月',
  yearly: '每年',
};

export function timeToMinutes(time?: string): number | null {
  if (!time) return null;
  const [h, m] = time.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}
