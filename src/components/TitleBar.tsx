import React, { useState, useRef, useEffect } from 'react';
import {
  Sun,
  Moon,
  Settings,
  Minimize2,
  Maximize2,
  Minus,
  Square,
  X,
  CalendarDays,
  CheckSquare,
  BookHeart,
  Lock,
  Unlock,
  Layers,
  AppWindow,
  Droplets,
  RotateCcw,
} from 'lucide-react';
import { MainTab, ThemeMode, WindowLayerMode, WindowState } from '../types';
import { RECOMMENDED_CONTENT_OPACITY, RECOMMENDED_UI_OPACITY } from '../utils/storage';

interface TitleBarProps {
  windowState: WindowState;
  theme: ThemeMode;
  uiOpacity: number;
  contentOpacity: number;
  onToggleTheme: () => void;
  onChangeUiOpacity: (val: number) => void;
  onChangeContentOpacity: (val: number) => void;
  onResetOpacity: () => void;
  onToggleLock: () => void;
  onCycleLayerMode: () => void;
  mainTab?: MainTab;
  onSelectMainTab?: (tab: MainTab) => void;
  calendarToolbarRef?: React.Ref<HTMLDivElement>;
  onToggleWidgetMode: () => void;
  onOpenSettings?: () => void;
  compact?: boolean;
}

const LAYER_LABELS: Record<WindowLayerMode, string> = {
  desktop: '贴合桌面',
  normal: '普通窗口',
};

