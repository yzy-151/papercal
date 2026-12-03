import React, { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  Check,
  Flag,
  Repeat,
  Calendar,
  ListChecks,
  FileText,
  Clock,
} from 'lucide-react';
import { Priority, SmartFilter, TaskItem, TaskList } from '../types';
import {
  addDaysToKey,
  doesTaskOccurOnDate,
  formatShortDate,
  getTodayKey,
  isTaskCompletedOnDate,
  REPEAT_LABELS,
} from '../utils/date';

interface TodoViewProps {
  smartFilter: SmartFilter | null;
  selectedListId: string | null;
  onSelectSmartFilter: (filter: SmartFilter) => void;
  onSelectList: (listId: string | null) => void;
  lists: TaskList[];
  tasks: TaskItem[];
  selectedTaskId: string | null;
  onSelectTask: (taskId: string, contextDateKey?: string) => void;
  onToggleTask: (taskId: string, dateKey?: string) => void;
  onAddTask: (payload: {
    title: string;
    listId: string;
    dueDate: string | null;
    priority: Priority;
  }) => void;
}

const PRIORITY_META: Record<Priority, { label: string; color: string }> = {
  high: { label: '高', color: '#F43F5E' },
  medium: { label: '中', color: '#F59E0B' },
  low: { label: '低', color: '#38BDF8' },
  none: { label: '无', color: '#94A3B8' },
};

const SMART_FILTER_TITLES: Record<SmartFilter, string> = {
  today: '今天',
  week: '最近 7 天',
  all: '所有待办',
  inbox: '收集箱',
  completed: '已完成',
};

