import React, { useState, useEffect, useCallback, useRef } from 'react';
import wallpaperConfig from '../electron/wallpaper-presets.json';
import {
  AppData,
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
  generateId,
  loadAppData,
  saveAppData,
} from './utils/storage';
import { parseDateKey } from './utils/date';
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
  const [mainTab, setMainTab] = useState<MainTab>('calendar');
  const [calendarViewMode, setCalendarViewMode] = useState<CalendarViewMode>('3weeks');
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
  const [morphPhase, setMorphPhase] = useState<'idle' | 'exiting' | 'entering'>('idle');

  const [windowState, setWindowState] = useState<WindowState>({
    alwaysOnTop: false,
    layerMode: 'desktop',
    opacity: 0.94,
    widgetMode: false,
    locked: false,
  });

  const isLoadedRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => {
    loadAppData().then((loaded) => {
      setData(loaded);
      isLoadedRef.current = true;
    });

    if (window.paperCalAPI) {
      window.paperCalAPI.getWindowState().then((st) => {
        if (st) setWindowState(st);
      });
      const unsub = window.paperCalAPI.onWindowStateChanged((st) => {
        setWindowState(st);
      });
      return unsub;
    }
  }, []);

  const calendarSettings: CalendarSettings = {
    ...DEFAULT_CALENDAR_SETTINGS,
    ...(data?.calendarSettings || {}),
  };

  // Apply light/dark theme to root document
  useEffect(() => {
    document.documentElement.dataset.theme = calendarSettings.theme;
  }, [calendarSettings.theme]);

  useEffect(() => {
    if (!isLoadedRef.current || !data) return;
    saveAppData(data);
  }, [data]);

  const handleUpdateCalendarSettings = useCallback((next: CalendarSettings) => {
    setData((prev) => (prev ? { ...prev, calendarSettings: next } : prev));
  }, []);

  const handleToggleTheme = useCallback(() => {
    const nextTheme = calendarSettings.theme === 'dark' ? 'light' : 'dark';
    handleUpdateCalendarSettings({ ...calendarSettings, theme: nextTheme });
  }, [calendarSettings, handleUpdateCalendarSettings]);

  const handleChangeLayerMode = useCallback(
    async (mode: WindowLayerMode) => {
      if (window.paperCalAPI?.setLayerMode) {
        const updated = await window.paperCalAPI.setLayerMode(mode);
        setWindowState(updated);
      } else {
        setWindowState((prev) => ({
          ...prev,
          layerMode: mode,
          alwaysOnTop: mode === 'top',
        }));
      }
      const label = mode === 'desktop' ? '嵌入桌面' : mode === 'top' ? '窗口置顶' : '普通窗口';
      showToast(`已切换：${label}`);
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

  const handleChangeOpacity = useCallback(async (value: number) => {
    const clamped = Math.max(0.25, Math.min(1, value));
    if (window.paperCalAPI) {
      const updated = await window.paperCalAPI.setOpacity(clamped);
      setWindowState(updated);
    } else {
      setWindowState((prev) => ({ ...prev, opacity: clamped }));
    }
  }, []);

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
    const order: WindowLayerMode[] = ['desktop', 'normal', 'top'];
    const idx = order.indexOf(windowState.layerMode);
    const next = order[(idx + 1) % order.length];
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

  const handleToggleTask = useCallback((taskId: string, dateKey?: string) => {
    let becameCompleted = false;
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tasks: prev.tasks.map((task) => {
          if (task.id !== taskId) return task;
          if (task.repeat !== 'none' && dateKey) {
            const set = new Set(task.completedDates || []);
            if (set.has(dateKey)) set.delete(dateKey);
            else {
              set.add(dateKey);
              becameCompleted = true;
            }
            return { ...task, completedDates: Array.from(set) };
          }
          if (!task.completed) becameCompleted = true;
          return { ...task, completed: !task.completed };
        }),
      };
    });
    setTimeout(() => {
      if (becameCompleted) setCelebrationTrigger((c) => c + 1);
    }, 30);
  }, []);

  const handleAddTask = useCallback(
    (payload: {
      title: string;
      listId: string;
      dueDate: string | null;
      priority?: Priority;
      startTime?: string;
    }) => {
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
      return newTask.id;
    },
    []
  );

  const handleQuickAddFromCalendar = useCallback(
    (title: string, dueDate: string, startTime?: string) => {
      const defaultListId = data?.lists[0]?.id || 'daily';
      handleAddTask({
        title,
        listId: defaultListId,
        dueDate,
        startTime,
      });
    },
    [data?.lists, handleAddTask]
  );

  const handleUpdateTask = useCallback((updated: TaskItem) => {
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === updated.id ? updated : t)),
      };
    });
  }, []);

  const handleDeleteTask = useCallback((taskId: string) => {
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== taskId),
      };
    });
  }, []);

  const handleRescheduleTask = useCallback(
    (taskId: string, newDateKey: string, newStartTime?: string) => {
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
    },
    []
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
      <div className="h-screen w-screen flex items-center justify-center paper-surface rounded-lg border border-[var(--paper-border)] text-[var(--ink-secondary)] text-[13px]">
        加载中...
      </div>
    );
  }

  const isWebPreview = !window.paperCalAPI?.isElectron;
  const webOpacityStyle = isWebPreview ? { opacity: windowState.opacity } : undefined;

  const morphStyle: React.CSSProperties = {
    ...(webOpacityStyle || {}),
    transformOrigin: 'top right',
    willChange: 'transform, opacity',
    opacity:
      morphPhase === 'exiting' || morphPhase === 'entering'
        ? 0
        : webOpacityStyle?.opacity ?? 1,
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
          onToggleTheme={handleToggleTheme}
          onChangeOpacity={handleChangeOpacity}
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
      className="h-screen w-screen flex flex-col rounded-xl overflow-hidden border border-[var(--paper-border)] paper-surface relative"
      style={morphStyle}
    >
      <TitleBar
        windowState={windowState}
        theme={calendarSettings.theme}
        onToggleTheme={handleToggleTheme}
        onChangeOpacity={handleChangeOpacity}
        onToggleLock={handleToggleLock}
        onCycleLayerMode={handleCycleLayerMode}
        mainTab={mainTab}
        onSelectMainTab={setMainTab}
        onToggleWidgetMode={handleToggleWidgetMode}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {toast && (
        <div className="anim-popover fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-1.5 rounded-full bg-[var(--ink-primary)] text-[var(--paper-bg)] text-[12px] shadow-lg">
          {toast}
        </div>
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {mainTab === 'calendar' && (
          <CalendarView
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
          paused={settingsOpen || timelineModalOpen}
          onQuickAddTask={(title, dueDate) => handleQuickAddFromCalendar(title, dueDate)}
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
        onChangeOpacity={handleChangeOpacity}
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
