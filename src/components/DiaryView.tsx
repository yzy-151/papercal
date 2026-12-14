import React, { useState } from 'react';
import {
  BookHeart,
  ImagePlus,
  Sparkles,
  Trash2,
  Wand2,
  ListPlus,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Loader2,
  X,
} from 'lucide-react';
import { DiaryDisplayMode, DiaryEntry, DiaryImage, LLMConfig, TaskItem } from '../types';
import { addDays, formatDateKey, getWeekdayName, parseDateKey } from '../utils/date';
import { getLunarInfo } from '../utils/lunar';
import { compressImageToDataUrl, detectImageDate } from '../utils/exif';
import { generateId } from '../utils/storage';
import {
  analyzeDiaryAndTasksWithLLM,
  extractTasksFromDiaryWithLLM,
  refineDiaryWithLLM,
} from '../utils/llm';

interface DiaryViewProps {
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  diaries: Record<string, DiaryEntry>;
  tasks: TaskItem[];
  llmConfig: LLMConfig;
  onSaveDiary: (entry: DiaryEntry) => void;
  onFillEmptyDiaries: (date: string) => number;
  onAddImagesAutoDated: (items: { dateKey: string; image: DiaryImage }[]) => {
    added: number;
    skipped: number;
    targetDates: string[];
  };
  onAddExtractedTasks: (titles: string[], dateKey: string) => void;
  onOpenLLMSettings: () => void;
}

const DATE_SOURCE_LABELS: Record<DiaryImage['dateSource'], string> = {
  exif: 'EXIF日期',
  filename: '文件名日期',
  mtime: '修改日期',
  manual: '当天',
};

