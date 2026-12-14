import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Send, Sparkles, X, Loader2, Music } from 'lucide-react';
import { CalendarActivityEvent, DiaryEntry, LLMConfig, TaskItem } from '../types';
import { addDaysToKey, doesTaskOccurOnDate, getTodayKey, isTaskCompletedOnDate } from '../utils/date';
import {
  CALENDAR_ASSISTANT_GREETING,
  CALENDAR_ASSISTANT_NAME,
  buildCalendarContext,
  commentOnCalendarActivity,
  replyToCalendarAssistant,
} from '../utils/llm';
import { MikuEdgePet } from './MikuEdgePet';

interface MikuPetProps {
  tasks: TaskItem[];
  diaries: Record<string, DiaryEntry>;
  llmConfig: LLMConfig;
  celebrationTrigger: number;
  latestActivity: CalendarActivityEvent | null;
  paused: boolean;
  onQuickAddTask: (title: string, dueDate: string) => void;
  onOpenSettings: () => void;
}

interface ChatItem {
  id: string;
  role: 'assistant' | 'user';
  text: string;
}

export const MikuPet: React.FC<MikuPetProps> = ({
  tasks,
  diaries,
  llmConfig,
  latestActivity,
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
      role: 'assistant',
      text: CALENDAR_ASSISTANT_GREETING,
    },
  ]);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const avatarRef = useRef<HTMLButtonElement>(null);
  const reopenRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const focusOnToggle = useRef(false);
  const lastActivityId = useRef(0);
  const activityRequestSeq = useRef(0);
  const reactionCount = useRef(0);
  const reactionTimer = useRef(0);
  const bubbleTimer = useRef(0);
  const tasksRef = useRef(tasks);
  const diariesRef = useRef(diaries);
  const llmConfigRef = useRef(llmConfig);
  const chatOpenRef = useRef(chatOpen);
  const minimizedRef = useRef(minimized);
  tasksRef.current = tasks;
  diariesRef.current = diaries;
  llmConfigRef.current = llmConfig;
  chatOpenRef.current = chatOpen;
  minimizedRef.current = minimized;

  const todayKey = getTodayKey();

  const todayTasks = tasks.filter((t) => doesTaskOccurOnDate(t, todayKey));
  const todayPending = todayTasks.filter((t) => !isTaskCompletedOnDate(t, todayKey));

  const react = useCallback((line?: string, durationMs = 6500) => {
    window.clearTimeout(reactionTimer.current);
    setReaction(++reactionCount.current);
    reactionTimer.current = window.setTimeout(() => setReaction(0), 1240);
    if (line) {
      window.clearTimeout(bubbleTimer.current);
      setBubbleText(line);
      bubbleTimer.current = window.setTimeout(() => setBubbleText(null), durationMs);
    }
  }, []);

  useEffect(() => () => {
    window.clearTimeout(reactionTimer.current);
    window.clearTimeout(bubbleTimer.current);
  }, []);

  useEffect(() => {
    if (!latestActivity || latestActivity.id === lastActivityId.current) return;
    lastActivityId.current = latestActivity.id;
    if (latestActivity.source === 'pet-chat' || minimizedRef.current) return;

    const reqSeq = ++activityRequestSeq.current;
    commentOnCalendarActivity(
      llmConfigRef.current,
      latestActivity,
      tasksRef.current,
      diariesRef.current,
      getTodayKey(),
    ).then((reply) => {
      if (reqSeq !== activityRequestSeq.current) return;
      if (!reply.text) return;
      setMessages((prev) => [
        ...prev.slice(-29),
        { id: `roast-${latestActivity.id}`, role: 'assistant', text: reply.text },
      ]);
      if (!minimizedRef.current && !chatOpenRef.current) {
        react(reply.text, 6500);
      } else if (!minimizedRef.current) {
        react();
      }
    });
  }, [latestActivity, react]);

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

  function toggleChat() {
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
    if (!explicit && /[？?][！!。]*$/.test(cleaned)) return null;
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

    if (!explicit && targetDate && /^(?:有什么|还有什么|有没有|有哪些|有几项|什么安排|是?几号|星期几|周几|怎么|如何)/.test(body)) {
      return null;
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
      setLoading(true);
      try {
        const roast = await commentOnCalendarActivity(
          llmConfig,
          {
            id: Date.now(),
            kind: 'add',
            title: parsedAdd.title,
            dateKey: parsedAdd.dateKey,
            source: 'pet-chat',
          },
          tasks,
          diaries,
          todayKey,
        );
        react();
        setMessages((prev) => [
          ...prev,
          {
            id: `m-${Date.now()}`,
            role: 'assistant',
            text: `已记到 ${parsedAdd.dateKey}～ ${roast.text}`,
          },
        ]);
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const calendarContext = buildCalendarContext(tasks, diaries, todayKey);
      const conversation = [...messages.slice(-7), userMsg].map(({ role, text }) => ({ role, content: text }));
      const reply = await replyToCalendarAssistant(
        llmConfig,
        conversation,
        calendarContext,
        Math.floor(messages.length / 2),
      );
      setMessages((prev) => [
        ...prev,
        { id: `m-${Date.now()}`, role: 'assistant', text: reply.text },
      ]);
      if (reply.connected) react();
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
          onChat={toggleChat}
          onTuck={() => toggleTuck(true)}
          onHidden={hide}
          onRevealed={reveal}
        />
      )}
      {chatOpen && (
        <section
          id="miku-chat"
          aria-label={`${CALENDAR_ASSISTANT_NAME} 聊天`}
          className="miku-chat anim-modal rounded-2xl glass-modal overflow-hidden flex flex-col"
        >
          {/* Chat Header */}
          <div className="px-3 py-2 border-b border-[var(--paper-border)] flex items-center justify-between bg-[var(--accent-soft)]">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#38D3BD]" aria-hidden="true" />
              <span className="text-[12px] font-semibold text-[var(--ink-primary)]">
                {CALENDAR_ASSISTANT_NAME}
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
                aria-label={`关闭 ${CALENDAR_ASSISTANT_NAME} 聊天`}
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
                <span>{CALENDAR_ASSISTANT_NAME} 正在思考…</span>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Quick Prompt Chips */}
          <div className="px-2.5 pb-1.5 flex items-center gap-1 flex-wrap">
            {[
              { label: '吐槽日历', prompt: '翻翻我日历里写的东西，挑最离谱的吐槽一句' },
              { label: '今日概览', prompt: '帮我看看今天日历里的待办进度' },
              { label: '排优先级', prompt: '帮我给今天未完成的待办排个轻重缓急' },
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
              aria-label={`给 ${CALENDAR_ASSISTANT_NAME} 发消息`}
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
        <button
          type="button"
          role="status"
          title="点击打开聊天回怼"
          onClick={() => {
            setBubbleText(null);
            setChatOpen(true);
          }}
          className="miku-cheer-bubble anim-popover app-no-drag text-left px-3 py-2 rounded-2xl rounded-br-xs glass-modal text-[11.5px] text-[var(--ink-primary)] leading-snug shadow-lg hover:border-[var(--accent)] transition-colors"
        >
          {bubbleText}
        </button>
      )}
    </div>
  );
};
