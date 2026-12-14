import React, { useState, useEffect } from 'react';
import wallpaperConfig from '../../electron/wallpaper-presets.json';
import {
  X,
  Sun,
  Moon,
  LayoutGrid,
  Monitor,
  Sparkles,
  ArrowUpDown,
  Frame,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FolderOpen,
} from 'lucide-react';
import {
  CalendarColumnsMode,
  CalendarSettings,
  LLMConfig,
  ThemeMode,
  ThreeWeekAnchor,
  WallpaperId,
  WindowLayerMode,
  WindowState,
} from '../types';
import { testLLMConnection } from '../utils/llm';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  calendarSettings: CalendarSettings;
  onUpdateCalendarSettings: (next: CalendarSettings) => void;
  windowState: WindowState;
  onChangeLayerMode: (mode: WindowLayerMode) => void;
  onChangeUiOpacity: (val: number) => void;
  onChangeContentOpacity: (val: number) => void;
  onResetOpacity: () => void;
  onToggleLock: () => void;
  onSnapToBoard: () => void;
  onSetWallpaper: (id: WallpaperId) => void;
  onPickCustomWallpaper: () => void;
  llmConfig: LLMConfig;
  onSaveLLMConfig: (cfg: LLMConfig) => void;
  onOpenTimeline: () => void;
}

type SettingsTab = 'display' | 'desktop' | 'ai';

