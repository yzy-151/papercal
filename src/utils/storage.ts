import { AppData, DiaryEntry, LLMConfig, TaskItem, TaskList } from '../types';
import { addDaysToKey, getTodayKey } from './date';

const LOCAL_STORAGE_KEY = 'papercal_data_v2';

export const LIST_COLOR_PALETTE = [
  { name: '初音薄荷', value: '#22B8AC' },
  { name: '晴空冰蓝', value: '#4F8EF7' },
  { name: '樱粉柔雾', value: '#EC6A87' },
  { name: '落日杏桃', value: '#F59E42' },
  { name: '丁香浅紫', value: '#9B7BF7' },
  { name: '青柠鲜绿', value: '#4ADE80' },
  { name: '流金琥珀', value: '#EAB308' },
];

export interface ColorToken {
  name: string;
  value: string;
  darkValue: string;
}

/** High-aesthetic curated text colors (auto-adapted for light & dark themes) */
export const TASK_TEXT_COLORS: ColorToken[] = [
  { name: '默认墨色', value: '', darkValue: '' },
  { name: '碧海青葱', value: '#0D8A7E', darkValue: '#5EEAD4' },
  { name: '群青湖蓝', value: '#2563EB', darkValue: '#7DD3FC' },
  { name: '绯红莓果', value: '#D13B5C', darkValue: '#FDA4AF' },
  { name: '琥珀暖橘', value: '#C76514', darkValue: '#FDBA74' },
  { name: '鸢尾绛紫', value: '#7C3AED', darkValue: '#C4B5FD' },
];

/** Curated Apple/Pantone glassmorphic soft highlight blocks */
export const TASK_BG_COLORS: ColorToken[] = [
  { name: '清透玻璃', value: '', darkValue: '' },
  { name: '初音薄荷', value: 'rgba(34, 184, 172, 0.16)', darkValue: 'rgba(56, 211, 189, 0.20)' },
  { name: '晴空冰蓝', value: 'rgba(59, 130, 246, 0.15)', darkValue: 'rgba(96, 165, 250, 0.22)' },
  { name: '樱粉柔雾', value: 'rgba(244, 114, 142, 0.17)', darkValue: 'rgba(251, 113, 133, 0.22)' },
  { name: '落日杏桃', value: 'rgba(251, 146, 60, 0.17)', darkValue: 'rgba(251, 146, 60, 0.22)' },
  { name: '丁香浅紫', value: 'rgba(139, 92, 246, 0.16)', darkValue: 'rgba(167, 139, 250, 0.22)' },
  { name: '青柠鲜绿', value: 'rgba(34, 197, 94, 0.15)', darkValue: 'rgba(74, 222, 128, 0.20)' },
  { name: '流金琥珀', value: 'rgba(234, 179, 8, 0.17)', darkValue: 'rgba(250, 204, 21, 0.20)' },
];

export const DEFAULT_LLM_CONFIG: LLMConfig = {
  baseUrl: 'http://localhost:11434/v1',
  apiKey: '',
  model: 'qwen2.5:7b',
};

export const RECOMMENDED_UI_OPACITY = 0.65;
export const RECOMMENDED_CONTENT_OPACITY = 0.92;

export const DEFAULT_CALENDAR_SETTINGS = {
  threeWeekAnchor: 'past-present-future' as const,
  columnsMode: '7days' as const,
  theme: 'dark' as const,
  showMikuPet: true,
  uiOpacity: RECOMMENDED_UI_OPACITY,
  contentOpacity: RECOMMENDED_CONTENT_OPACITY,
};

export function createDefaultData(): AppData {
  const lists: TaskList[] = [
    { id: 'daily', name: '日常', color: '#22B8AC' },
    { id: 'work', name: '工作', color: '#4F8EF7' },
    { id: 'study', name: '学习', color: '#9B7BF7' },
    { id: 'journal', name: '生活灵感', color: '#EC6A87' },
  ];

  return {
    lists,
    tasks: [],
    diaries: {},
    llmConfig: DEFAULT_LLM_CONFIG,
    calendarSettings: DEFAULT_CALENDAR_SETTINGS,
    version: 2,
  };
}

export async function loadAppData(): Promise<AppData> {
  const defaults = createDefaultData();
  const rawData: Partial<AppData> | null = window.paperCalAPI
    ? await window.paperCalAPI.loadData()
    : JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) ?? 'null');
  if (rawData === null) return defaults;
  if (!rawData || !Array.isArray(rawData.lists) || !Array.isArray(rawData.tasks)) {
    throw new Error('无法读取日记日数据');
  }
  return {
    lists: rawData.lists,
    tasks: rawData.tasks,
    diaries: rawData.diaries || defaults.diaries,
    llmConfig: rawData.llmConfig || defaults.llmConfig,
    calendarSettings: {
      ...DEFAULT_CALENDAR_SETTINGS,
      ...(rawData.calendarSettings || {}),
    },
    version: 2,
  };
}

export async function saveAppData(data: AppData): Promise<void> {
  if (window.paperCalAPI) {
    const result = await window.paperCalAPI.saveData(data);
    if (!result.ok) throw new Error(result.error || '无法保存日记日数据');
  } else {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  }
}

export function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
