import { DiaryEntry, LLMConfig, TaskItem } from '../types';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export async function callLLM(
  config: LLMConfig,
  messages: ChatMessage[]
): Promise<string> {
  const baseUrl = config.baseUrl.trim().replace(/\/+$/, '');
  const model = config.model.trim();
  const apiKey = config.apiKey.trim();

  if (!baseUrl || !model) {
    throw new Error('请先在右上角「AI 设置」中配置 Base URL 和模型名称。');
  }

  // Prefer Electron main process IPC to bypass browser CORS restrictions
  if (window.paperCalAPI?.llmChat) {
    const res = await window.paperCalAPI.llmChat({
      baseUrl,
      apiKey,
      model,
      messages,
    });
    if (!res.ok) {
      throw new Error(res.error || 'LLM 请求失败');
    }
    return res.content || '';
  }

  // Fallback direct browser fetch
  const endpoint = baseUrl.endsWith('/chat/completions')
    ? baseUrl
    : `${baseUrl}/chat/completions`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.6,
    }),
  });

  if (!resp.ok) {
    const txt = await resp.text().catch(() => '');
    throw new Error(`接口返回 ${resp.status}: ${txt.slice(0, 180)}`);
  }

  const json = await resp.json();
  const content = json?.choices?.[0]?.message?.content;
  if (!content) throw new Error('模型未返回有效文本内容');
  return String(content).trim();
}

export async function testLLMConnection(config: LLMConfig): Promise<string> {
  return callLLM(config, [
    { role: 'user', content: '请只回复「连接成功」四个字。' },
  ]);
}

export async function refineDiaryWithLLM(
  config: LLMConfig,
  rawContent: string,
  dateKey: string
): Promise<string> {
  return callLLM(config, [
    {
      role: 'system',
      content:
        '你是一位温暖细腻的手账整理助手。请帮用户整理和润色他们的原始日记文字：保留全部真实事件和情感，修正语病与错别字，理顺段落结构，让文字更流畅自然、有手账的温度。不要捏造未提及的事实，直接输出整理后的正文，不要额外客套话。',
    },
    {
      role: 'user',
      content: `日期：${dateKey}\n原始日记：\n${rawContent}`,
    },
  ]);
}

export async function extractTasksFromDiaryWithLLM(
  config: LLMConfig,
  rawContent: string,
  dateKey: string
): Promise<string[]> {
  const result = await callLLM(config, [
    {
      role: 'system',
      content:
        '请从用户的日记内容中提取需要后续跟进的待办事项（如计划、提醒、未完成的事）。每条待办单独占一行，用简短清晰的动词短语表示，不要编号、不要多余解释。如果没有明确待办，请只回复「无」。',
    },
    {
      role: 'user',
      content: `日期：${dateKey}\n日记内容：\n${rawContent}`,
    },
  ]);

  if (result.trim() === '无') return [];
  return result
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*•\d.\s、]+/, '').trim())
    .filter((l) => l.length > 0 && l !== '无');
}

export async function analyzeDiaryAndTasksWithLLM(
  config: LLMConfig,
  tasks: TaskItem[],
  diaries: Record<string, DiaryEntry>
): Promise<string> {
  const recentTasks = tasks.slice(0, 40).map((t) => {
    const status = t.completed ? '已完成' : '未完成';
    return `- [${status}] ${t.dueDate || '未排期'} ${t.title}`;
  });

  const recentDiaries = Object.values(diaries)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 7)
    .map((d) => `【${d.date}】${d.title || '无题'}\n${(d.rawContent || d.refinedContent).slice(0, 300)}`);

  return callLLM(config, [
    {
      role: 'system',
      content:
        '你是用户的私人手账与日程复盘顾问。请结合用户的近期待办事项和日记，给出简洁、温暖、有建设性的分析报告，包含：1）近期完成亮点；2）待办积压与优先级建议；3）情绪/生活节奏观察与明日小建议。使用清晰的分点排版。',
    },
    {
      role: 'user',
      content: `近期待办：\n${recentTasks.join('\n') || '暂无'}\n\n近期日记：\n${recentDiaries.join('\n\n') || '暂无'}`,
    },
  ]);
}
