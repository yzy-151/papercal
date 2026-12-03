import React, { useState } from 'react';
import {
  CalendarDays,
  CheckSquare,
  BookHeart,
  Sun,
  CalendarRange,
  Inbox,
  CheckCircle2,
  ListTodo,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { MainTab, SmartFilter, TaskItem, TaskList } from '../types';
import {
  addDaysToKey,
  doesTaskOccurOnDate,
  formatDateKey,
  getMonthGridDays,
  getTodayKey,
  isSameDay,
  isTaskCompletedOnDate,
  WEEKDAY_NAMES_SHORT,
} from '../utils/date';
import { LIST_COLOR_PALETTE } from '../utils/storage';

interface SidebarProps {
  collapsed: boolean;
  mainTab: MainTab;
  onSelectMainTab: (tab: MainTab) => void;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  smartFilter: SmartFilter | null;
  selectedListId: string | null;
  onSelectSmartFilter: (filter: SmartFilter) => void;
  onSelectList: (listId: string) => void;
  lists: TaskList[];
  tasks: TaskItem[];
  diaryCount: number;
  onAddList: (name: string, color: string) => void;
  onDeleteList: (listId: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  mainTab,
  onSelectMainTab,
  selectedDate,
  onSelectDate,
  smartFilter,
  selectedListId,
  onSelectSmartFilter,
  onSelectList,
  lists,
  tasks,
  diaryCount,
  onAddList,
  onDeleteList,
}) => {
  const [miniMonthDate, setMiniMonthDate] = useState(
    () => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
  );
  const [creatingList, setCreatingList] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListColor, setNewListColor] = useState(LIST_COLOR_PALETTE[0].value);

  const todayKey = getTodayKey();
  const todayDate = new Date();
  const miniDays = getMonthGridDays(miniMonthDate.getFullYear(), miniMonthDate.getMonth());

  if (collapsed) {
    return (
      <aside className="w-12 shrink-0 bg-[#F3ECDA]/92 border-r border-[#E2D6BE] flex flex-col items-center py-2.5 gap-2">
        {[
          { id: 'calendar' as MainTab, icon: CalendarDays, label: '日历' },
          { id: 'todo' as MainTab, icon: CheckSquare, label: '待办' },
          { id: 'diary' as MainTab, icon: BookHeart, label: '日记' },
        ].map((item) => {
          const Icon = item.icon;
          const active = mainTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectMainTab(item.id)}
              title={item.label}
              className={`w-9 h-9 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                active
                  ? 'bg-[#FFFDF7] text-[#C86D51] shadow-2xs border border-[#E2D6BE]'
                  : 'text-[#7A6D5E] hover:bg-[#EAE0CC]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[9px] leading-none">{item.label}</span>
            </button>
          );
        })}
      </aside>
    );
  }

  const todayCount = tasks.filter(
    (t) => doesTaskOccurOnDate(t, todayKey) && !isTaskCompletedOnDate(t, todayKey)
  ).length;

  const weekKeys = Array.from({ length: 7 }, (_, i) => addDaysToKey(todayKey, i));
  const weekCount = tasks.filter((t) =>
    weekKeys.some((k) => doesTaskOccurOnDate(t, k) && !isTaskCompletedOnDate(t, k))
  ).length;

  const allActiveCount = tasks.filter((t) => !t.completed).length;
  const inboxCount = tasks.filter((t) => !t.dueDate && !t.completed).length;
  const completedCount = tasks.filter((t) => t.completed).length;

  const handleCreateList = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newListName.trim();
    if (!trimmed) return;
    onAddList(trimmed, newListColor);
    setNewListName('');
    setCreatingList(false);
  };

  return (
    <aside className="w-[218px] shrink-0 bg-[#F3ECDA]/92 border-r border-[#E2D6BE] flex flex-col h-full overflow-hidden">
      {/* Main 3-tab mode switch */}
      <div className="p-2.5 pb-1.5">
        <div className="grid grid-cols-3 gap-0.5 p-1 rounded-xl bg-[#E8DEC8]/80">
          {[
            { id: 'calendar' as MainTab, icon: CalendarDays, label: '日历' },
            { id: 'todo' as MainTab, icon: CheckSquare, label: '待办' },
            { id: 'diary' as MainTab, icon: BookHeart, label: '日记' },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => onSelectMainTab(tab.id)}
                className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11.5px] font-medium transition-all cursor-pointer ${
                  mainTab === tab.id
                    ? 'bg-[#FFFDF7] text-[#C86D51] shadow-xs'
                    : 'text-[#7A6D5E] hover:text-[#3A3229]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-3">
        {/* Mini calendar card */}
        <div className="rounded-xl bg-[#FFFDF7]/90 border border-[#E2D6BE] p-2 shadow-2xs">
          <div className="flex items-center justify-between mb-1.5 px-1">
            <span className="text-[12px] font-semibold text-[#3A3229]">
              {miniMonthDate.getFullYear()}年{miniMonthDate.getMonth() + 1}月
            </span>
            <div className="flex items-center gap-0.5">
              <button
                onClick={() =>
                  setMiniMonthDate(
                    new Date(miniMonthDate.getFullYear(), miniMonthDate.getMonth() - 1, 1)
                  )
                }
                className="w-5 h-5 rounded flex items-center justify-center text-[#7A6D5E] hover:bg-[#F2E8D8] cursor-pointer"
              >
                <ChevronLeft className="w-3 h-3" />
              </button>
              <button
                onClick={() => {
                  setMiniMonthDate(new Date(todayDate.getFullYear(), todayDate.getMonth(), 1));
                  onSelectDate(todayDate);
                }}
                className="px-1 h-5 rounded text-[10px] text-[#C86D51] hover:bg-[#F6E6DF] cursor-pointer"
              >
                今
              </button>
              <button
                onClick={() =>
                  setMiniMonthDate(
                    new Date(miniMonthDate.getFullYear(), miniMonthDate.getMonth() + 1, 1)
                  )
                }
                className="w-5 h-5 rounded flex items-center justify-center text-[#7A6D5E] hover:bg-[#F2E8D8] cursor-pointer"
              >
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 text-center mb-0.5">
            {WEEKDAY_NAMES_SHORT.map((w) => (
              <span key={w} className="text-[9.5px] text-[#9E907F]">
                {w}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-0.5 text-center">
            {miniDays.map((day) => {
              const key = formatDateKey(day);
              const isCurrentMonth = day.getMonth() === miniMonthDate.getMonth();
              const isToday = isSameDay(day, todayDate);
              const isSelected = isSameDay(day, selectedDate);
              const hasTask = tasks.some(
                (t) => doesTaskOccurOnDate(t, key) && !isTaskCompletedOnDate(t, key)
              );

              return (
                <button
                  key={key}
                  onClick={() => {
                    onSelectDate(day);
                    if (day.getMonth() !== miniMonthDate.getMonth()) {
                      setMiniMonthDate(new Date(day.getFullYear(), day.getMonth(), 1));
                    }
                  }}
                  className={`relative h-5.5 w-5.5 mx-auto rounded-full flex items-center justify-center text-[10.5px] transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#C86D51] text-[#FFFDF9] font-semibold'
                      : isToday
                      ? 'bg-[#F6E6DF] text-[#C86D51] font-semibold'
                      : isCurrentMonth
                      ? 'text-[#4A4035] hover:bg-[#F2E8D8]'
                      : 'text-[#C2B6A6]'
                  }`}
                >
                  <span>{day.getDate()}</span>
                  {hasTask && !isSelected && (
                    <span className="w-1 h-1 rounded-full bg-[#C86D51]/70 absolute bottom-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Smart filters */}
        <div>
          <div className="px-2 mb-1 text-[10.5px] font-medium tracking-wider text-[#9A8C7B]">
            快捷视图
          </div>
          <div className="space-y-0.5">
            {[
              { id: 'today' as SmartFilter, label: '今天', icon: Sun, count: todayCount, accent: '#C86D51' },
              { id: 'week' as SmartFilter, label: '最近 7 天', icon: CalendarRange, count: weekCount, accent: '#C99A4E' },
              { id: 'all' as SmartFilter, label: '所有待办', icon: ListTodo, count: allActiveCount, accent: '#6E8CA0' },
              { id: 'inbox' as SmartFilter, label: '收集箱', icon: Inbox, count: inboxCount, accent: '#7A9A7E' },
              { id: 'completed' as SmartFilter, label: '已完成', icon: CheckCircle2, count: completedCount, accent: '#9A8C7B' },
            ].map((item) => {
              const Icon = item.icon;
              const active = mainTab === 'todo' && smartFilter === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onSelectSmartFilter(item.id);
                    onSelectMainTab('todo');
                  }}
                  className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-[12.5px] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FFFDF7] text-[#3A3229] font-medium shadow-2xs border border-[#E2D6BE]'
                      : 'text-[#5C5043] hover:bg-[#E8DEC8]/70 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="w-3.5 h-3.5" style={{ color: item.accent }} />
                    <span>{item.label}</span>
                  </span>
                  {item.count > 0 && (
                    <span className="text-[10.5px] px-1.5 rounded-full bg-[#E8DEC8] text-[#7A6D5E]">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}

            <button
              onClick={() => onSelectMainTab('diary')}
              className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-[12.5px] transition-colors cursor-pointer ${
                mainTab === 'diary'
                  ? 'bg-[#FFFDF7] text-[#3A3229] font-medium shadow-2xs border border-[#E2D6BE]'
                  : 'text-[#5C5043] hover:bg-[#E8DEC8]/70 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2">
                <BookHeart className="w-3.5 h-3.5 text-[#B87A7A]" />
                <span>手账日记本</span>
              </span>
              {diaryCount > 0 && (
                <span className="text-[10.5px] px-1.5 rounded-full bg-[#E8DEC8] text-[#7A6D5E]">
                  {diaryCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Custom Lists */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1">
            <span className="text-[10.5px] font-medium tracking-wider text-[#9A8C7B]">
              我的清单
            </span>
            <button
              onClick={() => setCreatingList((v) => !v)}
              title="新建清单"
              className="w-5 h-5 rounded flex items-center justify-center text-[#7A6D5E] hover:bg-[#E8DEC8] hover:text-[#C86D51] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {creatingList && (
            <form
              onSubmit={handleCreateList}
              className="mb-2 p-2 rounded-xl bg-[#FFFDF7] border border-[#E2D6BE] space-y-2"
            >
              <input
                autoFocus
                type="text"
                placeholder="输入清单名称..."
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                className="w-full text-[12px] px-2 py-1 rounded-lg bg-[#F9F4E1] border border-[#E2D6BE] focus:outline-none focus:border-[#C86D51] text-[#3A3229]"
              />
              <div className="flex items-center gap-1.5">
                {LIST_COLOR_PALETTE.map((c) => (
                  <button
                    type="button"
                    key={c.value}
                    onClick={() => setNewListColor(c.value)}
                    title={c.name}
                    className={`w-3.5 h-3.5 rounded-full transition-transform cursor-pointer ${
                      newListColor === c.value ? 'scale-125 ring-2 ring-[#3A3229]/30' : ''
                    }`}
                    style={{ backgroundColor: c.value }}
                  />
                ))}
              </div>
              <div className="flex justify-end gap-1">
                <button
                  type="button"
                  onClick={() => setCreatingList(false)}
                  className="px-2 py-0.5 rounded text-[11px] text-[#7A6D5E] hover:bg-[#F2E8D8] cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-2 py-0.5 rounded bg-[#C86D51] text-[#FFFDF9] text-[11px] cursor-pointer"
                >
                  添加
                </button>
              </div>
            </form>
          )}

          <div className="space-y-0.5">
            {lists.map((list) => {
              const active = mainTab === 'todo' && selectedListId === list.id;
              const count = tasks.filter((t) => t.listId === list.id && !t.completed).length;
              return (
                <div
                  key={list.id}
                  onClick={() => {
                    onSelectList(list.id);
                    onSelectMainTab('todo');
                  }}
                  className={`group flex items-center justify-between px-2 py-1.5 rounded-lg text-[12.5px] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FFFDF7] text-[#3A3229] font-medium shadow-2xs border border-[#E2D6BE]'
                      : 'text-[#5C5043] hover:bg-[#E8DEC8]/70 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: list.color }}
                    />
                    <span className="truncate">{list.name}</span>
                  </span>
                  <div className="flex items-center gap-1">
                    {count > 0 && (
                      <span className="text-[10.5px] text-[#8E7F6E]">{count}</span>
                    )}
                    {lists.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteList(list.id);
                        }}
                        title="删除清单"
                        className="opacity-0 group-hover:opacity-100 w-4.5 h-4.5 rounded flex items-center justify-center text-[#A69988] hover:text-[#C85A4A] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
};
