import React, { useState, useRef, useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Plus,
  Check,
  Clock,
  Calendar as CalendarIcon,
  Palette,
  BookHeart,
  SlidersHorizontal,
  Trash2,
  X,
  GripVertical,
} from 'lucide-react';
import {
  CalendarSettings,
  CalendarViewMode,
  DiaryEntry,
  TaskFontFamily,
  TaskItem,
  TaskList,
} from '../types';
import {
  addDays,
  doesTaskOccurOnDate,
  formatDateKey,
  getMonthGridDays,
  getMultiWeekGridDays,
  getTodayKey,
  getWeekDays,
  getWeekdayName,
  getWorkdaysGridDays,
  isSameDay,
  isTaskCompletedOnDate,
  timeToMinutes,
  WEEKDAY_NAMES_SHORT,
} from '../utils/date';
import { getLunarInfo } from '../utils/lunar';
import { TASK_BG_COLORS, TASK_TEXT_COLORS } from '../utils/storage';

interface CalendarViewProps {
  toolbarHost: HTMLDivElement | null;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  viewMode: CalendarViewMode;
  onChangeViewMode: (mode: CalendarViewMode) => void;
  calendarSettings: CalendarSettings;
  tasks: TaskItem[];
  lists: TaskList[];
  diaries: Record<string, DiaryEntry>;
  selectedTaskId: string | null;
  onSelectTask: (taskId: string, contextDateKey?: string) => void;
  onToggleTask: (taskId: string, dateKey?: string) => void;
  onUpdateTask: (task: TaskItem) => void;
  onDeleteTask: (taskId: string) => void;
  onQuickAddTask: (title: string, dueDate: string, startTime?: string) => void;
  onRescheduleTask: (taskId: string, newDateKey: string, newStartTime?: string) => void;
  onMoveDayTasks: (fromDateKey: string, toDateKey: string) => void;
  onOpenDiaryForDate: (dateKey: string) => void;
}

const HOURS = Array.from({ length: 18 }, (_, i) => i + 6);
const VIEW_MODES: { id: CalendarViewMode; label: string }[] = [
  { id: '2weeks', label: '两周' },
  { id: '3weeks', label: '三周' },
  { id: 'month', label: '整月' },
  { id: 'week', label: '周' },
  { id: 'day', label: '日' },
];

const FONT_CLASS_MAP: Record<TaskFontFamily, string> = {
  sans: 'font-task-sans',
  serif: 'font-task-serif',
  kaiti: 'font-task-kaiti',
  mono: 'font-task-mono',
};

const FONT_OPTIONS: { value: TaskFontFamily; label: string }[] = [
  { value: 'sans', label: '黑体' },
  { value: 'serif', label: '宋体' },
  { value: 'kaiti', label: '楷体' },
  { value: 'mono', label: '等宽' },
];

