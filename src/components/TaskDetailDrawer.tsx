import React, { useState } from 'react';
import {
  X,
  Check,
  Trash2,
  Plus,
  Calendar,
  Clock,
  Flag,
  Repeat,
  Folder,
  ListChecks,
  BookMarked,
} from 'lucide-react';
import { Priority, RepeatRule, TaskItem, TaskList } from '../types';
import { isTaskCompletedOnDate, REPEAT_LABELS } from '../utils/date';
import { generateId } from '../utils/storage';

interface TaskDetailDrawerProps {
  task: TaskItem | null;
  contextDateKey?: string;
  lists: TaskList[];
  onClose: () => void;
  onUpdateTask: (task: TaskItem) => void;
  onToggleTask: (taskId: string, dateKey?: string) => void;
  onDeleteTask: (taskId: string) => void;
}

const PRIORITIES: { value: Priority; label: string; color: string }[] = [
  { value: 'none', label: '无', color: '#94A3B8' },
  { value: 'low', label: '低', color: '#38BDF8' },
  { value: 'medium', label: '中', color: '#F59E0B' },
  { value: 'high', label: '高', color: '#F43F5E' },
];

export const TaskDetailDrawer: React.FC<TaskDetailDrawerProps> = ({
  task,
  contextDateKey,
  lists,
  onClose,
  onUpdateTask,
  onToggleTask,
  onDeleteTask,
}) => {
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');

  if (!task) return null;

  const done = isTaskCompletedOnDate(task, contextDateKey);

  const patch = (partial: Partial<TaskItem>) => {
    onUpdateTask({ ...task, ...partial });
  };

  const handleAddSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSubtaskTitle.trim();
    if (!trimmed) return;
    patch({
      subtasks: [
        ...task.subtasks,
        { id: generateId('sub'), title: trimmed, completed: false },
      ],
    });
    setNewSubtaskTitle('');
  };

  const toggleSubtask = (subId: string) => {
    patch({
      subtasks: task.subtasks.map((s) =>
        s.id === subId ? { ...s, completed: !s.completed } : s
      ),
    });
  };

  const removeSubtask = (subId: string) => {
    patch({
      subtasks: task.subtasks.filter((s) => s.id !== subId),
    });
  };

  return (
    <aside className="anim-view w-[310px] shrink-0 bg-[var(--paper-bar)]/92 border-l border-[var(--paper-border)] flex flex-col h-full overflow-hidden text-[var(--ink-primary)]">
      <div className="h-11 px-3.5 border-b border-[var(--paper-border)] flex items-center justify-between shrink-0">
        <button
          onClick={() => onToggleTask(task.id, contextDateKey)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
            done
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'bg-[var(--chip-bg)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          }`}
        >
          <Check className="w-3.5 h-3.5" />
          <span>{done ? '已完成' : '标记完成'}</span>
        </button>

        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              onDeleteTask(task.id);
              onClose();
            }}
            title="删除"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[#F43F5E]/15 hover:text-[#F43F5E] transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onClose}
            title="关闭"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        <input
          type="text"
          value={task.title}
          onChange={(e) => patch({ title: e.target.value })}
          placeholder="任务标题..."
          className={`w-full text-[15px] font-semibold bg-transparent focus:outline-none border-b border-transparent focus:border-[var(--accent)] pb-1 ${
            done ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink-primary)]'
          }`}
        />

        <div className="space-y-2.5 bg-[var(--paper-card)] rounded-xl p-3 border border-[var(--paper-border)] text-[12px]">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[var(--ink-secondary)]">
              <Folder className="w-3.5 h-3.5" />
              清单
            </span>
            <select
              value={task.listId}
              onChange={(e) => patch({ listId: e.target.value })}
              className="px-2 py-1 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] text-[var(--ink-primary)] text-[12px] cursor-pointer"
            >
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[var(--ink-secondary)]">
              <Calendar className="w-3.5 h-3.5" />
              日期
            </span>
            <div className="flex items-center gap-1">
              <input
                type="date"
                value={task.dueDate || ''}
                onChange={(e) => patch({ dueDate: e.target.value || null })}
                className="px-2 py-1 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] text-[var(--ink-primary)] text-[12px]"
              />
              {task.dueDate && (
                <button
                  onClick={() => patch({ dueDate: null, startTime: undefined, endTime: undefined })}
                  title="清除日期"
                  className="text-[11px] text-[var(--ink-muted)] hover:text-[#F43F5E] px-1 cursor-pointer"
                >
                  ×
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[var(--ink-secondary)]">
              <Clock className="w-3.5 h-3.5" />
              时间
            </span>
            <div className="flex items-center gap-1">
              <input
                type="time"
                value={task.startTime || ''}
                onChange={(e) => patch({ startTime: e.target.value || undefined })}
                className="w-[78px] px-1.5 py-1 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] text-[var(--ink-primary)] text-[11px]"
              />
              <span className="text-[var(--ink-muted)]">–</span>
              <input
                type="time"
                value={task.endTime || ''}
                onChange={(e) => patch({ endTime: e.target.value || undefined })}
                className="w-[78px] px-1.5 py-1 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] text-[var(--ink-primary)] text-[11px]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[var(--ink-secondary)]">
              <Flag className="w-3.5 h-3.5" />
              优先级
            </span>
            <div className="flex items-center gap-1">
              {PRIORITIES.map((p) => (
                <button
                  key={p.value}
                  onClick={() => patch({ priority: p.value })}
                  className={`px-1.5 py-0.5 rounded-md text-[11px] border transition-colors cursor-pointer ${
                    task.priority === p.value
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] font-medium text-[var(--ink-primary)]'
                      : 'border-transparent text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)]'
                  }`}
                >
                  <span style={{ color: p.color }}>●</span> {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[var(--ink-secondary)]">
              <Repeat className="w-3.5 h-3.5" />
              重复
            </span>
            <select
              value={task.repeat}
              onChange={(e) => patch({ repeat: e.target.value as RepeatRule })}
              className="px-2 py-1 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] text-[var(--ink-primary)] text-[12px] cursor-pointer"
            >
              {(Object.keys(REPEAT_LABELS) as RepeatRule[]).map((rule) => (
                <option key={rule} value={rule}>
                  {REPEAT_LABELS[rule]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11.5px] font-medium text-[var(--ink-secondary)]">
            <span className="flex items-center gap-1.5">
              <ListChecks className="w-3.5 h-3.5" />
              子任务
            </span>
            {task.subtasks.length > 0 && (
              <span className="text-[11px] font-numeral text-[var(--ink-muted)]">
                {task.subtasks.filter((s) => s.completed).length}/{task.subtasks.length}
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            {task.subtasks.map((sub) => (
              <div
                key={sub.id}
                className="group flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--paper-card)] border border-[var(--paper-border)]"
              >
                <button
                  onClick={() => toggleSubtask(sub.id)}
                  className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 cursor-pointer ${
                    sub.completed
                      ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                      : 'border-[var(--ink-muted)] hover:border-[var(--accent)]'
                  }`}
                >
                  {sub.completed && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </button>
                <span
                  className={`flex-1 text-[12px] ${
                    sub.completed ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink-primary)]'
                  }`}
                >
                  {sub.title}
                </span>
                <button
                  onClick={() => removeSubtask(sub.id)}
                  className="opacity-0 group-hover:opacity-100 text-[var(--ink-muted)] hover:text-[#F43F5E] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddSubtask} className="flex items-center gap-1.5">
            <input
              type="text"
              value={newSubtaskTitle}
              onChange={(e) => setNewSubtaskTitle(e.target.value)}
              placeholder="添加子步骤..."
              className="flex-1 text-[12px] px-2.5 py-1.5 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] focus:outline-none focus:border-[var(--accent)] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
            />
            <button
              type="submit"
              className="w-7 h-7 rounded-lg bg-[var(--accent-soft)] hover:bg-[var(--accent)] hover:text-white text-[var(--accent)] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--ink-secondary)]">
            <BookMarked className="w-3.5 h-3.5" />
            备注
          </div>
          <textarea
            value={task.notes}
            onChange={(e) => patch({ notes: e.target.value })}
            rows={5}
            placeholder="写下细节或备忘..."
            className="w-full rounded-xl bg-[var(--chip-bg)] border border-[var(--paper-border)] px-3 py-2 text-[12px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)] resize-none journal-lines"
          />
        </div>
      </div>
    </aside>
  );
};
