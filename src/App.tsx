import React, { useState, useEffect, useCallback, useRef } from 'react';
import wallpaperConfig from '../electron/wallpaper-presets.json';
import {
  AppData,
  CalendarActivityEvent,
  CalendarSettings,
  CalendarViewMode,
  DiaryEntry,
  DiaryImage,
  LLMConfig,
  MainTab,
  Priority,
  SmartFilter,
  TaskItem,
  WallpaperId,
  WindowLayerMode,
  WindowState,
} from './types';
import {
  DEFAULT_CALENDAR_SETTINGS,
  RECOMMENDED_CONTENT_OPACITY,
  RECOMMENDED_UI_OPACITY,
  generateId,
  loadAppData,
  saveAppData,
} from './utils/storage';
import { parseDateKey } from './utils/date';
import { fillEmptyDiariesFromCalendar } from './utils/timeline';
import { TitleBar } from './components/TitleBar';
import { CalendarView } from './components/CalendarView';
import { TodoView } from './components/TodoView';
import { DiaryView } from './components/DiaryView';
import { TaskDetailDrawer } from './components/TaskDetailDrawer';
import { WidgetView } from './components/WidgetView';
import { TimelineModal } from './components/TimelineModal';
import { SettingsModal } from './components/SettingsModal';
import { MikuPet } from './components/MikuPet';

