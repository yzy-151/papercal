import React, { useState, useMemo } from 'react';
import { X, Upload, Download, Copy, Check, FileText } from 'lucide-react';
import { DiaryEntry, TaskItem, TaskList } from '../types';
import {
  exportTimelineText,
  materializeParsedTasks,
  parseTimelineText,
} from '../utils/timeline';

interface TimelineModalProps {
  open: boolean;
  onClose: () => void;
  tasks: TaskItem[];
  diaries: Record<string, DiaryEntry>;
  lists: TaskList[];
  onImportTasks: (newTasks: TaskItem[]) => void;
}

const SAMPLE_TIMELINE = `## 2026-12-03
- [ ] 09:30 完成本周总结
- [x] 整理桌面日历`;

export const TimelineModal: React.FC<TimelineModalProps> = ({
  open,
  onClose,
  tasks,
  diaries,
  lists,
  onImportTasks,
}) => {
  const [tab, setTab] = useState<'import' | 'export'>('import');
  const [importText, setImportText] = useState('');
  const [targetListId, setTargetListId] = useState(lists[0]?.id || 'daily');
  const [includeDiaries, setIncludeDiaries] = useState(true);
  const [copied, setCopied] = useState(false);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  const parsed = useMemo(
    () => parseTimelineText(importText, targetListId),
    [importText, targetListId]
  );

  const exportedText = useMemo(
    () => exportTimelineText(tasks, diaries, includeDiaries),
    [tasks, diaries, includeDiaries]
  );

  if (!open) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setImportText(String(reader.result || ''));
      setImportSuccess(null);
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleConfirmImport = () => {
    if (parsed.tasks.length === 0) return;
    const materialized = materializeParsedTasks(parsed.tasks);
    onImportTasks(materialized);
    setImportSuccess(`已导入 ${materialized.length} 条记录（${parsed.datesCount} 天）`);
    setImportText('');
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(exportedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([exportedText], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `纸笺日历-时间线-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="anim-modal w-full max-w-xl rounded-2xl glass-modal overflow-hidden flex flex-col max-h-[85vh] text-[var(--ink-primary)]"
      >
        <div className="px-4 py-3 border-b border-[var(--paper-border)] bg-[var(--paper-bar)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[var(--accent)]" />
            <span className="text-[14px] font-semibold">时间线导入 / 导出</span>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--paper-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 pt-3 flex items-center gap-2">
          <button
            onClick={() => setTab('import')}
            className={`px-3 py-1.5 rounded-lg text-[12px] font-medium flex items-center gap-1.5 cursor-pointer ${
              tab === 'import'
                ? 'bg-[var(--accent)] text-white'
                : 'bg-[var(--chip-bg)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>批量导入</span>
          </button>
          <button
            onClick={() => setTab('export')}
            className={`px-3 py-1.5 rounded-lg text-[12px] font-medium flex items-center gap-1.5 cursor-pointer ${
              tab === 'export'
                ? 'bg-[var(--accent)] text-white'
                : 'bg-[var(--chip-bg)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>导出日志</span>
          </button>
        </div>

        <div className="p-4 flex-1 overflow-y-auto space-y-3">
          {tab === 'import' ? (
            <>
              <div className="flex items-center justify-between flex-wrap gap-2 text-[12px] text-[var(--ink-secondary)]">
                <div className="flex items-center gap-2">
                  <span>清单</span>
                  <select
                    value={targetListId}
                    onChange={(e) => setTargetListId(e.target.value)}
                    className="px-2 py-1 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] text-[var(--ink-primary)]"
                  >
                    {lists.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setImportText(SAMPLE_TIMELINE)}
                    className="text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    示例格式
                  </button>
                  <label className="px-2.5 py-1 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] text-[var(--ink-primary)] hover:border-[var(--accent)] cursor-pointer">
                    选择文件
                    <input
                      type="file"
                      accept=".txt,.md,.markdown"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <textarea
                rows={10}
                value={importText}
                onChange={(e) => {
                  setImportText(e.target.value);
                  setImportSuccess(null);
                }}
                placeholder={`## 2026-12-03\n- [ ] 待办事项\n- [x] 已完成事项`}
                className="w-full rounded-xl bg-[var(--chip-bg)] border border-[var(--paper-border)] p-3 text-[12px] font-mono text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)] resize-none"
              />

              <div className="flex items-center justify-between">
                <div className="text-[12px] text-[var(--ink-secondary)]">
                  {importSuccess ? (
                    <span className="text-[var(--accent)] font-medium">{importSuccess}</span>
                  ) : (
                    <span>
                      识别 {parsed.datesCount} 天 · {parsed.tasks.length} 条
                    </span>
                  )}
                </div>
                <button
                  disabled={parsed.tasks.length === 0}
                  onClick={handleConfirmImport}
                  className="px-4 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-45 text-white text-[12px] font-medium cursor-pointer"
                >
                  确认导入
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between text-[12px] text-[var(--ink-secondary)]">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeDiaries}
                    onChange={(e) => setIncludeDiaries(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  <span>包含日记</span>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopy}
                    className="px-2.5 py-1 rounded-lg bg-[var(--chip-bg)] border border-[var(--paper-border)] text-[var(--ink-primary)] flex items-center gap-1 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-[var(--accent)]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? '已复制' : '复制'}</span>
                  </button>
                  <button
                    onClick={handleDownload}
                    className="px-3 py-1 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>下载 .md</span>
                  </button>
                </div>
              </div>

              <textarea
                readOnly
                rows={12}
                value={exportedText}
                className="w-full rounded-xl bg-[var(--chip-bg)] border border-[var(--paper-border)] p-3 text-[12px] font-mono text-[var(--ink-primary)] focus:outline-none resize-none"
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
};