const LLM_PRESETS = [
  { name: 'Ollama', baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5:7b' },
  { name: 'DeepSeek', baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash' },
  { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
];

const WALLPAPER_IDS = Object.keys(wallpaperConfig.presets) as WallpaperId[];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  calendarSettings,
  onUpdateCalendarSettings,
  windowState,
  onChangeLayerMode,
  onChangeUiOpacity,
  onChangeContentOpacity,
  onResetOpacity,
  onToggleLock,
  onSnapToBoard,
  onSetWallpaper,
  onPickCustomWallpaper,
  llmConfig,
  onSaveLLMConfig,
  onOpenTimeline,
}) => {
  const [tab, setTab] = useState<SettingsTab>('display');
  const [llmDraft, setLlmDraft] = useState<LLMConfig>(llmConfig);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setLlmDraft(llmConfig);
    setTestResult(null);
  }, [llmConfig, open]);

  if (!open) return null;

  const isElectron = Boolean(window.paperCalAPI?.isElectron);

  const handleTestLLM = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const reply = await testLLMConnection(llmDraft);
      setTestResult({ ok: true, text: reply.slice(0, 40) });
    } catch (err: unknown) {
      setTestResult({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="anim-modal w-full max-w-[460px] rounded-2xl glass-modal overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--paper-border)] bg-[var(--paper-bar)] flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'display', label: '外观与视图', icon: LayoutGrid },
                { id: 'desktop', label: '桌面与壁纸', icon: Monitor },
                { id: 'ai', label: 'AI 模型', icon: Sparkles },
              ] as { id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`px-2.5 py-1 rounded-lg text-[12px] font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--paper-card)] text-[var(--accent)] shadow-2xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 text-[12.5px] min-h-[290px]">
          {tab === 'display' && (
            <div className="anim-view space-y-4">
              {/* Theme */}
              <div className="flex items-center justify-between">
                <span className="font-medium text-[var(--ink-primary)]">主题外观</span>
                <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)]">
                  {(
                    [
                      { id: 'light', label: '浅色', icon: Sun },
                      { id: 'dark', label: '夜间', icon: Moon },
                    ] as { id: ThemeMode; label: string; icon: React.ComponentType<{ className?: string }> }[]
                  ).map((t) => {
                    const Icon = t.icon;
                    const active = calendarSettings.theme === t.id;
                    return (
                      <button
                        key={t.id}
                        onClick={() =>
                          onUpdateCalendarSettings({ ...calendarSettings, theme: t.id })
                        }
                        className={`px-3 py-1 rounded-md text-[12px] flex items-center gap-1 transition-all cursor-pointer ${
                          active
                            ? 'bg-[var(--paper-card)] text-[var(--accent)] font-medium shadow-2xs'
                            : 'text-[var(--ink-secondary)]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Three-week range */}
              <div className="flex items-center justify-between">
                <span className="font-medium text-[var(--ink-primary)]">三周范围</span>
                <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)]">
                  {(
                    [
                      { id: 'past-present-future', label: '上中下三周' },
                      { id: 'present-future', label: '本周起三周' },
                    ] as { id: ThreeWeekAnchor; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() =>
                        onUpdateCalendarSettings({ ...calendarSettings, threeWeekAnchor: opt.id })
                      }
                      className={`px-2.5 py-1 rounded-md text-[12px] transition-all cursor-pointer ${
                        calendarSettings.threeWeekAnchor === opt.id
                          ? 'bg-[var(--paper-card)] text-[var(--accent)] font-medium shadow-2xs'
                          : 'text-[var(--ink-secondary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Columns */}
              <div className="flex items-center justify-between">
                <span className="font-medium text-[var(--ink-primary)]">每行列数</span>
                <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)]">
                  {(
                    [
                      { id: '7days', label: '7 列' },
                      { id: '5days-flow', label: '5 列连续' },
                      { id: '5days-weekdays', label: '5 列工作日' },
                    ] as { id: CalendarColumnsMode; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() =>
                        onUpdateCalendarSettings({ ...calendarSettings, columnsMode: opt.id })
                      }
                      className={`px-2.5 py-1 rounded-md text-[12px] transition-all cursor-pointer ${
                        calendarSettings.columnsMode === opt.id
                          ? 'bg-[var(--paper-card)] text-[var(--accent)] font-medium shadow-2xs'
                          : 'text-[var(--ink-secondary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Miku Pet Toggle */}
              <div className="flex items-center justify-between">
                <span className="font-medium text-[var(--ink-primary)]">初音小桌宠</span>
                <button
                  onClick={() =>
                    onUpdateCalendarSettings({
                      ...calendarSettings,
                      showMikuPet: calendarSettings.showMikuPet === false ? true : false,
                    })
                  }
                  className={`px-3 py-1 rounded-lg text-[12px] font-medium border transition-colors cursor-pointer ${
                    calendarSettings.showMikuPet !== false
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                      : 'bg-[var(--chip-bg)] border-[var(--paper-border)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {calendarSettings.showMikuPet !== false ? '已开启' : '已隐藏'}
                </button>
              </div>

              {/* Data */}
              <div className="pt-3 border-t border-[var(--paper-border)] flex items-center justify-between">
                <span className="font-medium text-[var(--ink-primary)]">日志数据</span>
                <button
                  onClick={() => {
                    onClose();
                    onOpenTimeline();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[var(--chip-bg)] hover:bg-[var(--paper-hover)] text-[var(--ink-primary)] text-[12px] flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>时间线导入 / 导出</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'desktop' && (
            <div className="anim-view space-y-4">
              {/* Window Layer (2 modes only) */}
              <div className="flex items-center justify-between">
                <span className="font-medium text-[var(--ink-primary)]">窗口模式</span>
                <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)]">
                  {(
                    [
                      { id: 'desktop', label: '贴合桌面' },
                      { id: 'normal', label: '普通窗口' },
                    ] as { id: WindowLayerMode; label: string }[]
                  ).map((m) => (
                    <button
                      key={m.id}
                      onClick={() => onChangeLayerMode(m.id)}
                      className={`px-3 py-1 rounded-md text-[12px] transition-all cursor-pointer ${
                        windowState.layerMode === m.id
                          ? 'bg-[var(--paper-card)] text-[var(--accent)] font-medium shadow-2xs'
                          : 'text-[var(--ink-secondary)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Dual-channel Opacity (10% - 95% + Recommended Default) */}
              <div className="space-y-2.5 p-3 rounded-xl bg-[var(--chip-bg)] border border-[var(--paper-border)]">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[var(--ink-primary)]">透明度（10%–95%）</span>
                  <button
                    onClick={onResetOpacity}
                    className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    恢复默认推荐
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="text-[var(--ink-secondary)]">UI 背景</span>
                    <span className="text-[var(--accent)] font-semibold font-numeral">
                      {Math.round((calendarSettings.uiOpacity ?? 0.65) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={95}
                    value={Math.round((calendarSettings.uiOpacity ?? 0.65) * 100)}
                    onChange={(e) => onChangeUiOpacity(Number(e.target.value) / 100)}
                    className="paper-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="text-[var(--ink-secondary)]">文字内容</span>
                    <span className="text-[var(--accent)] font-semibold font-numeral">
                      {Math.round((calendarSettings.contentOpacity ?? 0.92) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={95}
                    value={Math.round((calendarSettings.contentOpacity ?? 0.92) * 100)}
                    onChange={(e) => onChangeContentOpacity(Number(e.target.value) / 100)}
                    className="paper-slider w-full"
                  />
                </div>
              </div>

              {/* Lock & Align */}
              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={onToggleLock}
                  className={`flex-1 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                    windowState.locked
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                      : 'bg-[var(--chip-bg)] border-[var(--paper-border)] text-[var(--ink-primary)]'
                  }`}
                >
                  {windowState.locked ? '已锁定位置' : '锁定位置与大小'}
                </button>
                <button
                  onClick={onSnapToBoard}
                  className="flex-1 py-1.5 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] hover:border-[var(--accent)] text-[var(--ink-primary)] text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Frame className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>对齐画板</span>
                </button>
              </div>

              {/* Built-in & Custom Wallpapers */}
              <div className="pt-3 border-t border-[var(--paper-border)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[var(--ink-primary)]">壁纸设置</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={onPickCustomWallpaper}
                      className="text-[11.5px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      自选本地壁纸
                    </button>
                    {isElectron && (
                      <button
                        onClick={() => window.paperCalAPI?.openWallpaperFolder()}
                        className="text-[11px] text-[var(--ink-secondary)] hover:text-[var(--accent)] flex items-center gap-0.5 cursor-pointer"
                      >
                        <FolderOpen className="w-3 h-3" />
                        <span>目录</span>
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {WALLPAPER_IDS.map((id) => (
                    <button
                      key={id}
                      onClick={() => onSetWallpaper(id)}
                      className="py-1.5 px-2 rounded-xl bg-[var(--chip-bg)] border border-[var(--paper-border)] hover:border-[var(--accent)] text-[var(--ink-primary)] text-[11.5px] font-medium flex items-center justify-center gap-1 transition-all cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span>{wallpaperConfig.presets[id].label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'ai' && (
            <div className="anim-view space-y-3">
              <div className="flex items-center gap-1.5">
                {LLM_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    onClick={() =>
                      setLlmDraft((prev) => ({ ...prev, baseUrl: p.baseUrl, model: p.model }))
                    }
                    className="px-2.5 py-1 rounded-lg bg-[var(--chip-bg)] hover:bg-[var(--paper-hover)] text-[var(--ink-secondary)] text-[11.5px] cursor-pointer"
                  >
                    {p.name}
                  </button>
                ))}
              </div>

              <div className="space-y-1">
                <label className="text-[11.5px] text-[var(--ink-secondary)] block">Base URL</label>
                <input
                  type="text"
                  value={llmDraft.baseUrl}
                  onChange={(e) => setLlmDraft({ ...llmDraft, baseUrl: e.target.value })}
                  placeholder="http://localhost:11434/v1"
                  className="w-full px-3 py-1.5 rounded-lg bg-[var(--paper-bg)] border border-[var(--paper-border)] focus:outline-none focus:border-[var(--accent)] text-[var(--ink-primary)]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11.5px] text-[var(--ink-secondary)] block">API Key</label>
                <input
                  type="password"
                  value={llmDraft.apiKey}
                  onChange={(e) => setLlmDraft({ ...llmDraft, apiKey: e.target.value })}
                  placeholder="sk-..."
                  className="w-full px-3 py-1.5 rounded-lg bg-[var(--paper-bg)] border border-[var(--paper-border)] focus:outline-none focus:border-[var(--accent)] text-[var(--ink-primary)]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11.5px] text-[var(--ink-secondary)] block">Model</label>
                <input
                  type="text"
                  value={llmDraft.model}
                  onChange={(e) => setLlmDraft({ ...llmDraft, model: e.target.value })}
                  placeholder="qwen2.5:7b / deepseek-flash"
                  className="w-full px-3 py-1.5 rounded-lg bg-[var(--paper-bg)] border border-[var(--paper-border)] focus:outline-none focus:border-[var(--accent)] text-[var(--ink-primary)]"
                />
              </div>

              {testResult && (
                <div
                  className={`px-2.5 py-1.5 rounded-lg text-[11.5px] flex items-center gap-1.5 ${
                    testResult.ok
                      ? 'bg-[#E5F0E7] text-[#36603E]'
                      : 'bg-[#F8E2DE] text-[#A23B2D]'
                  }`}
                >
                  {testResult.ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">{testResult.text}</span>
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <button
                  disabled={testing}
                  onClick={handleTestLLM}
                  className="px-3 py-1.5 rounded-lg bg-[var(--chip-bg)] hover:bg-[var(--paper-hover)] text-[var(--ink-primary)] text-[12px] flex items-center gap-1 cursor-pointer"
                >
                  {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>测试连接</span>
                </button>
                <button
                  onClick={() => {
                    onSaveLLMConfig(llmDraft);
                    onClose();
                  }}
                  className="px-4 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12px] font-medium cursor-pointer"
                >
                  保存
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