function getISOWeekNumber(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  toolbarHost,
  selectedDate,
  onSelectDate,
  viewMode,
  onChangeViewMode,
  calendarSettings,
  tasks,
  lists,
  diaries,
  selectedTaskId,
  onSelectTask,
  onToggleTask,
  onUpdateTask,
  onDeleteTask,
  onQuickAddTask,
  onRescheduleTask,
  onMoveDayTasks,
  onOpenDiaryForDate,
}) => {
  // Decoupled anchor date: clicking a day cell highlights it WITHOUT flipping pages!
  const [viewAnchorDate, setViewAnchorDate] = useState<Date>(() => selectedDate);
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => selectedDate.getFullYear());

  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [draggingDayKey, setDraggingDayKey] = useState<string | null>(null);
  const [quickAddDateKey, setQuickAddDateKey] = useState<string | null>(null);
  const [quickAddText, setQuickAddText] = useState('');
  const [editingCellKey, setEditingCellKey] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [styleTaskId, setStyleTaskId] = useState<string | null>(null);
  const [dayQuickTitle, setDayQuickTitle] = useState('');
  const [dayQuickTime, setDayQuickTime] = useState('');

  const pickerRef = useRef<HTMLDivElement>(null);
  const pickerButtonRef = useRef<HTMLButtonElement>(null);
  const monthPickerId = useId();

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setShowMonthPicker(false);
      }
    };
    if (showMonthPicker) {
      document.addEventListener('mousedown', onDown);
    }
    return () => document.removeEventListener('mousedown', onDown);
  }, [showMonthPicker]);

  const todayKey = getTodayKey();
  const isDark = calendarSettings.theme === 'dark';
  const listColorMap = new Map(lists.map((l) => [l.id, l.color]));
  const getListColor = (listId: string) => listColorMap.get(listId) || '#C56448';

  const startWeekOffset =
    viewMode === '3weeks' && calendarSettings.threeWeekAnchor === 'past-present-future' ? -1 : 0;

  const navigate = (delta: number) => {
    if (viewMode === 'month') {
      setViewAnchorDate(new Date(viewAnchorDate.getFullYear(), viewAnchorDate.getMonth() + delta, 1));
    } else if (viewMode === '3weeks') {
      setViewAnchorDate(addDays(viewAnchorDate, delta * 21));
    } else if (viewMode === '2weeks') {
      setViewAnchorDate(addDays(viewAnchorDate, delta * 14));
    } else if (viewMode === 'week') {
      setViewAnchorDate(addDays(viewAnchorDate, delta * 7));
    } else {
      const next = addDays(viewAnchorDate, delta);
      setViewAnchorDate(next);
      onSelectDate(next);
    }
  };

  const jumpToToday = () => {
    const now = new Date();
    setViewAnchorDate(now);
    onSelectDate(now);
  };

  const closeMonthPicker = () => {
    setShowMonthPicker(false);
    pickerButtonRef.current?.focus();
  };

  const jumpToYearMonth = (year: number, monthIndex: number) => {
    const target = new Date(year, monthIndex, 1);
    setViewAnchorDate(target);
    onSelectDate(target);
    closeMonthPicker();
  };

  const handleDragStart = (e: React.DragEvent, taskId: string) => {
    e.stopPropagation();
    setDraggingTaskId(taskId);
    setDraggingDayKey(null);
    e.dataTransfer.setData('text/plain', `task:${taskId}`);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDayDragStart = (e: React.DragEvent, fromDateKey: string) => {
    e.stopPropagation();
    setDraggingDayKey(fromDateKey);
    setDraggingTaskId(null);
    e.dataTransfer.setData('text/plain', `day:${fromDateKey}`);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragEnd = () => {
    setDraggingTaskId(null);
    setDraggingDayKey(null);
    setDragOverKey(null);
  };

  const handleDropOnDate = (e: React.DragEvent, dateKey: string, startTime?: string) => {
    e.preventDefault();
    setDragOverKey(null);
    setDraggingTaskId(null);
    setDraggingDayKey(null);
    const payload = e.dataTransfer.getData('text/plain');
    if (!payload) return;
    if (payload.startsWith('day:')) {
      const fromKey = payload.slice(4);
      if (fromKey && fromKey !== dateKey) {
        onMoveDayTasks(fromKey, dateKey);
      }
      return;
    }
    const taskId = payload.startsWith('task:') ? payload.slice(5) : payload;
    if (taskId) {
      onRescheduleTask(taskId, dateKey, startTime);
    }
  };

  const submitQuickAdd = (dateKey: string) => {
    const trimmed = quickAddText.trim();
    if (trimmed) {
      onQuickAddTask(trimmed, dateKey);
    }
    setQuickAddText('');
    setQuickAddDateKey(null);
  };

  const commitInlineEdit = (task: TaskItem) => {
    const trimmed = editingText.trim();
    if (trimmed && trimmed !== task.title) {
      onUpdateTask({ ...task, title: trimmed });
    }
    setEditingCellKey(null);
  };

  const isGridMode = viewMode === 'month' || viewMode === '3weeks' || viewMode === '2weeks';
  const columnsMode = calendarSettings.columnsMode;
  const colsCount = columnsMode === '7days' ? 7 : 5;

  const gridDays = (() => {
    if (columnsMode === '5days-weekdays') {
      if (viewMode === '2weeks') return getWorkdaysGridDays(viewAnchorDate, 2, 0);
      if (viewMode === '3weeks') return getWorkdaysGridDays(viewAnchorDate, 3, startWeekOffset);
      const firstOfMonth = new Date(viewAnchorDate.getFullYear(), viewAnchorDate.getMonth(), 1);
      return getWorkdaysGridDays(firstOfMonth, 5, 0);
    }
    if (viewMode === '2weeks') return getMultiWeekGridDays(viewAnchorDate, 2, 0);
    if (viewMode === '3weeks') return getMultiWeekGridDays(viewAnchorDate, 3, startWeekOffset);
    return getMonthGridDays(viewAnchorDate.getFullYear(), viewAnchorDate.getMonth());
  })();

  const rowsCount = Math.ceil(gridDays.length / colsCount);

  const headerTitle = (() => {
    if (viewMode === 'month') {
      return `${viewAnchorDate.getFullYear()}年 ${viewAnchorDate.getMonth() + 1}月`;
    }
    if (viewMode === '2weeks' || viewMode === '3weeks') {
      const first = gridDays[0];
      const last = gridDays[gridDays.length - 1];
      return `${first.getFullYear()}年 ${first.getMonth() + 1}/${first.getDate()} – ${last.getMonth() + 1}/${last.getDate()}`;
    }
    if (viewMode === 'week') {
      const days = getWeekDays(viewAnchorDate);
      return `${days[0].getFullYear()}年 ${days[0].getMonth() + 1}/${days[0].getDate()} – ${days[6].getMonth() + 1}/${days[6].getDate()}`;
    }
    return `${viewAnchorDate.getFullYear()}年 ${viewAnchorDate.getMonth() + 1}月${viewAnchorDate.getDate()}日`;
  })();
  const compactHeaderTitle = headerTitle.replace(/^\d{4}年\s*/, '').replace(' – ', '–');

  const styleTargetTask = styleTaskId ? tasks.find((t) => t.id === styleTaskId) || null : null;

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden relative">
      {toolbarHost && createPortal(
        <nav aria-label="日历导航" className="app-no-drag flex max-w-full min-w-0 items-center gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <div className="flex shrink-0 items-center gap-0.5 bg-[var(--chip-bg)] p-0.5 rounded-lg border border-[var(--paper-border)]">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="w-5.5 h-5.5 rounded flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-card)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
                title="上一页"
                aria-label="上一页"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={jumpToToday}
                className="px-1.5 h-5.5 rounded text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--paper-card)] transition-colors cursor-pointer"
              >
                今天
              </button>
              <button
                type="button"
                onClick={() => navigate(1)}
                className="w-5.5 h-5.5 rounded flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-card)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
                title="下一页"
                aria-label="下一页"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Clickable Year / Month Picker Trigger */}
            <div
              className="relative min-w-0"
              ref={pickerRef}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && showMonthPicker) {
                  event.stopPropagation();
                  closeMonthPicker();
                }
              }}
            >
              <button
                type="button"
                ref={pickerButtonRef}
                onClick={() => {
                  setPickerYear(viewAnchorDate.getFullYear());
                  setShowMonthPicker((v) => !v);
                }}
                className="flex h-7 w-full min-w-0 items-center gap-1 px-1.5 rounded-lg hover:bg-[var(--paper-hover)] transition-colors cursor-pointer"
                title="选择年份与月份"
                aria-label={`选择年份与月份，${headerTitle}`}
                aria-expanded={showMonthPicker}
                aria-controls={showMonthPicker ? monthPickerId : undefined}
              >
                <span title={headerTitle} className="min-w-0 truncate text-[11px] min-[880px]:text-[12px] font-semibold text-[var(--ink-primary)] font-numeral tracking-tight">
                  <span className="hidden min-[880px]:inline">{headerTitle}</span>
                  <span className="min-[880px]:hidden">{compactHeaderTitle}</span>
                </span>
                <ChevronDown
                  className={`w-3 h-3 shrink-0 text-[var(--ink-muted)] transition-transform duration-200 ${
                    showMonthPicker ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showMonthPicker && (
                <div id={monthPickerId} className="anim-popover absolute left-0 top-8 z-50 w-56 rounded-2xl glass-modal p-3">
                  <div className="flex items-center justify-between mb-2.5">
                    <button
                      type="button"
                      aria-label="上一年"
                      onClick={() => setPickerYear((y) => y - 1)}
                      className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[13px] font-semibold font-numeral text-[var(--ink-primary)]">
                      {pickerYear} 年
                    </span>
                    <button
                      type="button"
                      aria-label="下一年"
                      onClick={() => setPickerYear((y) => y + 1)}
                      className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {Array.from({ length: 12 }, (_, m) => {
                      const isCurrent =
                        pickerYear === viewAnchorDate.getFullYear() &&
                        m === viewAnchorDate.getMonth();
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => jumpToYearMonth(pickerYear, m)}
                          className={`py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                            isCurrent
                              ? 'bg-[var(--accent)] text-white'
                              : 'text-[var(--ink-primary)] hover:bg-[var(--paper-hover)]'
                          }`}
                        >
                          {m + 1}月
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

          </div>

          <div className="hidden shrink-0 items-center p-0.5 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] min-[1000px]:flex">
            {VIEW_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                aria-pressed={viewMode === mode.id}
                onClick={() => onChangeViewMode(mode.id)}
                className={`px-1.5 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  viewMode === mode.id
                    ? 'bg-[var(--paper-card)] text-[var(--accent)] shadow-2xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
          <select
            aria-label="日历视图"
            value={viewMode}
            onChange={(event) => onChangeViewMode(event.target.value as CalendarViewMode)}
            className="h-6.5 shrink-0 rounded-md border border-[var(--paper-border)] bg-[var(--paper-bar)] px-1 text-[11px] text-[var(--ink-primary)] cursor-pointer min-[1000px]:hidden"
            style={{ colorScheme: isDark ? 'dark' : 'light' }}
          >
            {VIEW_MODES.map((mode) => <option key={mode.id} value={mode.id}>{mode.label}</option>)}
          </select>
        </nav>,
        toolbarHost
      )}

      {/* HIGH-DENSITY REFINED GRID (2 WEEKS / 3 WEEKS / MONTH) */}
      {isGridMode && (
        <div
          key={`${viewMode}-${columnsMode}-${formatDateKey(viewAnchorDate)}`}
          className="anim-view flex-1 flex flex-col overflow-hidden"
        >
          <div
            className="flex-1 grid min-h-0"
            style={{
              gridTemplateColumns: `repeat(${colsCount}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${rowsCount}, minmax(0, 1fr))`,
            }}
          >
            {gridDays.map((day) => {
              const key = formatDateKey(day);
              const isCurrentMonth =
                viewMode !== 'month' || day.getMonth() === viewAnchorDate.getMonth();
              const isToday = key === todayKey;
              const isSelected = isSameDay(day, selectedDate);
              const dayOfWeek = day.getDay();
              const isMonday = dayOfWeek === 1;
              const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
              const weekdayShort = WEEKDAY_NAMES_SHORT[(dayOfWeek + 6) % 7];
              const lunar = getLunarInfo(day);
              const diary = diaries[key];
              const hasDiary = Boolean(
                diary && (diary.title || diary.rawContent || diary.images.length > 0)
              );

              const dayTasks = tasks
                .filter((t) => doesTaskOccurOnDate(t, key))
                .sort((a, b) => {
                  if (a.startTime || b.startTime) {
                    const cmp = (a.startTime || '99:99').localeCompare(b.startTime || '99:99');
                    if (cmp !== 0) return cmp;
                  }
                  return (a.createdAt || '').localeCompare(b.createdAt || '');
                });

              const isDragTarget = dragOverKey === key;

              return (
                <div
                  key={key}
                  data-today={isToday || undefined}
                  data-weekend={isWeekend && isCurrentMonth || undefined}
                  onClick={() => onSelectDate(day)}
                  onDoubleClick={() => {
                    onSelectDate(day);
                    setQuickAddDateKey(key);
                    setQuickAddText('');
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverKey !== key) setDragOverKey(key);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node) && dragOverKey === key) {
                      setDragOverKey(null);
                    }
                  }}
                  onDrop={(e) => handleDropOnDate(e, key)}
                  className={`calendar-day group relative flex flex-col border-r border-b border-[var(--paper-border)] transition-colors duration-150 overflow-hidden ${
                    columnsMode === '5days-flow' && isWeekend ? 'weekend-tint' : ''
                  } ${
                    draggingDayKey === key ? 'opacity-55 scale-[0.99]' : ''
                  } ${
                    isDragTarget
                      ? 'drop-target-glow z-[2]'
                      : isToday
                      ? 'z-[1]'
                      : !isCurrentMonth
                      ? isDark
                        ? 'bg-black/20 opacity-65'
                        : 'bg-black/[0.045] opacity-42'
                      : isWeekend
                      ? 'bg-[var(--paper-weekend)]'
                      : 'bg-transparent'
                  }`}
                  style={
                    isToday && !isDragTarget
                      ? { background: 'var(--paper-today-bg)', boxShadow: 'var(--today-glow)' }
                      : undefined
                  }
                >
                  {/* Distinct Date & Weekday Header Strip — draggable when day has tasks to move entire day */}
                  <div
                    draggable={dayTasks.length > 0}
                    onDragStart={(e) => dayTasks.length > 0 && handleDayDragStart(e, key)}
                    onDragEnd={handleDragEnd}
                    title={dayTasks.length > 0 ? '按住可拖动整日任务到其他日期' : undefined}
                    className={`day-heading px-1.5 py-1 flex items-center justify-between gap-1 shrink-0 border-b ${
                      dayTasks.length > 0 ? 'cursor-grab active:cursor-grabbing' : ''
                    } ${
                      isToday
                        ? 'border-[var(--accent)]/18'
                        : 'bg-[var(--paper-cell-header)] border-[var(--paper-border-soft)]'
                    }`}
                    style={isToday ? { background: 'var(--paper-today-header)' } : undefined}
                  >
                    <div className="flex items-center gap-1 min-w-0">
                      {dayTasks.length > 0 && (
                        <GripVertical className="day-grip w-2.5 h-2.5 text-[var(--ink-muted)] opacity-0 group-hover:opacity-75 -ml-0.5 shrink-0 transition-opacity" />
                      )}
                      <span
                        className={`day-number font-numeral ink-crisp text-[12px] font-bold leading-none shrink-0 ${
                          !isCurrentMonth
                            ? 'text-[var(--ink-muted)] font-normal'
                            : isToday
                            ? 'text-[var(--accent)]'
                            : isWeekend
                            ? 'text-[#D6786C]'
                            : 'text-[var(--ink-primary)]'
                        }`}
                      >
                        {day.getDate() === 1 && (viewMode !== 'month' || !isCurrentMonth)
                          ? `${day.getMonth() + 1}/1`
                          : day.getDate()}
                      </span>

                      <span
                        className={`day-weekday text-[10px] leading-none shrink-0 ${
                          !isCurrentMonth
                            ? 'text-[var(--ink-muted)]'
                            : isToday
                            ? 'text-[var(--accent)] font-semibold'
                            : isWeekend
                            ? 'text-[#C26A5E]'
                            : 'text-[var(--ink-secondary)]'
                        }`}
                      >
                        周{weekdayShort}
                      </span>

                      {isToday ? (
                        <span className="today-label inline-flex items-center gap-1 px-1.5 py-[1.5px] rounded-full text-[8.5px] leading-none font-medium bg-[var(--accent)]/14 text-[var(--accent)] border border-[var(--accent)]/28 shrink-0">
                          <span className="w-1 h-1 rounded-full bg-[var(--accent)]" />
                          今日
                        </span>
                      ) : (
                        <span
                          className={`text-[9.5px] leading-none truncate ${
                            lunar.isHighlightLabel
                              ? 'text-[var(--accent)] font-medium'
                              : 'text-[var(--ink-muted)]'
                          }`}
                        >
                          {lunar.displayLabel}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      {columnsMode === '5days-flow' && isMonday && (
                        <span className="px-1 py-0.2 rounded text-[8.5px] font-numeral font-medium bg-[var(--accent-soft)] text-[var(--accent)]">
                          W{getISOWeekNumber(day)}
                        </span>
                      )}
                      {lunar.holidayType === 'rest' && (
                        <span className="px-0.5 rounded text-[8.5px] font-medium bg-[#7A9A7E]/20 text-[#55825B]">
                          休
                        </span>
                      )}
                      {lunar.holidayType === 'work' && (
                        <span className="px-0.5 rounded text-[8.5px] font-medium bg-[#C99A4E]/20 text-[#A87528]">
                          班
                        </span>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenDiaryForDate(key);
                        }}
                        title={hasDiary ? '当天日记' : '写日记'}
                        className={`w-3.5 h-3.5 rounded flex items-center justify-center transition-opacity cursor-pointer ${
                          hasDiary
                            ? 'text-[var(--accent)] opacity-100'
                            : 'text-[var(--ink-muted)] opacity-0 group-hover:opacity-100 hover:text-[var(--accent)]'
                        }`}
                      >
                        <BookHeart className="w-2.5 h-2.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setQuickAddDateKey(key);
                          setQuickAddText('');
                        }}
                        title="新增"
                        className="opacity-0 group-hover:opacity-100 w-3.5 h-3.5 rounded flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--accent)] transition-opacity cursor-pointer"
                      >
                        <Plus className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </div>

                  {/* Cell Content Area — minimal side padding for max text width, independent content opacity */}
                  <div
                    className="flex-1 overflow-y-auto px-0.5 py-0.5 space-y-0.5"
                    style={{ opacity: 'var(--content-alpha)' }}
                  >
                    {dayTasks.map((task) => {
                      const cellTaskKey = `${task.id}::${key}`;
                      const done = isTaskCompletedOnDate(task, key);
                      const listColor = getListColor(task.listId);
                      const isEditing = editingCellKey === cellTaskKey;
                      const active = selectedTaskId === task.id;
                      const fontClass = FONT_CLASS_MAP[task.fontFamily || 'sans'];
                      const fontSize = task.fontSize || 11.5;

                      // Resolve curated glassmorphic color token for current light/dark theme
                      const bgToken = TASK_BG_COLORS.find(
                        (c) => c.value === task.bgColor || c.darkValue === task.bgColor
                      );
                      const bgColor = bgToken
                        ? isDark
                          ? bgToken.darkValue || 'rgba(255,255,255,0.05)'
                          : bgToken.value || 'rgba(15,23,42,0.035)'
                        : task.bgColor
                        ? isDark
                          ? `${task.bgColor}2E`
                          : task.bgColor
                        : isDark
                        ? `${listColor}24`
                        : `${listColor}18`;

                      const textToken = TASK_TEXT_COLORS.find(
                        (c) => c.value === task.textColor || c.darkValue === task.textColor
                      );
                      const textColor =
                        textToken && textToken.value
                          ? isDark
                            ? textToken.darkValue
                            : textToken.value
                          : task.textColor && !(isDark && task.textColor === '#3A3229')
                          ? task.textColor
                          : 'var(--ink-primary)';

                      return (
                        <div
                          key={cellTaskKey}
                          draggable={!isEditing}
                          onDragStart={(e) => handleDragStart(e, task.id)}
                          onDragEnd={handleDragEnd}
                          onClick={(e) => e.stopPropagation()}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setEditingCellKey(cellTaskKey);
                            setEditingText(task.title);
                          }}
                          className={`group/item task-card-hover relative rounded-[6px] px-1.5 py-[3.5px] border transition-all duration-150 ${
                            isEditing ? 'cursor-text' : 'cursor-grab active:cursor-grabbing'
                          } ${draggingTaskId === task.id ? 'opacity-45 scale-[0.98]' : ''} ${
                            active
                              ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/35'
                              : 'border-[var(--task-border)] hover:border-[var(--accent)]/45'
                          }`}
                          style={{
                            backgroundColor: bgColor,
                            boxShadow: 'var(--task-highlight)',
                          }}
                        >
                          {isEditing ? (
                            <div className="space-y-1" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-between gap-1">
                                <button
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    onToggleTask(task.id, key);
                                  }}
                                  className={`px-1.5 py-0.5 rounded text-[10px] flex items-center gap-0.5 cursor-pointer ${
                                    done
                                      ? 'bg-[#6A8E6F] text-white'
                                      : 'bg-[var(--paper-card)] border border-[var(--paper-border)] text-[var(--ink-secondary)] hover:border-[var(--accent)]'
                                  }`}
                                >
                                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                                  <span>{done ? '已完成' : '完成'}</span>
                                </button>

                                <div className="flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      setStyleTaskId(task.id);
                                    }}
                                    title="样式"
                                    className="w-5 h-5 rounded bg-[var(--paper-card)] border border-[var(--paper-border)] text-[var(--ink-secondary)] hover:text-[var(--accent)] flex items-center justify-center cursor-pointer"
                                  >
                                    <Palette className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      setEditingCellKey(null);
                                      onSelectTask(task.id, key);
                                    }}
                                    title="详情"
                                    className="w-5 h-5 rounded bg-[var(--paper-card)] border border-[var(--paper-border)] text-[var(--ink-secondary)] hover:text-[var(--accent)] flex items-center justify-center cursor-pointer"
                                  >
                                    <SlidersHorizontal className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      setEditingCellKey(null);
                                      onDeleteTask(task.id);
                                    }}
                                    title="删除"
                                    className="w-5 h-5 rounded bg-[var(--paper-card)] border border-[var(--paper-border)] text-[var(--ink-muted)] hover:text-[#C85A4A] flex items-center justify-center cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>

                              <textarea
                                autoFocus
                                rows={2}
                                value={editingText}
                                onChange={(e) => setEditingText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    commitInlineEdit(task);
                                  }
                                  if (e.key === 'Escape') setEditingCellKey(null);
                                }}
                                onBlur={() => commitInlineEdit(task)}
                                className={`w-full bg-[var(--paper-bg)] rounded px-1 py-0.5 border border-[var(--accent)] focus:outline-none resize-none leading-snug ${fontClass}`}
                                style={{ fontSize: `${fontSize}px`, color: textColor }}
                              />
                            </div>
                          ) : (
                            <>
                              <div
                                className={`w-full whitespace-pre-wrap break-words leading-[1.35] ${fontClass} ${
                                  done ? 'opacity-90' : ''
                                }`}
                                style={{ fontSize: `${fontSize}px`, color: textColor }}
                              >
                                {done && (
                                  <span
                                    className="inline-flex items-center justify-center w-3.5 h-3.5 mr-1 rounded-full bg-[var(--accent)]/25 text-[var(--accent)] align-middle -mt-[2px]"
                                    title="已完成"
                                  >
                                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                                  </span>
                                )}
                                <span className={done ? 'line-through decoration-[var(--accent)]/60' : ''}>
                                  {task.title}
                                </span>
                              </div>

                              {/* Floating overlay hover actions */}
                              <div className="opacity-0 group-hover/item:opacity-100 absolute right-0.5 top-0.5 flex items-center gap-0.5 bg-[var(--paper-card)]/95 rounded px-0.5 shadow-sm border border-[var(--paper-border)] transition-opacity duration-150">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setStyleTaskId(task.id);
                                  }}
                                  title="样式"
                                  className="w-4 h-4 rounded flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--accent)] cursor-pointer"
                                >
                                  <Palette className="w-2.5 h-2.5" />
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectTask(task.id, key);
                                  }}
                                  title="详情"
                                  className="w-4 h-4 rounded flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--accent)] cursor-pointer"
                                >
                                  <SlidersHorizontal className="w-2.5 h-2.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}

                    {quickAddDateKey === key && (
                      <textarea
                        autoFocus
                        rows={2}
                        value={quickAddText}
                        placeholder="输入内容，Enter 保存"
                        onClick={(e) => e.stopPropagation()}
                        onDoubleClick={(e) => e.stopPropagation()}
                        onChange={(e) => setQuickAddText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            submitQuickAdd(key);
                          }
                          if (e.key === 'Escape') setQuickAddDateKey(null);
                        }}
                        onBlur={() => submitQuickAdd(key)}
                        className="w-full text-[11.5px] px-1.5 py-1 rounded-md bg-[var(--paper-bg)] border border-[var(--accent)] focus:outline-none text-[var(--ink-primary)] resize-none leading-snug"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* WEEK VIEW */}
      {viewMode === 'week' && (() => {
        const weekDays = getWeekDays(viewAnchorDate);
        return (
          <div className="anim-view flex-1 flex flex-col overflow-hidden">
            <div className="grid grid-cols-[44px_repeat(7,1fr)] border-b border-[var(--paper-border)] bg-[var(--paper-cell-header)] shrink-0 pr-1">
              <div className="py-1.5 text-center text-[10px] text-[var(--ink-muted)] flex items-end justify-center">
                全天
              </div>
              {weekDays.map((day) => {
                const key = formatDateKey(day);
                const isToday = key === todayKey;
                const lunar = getLunarInfo(day);
                return (
                  <div
                    key={key}
                    onClick={() => onSelectDate(day)}
                    className={`py-1 px-1 border-l border-[var(--paper-border)] text-center cursor-pointer ${
                      isToday ? 'bg-[var(--paper-today-header)]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span
                        className={`font-numeral text-[12px] font-bold ${
                          isToday ? 'text-[var(--accent)]' : 'text-[var(--ink-primary)]'
                        }`}
                      >
                        {day.getDate()}
                      </span>
                      <span className="text-[10px] text-[var(--ink-secondary)]">
                        周{WEEKDAY_NAMES_SHORT[(day.getDay() + 6) % 7]}
                      </span>
                      <span className="text-[9.5px] text-[var(--ink-muted)]">{lunar.displayLabel}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-[44px_repeat(7,1fr)] border-b border-[var(--paper-border)] bg-[var(--paper-card)]/75 shrink-0 pr-1 min-h-[36px] max-h-[96px] overflow-y-auto">
              <div className="text-[9.5px] text-[var(--ink-muted)] flex items-center justify-center">
                全天
              </div>
              {weekDays.map((day) => {
                const key = formatDateKey(day);
                const allDayTasks = tasks.filter((t) => doesTaskOccurOnDate(t, key) && !t.startTime);
                const dropKey = `allday-${key}`;
                return (
                  <div
                    key={key}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverKey(dropKey);
                    }}
                    onDragLeave={() => setDragOverKey(null)}
                    onDrop={(e) => handleDropOnDate(e, key, '')}
                    className={`p-0.5 border-l border-[var(--paper-border)] space-y-0.5 ${
                      dragOverKey === dropKey ? 'bg-[var(--accent-soft)]' : ''
                    }`}
                  >
                    {allDayTasks.map((task) => {
                      const done = isTaskCompletedOnDate(task, key);
                      const color = getListColor(task.listId);
                      return (
                        <div
                          key={`${task.id}-${key}`}
                          draggable
                          onDragStart={(e) => handleDragStart(e, task.id)}
                          onClick={() => onSelectTask(task.id, key)}
                          className="px-1.5 py-0.5 rounded text-[11px] whitespace-pre-wrap break-words cursor-pointer leading-tight border border-[var(--task-border)]"
                          style={{ backgroundColor: `${color}24` }}
                        >
                          <span
                            className={
                              done ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink-primary)]'
                            }
                          >
                            {task.title}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto">
              <div className="grid grid-cols-[44px_repeat(7,1fr)]">
                {HOURS.map((hour) => {
                  const hourLabel = `${String(hour).padStart(2, '0')}:00`;
                  return (
                    <React.Fragment key={hour}>
                      <div className="h-11 pr-1 text-right text-[9.5px] font-numeral text-[var(--ink-muted)] -mt-1.5 select-none">
                        {hourLabel}
                      </div>
                      {weekDays.map((day) => {
                        const key = formatDateKey(day);
                        const slotKey = `${key}-${hourLabel}`;
                        const slotTasks = tasks.filter((t) => {
                          if (!doesTaskOccurOnDate(t, key) || !t.startTime) return false;
                          const mins = timeToMinutes(t.startTime);
                          return mins !== null && Math.floor(mins / 60) === hour;
                        });
                        return (
                          <div
                            key={slotKey}
                            onDoubleClick={() => onQuickAddTask('新日程', key, hourLabel)}
                            onDragOver={(e) => {
                              e.preventDefault();
                              setDragOverKey(slotKey);
                            }}
                            onDragLeave={() => setDragOverKey(null)}
                            onDrop={(e) => handleDropOnDate(e, key, hourLabel)}
                            className={`h-11 border-l border-t border-[var(--paper-border-soft)] p-0.5 transition-colors ${
                              dragOverKey === slotKey
                                ? 'bg-[var(--accent-soft)]'
                                : 'hover:bg-[var(--paper-hover)]/40'
                            }`}
                          >
                            {slotTasks.map((task) => {
                              const done = isTaskCompletedOnDate(task, key);
                              const color = getListColor(task.listId);
                              return (
                                <div
                                  key={`${task.id}-${key}`}
                                  draggable
                                  onDragStart={(e) => handleDragStart(e, task.id)}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectTask(task.id, key);
                                  }}
                                  className="px-1.5 py-0.5 rounded text-[10.5px] cursor-pointer mb-0.5 leading-tight border border-[var(--task-border)]"
                                  style={{ backgroundColor: `${color}2B` }}
                                >
                                  <div
                                    className={`truncate font-medium ${
                                      done
                                        ? 'line-through text-[var(--ink-muted)]'
                                        : 'text-[var(--ink-primary)]'
                                    }`}
                                  >
                                    {task.title}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* DAY VIEW */}
      {viewMode === 'day' && (() => {
        const key = formatDateKey(viewAnchorDate);
        const anchorLunar = getLunarInfo(viewAnchorDate);
        const dayTasks = tasks
          .filter((t) => doesTaskOccurOnDate(t, key))
          .sort((a, b) => (a.startTime || '99:99').localeCompare(b.startTime || '99:99'));
        const completedNum = dayTasks.filter((t) => isTaskCompletedOnDate(t, key)).length;

        const handleDayAdd = (e: React.FormEvent) => {
          e.preventDefault();
          if (!dayQuickTitle.trim()) return;
          onQuickAddTask(dayQuickTitle.trim(), key, dayQuickTime || undefined);
          setDayQuickTitle('');
          setDayQuickTime('');
        };

        return (
          <div className="anim-view flex-1 grid grid-cols-12 gap-3 p-3 overflow-hidden">
            <div className="col-span-5 flex flex-col gap-2 overflow-hidden">
              <div className="paper-card rounded-xl p-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-11 h-11 rounded-xl bg-[var(--accent)] text-white flex flex-col items-center justify-center">
                    <span className="text-[9.5px] opacity-90">{viewAnchorDate.getMonth() + 1}月</span>
                    <span className="text-[18px] font-bold font-numeral leading-none">
                      {viewAnchorDate.getDate()}
                    </span>
                  </div>
                  <div>
                    <div className="text-[13.5px] font-semibold text-[var(--ink-primary)]">
                      {getWeekdayName(viewAnchorDate)}
                    </div>
                    <div className="text-[11px] text-[var(--ink-secondary)]">
                      {anchorLunar.lunarFullText} · {anchorLunar.ganZhiYear}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => onOpenDiaryForDate(key)}
                  className="px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                >
                  <BookHeart className="w-3.5 h-3.5" />
                  <span>日记</span>
                </button>
              </div>

              <form
                onSubmit={handleDayAdd}
                className="paper-card rounded-xl p-1.5 flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={dayQuickTitle}
                  onChange={(e) => setDayQuickTitle(e.target.value)}
                  placeholder="记一条待办..."
                  className="flex-1 text-[12px] bg-transparent focus:outline-none text-[var(--ink-primary)] px-1"
                />
                <input
                  type="time"
                  value={dayQuickTime}
                  onChange={(e) => setDayQuickTime(e.target.value)}
                  className="text-[10.5px] text-[var(--ink-secondary)] bg-[var(--chip-bg)] rounded px-1 py-0.5 border border-[var(--paper-border)]"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded-lg bg-[var(--accent)] text-white text-[11px] cursor-pointer"
                >
                  添加
                </button>
              </form>

              <div className="flex-1 paper-card rounded-xl p-2.5 overflow-y-auto space-y-1">
                <div className="text-[11px] font-medium text-[var(--ink-secondary)] flex items-center justify-between mb-1">
                  <span className="flex items-center gap-1">
                    <CalendarIcon className="w-3 h-3" />
                    当日清单
                  </span>
                  <span className="font-numeral">
                    {completedNum}/{dayTasks.length}
                  </span>
                </div>
                {dayTasks.map((task) => {
                  const done = isTaskCompletedOnDate(task, key);
                  return (
                    <div
                      key={task.id}
                      onClick={() => onSelectTask(task.id, key)}
                      className="flex items-start gap-1.5 p-1.5 rounded-lg border border-[var(--paper-border-soft)] bg-[var(--paper-bg)]/70 hover:border-[var(--accent)]/50 cursor-pointer"
                    >
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleTask(task.id, key);
                        }}
                        className={`mt-0.5 w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 cursor-pointer ${
                          done
                            ? 'bg-[#6A8E6F] border-[#6A8E6F] text-white'
                            : 'border-[var(--ink-muted)] hover:border-[var(--accent)]'
                        }`}
                      >
                        {done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </button>
                      <div className="flex-1 min-w-0">
                        <div
                          className={`text-[12px] whitespace-pre-wrap break-words leading-snug ${
                            done ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink-primary)]'
                          }`}
                        >
                          {task.title}
                        </div>
                        {task.startTime && (
                          <div className="text-[10px] text-[var(--ink-muted)] flex items-center gap-0.5 mt-0.5">
                            <Clock className="w-2.5 h-2.5" />
                            {task.startTime}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="col-span-7 paper-card rounded-xl p-3 overflow-y-auto">
              <div className="text-[11px] font-medium text-[var(--ink-secondary)] mb-2">
                时间轴
              </div>
              <div className="divide-y divide-[var(--paper-border-soft)]">
                {HOURS.map((hour) => {
                  const hourLabel = `${String(hour).padStart(2, '0')}:00`;
                  const slotTasks = dayTasks.filter((t) => {
                    const m = timeToMinutes(t.startTime);
                    return m !== null && Math.floor(m / 60) === hour;
                  });
                  return (
                    <div
                      key={hour}
                      onDoubleClick={() => onQuickAddTask('新日程', key, hourLabel)}
                      className="flex min-h-[40px] py-1 hover:bg-[var(--paper-hover)]/40 rounded px-1"
                    >
                      <div className="w-11 shrink-0 text-[10.5px] font-numeral text-[var(--ink-muted)] pt-0.5">
                        {hourLabel}
                      </div>
                      <div className="flex-1 space-y-1">
                        {slotTasks.map((task) => {
                          const color = getListColor(task.listId);
                          return (
                            <div
                              key={task.id}
                              onClick={() => onSelectTask(task.id, key)}
                              className="px-2 py-1 rounded-md cursor-pointer text-[12px] border border-[var(--task-border)]"
                              style={{ backgroundColor: `${color}26` }}
                            >
                              {task.title}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* SINGLE GLOBAL STYLE MODAL — 100% Opaque Solid Surface */}
      {styleTargetTask && (
        <div
          onClick={() => setStyleTaskId(null)}
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="anim-modal w-64 rounded-2xl glass-modal p-3.5 space-y-3 text-[12px]"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--ink-primary)] flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-[var(--accent)]" />
                条目样式
              </span>
              <button
                onClick={() => setStyleTaskId(null)}
                className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div>
              <div className="text-[10.5px] text-[var(--ink-secondary)] mb-1">字体</div>
              <div className="grid grid-cols-4 gap-1">
                {FONT_OPTIONS.map((f) => (
                  <button
                    key={f.value}
                    onClick={() => onUpdateTask({ ...styleTargetTask, fontFamily: f.value })}
                    className={`py-1 rounded-md border text-[11px] cursor-pointer ${
                      (styleTargetTask.fontFamily || 'sans') === f.value
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)] font-medium'
                        : 'bg-[var(--chip-bg)] border-[var(--paper-border)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[10.5px] text-[var(--ink-secondary)] mb-1">
                字号 {styleTargetTask.fontSize || 12}px
              </div>
              <div className="grid grid-cols-6 gap-1">
                {[10, 11, 12, 13, 14, 16].map((sz) => (
                  <button
                    key={sz}
                    onClick={() => onUpdateTask({ ...styleTargetTask, fontSize: sz })}
                    className={`py-1 rounded-md text-[11px] font-numeral cursor-pointer ${
                      (styleTargetTask.fontSize || 12) === sz
                        ? 'bg-[var(--accent)] text-white font-medium'
                        : 'bg-[var(--chip-bg)] text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)]'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[10.5px] text-[var(--ink-secondary)] mb-1.5">文字颜色</div>
              <div className="flex items-center gap-2">
                {TASK_TEXT_COLORS.map((c) => {
                  const previewColor = c.value
                    ? isDark
                      ? c.darkValue
                      : c.value
                    : 'var(--ink-primary)';
                  const selected =
                    (styleTargetTask.textColor || '') === c.value ||
                    (c.darkValue && styleTargetTask.textColor === c.darkValue);
                  return (
                    <button
                      key={c.name}
                      title={c.name}
                      onClick={() => onUpdateTask({ ...styleTargetTask, textColor: c.value })}
                      className={`w-6 h-6 rounded-full border cursor-pointer transition-transform ${
                        selected
                          ? 'ring-2 ring-[var(--accent)] scale-110'
                          : 'border-[var(--paper-border)]'
                      }`}
                      style={{ backgroundColor: previewColor }}
                    />
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[10.5px] text-[var(--ink-secondary)] mb-1.5">色块</div>
              <div className="grid grid-cols-8 gap-1.5">
                {TASK_BG_COLORS.map((c) => {
                  const previewBg = c.value
                    ? isDark
                      ? c.darkValue
                      : c.value
                    : 'var(--paper-card)';
                  const selected =
                    (styleTargetTask.bgColor || '') === c.value ||
                    (c.darkValue && styleTargetTask.bgColor === c.darkValue);
                  return (
                    <button
                      key={c.name}
                      title={c.name}
                      onClick={() => onUpdateTask({ ...styleTargetTask, bgColor: c.value })}
                      className={`w-6 h-6 rounded-md border cursor-pointer transition-transform ${
                        selected
                          ? 'ring-2 ring-[var(--accent)] scale-110'
                          : 'border-[var(--paper-border)]'
                      }`}
                      style={{ backgroundColor: previewBg }}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