export const TitleBar: React.FC<TitleBarProps> = ({
  windowState,
  theme,
  uiOpacity,
  contentOpacity,
  onToggleTheme,
  onChangeUiOpacity,
  onChangeContentOpacity,
  onResetOpacity,
  onToggleLock,
  onCycleLayerMode,
  mainTab,
  onSelectMainTab,
  calendarToolbarRef,
  onToggleWidgetMode,
  onOpenSettings,
  compact = false,
}) => {
  const [showOpacity, setShowOpacity] = useState(false);
  const opacityRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (opacityRef.current && !opacityRef.current.contains(e.target as Node)) {
        setShowOpacity(false);
      }
    };
    if (showOpacity) document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [showOpacity]);

  const isElectron = Boolean(window.paperCalAPI?.isElectron);

  return (
    <header
      className={`calendar-titlebar ${
        windowState.locked ? '' : 'app-drag'
      } h-9 px-2.5 flex items-center justify-between border-b border-[var(--paper-border)] bg-[var(--paper-bar)] shrink-0 select-none transition-colors ${calendarToolbarRef ? 'gap-1 min-[1000px]:gap-2' : ''}`}
    >
      {/* Left: Logo #2 + Brand "日记日" + Top Tabs */}
      <div className="flex shrink-0 items-center gap-2.5">
        <div className="flex items-center gap-1.5">
          <div
            className="w-5.5 h-5.5 rounded-lg flex items-center justify-center shadow-2xs"
            style={{
              background: 'linear-gradient(145deg, rgba(56,189,248,0.16), rgba(45,212,191,0.14))',
              border: '1px solid rgba(94,234,212,0.32)',
            }}
          >
            <svg viewBox="0 0 40 40" className="w-4 h-4">
              <defs>
                <linearGradient id="brandLogoGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#38D3BD" />
                  <stop offset="100%" stopColor="#60A5FA" />
                </linearGradient>
              </defs>
              <path
                d="M15 9 L11 9 C9.5 9, 9 9.5, 9 11 L9 29 C9 30.5, 9.5 31, 11 31 L29 31 C30.5 31, 31 30.5, 31 29 L31 24"
                fill="none"
                stroke="url(#brandLogoGrad)"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <circle cx="26.5" cy="13.5" r="5.2" fill="url(#brandLogoGrad)" />
              <rect
                x="14.5"
                y="19.5"
                width="9.5"
                height="2.6"
                rx="1.3"
                fill="url(#brandLogoGrad)"
                opacity="0.78"
              />
            </svg>
          </div>
          <span className={`text-[12.5px] font-semibold tracking-wider text-[var(--ink-primary)] ${calendarToolbarRef ? 'hidden min-[730px]:inline' : ''}`}>
            日记日
          </span>
        </div>

        {!compact && mainTab && onSelectMainTab && (
          <div className="app-no-drag flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)]">
            {(
              [
                { id: 'calendar', label: '日历', icon: CalendarDays },
                { id: 'todo', label: '待办', icon: CheckSquare },
                { id: 'diary', label: '日记', icon: BookHeart },
              ] as {
                id: MainTab;
                label: string;
                icon: React.ComponentType<{ className?: string }>;
              }[]
            ).map((tab) => {
              const Icon = tab.icon;
              const active = mainTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectMainTab(tab.id)}
                  aria-label={tab.label}
                  aria-pressed={active}
                  title={tab.label}
                  className={`px-2 py-0.5 rounded-md text-[11.5px] font-medium flex items-center gap-1 transition-all duration-200 cursor-pointer ${
                    active
                      ? 'bg-[var(--paper-card)] text-[var(--accent)] shadow-2xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span className={calendarToolbarRef ? 'hidden min-[880px]:inline' : undefined}>{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {calendarToolbarRef && (
        <div ref={calendarToolbarRef} className="flex min-w-0 flex-1 items-center justify-center" />
      )}

      {/* Right: High-frequency controls */}
      <div className="app-no-drag flex shrink-0 items-center gap-0.5">
        {/* Dual-Channel Opacity Popover (100% Opaque Solid Surface) */}
        <div className="relative" ref={opacityRef}>
          <button
            onClick={() => setShowOpacity((v) => !v)}
            title={`UI ${Math.round(uiOpacity * 100)}% · 文字 ${Math.round(contentOpacity * 100)}%`}
            className={`h-6.5 px-1.5 rounded-md flex items-center gap-1 text-[11px] font-numeral transition-colors cursor-pointer ${
              showOpacity
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <Droplets className="w-3 h-3" />
            <span className={calendarToolbarRef ? 'hidden min-[1060px]:inline' : undefined}>{Math.round(uiOpacity * 100)}%</span>
          </button>

          {showOpacity && (
            <div className="anim-popover absolute right-0 top-8 z-50 w-56 rounded-2xl glass-modal p-3.5 space-y-3">
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="font-semibold text-[var(--ink-primary)]">透明度调节</span>
                <button
                  onClick={onResetOpacity}
                  title={`恢复推荐值（UI ${Math.round(RECOMMENDED_UI_OPACITY * 100)}% · 文字 ${Math.round(RECOMMENDED_CONTENT_OPACITY * 100)}%）`}
                  className="flex items-center gap-1 text-[10.5px] text-[var(--accent)] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  <span>默认推荐</span>
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--ink-secondary)]">UI 背景</span>
                  <span className="font-semibold font-numeral text-[var(--accent)]">
                    {Math.round(uiOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={95}
                  value={Math.round(uiOpacity * 100)}
                  onChange={(e) => onChangeUiOpacity(Number(e.target.value) / 100)}
                  className="paper-slider w-full"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--ink-secondary)]">文字内容</span>
                  <span className="font-semibold font-numeral text-[var(--accent)]">
                    {Math.round(contentOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={95}
                  value={Math.round(contentOpacity * 100)}
                  onChange={(e) => onChangeContentOpacity(Number(e.target.value) / 100)}
                  className="paper-slider w-full"
                />
              </div>
            </div>
          )}
        </div>

        {/* Two-mode Window Layer Toggle: 贴合桌面 <-> 普通窗口 */}
        <button
          onClick={onCycleLayerMode}
          title={`当前：${LAYER_LABELS[windowState.layerMode]}（点击切换）`}
          className="h-6.5 px-1.5 rounded-md flex items-center gap-1 text-[11px] text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
        >
          {windowState.layerMode === 'desktop' ? (
            <Layers className="w-3 h-3 text-[var(--accent)]" />
          ) : (
            <AppWindow className="w-3 h-3" />
          )}
          {!compact && (
            <span className={calendarToolbarRef ? 'hidden min-[1060px]:inline' : 'hidden sm:inline'}>{LAYER_LABELS[windowState.layerMode]}</span>
          )}
        </button>

        {/* Lock Position & Size */}
        <button
          onClick={onToggleLock}
          title={windowState.locked ? '已锁定（点击解锁）' : '锁定位置与大小'}
          className={`h-6.5 w-6.5 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
            windowState.locked
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)]'
          }`}
        >
          {windowState.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
        </button>

        {/* Theme Switch */}
        <button
          onClick={onToggleTheme}
          title={theme === 'dark' ? '浅色模式' : '夜间模式'}
          className="h-6.5 w-6.5 rounded-md flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        {/* Settings */}
        {!compact && onOpenSettings && (
          <button
            onClick={onOpenSettings}
            title="设置"
            className="h-6.5 w-6.5 rounded-md flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Mini Widget Toggle */}
        <button
          onClick={onToggleWidgetMode}
          title={windowState.widgetMode ? '展开' : '迷你'}
          className="h-6.5 w-6.5 rounded-md flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
        >
          {windowState.widgetMode ? (
            <Maximize2 className="w-3 h-3" />
          ) : (
            <Minimize2 className="w-3 h-3" />
          )}
        </button>

        {isElectron && (
          <>
            <div className="w-px h-3 bg-[var(--paper-border)] mx-0.5" />
            <button
              onClick={() => window.paperCalAPI?.minimize()}
              title="最小化"
              className="h-6.5 w-6 rounded-md flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] cursor-pointer"
            >
              <Minus className="w-3 h-3" />
            </button>
            {!compact && (
              <button
                onClick={() => window.paperCalAPI?.toggleMaximize()}
                title="最大化"
                className={`h-6.5 w-6 rounded-md flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] cursor-pointer ${calendarToolbarRef ? 'max-[729px]:hidden' : ''}`}
              >
                <Square className="w-2.5 h-2.5" />
              </button>
            )}
            <button
              onClick={() => window.paperCalAPI?.close()}
              title="收起至托盘"
              className="h-6.5 w-6 rounded-md flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[#F43F5E]/20 hover:text-[#F43F5E] cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </>
        )}
      </div>
    </header>
  );
};