export const App: React.FC = () => {
  const [data, setData] = useState<AppData | null>(null);
  const [dataLoadFailed, setDataLoadFailed] = useState(false);
  const [mainTab, setMainTab] = useState<MainTab>('calendar');
  const [calendarViewMode, setCalendarViewMode] = useState<CalendarViewMode>('3weeks');
  const [calendarToolbarHost, setCalendarToolbarHost] = useState<HTMLDivElement | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [smartFilter, setSmartFilter] = useState<SmartFilter | null>('today');
  const [selectedListId, setSelectedListId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [selectedTaskContextDate, setSelectedTaskContextDate] = useState<string | undefined>(
    undefined
  );

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [timelineModalOpen, setTimelineModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [celebrationTrigger, setCelebrationTrigger] = useState(0);
  const [latestActivity, setLatestActivity] = useState<CalendarActivityEvent | null>(null);
  const [morphPhase, setMorphPhase] = useState<'idle' | 'exiting' | 'entering'>('idle');

  const [windowState, setWindowState] = useState<WindowState>({
    alwaysOnTop: false,
    layerMode: 'desktop',
    opacity: 0.94,
    widgetMode: false,
    locked: false,
  });

  const initialDataRef = useRef<AppData | null>(null);
  const dataRef = useRef<AppData | null>(null);
  dataRef.current = data;
  const activitySeqRef = useRef(0);

  const emitActivity = useCallback((event: Omit<CalendarActivityEvent, 'id'>) => {
    setLatestActivity({ ...event, id: ++activitySeqRef.current });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => {
    let active = true;
    loadAppData().then((loaded) => {
      if (!active) return;
      initialDataRef.current = loaded;
      setData(loaded);
    }).catch((error) => {
      console.error('Failed to load app data:', error);
      if (active) setDataLoadFailed(true);
    });

    if (window.paperCalAPI) {
      window.paperCalAPI.getWindowState().then((st) => {
        if (active && st) setWindowState(st);
      });
    }
    const unsubscribe = window.paperCalAPI?.onWindowStateChanged(setWindowState);
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  const calendarSettings: CalendarSettings = {
    ...DEFAULT_CALENDAR_SETTINGS,
    ...(data?.calendarSettings || {}),
  };

  const uiOpacity = Math.max(0.1, Math.min(0.95, calendarSettings.uiOpacity ?? RECOMMENDED_UI_OPACITY));
  const contentOpacity = Math.max(
    0.1,
    Math.min(0.95, calendarSettings.contentOpacity ?? RECOMMENDED_CONTENT_OPACITY)
  );

  // Apply light/dark theme & independent dual-channel opacity variables to root document
  useEffect(() => {
    document.documentElement.dataset.theme = calendarSettings.theme;
    document.documentElement.style.setProperty('--ui-alpha', uiOpacity.toFixed(2));
    document.documentElement.style.setProperty('--content-alpha', contentOpacity.toFixed(2));
  }, [calendarSettings.theme, uiOpacity, contentOpacity]);

  useEffect(() => {
    if (!data || data === initialDataRef.current) return;
    saveAppData(data).catch((error) => {
      console.error('Failed to save app data:', error);
      showToast('保存失败，修改仍在当前窗口中');
    });
  }, [data, showToast]);

  const handleUpdateCalendarSettings = useCallback((next: CalendarSettings) => {
    setData((prev) => (prev ? { ...prev, calendarSettings: next } : prev));
  }, []);

  const handleToggleTheme = useCallback(() => {
    const nextTheme = calendarSettings.theme === 'dark' ? 'light' : 'dark';
    handleUpdateCalendarSettings({ ...calendarSettings, theme: nextTheme });
  }, [calendarSettings, handleUpdateCalendarSettings]);

  const handleChangeLayerMode = useCallback(
    async (mode: WindowLayerMode) => {
      const valid: WindowLayerMode = mode === 'normal' ? 'normal' : 'desktop';
      if (window.paperCalAPI?.setLayerMode) {
        const updated = await window.paperCalAPI.setLayerMode(valid);
        setWindowState(updated);
      } else {
        setWindowState((prev) => ({
          ...prev,
          layerMode: valid,
          alwaysOnTop: false,
        }));
      }
      showToast(`已切换：${valid === 'desktop' ? '贴合桌面' : '普通窗口'}`);
    },
    [showToast]
  );

  const handleToggleLock = useCallback(async () => {
    const next = !windowState.locked;
    if (window.paperCalAPI) {
      const updated = await window.paperCalAPI.setLocked(next);
      setWindowState(updated);
    } else {
      setWindowState((prev) => ({ ...prev, locked: next }));
    }
    showToast(next ? '已锁定位置' : '已解锁位置');
  }, [windowState.locked, showToast]);

  const handleChangeUiOpacity = useCallback(
    (value: number) => {
      const clamped = Math.max(0.1, Math.min(0.95, value));
      handleUpdateCalendarSettings({ ...calendarSettings, uiOpacity: clamped });
    },
    [calendarSettings, handleUpdateCalendarSettings]
  );

  const handleChangeContentOpacity = useCallback(
    (value: number) => {
      const clamped = Math.max(0.1, Math.min(0.95, value));
      handleUpdateCalendarSettings({ ...calendarSettings, contentOpacity: clamped });
    },
    [calendarSettings, handleUpdateCalendarSettings]
  );

  const handleResetOpacity = useCallback(() => {
    handleUpdateCalendarSettings({
      ...calendarSettings,
      uiOpacity: RECOMMENDED_UI_OPACITY,
      contentOpacity: RECOMMENDED_CONTENT_OPACITY,
    });
    showToast('已恢复默认推荐透明度（UI 65% · 文字 92%）');
  }, [calendarSettings, handleUpdateCalendarSettings, showToast]);

  const handleToggleWidgetMode = useCallback(async () => {
    if (morphPhase !== 'idle') return;
    const next = !windowState.widgetMode;
    // 1. Pure GPU 60fps exit glide toward top-right corner
    setMorphPhase('exiting');
    await new Promise((r) => setTimeout(r, 170));
    // 2. Single atomic OS window resize while fully transparent (zero tearing/jitter)
    if (window.paperCalAPI) {
      const updated = await window.paperCalAPI.setWidgetMode(next);
      setWindowState(updated);
    } else {
      setWindowState((prev) => ({ ...prev, widgetMode: next }));
    }
    // 3. Pure GPU 60fps spring entrance
    setMorphPhase('entering');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setMorphPhase('idle');
      });
    });
  }, [windowState.widgetMode, morphPhase]);

  const handleSnapToBoard = useCallback(async () => {
    if (window.paperCalAPI) {
      const updated = await window.paperCalAPI.snapToBoard();
      setWindowState(updated);
      showToast('已对齐画板');
    }
  }, [showToast]);

  const handleSetWallpaper = useCallback(
    async (wallpaperId: WallpaperId) => {
      if (!window.paperCalAPI) {
        showToast('请在桌面客户端中使用');
        return;
      }
      const res = await window.paperCalAPI.setWallpaper(wallpaperId);
      if (res.ok) {
        const theme = wallpaperConfig.presets[wallpaperId].theme;
        if (theme === 'light' || theme === 'dark') {
          handleUpdateCalendarSettings({ ...calendarSettings, theme });
        }
        showToast('壁纸已切换并自动对齐');
      } else {
        showToast(`设置失败：${res.error || '未知错误'}`);
      }
    },
    [calendarSettings, handleUpdateCalendarSettings, showToast]
  );

  const handleCycleLayerMode = useCallback(() => {
    const next: WindowLayerMode = windowState.layerMode === 'desktop' ? 'normal' : 'desktop';
    handleChangeLayerMode(next);
  }, [windowState.layerMode, handleChangeLayerMode]);

  const handlePickCustomWallpaper = useCallback(async () => {
    if (!window.paperCalAPI?.pickCustomWallpaper) {
      showToast('请在桌面客户端中使用');
      return;
    }
    const res = await window.paperCalAPI.pickCustomWallpaper();
    if (res.ok) {
      showToast('已应用自定义壁纸');
    } else if (res.error && res.error !== '已取消') {
      showToast(`设置失败：${res.error}`);
    }
  }, [showToast]);

  const handleToggleTask = useCallback(
    (taskId: string, dateKey?: string) => {
      const target = dataRef.current?.tasks.find((t) => t.id === taskId);
      let becameCompleted = false;
      if (target) {
        if (target.repeat !== 'none' && dateKey) {
          becameCompleted = !(target.completedDates || []).includes(dateKey);
        } else {
          becameCompleted = !target.completed;
        }
      }

      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          tasks: prev.tasks.map((task) => {
            if (task.id !== taskId) return task;
            if (task.repeat !== 'none' && dateKey) {
              const set = new Set(task.completedDates || []);
              if (set.has(dateKey)) set.delete(dateKey);
              else set.add(dateKey);
              return { ...task, completedDates: Array.from(set) };
            }
            return { ...task, completed: !task.completed };
          }),
        };
      });

      if (target) {
        emitActivity({
          kind: becameCompleted ? 'complete' : 'uncomplete',
          title: target.title,
          dateKey: dateKey || target.dueDate,
          source: 'calendar',
        });
      }
      if (becameCompleted) {
        setTimeout(() => setCelebrationTrigger((c) => c + 1), 30);
      }
    },
    [emitActivity]
  );

  const handleAddTask = useCallback(
    (
      payload: {
        title: string;
        listId: string;
        dueDate: string | null;
        priority?: Priority;
        startTime?: string;
      },
      source: 'calendar' | 'pet-chat' = 'calendar'
    ) => {
      const newTask: TaskItem = {
        id: generateId('task'),
        title: payload.title,
        completed: false,
        completedDates: [],
        listId: payload.listId,
        dueDate: payload.dueDate,
        startTime: payload.startTime,
        priority: payload.priority || 'none',
        repeat: 'none',
        subtasks: [],
        notes: '',
        createdAt: new Date().toISOString(),
      };
      setData((prev) => (prev ? { ...prev, tasks: [...prev.tasks, newTask] } : prev));
      emitActivity({
        kind: 'add',
        title: payload.title,
        dateKey: payload.dueDate,
        source,
      });
      return newTask.id;
    },
    [emitActivity]
  );

  const handleQuickAddFromCalendar = useCallback(
    (
      title: string,
      dueDate: string,
      startTime?: string,
      source: 'calendar' | 'pet-chat' = 'calendar'
    ) => {
      const defaultListId = data?.lists[0]?.id || 'daily';
      handleAddTask(
        {
          title,
          listId: defaultListId,
          dueDate,
          startTime,
        },
        source
      );
    },
    [data?.lists, handleAddTask]
  );

  const handleUpdateTask = useCallback(
    (updated: TaskItem) => {
      const prevTask = dataRef.current?.tasks.find((t) => t.id === updated.id);
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === updated.id ? updated : t)),
        };
      });
      if (
        prevTask &&
        updated.title.trim() &&
        prevTask.title.trim() !== updated.title.trim()
      ) {
        emitActivity({
          kind: 'edit',
          title: updated.title.trim(),
          previousTitle: prevTask.title.trim(),
          dateKey: updated.dueDate,
          source: 'calendar',
        });
      }
    },
    [emitActivity]
  );

  const handleDeleteTask = useCallback(
    (taskId: string) => {
      const target = dataRef.current?.tasks.find((t) => t.id === taskId);
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          tasks: prev.tasks.filter((t) => t.id !== taskId),
        };
      });
      if (target) {
        emitActivity({
          kind: 'delete',
          title: target.title,
          dateKey: target.dueDate,
          source: 'calendar',
        });
      }
    },
    [emitActivity]
  );

  const handleRescheduleTask = useCallback(
    (taskId: string, newDateKey: string, newStartTime?: string) => {
      const target = dataRef.current?.tasks.find((t) => t.id === taskId);
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          tasks: prev.tasks.map((t) => {
            if (t.id !== taskId) return t;
            const next: TaskItem = { ...t, dueDate: newDateKey };
            if (newStartTime !== undefined) {
              next.startTime = newStartTime || undefined;
              if (!newStartTime) next.endTime = undefined;
            }
            return next;
          }),
        };
      });
      if (target && target.dueDate !== newDateKey) {
        emitActivity({
          kind: 'reschedule',
          title: target.title,
          fromDateKey: target.dueDate,
          dateKey: newDateKey,
          source: 'calendar',
        });
      }
    },
    [emitActivity]
  );

  const handleMoveDayTasks = useCallback(
    (fromDateKey: string, toDateKey: string) => {
      if (fromDateKey === toDateKey) return;
      const moving = (dataRef.current?.tasks || []).filter((t) => t.dueDate === fromDateKey);
      const moved = moving.length;
      setData((prev) => {
        if (!prev) return prev;
        const nextTasks = prev.tasks.map((t) =>
          t.dueDate === fromDateKey ? { ...t, dueDate: toDateKey } : t
        );
        return { ...prev, tasks: nextTasks };
      });
      if (moved > 0) {
        const [, m, d] = toDateKey.split('-');
        showToast(`已将 ${moved} 项日程移至 ${Number(m)}/${Number(d)}`);
        emitActivity({
          kind: 'move-day',
          title: moving[0].title,
          fromDateKey,
          dateKey: toDateKey,
          count: moved,
          source: 'calendar',
        });
      }
    },
    [showToast, emitActivity]
  );

  const handleImportTasks = useCallback((newTasks: TaskItem[]) => {
    setData((prev) => (prev ? { ...prev, tasks: [...prev.tasks, ...newTasks] } : prev));
  }, []);

  const handleSaveDiary = useCallback((entry: DiaryEntry) => {
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        diaries: {
          ...prev.diaries,
          [entry.date]: entry,
        },
      };
    });
  }, []);

  const handleFillEmptyDiaries = useCallback((date: string) => {
    if (!data) return 0;
    const updatedAt = new Date().toISOString();
    const result = fillEmptyDiariesFromCalendar(data.tasks, data.diaries, date, updatedAt);
    if (!result.filled) return 0;

    setData((prev) => {
      if (!prev) return prev;
      const next = prev === data
        ? result
        : fillEmptyDiariesFromCalendar(prev.tasks, prev.diaries, date, updatedAt);
      return next.filled ? { ...prev, diaries: next.diaries } : prev;
    });
    return result.filled;
  }, [data]);

  const handleAddImagesAutoDated = useCallback(
    (items: { dateKey: string; image: DiaryImage }[]) => {
      let added = 0;
      let skipped = 0;
      const dateSet = new Set<string>();

      setData((prev) => {
        if (!prev) return prev;
        const nextDiaries = { ...prev.diaries };
        for (const { dateKey, image } of items) {
          const existing = nextDiaries[dateKey] || {
            date: dateKey,
            title: '',
            rawContent: '',
            refinedContent: '',
            displayMode: 'both' as const,
            images: [],
            updatedAt: new Date().toISOString(),
          };
          if (existing.images.length >= 4) {
            skipped += 1;
            continue;
          }
          nextDiaries[dateKey] = {
            ...existing,
            images: [...existing.images, image],
            updatedAt: new Date().toISOString(),
          };
          added += 1;
          dateSet.add(dateKey);
        }
        return { ...prev, diaries: nextDiaries };
      });

      return { added, skipped, targetDates: Array.from(dateSet).sort() };
    },
    []
  );

  const handleAddExtractedTasks = useCallback(
    (titles: string[], dateKey: string) => {
      const defaultListId = data?.lists[0]?.id || 'daily';
      const now = new Date().toISOString();
      const created: TaskItem[] = titles.map((title) => ({
        id: generateId('ai'),
        title,
        completed: false,
        completedDates: [],
        listId: defaultListId,
        dueDate: dateKey,
        priority: 'medium',
        repeat: 'none',
        subtasks: [],
        notes: 'AI 从日记提取',
        createdAt: now,
      }));
      setData((prev) => (prev ? { ...prev, tasks: [...prev.tasks, ...created] } : prev));
    },
    [data?.lists]
  );

  const handleSaveLLMConfig = useCallback(
    (llmConfig: LLMConfig) => {
      setData((prev) => (prev ? { ...prev, llmConfig } : prev));
      showToast('配置已保存');
    },
    [showToast]
  );

  if (!data) {
    return (
      <div className="h-screen w-screen flex items-center justify-center paper-surface text-[var(--ink-secondary)] text-[13px]">
        {dataLoadFailed ? '无法读取日记日数据，请重新打开软件。' : '加载中...'}
      </div>
    );
  }

  const morphStyle: React.CSSProperties = {
    transformOrigin: 'top right',
    willChange: 'transform, opacity',
    opacity: morphPhase === 'exiting' || morphPhase === 'entering' ? 0 : 1,
    transform:
      morphPhase === 'exiting'
        ? 'scale(0.92) translate3d(14px, -6px, 0)'
        : morphPhase === 'entering'
        ? 'scale(0.94) translate3d(0, -6px, 0)'
        : 'scale(1) translate3d(0, 0, 0)',
    transition:
      morphPhase === 'entering'
        ? 'none'
        : 'opacity 170ms cubic-bezier(0.32, 0.72, 0, 1), transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
  };

  if (windowState.widgetMode) {
    return (
      <div className="h-screen w-screen" style={morphStyle}>
        <WidgetView
          windowState={windowState}
          theme={calendarSettings.theme}
          uiOpacity={uiOpacity}
          contentOpacity={contentOpacity}
          onToggleTheme={handleToggleTheme}
          onChangeUiOpacity={handleChangeUiOpacity}
          onChangeContentOpacity={handleChangeContentOpacity}
          onResetOpacity={handleResetOpacity}
          onToggleLock={handleToggleLock}
          onCycleLayerMode={handleCycleLayerMode}
          onToggleWidgetMode={handleToggleWidgetMode}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          tasks={data.tasks}
          lists={data.lists}
          onToggleTask={handleToggleTask}
          onQuickAddTask={(title, dueDate) =>
            handleAddTask({
              title,
              listId: data.lists[0]?.id || 'daily',
              dueDate,
            })
          }
        />
      </div>
    );
  }

  const selectedTask = data.tasks.find((t) => t.id === selectedTaskId) || null;

  return (
    <div
      className={`h-screen w-screen flex flex-col rounded-none overflow-hidden relative ${
        mainTab === 'calendar' ? 'bg-transparent text-[var(--ink-primary)]' : 'paper-surface'
      }`}
      style={morphStyle}
    >
      <TitleBar
        windowState={windowState}
        theme={calendarSettings.theme}
        uiOpacity={uiOpacity}
        contentOpacity={contentOpacity}
        onToggleTheme={handleToggleTheme}
        onChangeUiOpacity={handleChangeUiOpacity}
        onChangeContentOpacity={handleChangeContentOpacity}
        onResetOpacity={handleResetOpacity}
        onToggleLock={handleToggleLock}
        onCycleLayerMode={handleCycleLayerMode}
        mainTab={mainTab}
        onSelectMainTab={setMainTab}
        calendarToolbarRef={mainTab === 'calendar' ? setCalendarToolbarHost : undefined}
        onToggleWidgetMode={handleToggleWidgetMode}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {toast && (
        <div className="anim-popover fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-[2px] bg-[var(--paper-modal)] border border-[var(--paper-border)] text-[var(--ink-primary)] text-[12px] shadow-lg">
          {toast}
        </div>
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {mainTab === 'calendar' && (
          <CalendarView
            toolbarHost={calendarToolbarHost}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            viewMode={calendarViewMode}
            onChangeViewMode={setCalendarViewMode}
            calendarSettings={calendarSettings}
            tasks={data.tasks}
            lists={data.lists}
            diaries={data.diaries}
            selectedTaskId={selectedTaskId}
            onSelectTask={(id, ctxDate) => {
              setSelectedTaskId(id);
              setSelectedTaskContextDate(ctxDate);
            }}
            onToggleTask={handleToggleTask}
            onUpdateTask={handleUpdateTask}
            onDeleteTask={handleDeleteTask}
            onQuickAddTask={handleQuickAddFromCalendar}
            onRescheduleTask={handleRescheduleTask}
            onMoveDayTasks={handleMoveDayTasks}
            onOpenDiaryForDate={(key) => {
              setSelectedDate(parseDateKey(key));
              setMainTab('diary');
            }}
          />
        )}

        {mainTab === 'todo' && (
          <div className="anim-view flex-1 flex min-h-0 overflow-hidden">
            <TodoView
              smartFilter={smartFilter}
              selectedListId={selectedListId}
              onSelectSmartFilter={(f) => {
                setSmartFilter(f);
                setSelectedListId(null);
              }}
              onSelectList={(id) => {
                setSelectedListId(id);
                if (id) setSmartFilter(null);
              }}
              lists={data.lists}
              tasks={data.tasks}
              selectedTaskId={selectedTaskId}
              onSelectTask={(id, ctxDate) => {
                setSelectedTaskId(id);
                setSelectedTaskContextDate(ctxDate);
              }}
              onToggleTask={handleToggleTask}
              onAddTask={handleAddTask}
            />
          </div>
        )}

        {mainTab === 'diary' && (
          <div className="anim-view flex-1 flex min-h-0 overflow-hidden">
            <DiaryView
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              diaries={data.diaries}
              tasks={data.tasks}
              llmConfig={data.llmConfig}
              onSaveDiary={handleSaveDiary}
              onFillEmptyDiaries={handleFillEmptyDiaries}
              onAddImagesAutoDated={handleAddImagesAutoDated}
              onAddExtractedTasks={handleAddExtractedTasks}
              onOpenLLMSettings={() => setSettingsOpen(true)}
            />
          </div>
        )}

        {mainTab !== 'diary' && (
          <TaskDetailDrawer
            task={selectedTask}
            contextDateKey={selectedTaskContextDate}
            lists={data.lists}
            onClose={() => setSelectedTaskId(null)}
            onUpdateTask={handleUpdateTask}
            onToggleTask={handleToggleTask}
            onDeleteTask={handleDeleteTask}
          />
        )}
      </div>

      {calendarSettings.showMikuPet !== false && (
        <MikuPet
          tasks={data.tasks}
          diaries={data.diaries}
          llmConfig={data.llmConfig}
          celebrationTrigger={celebrationTrigger}
          latestActivity={latestActivity}
          paused={settingsOpen || timelineModalOpen}
          onQuickAddTask={(title, dueDate) =>
            handleQuickAddFromCalendar(title, dueDate, undefined, 'pet-chat')
          }
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        calendarSettings={calendarSettings}
        onUpdateCalendarSettings={handleUpdateCalendarSettings}
        windowState={windowState}
        onChangeLayerMode={handleChangeLayerMode}
        onChangeUiOpacity={handleChangeUiOpacity}
        onChangeContentOpacity={handleChangeContentOpacity}
        onResetOpacity={handleResetOpacity}
        onToggleLock={handleToggleLock}
        onSnapToBoard={handleSnapToBoard}
        onSetWallpaper={handleSetWallpaper}
        onPickCustomWallpaper={handlePickCustomWallpaper}
        llmConfig={data.llmConfig}
        onSaveLLMConfig={handleSaveLLMConfig}
        onOpenTimeline={() => setTimelineModalOpen(true)}
      />

      <TimelineModal
        open={timelineModalOpen}
        onClose={() => setTimelineModalOpen(false)}
        tasks={data.tasks}
        diaries={data.diaries}
        lists={data.lists}
        onImportTasks={handleImportTasks}
      />
    </div>
  );
};

export default App;
