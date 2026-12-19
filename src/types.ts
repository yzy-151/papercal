import type wallpaperConfig from '../electron/wallpaper-presets.json';

export type Priority = 'none' | 'low' | 'medium' | 'high';

export type RepeatRule = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly';

export type TaskFontFamily = 'sans' | 'kaiti' | 'serif' | 'mono';

export interface SubTask {
  id: string;
  title: string;
  completed: boolean;
}

export interface TaskItem {
  id: string;
  title: string;
  completed: boolean;
  /** For recurring tasks, stores YYYY-MM-DD dates that have been completed */
  completedDates?: string[];
  listId: string;
  /** YYYY-MM-DD, null means inbox / unscheduled */
  dueDate: string | null;
  /** HH:mm, optional */
  startTime?: string;
  /** HH:mm, optional */
  endTime?: string;
  priority: Priority;
  repeat: RepeatRule;
  subtasks: SubTask[];
  notes: string;
  createdAt: string;
  /** Custom per-item visual style inside calendar cells */
  fontFamily?: TaskFontFamily;
  fontSize?: number;
  textColor?: string;
  bgColor?: string;
}

export interface TaskList {
  id: string;
  name: string;
  color: string;
  icon?: string;
}

export interface DiaryImage {
  id: string;
  name: string;
  dataUrl: string;
  detectedDate: string;
  dateSource: 'exif' | 'filename' | 'mtime' | 'manual';
}

export type DiaryDisplayMode = 'both' | 'raw' | 'refined';

export interface DiaryEntry {
  date: string; // YYYY-MM-DD
  title: string;
  rawContent: string;
  refinedContent: string;
  displayMode: DiaryDisplayMode;
  images: DiaryImage[]; // max 4 per day
  updatedAt: string;
}

export interface LLMConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface BoardRectRatio {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type MainTab = 'calendar' | 'todo' | 'diary';
export type CalendarViewMode = '2weeks' | '3weeks' | 'month' | 'week' | 'day';
export type SmartFilter = 'today' | 'week' | 'all' | 'inbox' | 'completed';

export type ThreeWeekAnchor = 'past-present-future' | 'present-future';
export type CalendarColumnsMode = '7days' | '5days-flow' | '5days-weekdays';
export type ThemeMode = 'light' | 'dark';
export type WindowLayerMode = 'desktop' | 'normal';
export type WallpaperId = keyof typeof wallpaperConfig.presets;

export interface CalendarSettings {
  threeWeekAnchor: ThreeWeekAnchor;
  columnsMode: CalendarColumnsMode;
  theme: ThemeMode;
  showMikuPet?: boolean;
  uiOpacity?: number;
  contentOpacity?: number;
}

export interface WindowState {
  alwaysOnTop: boolean;
  layerMode: WindowLayerMode;
  opacity: number;
  widgetMode: boolean;
  locked: boolean;
}

export interface CalendarActivityEvent {
  id: number;
  kind: 'add' | 'edit' | 'complete' | 'uncomplete' | 'reschedule' | 'move-day' | 'delete';
  title: string;
  dateKey?: string | null;
  fromDateKey?: string | null;
  previousTitle?: string;
  count?: number;
  source?: 'calendar' | 'pet-chat';
}

export interface AppData {
  lists: TaskList[];
  tasks: TaskItem[];
  diaries: Record<string, DiaryEntry>;
  llmConfig: LLMConfig;
  calendarSettings?: CalendarSettings;
  version: number;
}

export interface LaunchSettings {
  openAtLogin: boolean;
  shortcut: string | null;
}

export interface PaperCalAPI {
  isElectron: boolean;
  getLaunchSettings: () => Promise<LaunchSettings | null>;
  setLaunchAtLogin: (enabled: boolean) => Promise<LaunchSettings | null>;
  createDesktopShortcut: () => Promise<boolean>;
  getWindowState: () => Promise<WindowState>;
  minimize: () => Promise<void>;
  toggleMaximize: () => Promise<boolean>;
  close: () => Promise<void>;
  quit: () => Promise<void>;
  setAlwaysOnTop: (flag: boolean) => Promise<WindowState>;
  setLayerMode: (mode: WindowLayerMode) => Promise<WindowState>;
  setOpacity: (value: number) => Promise<WindowState>;
  setWidgetMode: (enabled: boolean) => Promise<WindowState>;
  setLocked: (locked: boolean) => Promise<WindowState>;
  snapToBoard: () => Promise<WindowState>;
  setWallpaper: (wallpaperId?: WallpaperId) => Promise<{ ok: boolean; path?: string; error?: string }>;
  pickCustomWallpaper: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  openWallpaperFolder: () => Promise<void>;
  onWindowStateChanged: (callback: (state: WindowState) => void) => () => void;
  loadData: () => Promise<AppData | null>;
  saveData: (data: AppData) => Promise<{ ok: boolean; error?: string }>;
  llmChat: (payload: {
    baseUrl: string;
    apiKey: string;
    model: string;
    messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
    timeoutMs?: number;
  }) => Promise<{ ok: boolean; content?: string; error?: string }>;
}

declare global {
  interface Window {
    paperCalAPI?: PaperCalAPI;
  }
}