export const DiaryView: React.FC<DiaryViewProps> = ({
  selectedDate,
  onSelectDate,
  diaries,
  tasks,
  llmConfig,
  onSaveDiary,
  onFillEmptyDiaries,
  onAddImagesAutoDated,
  onAddExtractedTasks,
  onOpenLLMSettings,
}) => {
  const dateKey = formatDateKey(selectedDate);
  const lunar = getLunarInfo(selectedDate);

  const currentEntry: DiaryEntry = diaries[dateKey] || {
    date: dateKey,
    title: '',
    rawContent: '',
    refinedContent: '',
    displayMode: 'both',
    images: [],
    updatedAt: new Date().toISOString(),
  };

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState<'refine' | 'extract' | 'analyze' | null>(null);
  const [analysisResult, setAnalysisResult] = useState<string | null>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 4000);
  };

  const patchEntry = (partial: Partial<DiaryEntry>) => {
    onSaveDiary({
      ...currentEntry,
      ...partial,
      date: dateKey,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleFilesSelected = async (files: FileList | null, forceCurrentDate = false) => {
    if (!files || files.length === 0) return;
    const items: { dateKey: string; image: DiaryImage }[] = [];

    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const detected = await detectImageDate(file);
        const dataUrl = await compressImageToDataUrl(file);
        const assignedDate = forceCurrentDate ? dateKey : detected.date;
        items.push({
          dateKey: assignedDate,
          image: {
            id: generateId('img'),
            name: file.name,
            dataUrl,
            detectedDate: detected.date,
            dateSource: forceCurrentDate ? 'manual' : detected.source,
          },
        });
      } catch (err) {
        console.error('Image process error:', err);
      }
    }

    if (items.length === 0) return;
    const result = onAddImagesAutoDated(items);
    const dateList = result.targetDates.join('、');
    let msg = `已归档 ${result.added} 张图片至 ${dateList}`;
    if (result.skipped > 0) {
      msg += `（${result.skipped} 张超出每日 4 张上限）`;
    }
    showToast(msg);
    if (result.targetDates.length === 1 && result.targetDates[0] !== dateKey) {
      onSelectDate(parseDateKey(result.targetDates[0]));
    }
  };

  const removeImage = (imgId: string) => {
    patchEntry({
      images: currentEntry.images.filter((img) => img.id !== imgId),
    });
  };

  const handleAIRefine = async () => {
    if (!currentEntry.rawContent.trim()) {
      showToast('请先写下原稿，再进行 AI 整理');
      return;
    }
    setAiLoading('refine');
    try {
      const refined = await refineDiaryWithLLM(llmConfig, currentEntry.rawContent, dateKey);
      patchEntry({
        refinedContent: refined,
        displayMode: currentEntry.displayMode === 'raw' ? 'both' : currentEntry.displayMode,
      });
      showToast('AI 整理完成，已保留原稿');
    } catch (err: unknown) {
      showToast(`整理失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setAiLoading(null);
    }
  };

  const handleAIExtractTasks = async () => {
    const sourceText = currentEntry.rawContent.trim() || currentEntry.refinedContent.trim();
    if (!sourceText) {
      showToast('当前日记为空');
      return;
    }
    setAiLoading('extract');
    try {
      const titles = await extractTasksFromDiaryWithLLM(llmConfig, sourceText, dateKey);
      if (titles.length === 0) {
        showToast('未发现需要提取的新待办');
      } else {
        onAddExtractedTasks(titles, dateKey);
        showToast(`已提取 ${titles.length} 条待办至 ${dateKey}`);
      }
    } catch (err: unknown) {
      showToast(`提取失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setAiLoading(null);
    }
  };

  const handleAIAnalyze = async () => {
    setAiLoading('analyze');
    try {
      const report = await analyzeDiaryAndTasksWithLLM(llmConfig, tasks, diaries);
      setAnalysisResult(report);
    } catch (err: unknown) {
      showToast(`分析失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setAiLoading(null);
    }
  };

  const sortedDiaryDates = Object.values(diaries)
    .filter((d) => d.title || d.rawContent || d.refinedContent || d.images.length > 0)
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="flex-1 flex h-full overflow-hidden text-[var(--ink-primary)]">
      {/* Left: Diary directory */}
      <div className="w-[186px] shrink-0 border-r border-[var(--paper-border)] bg-[var(--paper-bar)]/70 flex flex-col overflow-hidden">
        <div className="p-2.5 border-b border-[var(--paper-border)] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[var(--ink-primary)] flex items-center gap-1.5">
              <BookHeart className="w-3.5 h-3.5 text-[var(--accent)]" />
              手账目录
            </span>
            <span className="text-[10.5px] font-numeral text-[var(--ink-muted)]">
              {sortedDiaryDates.length} 篇
            </span>
          </div>

          <label className="w-full py-1.5 px-2 rounded-lg bg-[var(--chip-bg)] border border-dashed border-[var(--accent)]/50 hover:bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer transition-colors">
            <ImagePlus className="w-3.5 h-3.5" />
            <span>批量导图归档</span>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                handleFilesSelected(e.target.files, false);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              const filled = onFillEmptyDiaries(dateKey);
              showToast(filled ? `已从日历补齐 ${filled} 篇日记` : '暂无可从日历补齐的空日记');
            }}
            className="w-full py-1.5 px-2 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] text-[var(--ink-primary)] text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer hover:bg-[var(--paper-hover)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          >
            <Calendar aria-hidden="true" className="w-3.5 h-3.5" />
            从日历补齐空日记
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {sortedDiaryDates.length === 0 ? (
            <div className="py-10 text-center text-[11px] text-[var(--ink-muted)]">暂无日记</div>
          ) : (
            sortedDiaryDates.map((item) => {
              const active = item.date === dateKey;
              return (
                <button
                  key={item.date}
                  onClick={() => onSelectDate(parseDateKey(item.date))}
                  className={`w-full text-left p-2 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--paper-card)] border-[var(--accent)]/60 shadow-2xs'
                      : 'bg-transparent border-transparent hover:bg-[var(--paper-hover)]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold font-numeral text-[var(--accent)]">
                      {item.date}
                    </span>
                    {item.images.length > 0 && (
                      <span className="text-[10px] text-[var(--ink-muted)]">
                        {item.images.length}图
                      </span>
                    )}
                  </div>
                  <div className="text-[12px] text-[var(--ink-primary)] truncate mt-0.5 font-medium">
                    {item.title || '无题手账'}
                  </div>
                  <div className="text-[10.5px] text-[var(--ink-muted)] truncate mt-0.5">
                    {item.rawContent || item.refinedContent || '（仅图片）'}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Journal Entry Editor */}
      <div className="flex-1 flex flex-col h-full overflow-hidden">
        {/* Top Bar */}
        <div className="px-4 py-2 border-b border-[var(--paper-border)] bg-[var(--paper-bar)]/65 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-0.5 bg-[var(--chip-bg)] p-0.5 rounded-lg border border-[var(--paper-border)]">
              <button
                onClick={() => onSelectDate(addDays(selectedDate, -1))}
                className="w-6 h-6 rounded flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-card)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onSelectDate(new Date())}
                className="px-2 h-6 rounded text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--paper-card)] cursor-pointer"
              >
                今天
              </button>
              <button
                onClick={() => onSelectDate(addDays(selectedDate, 1))}
                className="w-6 h-6 rounded flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-card)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="text-[13.5px] font-semibold text-[var(--ink-primary)] flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span className="font-numeral">{dateKey}</span>
              <span className="text-[11px] font-normal text-[var(--ink-secondary)]">
                {getWeekdayName(selectedDate)} · {lunar.lunarFullText}
              </span>
            </div>
          </div>

          {/* AI Action Buttons */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              disabled={aiLoading !== null}
              onClick={handleAIRefine}
              className="h-7 px-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white text-[11.5px] font-medium flex items-center gap-1 transition-colors cursor-pointer"
            >
              {aiLoading === 'refine' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
              <span>AI 整理</span>
            </button>

            <button
              disabled={aiLoading !== null}
              onClick={handleAIExtractTasks}
              className="h-7 px-2.5 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] hover:border-[var(--accent)] text-[var(--ink-primary)] text-[11.5px] flex items-center gap-1 transition-colors cursor-pointer"
            >
              {aiLoading === 'extract' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ListPlus className="w-3.5 h-3.5 text-[var(--accent)]" />
              )}
              <span>提取待办</span>
            </button>

            <button
              disabled={aiLoading !== null}
              onClick={handleAIAnalyze}
              className="h-7 px-2.5 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] hover:border-[var(--accent)] text-[var(--ink-primary)] text-[11.5px] flex items-center gap-1 transition-colors cursor-pointer"
            >
              {aiLoading === 'analyze' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <BarChart3 className="w-3.5 h-3.5 text-[#60A5FA]" />
              )}
              <span>复盘分析</span>
            </button>

            <button
              onClick={onOpenLLMSettings}
              title="AI 模型设置"
              className="h-7 w-7 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] hover:border-[var(--accent)] text-[var(--accent)] flex items-center justify-center transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Status Toast */}
        {statusMsg && (
          <div className="anim-popover mx-4 mt-2.5 px-3 py-1.5 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent)]/40 text-[var(--ink-primary)] text-[12px] flex items-center justify-between shrink-0">
            <span role="status">{statusMsg}</span>
            <button type="button" aria-label="关闭提示" onClick={() => setStatusMsg(null)} className="cursor-pointer opacity-70 hover:opacity-100">
              <X aria-hidden="true" className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Journal Content Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {analysisResult && (
            <div className="anim-view rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/35 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-semibold text-[var(--accent)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  AI 复盘洞察
                </span>
                <button
                  onClick={() => setAnalysisResult(null)}
                  className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-[12.5px] text-[var(--ink-primary)] whitespace-pre-wrap leading-relaxed font-diary-refined">
                {analysisResult}
              </div>
            </div>
          )}

          {/* Title + Dual-Font Editor Card */}
          <div className="paper-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[var(--paper-border-soft)] pb-2.5">
              <input
                type="text"
                value={currentEntry.title}
                onChange={(e) => patchEntry({ title: e.target.value })}
                placeholder="写下今日标题..."
                className="flex-1 min-w-[160px] text-[16.5px] font-semibold bg-transparent focus:outline-none text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] font-diary-raw"
              />

              <div className="flex items-center p-0.5 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] text-[11px]">
                {(
                  [
                    { id: 'both', label: '对照' },
                    { id: 'raw', label: '原稿' },
                    { id: 'refined', label: '整理稿' },
                  ] as { id: DiaryDisplayMode; label: string }[]
                ).map((mode) => (
                  <button
                    key={mode.id}
                    onClick={() => patchEntry({ displayMode: mode.id })}
                    className={`px-2.5 py-0.5 rounded-md transition-all cursor-pointer ${
                      currentEntry.displayMode === mode.id
                        ? 'bg-[var(--paper-card)] text-[var(--accent)] font-medium shadow-2xs'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              className={`grid gap-3 ${
                currentEntry.displayMode === 'both' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {(currentEntry.displayMode === 'both' || currentEntry.displayMode === 'raw') && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-medium">
                      手写原稿 · 楷体
                    </span>
                    <span className="font-numeral text-[var(--ink-muted)]">
                      {currentEntry.rawContent.length} 字
                    </span>
                  </div>
                  <textarea
                    rows={8}
                    value={currentEntry.rawContent}
                    onChange={(e) => patchEntry({ rawContent: e.target.value })}
                    placeholder="随手记录今天发生的事..."
                    className="w-full rounded-xl bg-[var(--chip-bg)] border border-[var(--paper-border)] px-3 py-2 text-[14.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)] resize-none journal-lines font-diary-raw"
                  />
                </div>
              )}

              {(currentEntry.displayMode === 'both' || currentEntry.displayMode === 'refined') && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="px-2 py-0.5 rounded-full bg-[#60A5FA]/15 text-[#60A5FA] font-medium">
                      AI 整理稿 · 黑体
                    </span>
                    <span className="font-numeral text-[var(--ink-muted)]">
                      {currentEntry.refinedContent.length} 字
                    </span>
                  </div>
                  <textarea
                    rows={8}
                    value={currentEntry.refinedContent}
                    onChange={(e) => patchEntry({ refinedContent: e.target.value })}
                    placeholder="点击「AI 整理」自动润色，或在此直接编辑..."
                    className="w-full rounded-xl bg-[var(--chip-bg)] border border-[var(--paper-border)] px-3 py-2 text-[13px] leading-relaxed text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[#60A5FA] resize-none font-diary-refined"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Photo Gallery (Max 4 per day) */}
          <div className="paper-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-baseline gap-2">
                <span className="text-[13px] font-semibold text-[var(--ink-primary)]">
                  当日照片
                </span>
                <span className="text-[11px] font-numeral text-[var(--ink-muted)]">
                  {currentEntry.images.length} / 4
                </span>
              </div>

              <div className="flex items-center gap-2">
                <label className="px-2.5 py-1 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] hover:border-[var(--accent)] text-[var(--ink-primary)] text-[11.5px] font-medium flex items-center gap-1 cursor-pointer transition-colors">
                  <ImagePlus className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>识别日期导入</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => {
                      handleFilesSelected(e.target.files, false);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>

                {currentEntry.images.length < 4 && (
                  <label className="px-2.5 py-1 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[11.5px] font-medium flex items-center gap-1 cursor-pointer transition-colors">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>贴到今天</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => {
                        handleFilesSelected(e.target.files, true);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            {currentEntry.images.length === 0 ? (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFilesSelected(e.dataTransfer.files, false);
                }}
                className="h-24 rounded-xl border border-dashed border-[var(--paper-border)] bg-[var(--chip-bg)] flex flex-col items-center justify-center text-[var(--ink-muted)] text-[11.5px] hover:border-[var(--accent)]/60 transition-colors"
              >
                <ImagePlus className="w-4.5 h-4.5 mb-1 text-[var(--accent)]/80" />
                <span>拖入照片，自动按日期归档（每日最多 4 张）</span>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {currentEntry.images.map((img) => (
                  <div
                    key={img.id}
                    className="group relative rounded-xl overflow-hidden border border-[var(--paper-border)] bg-[var(--chip-bg)] aspect-square"
                  >
                    <img
                      src={img.dataUrl}
                      alt={img.name}
                      onClick={() => setPreviewImg(img.dataUrl)}
                      className="w-full h-full object-cover cursor-pointer transition-transform duration-200 group-hover:scale-105"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2 py-1 text-[10px] text-white/95 truncate">
                      {DATE_SOURCE_LABELS[img.dateSource]} · {img.detectedDate}
                    </div>
                    <button
                      onClick={() => removeImage(img.id)}
                      title="移除"
                      className="opacity-0 group-hover:opacity-100 absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-[#F43F5E] transition-opacity cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Lightbox Image Preview */}
      {previewImg && (
        <div
          onClick={() => setPreviewImg(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6 cursor-pointer"
        >
          <img
            src={previewImg}
            alt="预览"
            className="anim-modal max-w-full max-h-full rounded-xl shadow-2xl border border-white/15"
          />
        </div>
      )}
    </div>
  );
};
