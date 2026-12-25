import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Check, Plus } from 'lucide-react';
import { TaskItem, TaskList, WindowState } from '../types';
import {
  doesTaskOccurOnDate,
  formatDateKey,
  getMonthGridDays,
  getTodayKey,
  getWeekdayName,
  isSameDay,
  isTaskCompletedOnDate,
  WEEKDAY_NAMES_SHORT,
} from '../utils/date';
import { getLunarInfo } from '../utils/lunar';
import { TitleBar } from './TitleBar';

interface WidgetViewProps {
  windowState: WindowState;
  theme: 'light' | 'dark';
  uiOpacity: number;
  contentOpacity: number;
  onToggleTheme: () => void;
  onChangeUiOpacity: (val: number) => void;
  onChangeContentOpacity: (val: number) => void;
  onResetOpacity: () => void;
  onToggleLock: () => void;
  onCycleLayerMode: () => void;
  onToggleWidgetMode: () => void;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  tasks: TaskItem[];
  lists: TaskList[];
  onToggleTask: (taskId: string, dateKey?: string) => void;
  onQuickAddTask: (title: string, dueDate: string) => void;
}

export const WidgetView: React.FC<WidgetViewProps> = ({
  windowState,
  theme,
  uiOpacity,
  contentOpacity,
  onToggleTheme,
  onChangeUiOpacity,
  onChangeContentOpacity,
  onResetOpacity,
  onToggleLock,
  onCycleLayerMode,
  onToggleWidgetMode,
  selectedDate,
  onSelectDate,
  tasks,
  lists,
  onToggleTask,
  onQuickAddTask,
}) => {
  const [quickTitle, setQuickTitle] = useState('');
  const todayKey = getTodayKey();
  const selectedKey = formatDateKey(selectedDate);
  const selectedLunar = getLunarInfo(selectedDate);
  const listColorMap = new Map(lists.map((l) => [l.id, l.color]));

  const days = getMonthGridDays(selectedDate.getFullYear(), selectedDate.getMonth());
  const dayTasks = tasks
    .filter((t) => doesTaskOccurOnDate(t, selectedKey))
    .sort((a, b) => {
      const ad = isTaskCompletedOnDate(a, selectedKey) ? 1 : 0;
      const bd = isTaskCompletedOnDate(b, selectedKey) ? 1 : 0;
      return ad - bd;
    });

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    onQuickAddTask(quickTitle.trim(), selectedKey);
    setQuickTitle('');
  };

  return (
    <div className="h-full w-full flex flex-col rounded-none overflow-hidden bg-[var(--paper-bg)] text-[var(--ink-primary)]">
      <TitleBar
        windowState={windowState}
        theme={theme}
        uiOpacity={uiOpacity}
        contentOpacity={contentOpacity}
        onToggleTheme={onToggleTheme}
        onChangeUiOpacity={onChangeUiOpacity}
        onChangeContentOpacity={onChangeContentOpacity}
        onResetOpacity={onResetOpacity}
        onToggleLock={onToggleLock}
        onCycleLayerMode={onCycleLayerMode}
        onToggleWidgetMode={onToggleWidgetMode}
        compact
      />

      {/* Compact Frosted Month Calendar */}
      <div className="px-3 pt-2.5 pb-2 border-b border-[var(--paper-border)] bg-[var(--paper-card)] shrink-0">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-baseline gap-2">
            <span className="text-[13.5px] font-semibold font-numeral text-[var(--ink-primary)]">
              {selectedDate.getFullYear()}年{selectedDate.getMonth() + 1}月
            </span>
            <span className="text-[10.5px] text-[var(--ink-muted)]">
              {selectedLunar.lunarFullText}
            </span>
          </div>
          <div className="flex items-center gap-0.5">
            <button
              onClick={() =>
                onSelectDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth() - 1, 1))
              }
              className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onSelectDate(new Date())}
              className="px-1.5 h-6 rounded-md text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
            >
              今
            </button>
            <button
              onClick={() =>
                onSelectDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 1))
              }
              className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 text-center mb-1">
          {WEEKDAY_NAMES_SHORT.map((w) => (
            <span key={w} className="text-[10px] text-[var(--ink-muted)]">
              {w}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-y-0.5 text-center">
          {days.map((day) => {
            const key = formatDateKey(day);
            const isCurrent = day.getMonth() === selectedDate.getMonth();
            const isToday = key === todayKey;
            const { holidayType } = getLunarInfo(day);
            const isSelected = isSameDay(day, selectedDate);
            const hasActive = tasks.some(
              (t) => doesTaskOccurOnDate(t, key) && !isTaskCompletedOnDate(t, key)
            );
            return (
              <button
                key={key}
                data-holiday={holidayType || undefined}
                data-mark={holidayType === 'rest' ? '休' : holidayType === 'work' ? '班' : undefined}
                onClick={() => onSelectDate(day)}
                className={`mini-date relative h-7 w-7 mx-auto rounded-full flex items-center justify-center text-[11.5px] font-numeral transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--accent)] text-white font-semibold shadow-xs'
                    : isToday
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                    : isCurrent
                    ? 'text-[var(--ink-primary)] hover:bg-[var(--paper-hover)]'
                    : 'text-[var(--ink-muted)] opacity-50'
                }`}
              >
                {day.getDate()}
                {hasActive && !isSelected && (
                  <span className="w-1 h-1 rounded-full bg-[var(--accent)] absolute bottom-0.5" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Tasks */}
      <div className="flex-1 flex flex-col overflow-hidden p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[12px] font-semibold text-[var(--ink-primary)]">
            {selectedKey === todayKey
              ? '今日待办'
              : `${selectedDate.getMonth() + 1}月${selectedDate.getDate()}日 · ${getWeekdayName(selectedDate)}`}
          </span>
          <span className="text-[11px] font-numeral text-[var(--ink-muted)]">{dayTasks.length}</span>
        </div>

        <form onSubmit={handleAdd} className="flex items-center gap-1.5 mb-2">
          <input
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder="记一条待办..."
            className="flex-1 text-[12px] px-2.5 py-1.5 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] focus:outline-none focus:border-[var(--accent)] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
          />
          <button
            type="submit"
            className="w-7 h-7 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
        </form>

        <div className="flex-1 overflow-y-auto space-y-1 pr-0.5">
          {dayTasks.length === 0 ? (
            <div className="py-8 text-center text-[11.5px] text-[var(--ink-muted)]">
              暂无安排
            </div>
          ) : (
            dayTasks.map((task) => {
              const done = isTaskCompletedOnDate(task, selectedKey);
              const color = listColorMap.get(task.listId) || '#22B8AC';
              return (
                <div
                  key={task.id}
                  onClick={() => onToggleTask(task.id, selectedKey)}
                  className="flex items-start gap-2 px-2 py-1.5 rounded-lg bg-[var(--paper-card)] border border-[var(--paper-border-soft)] hover:border-[var(--accent)]/50 cursor-pointer transition-colors"
                >
                  <span
                    className={`mt-0.5 w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                      done
                        ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                        : 'border-[var(--ink-muted)]'
                    }`}
                  >
                    {done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </span>
                  <span
                    className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: color }}
                  />
                  <span
                    className={`flex-1 text-[12px] whitespace-pre-wrap break-words leading-snug ${
                      done ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink-primary)]'
                    }`}
                  >
                    {task.title}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
