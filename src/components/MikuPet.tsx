import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Send, Sparkles, X, Loader2, Music } from 'lucide-react';
import { DiaryEntry, LLMConfig, TaskItem } from '../types';
import { addDaysToKey, doesTaskOccurOnDate, getTodayKey, isTaskCompletedOnDate } from '../utils/date';
import { callLLM } from '../utils/llm';
import { MikuEdgePet } from './MikuEdgePet';

interface MikuPetProps {
  tasks: TaskItem[];
  diaries: Record<string, DiaryEntry>;
  llmConfig: LLMConfig;
  celebrationTrigger: number;
  paused: boolean;
  onQuickAddTask: (title: string, dueDate: string) => void;
  onOpenSettings: () => void;
}

interface ChatItem {
  id: string;
  role: 'miku' | 'user';
  text: string;
}

const CHEER_LINES = [
  '太棒啦！又完成一项，给你点赞 ♪',
  '好厉害！照这个节奏今天一定顺顺利利 ✨',
  '辛苦啦~ 喝口水休息一下再继续吧 ♪',
  '完成感满满！初音为你打 call ~',
];

export const MikuPet: React.FC<MikuPetProps> = ({
  tasks,
  diaries,
  llmConfig,
  celebrationTrigger,
  paused,
  onQuickAddTask,
  onOpenSettings,
}) => {
  const [minimized, setMinimized] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [reaction, setReaction] = useState(0);
  const [bubbleText, setBubbleText] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatItem[]>([
    {
      id: 'init',
      role: 'miku',
      text: '你好呀！我是你的日历搭档初音 ♪ 可以让我帮你总结今天、排优先级，或者直接说「明天 买咖啡」我帮你记进日历哦！',
    },
  ]);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const avatarRef = useRef<HTMLButtonElement>(null);
  const reopenRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const focusOnToggle = useRef(false);
  const lastCelebration = useRef(celebrationTrigger);
  const reactionCount = useRef(0);
  const reactionTimer = useRef(0);
  const bubbleTimer = useRef(0);
  const todayKey = getTodayKey();

  const todayTasks = tasks.filter((t) => doesTaskOccurOnDate(t, todayKey));
  const todayPending = todayTasks.filter((t) => !isTaskCompletedOnDate(t, todayKey));
  const todayDone = todayTasks.length - todayPending.length;

  const react = useCallback((line?: string) => {
    window.clearTimeout(reactionTimer.current);
    setReaction(++reactionCount.current);
    reactionTimer.current = window.setTimeout(() => setReaction(0), 1240);
    if (line) {
      window.clearTimeout(bubbleTimer.current);
      setBubbleText(line);
      bubbleTimer.current = window.setTimeout(() => setBubbleText(null), 3400);
    }
  }, []);

  useEffect(() => () => {
    window.clearTimeout(reactionTimer.current);
    window.clearTimeout(bubbleTimer.current);
  }, []);

  useEffect(() => {
    if (lastCelebration.current === celebrationTrigger) return;
    lastCelebration.current = celebrationTrigger;
    if (!minimized) react(CHEER_LINES[(celebrationTrigger - 1) % CHEER_LINES.length]);
  }, [celebrationTrigger, minimized, react]);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    chatEndRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
  }, [messages, chatOpen, loading]);

  useEffect(() => {
    if (chatOpen) inputRef.current?.focus({ preventScroll: true });
  }, [chatOpen]);

  useEffect(() => {
    if (minimized && focusOnToggle.current) reopenRef.current?.focus({ preventScroll: true });
  }, [minimized]);

  const reveal = useCallback(() => {
    if (!focusOnToggle.current) return;
    focusOnToggle.current = false;
    avatarRef.current?.focus({ preventScroll: true });
  }, []);

  const hide = useCallback(() => {
    setExiting(false);
    setMinimized(true);
  }, []);

  function closeChat() {
    setChatOpen(false);
    avatarRef.current?.focus({ preventScroll: true });
  }

  function handleChatMiku() {
    if (chatOpen) {
      closeChat();
      return;
    }
    setBubbleText(null);
    setChatOpen(true);
  }

  function toggleTuck(next: boolean) {
    focusOnToggle.current = true;
    setChatOpen(false);
    setBubbleText(null);
    if (next) setExiting(true);
    else setMinimized(false);
  }

  /** Natural language quick add parser, e.g. "明天 下午开会" or "记一下 买牛奶" */
  const tryParseQuickAdd = (text: string): { dateKey: string; title: string } | null => {
    const cleaned = text.trim();
    const explicit = cleaned.match(/^(?:添加|记一下|记一条|新增|提醒我)[：:\s]*(.+)$/);
    let body = explicit ? explicit[1].trim() : cleaned;

    let targetDate: string | null = null;
    if (/^(今天|今日)/.test(body)) {
      targetDate = todayKey;
      body = body.replace(/^(今天|今日)[：:\s]*/, '').trim();
    } else if (/^(明天|明日)/.test(body)) {
      targetDate = addDaysToKey(todayKey, 1);
      body = body.replace(/^(明天|明日)[：:\s]*/, '').trim();
    } else if (/^后天/.test(body)) {
      targetDate = addDaysToKey(todayKey, 2);
      body = body.replace(/^后天[：:\s]*/, '').trim();
    } else {
      const dm = body.match(/^(\d{4}-\d{2}-\d{2})[\s：:]+(.+)$/);
      if (dm) {
        targetDate = dm[1];
        body = dm[2].trim();
      }
    }

    if ((explicit || targetDate) && body.length > 0) {
      return { dateKey: targetDate || todayKey, title: body };
    }
    return null;
  };

  const sendMessage = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatItem = { id: `u-${Date.now()}`, role: 'user', text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');

    // Check if user wants to directly add a calendar task
    const parsedAdd = tryParseQuickAdd(trimmed);
    if (parsedAdd) {
      onQuickAddTask(parsedAdd.title, parsedAdd.dateKey);
      react();
      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'miku',
          text: `好哒！已经帮你把「${parsedAdd.title}」记到 ${parsedAdd.dateKey} 的日历里啦 ♪`,
        },
      ]);
      return;
    }

    // Local smart fallback if LLM is not configured
    const hasLLM = Boolean(llmConfig.baseUrl.trim() && llmConfig.model.trim());
    if (!hasLLM) {
      let localReply = `今天共 ${todayTasks.length} 项安排，已完成 ${todayDone} 项，还剩 ${todayPending.length} 项待办。`;
      if (todayPending.length > 0) {
        localReply += `\n待办清单：\n${todayPending
          .slice(0, 5)
          .map((t) => `• ${t.title}`)
          .join('\n')}`;
      }
      localReply += '\n（在设置里配置好 LLM 后，我就能和你深度 AI 对话啦 ♪）';
      setMessages((prev) => [...prev, { id: `m-${Date.now()}`, role: 'miku', text: localReply }]);
      return;
    }

    setLoading(true);
    try {
      const taskSummary = todayTasks
        .map((t) => `- [${isTaskCompletedOnDate(t, todayKey) ? '已完成' : '未完成'}] ${t.title}`)
        .join('\n');
      const todayDiary = diaries[todayKey];
      const diarySnippet = todayDiary?.rawContent?.slice(0, 200) || '';

      const reply = await callLLM(llmConfig, [
        {
          role: 'system',
          content: `你是内嵌在桌面日历右下角的初音未来（Hatsune Miku）AI 小桌宠。说话元气、温柔、简洁可爱（偶尔带 ♪），字数控制在 120 字以内。你了解用户今天的日历情况：\n今天日期：${todayKey}\n今日待办：\n${
            taskSummary || '暂无'
          }\n今日日记片段：${diarySnippet || '暂无'}`,
        },
        { role: 'user', content: trimmed },
      ]);
      setMessages((prev) => [...prev, { id: `m-${Date.now()}`, role: 'miku', text: reply }]);
      react();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'miku',
          text: `哎呀，AI 连接有点小问题：${msg}（点设置可以检查 LLM 配置哦）`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="miku-overlay"
      inert={paused}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && chatOpen) {
          event.stopPropagation();
          closeChat();
        }
      }}
    >
      {minimized ? (
        <button
          ref={reopenRef}
          type="button"
          onClick={() => toggleTuck(false)}
          aria-label="唤出初音桌宠"
          title="唤出桌宠"
          className="miku-reopen glass-modal app-no-drag"
        >
          <Music size={17} aria-hidden="true" />
        </button>
      ) : (
        <MikuEdgePet
          avatarRef={avatarRef}
          chatOpen={chatOpen}
          paused={paused}
          exiting={exiting}
          pending={todayPending.length}
          reaction={reaction}
          onChat={handleChatMiku}
          onTuck={() => toggleTuck(true)}
          onHidden={hide}
          onRevealed={reveal}
        />
      )}
      {chatOpen && (
        <section
          id="miku-chat"
          aria-label="初音聊天"
          className="miku-chat anim-modal rounded-2xl glass-modal overflow-hidden flex flex-col"
        >
          {/* Chat Header */}
          <div className="px-3 py-2 border-b border-[var(--paper-border)] flex items-center justify-between bg-[var(--accent-soft)]">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#38D3BD]" aria-hidden="true" />
              <span className="text-[12px] font-semibold text-[var(--ink-primary)]">
                初音 · 日历助手
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={onOpenSettings}
                title="AI 模型设置"
                aria-label="AI 模型设置"
                className="w-5.5 h-5.5 rounded-md flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] cursor-pointer"
              >
                <Sparkles className="w-3 h-3 text-[var(--accent)]" />
              </button>
              <button
                onClick={closeChat}
                aria-label="关闭初音聊天"
                className="w-5.5 h-5.5 rounded-md flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div role="log" aria-label="聊天记录" className="min-h-0 max-h-[210px] overflow-y-auto p-2.5 space-y-2 text-[11.5px]">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[86%] px-2.5 py-1.5 rounded-xl whitespace-pre-wrap leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[var(--accent)] text-white rounded-br-xs'
                      : 'bg-[var(--chip-bg)] text-[var(--ink-primary)] border border-[var(--paper-border)] rounded-bl-xs'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] px-1">
                <Loader2 className="w-3 h-3 animate-spin text-[var(--accent)]" />
                <span>初音正在思考...</span>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Quick Prompt Chips */}
          <div className="px-2.5 pb-1.5 flex items-center gap-1 flex-wrap">
            {[
              { label: '今日概览', prompt: '帮我总结一下今天的待办进度' },
              { label: '排优先级', prompt: '帮我给今天未完成的待办排个轻重缓急' },
              { label: '鼓励一下', prompt: '给我一点今天继续加油的元气鼓励吧' },
            ].map((chip) => (
              <button
                key={chip.label}
                onClick={() => sendMessage(chip.prompt)}
                className="px-2 py-0.5 rounded-full text-[10.5px] bg-[var(--chip-bg)] hover:bg-[var(--accent-soft)] text-[var(--ink-secondary)] hover:text-[var(--accent)] border border-[var(--paper-border)] transition-colors cursor-pointer"
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="p-2 border-t border-[var(--paper-border)] flex items-center gap-1.5"
          >
            <input
              ref={inputRef}
              type="text"
              aria-label="给初音发消息"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="聊天，或输入「明天 买花」记日程..."
              className="min-w-0 flex-1 text-[11.5px] px-2.5 py-1.5 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] focus:outline-none focus:border-[var(--accent)] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
            />
            <button
              type="submit"
              aria-label="发送消息"
              disabled={loading || !input.trim()}
              className="w-7 h-7 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-45 text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </section>
      )}

      {bubbleText && !chatOpen && !minimized && (
        <div role="status" className="miku-cheer-bubble anim-popover px-2.5 py-1.5 rounded-2xl rounded-br-xs glass-modal text-[11px] text-[var(--ink-primary)] leading-snug shadow-lg">
          {bubbleText}
        </div>
      )}
    </div>
  );
};
