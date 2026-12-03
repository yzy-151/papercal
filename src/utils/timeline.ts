import { DiaryEntry, TaskItem } from '../types';
import { generateId } from './storage';

export interface ParsedTimelineResult {
  tasks: Omit<TaskItem, 'id' | 'createdAt'>[];
  datesCount: number;
}

/**
 * Normalizes various date headers into YYYY-MM-DD:
 * Supports:
 * - ## 2026-12-01
 * - 2026-12-01
 * - 2026/12/1
 * - 2026.12.01
 * - 2026年12月1日
 * - [2026-12-01]
 */
function extractDateHeader(line: string): string | null {
  const cleaned = line.trim().replace(/^[#*\-\s\[\]【】]+/, '');
  const m1 = cleaned.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(?:\s|$|\]|】|星期|周)/);
  if (m1) {
    const y = Number(m1[1]);
    const mo = Number(m1[2]);
    const d = Number(m1[3]);
    if (y >= 1990 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  return null;
}

/**
 * Parses a timeline-formatted text log into tasks grouped by date.
 */
export function parseTimelineText(text: string, defaultListId = 'daily'): ParsedTimelineResult {
  const lines = text.split(/\r?\n/);
  let currentDate: string | null = null;
  const dateSet = new Set<string>();
  const tasks: Omit<TaskItem, 'id' | 'createdAt'>[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Check if this line is a date header
    const maybeDate = extractDateHeader(trimmed);
    if (maybeDate) {
      currentDate = maybeDate;
      // Check if there's inline content right after the date on the same line, e.g. "2026-12-01: 去买花"
      const rest = trimmed
        .replace(/^[#*\-\s\[\]【】]*\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}日?[\]】\s]*[:：\-|]?\s*/, '')
        .replace(/^(星期[一二三四五六日天]|周[一二三四五六日天])\s*[:：\-|]?\s*/, '')
        .trim();
      if (rest && !rest.startsWith('---')) {
        dateSet.add(currentDate);
        tasks.push(buildTaskFromLine(rest, currentDate, defaultListId));
      }
      continue;
    }

    if (!currentDate) continue;
    if (/^[-=*_]{3,}$/.test(trimmed)) continue;

    dateSet.add(currentDate);
    tasks.push(buildTaskFromLine(trimmed, currentDate, defaultListId));
  }

  return { tasks, datesCount: dateSet.size };
}

function buildTaskFromLine(
  line: string,
  dueDate: string,
  listId: string
): Omit<TaskItem, 'id' | 'createdAt'> {
  let completed = false;
  let content = line;

  // Markdown checkbox: - [x] / - [ ] / * [X]
  const cbMatch = content.match(/^[-*•]?\s*\[([ xX✓✔])\]\s*(.+)$/);
  if (cbMatch) {
    completed = cbMatch[1] !== ' ';
    content = cbMatch[2].trim();
  } else if (/^[✓✔☑]\s*/.test(content)) {
    completed = true;
    content = content.replace(/^[✓✔☑]\s*/, '').trim();
  } else if (/^[-*•○☐□]\s+/.test(content)) {
    content = content.replace(/^[-*•○☐□]\s+/, '').trim();
  }

  // Optional leading time HH:mm
  let startTime: string | undefined;
  const timeMatch = content.match(/^(\d{1,2}:\d{2})(?:\s*[-~]\s*(\d{1,2}:\d{2}))?\s+(.+)$/);
  let endTime: string | undefined;
  if (timeMatch) {
    startTime = timeMatch[1].padStart(5, '0');
    if (timeMatch[2]) endTime = timeMatch[2].padStart(5, '0');
    content = timeMatch[3].trim();
  }

  return {
    title: content,
    completed,
    completedDates: [],
    listId,
    dueDate,
    startTime,
    endTime,
    priority: 'none',
    repeat: 'none',
    subtasks: [],
    notes: '',
  };
}

/**
 * Exports tasks (and optional diary entries) into clean Timeline Markdown format.
 */
export function exportTimelineText(
  tasks: TaskItem[],
  diaries?: Record<string, DiaryEntry>,
  includeDiaries = true
): string {
  const byDate = new Map<string, TaskItem[]>();
  for (const t of tasks) {
    const key = t.dueDate || '未排期';
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key)!.push(t);
  }

  if (includeDiaries && diaries) {
    for (const dateKey of Object.keys(diaries)) {
      if (!byDate.has(dateKey)) byDate.set(dateKey, []);
    }
  }

  const sortedDates = Array.from(byDate.keys()).sort((a, b) => {
    if (a === '未排期') return 1;
    if (b === '未排期') return -1;
    return a.localeCompare(b);
  });

  const blocks: string[] = [];
  for (const dateKey of sortedDates) {
    const lines: string[] = [`## ${dateKey}`];
    const dayTasks = byDate.get(dateKey) || [];
    for (const t of dayTasks) {
      const check = t.completed ? 'x' : ' ';
      const timeStr = t.startTime ? `${t.startTime}${t.endTime ? `-${t.endTime}` : ''} ` : '';
      lines.push(`- [${check}] ${timeStr}${t.title}`);
    }

    if (includeDiaries && diaries && diaries[dateKey]) {
      const d = diaries[dateKey];
      if (d.title || d.rawContent || d.refinedContent) {
        lines.push('');
        if (d.title) lines.push(`> 日记标题：${d.title}`);
        if (d.rawContent) {
          lines.push(`> [手写原稿] ${d.rawContent.replace(/\r?\n/g, ' / ')}`);
        }
        if (d.refinedContent) {
          lines.push(`> [AI整理] ${d.refinedContent.replace(/\r?\n/g, ' / ')}`);
        }
      }
    }

    blocks.push(lines.join('\n'));
  }

  return blocks.join('\n\n');
}

export function materializeParsedTasks(
  parsed: Omit<TaskItem, 'id' | 'createdAt'>[]
): TaskItem[] {
  const now = new Date().toISOString();
  return parsed.map((item) => ({
    ...item,
    id: generateId('imp'),
    createdAt: now,
  }));
}