export const TodoView: React.FC<TodoViewProps> = ({
  smartFilter,
  selectedListId,
  onSelectSmartFilter,
  onSelectList,
  lists,
  tasks,
  selectedTaskId,
  onSelectTask,
  onToggleTask,
  onAddTask,
}) => {
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<Priority | 'all'>('all');
  const [newTitle, setNewTitle] = useState('');
  const [newDueDate, setNewDueDate] = useState<string>(() =>
    smartFilter === 'inbox' ? '' : getTodayKey()
  );
  const [newPriority, setNewPriority] = useState<Priority>('none');
  const [newListId, setNewListId] = useState<string>(
    selectedListId || lists[0]?.id || 'daily'
  );

  const todayKey = getTodayKey();
  const weekKeys = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysToKey(todayKey, i)),
    [todayKey]
  );

  const activeList = lists.find((l) => l.id === selectedListId);
  const listMap = useMemo(() => new Map(lists.map((l) => [l.id, l])), [lists]);
  const headerTitle = activeList ? activeList.name : SMART_FILTER_TITLES[smartFilter || 'today'];
  const contextDateKey = smartFilter === 'today' ? todayKey : undefined;

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();

    return tasks
      .filter((task) => {
        if (q) {
          const matchTitle = task.title.toLowerCase().includes(q);
          const matchNotes = task.notes.toLowerCase().includes(q);
          if (!matchTitle && !matchNotes) return false;
        }
        if (priorityFilter !== 'all' && task.priority !== priorityFilter) {
          return false;
        }
        if (selectedListId) {
          return task.listId === selectedListId;
        }
        switch (smartFilter) {
          case 'today':
            return doesTaskOccurOnDate(task, todayKey);
          case 'week':
            return weekKeys.some((k) => doesTaskOccurOnDate(task, k));
          case 'inbox':
            return !task.dueDate;
          case 'completed':
            return task.completed;
          case 'all':
          default:
            return !task.completed;
        }
      })
      .sort((a, b) => {
        const aDone = isTaskCompletedOnDate(a, contextDateKey) ? 1 : 0;
        const bDone = isTaskCompletedOnDate(b, contextDateKey) ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        const pOrder: Record<Priority, number> = { high: 0, medium: 1, low: 2, none: 3 };
        if (pOrder[a.priority] !== pOrder[b.priority]) {
          return pOrder[a.priority] - pOrder[b.priority];
        }
        return (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
      });
  }, [tasks, search, priorityFilter, selectedListId, smartFilter, todayKey, weekKeys, contextDateKey]);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    const effectiveListId = selectedListId || newListId || lists[0]?.id || 'daily';
    const effectiveDueDate =
      smartFilter === 'inbox' ? null : newDueDate || (smartFilter === 'today' ? todayKey : null);

    onAddTask({
      title: trimmed,
      listId: effectiveListId,
      dueDate: effectiveDueDate,
      priority: newPriority,
    });
    setNewTitle('');
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden text-[var(--ink-primary)]">
      {/* Header */}
      <div className="px-4 py-2 border-b border-[var(--paper-border)] bg-[var(--paper-bar)]/70 flex items-center justify-between gap-2 flex-wrap shrink-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'today', label: '今天' },
              { id: 'week', label: '7天' },
              { id: 'all', label: '全部' },
              { id: 'inbox', label: '收集箱' },
              { id: 'completed', label: '已完成' },
            ] as { id: SmartFilter; label: string }[]
          ).map((f) => {
            const active = !selectedListId && smartFilter === f.id;
            return (
              <button
                key={f.id}
                onClick={() => {
                  onSelectList(null);
                  onSelectSmartFilter(f.id);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--chip-bg)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {f.label}
              </button>
            );
          })}

          <select
            value={selectedListId || ''}
            onChange={(e) => onSelectList(e.target.value || null)}
            className="h-7 px-2 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] text-[11.5px] text-[var(--ink-primary)] cursor-pointer"
          >
            <option value="">全部清单</option>
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                ● {l.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索任务..."
              className="w-36 h-7 pl-7 pr-2 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] text-[12px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as Priority | 'all')}
            className="h-7 px-2 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] text-[11.5px] text-[var(--ink-primary)] focus:outline-none cursor-pointer"
          >
            <option value="all">全部优先级</option>
            <option value="high">高优先级</option>
            <option value="medium">中优先级</option>
            <option value="low">低优先级</option>
            <option value="none">无优先级</option>
          </select>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
        {smartFilter !== 'completed' && (
          <form onSubmit={handleQuickAdd} className="paper-card rounded-2xl p-3 flex flex-col gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-5 h-5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                <Plus className="w-3.5 h-3.5" />
              </div>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={`添加到「${headerTitle}」，Enter 保存...`}
                className="flex-1 text-[13px] bg-transparent focus:outline-none text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
              />
              <button
                type="submit"
                className="px-3 py-1 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12px] font-medium transition-colors cursor-pointer"
              >
                添加
              </button>
            </div>

            <div className="flex items-center gap-2 pl-7 flex-wrap">
              {!selectedListId && (
                <select
                  value={newListId}
                  onChange={(e) => setNewListId(e.target.value)}
                  className="text-[11px] px-2 py-0.5 rounded-md bg-[var(--chip-bg)] border border-[var(--paper-border)] text-[var(--ink-primary)] cursor-pointer"
                >
                  {lists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              )}

              {smartFilter !== 'inbox' && (
                <input
                  type="date"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  className="text-[11px] px-2 py-0.5 rounded-md bg-[var(--chip-bg)] border border-[var(--paper-border)] text-[var(--ink-primary)]"
                />
              )}

              <div className="flex items-center gap-1">
                {(['none', 'low', 'medium', 'high'] as Priority[]).map((p) => (
                  <button
                    type="button"
                    key={p}
                    onClick={() => setNewPriority(p)}
                    className={`px-2 py-0.5 rounded-md text-[11px] border transition-colors cursor-pointer ${
                      newPriority === p
                        ? 'bg-[var(--paper-card)] border-[var(--accent)] text-[var(--ink-primary)] font-medium'
                        : 'bg-transparent border-transparent text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)]'
                    }`}
                  >
                    <span style={{ color: PRIORITY_META[p].color }}>●</span> {PRIORITY_META[p].label}
                  </button>
                ))}
              </div>
            </div>
          </form>
        )}

        {filteredTasks.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center text-[var(--ink-muted)]">
            <div className="w-11 h-11 rounded-2xl bg-[var(--chip-bg)] flex items-center justify-center mb-2.5">
              <FileText className="w-5 h-5" />
            </div>
            <p className="text-[13px] text-[var(--ink-secondary)]">暂无待办</p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredTasks.map((task) => {
              const done = isTaskCompletedOnDate(task, contextDateKey);
              const list = listMap.get(task.listId);
              const active = selectedTaskId === task.id;
              const isOverdue =
                !done && task.dueDate && task.dueDate < todayKey && task.repeat === 'none';

              return (
                <div
                  key={task.id}
                  onClick={() => onSelectTask(task.id, contextDateKey)}
                  className={`group flex items-start gap-3 p-3 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)]/60'
                      : 'bg-[var(--paper-card)] border-[var(--paper-border)] hover:border-[var(--accent)]/40'
                  }`}
                >
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleTask(task.id, contextDateKey);
                    }}
                    className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      done ? 'bg-[var(--accent)] border-[var(--accent)] text-white' : ''
                    }`}
                    style={{
                      borderColor: done
                        ? 'var(--accent)'
                        : task.priority !== 'none'
                        ? PRIORITY_META[task.priority].color
                        : 'var(--ink-muted)',
                    }}
                  >
                    {done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[13px] font-medium truncate ${
                          done ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink-primary)]'
                        }`}
                      >
                        {task.title}
                      </span>
                      {list && (
                        <span className="flex items-center gap-1 text-[11px] text-[var(--ink-secondary)] shrink-0">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: list.color }}
                          />
                          {list.name}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center flex-wrap gap-x-3 gap-y-1 mt-1 text-[11px] text-[var(--ink-secondary)]">
                      {task.dueDate && (
                        <span
                          className={`flex items-center gap-1 ${
                            isOverdue ? 'text-[#F43F5E] font-medium' : ''
                          }`}
                        >
                          <Calendar className="w-3 h-3" />
                          {formatShortDate(task.dueDate)}
                        </span>
                      )}
                      {task.startTime && (
                        <span className="flex items-center gap-1 font-numeral">
                          <Clock className="w-3 h-3" />
                          {task.startTime}
                          {task.endTime ? `-${task.endTime}` : ''}
                        </span>
                      )}
                      {task.repeat !== 'none' && (
                        <span className="flex items-center gap-1 text-[var(--accent)]">
                          <Repeat className="w-3 h-3" />
                          {REPEAT_LABELS[task.repeat]}
                        </span>
                      )}
                      {task.priority !== 'none' && (
                        <span
                          className="flex items-center gap-0.5 font-medium"
                          style={{ color: PRIORITY_META[task.priority].color }}
                        >
                          <Flag className="w-3 h-3" />
                          {PRIORITY_META[task.priority].label}
                        </span>
                      )}
                      {task.subtasks.length > 0 && (
                        <span className="flex items-center gap-1 font-numeral">
                          <ListChecks className="w-3 h-3" />
                          {task.subtasks.filter((s) => s.completed).length}/{task.subtasks.length}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
