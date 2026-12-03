import React, { useState, useEffect } from 'react';
import { X, Sparkles, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { LLMConfig } from '../types';
import { testLLMConnection } from '../utils/llm';

interface LLMSettingsModalProps {
  open: boolean;
  config: LLMConfig;
  onSave: (config: LLMConfig) => void;
  onClose: () => void;
}

const PRESETS = [
  {
    name: 'Ollama 本地模型',
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen2.5:7b',
  },
  {
    name: 'DeepSeek 官方',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  {
    name: 'OpenAI 兼容接口',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
];

export const LLMSettingsModal: React.FC<LLMSettingsModalProps> = ({
  open,
  config,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<LLMConfig>(config);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setDraft(config);
    setTestResult(null);
  }, [config, open]);

  if (!open) return null;

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const reply = await testLLMConnection(draft);
      setTestResult({ ok: true, text: `连接成功！模型回复：${reply.slice(0, 50)}` });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setTestResult({ ok: false, text: msg });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#3A3229]/30 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#FFFDF7] border border-[#DFD2BA] shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E5DAC7] bg-[#F3ECDA] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#C86D51]" />
            <span className="text-[14px] font-semibold text-[#3A3229]">
              本地 / 自定义 LLM 配置
            </span>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[#7A6D5E] hover:bg-[#E7DCC6] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-4 space-y-3.5 text-[12.5px]">
          {/* Quick Presets */}
          <div>
            <div className="text-[11px] text-[#8D7F6F] mb-1.5">快速填充常用预设</div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {PRESETS.map((p) => (
                <button
                  type="button"
                  key={p.name}
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      baseUrl: p.baseUrl,
                      model: p.model,
                    }))
                  }
                  className="px-2.5 py-1 rounded-lg bg-[#F3ECDA] hover:bg-[#E8DEC8] text-[#5C5043] text-[11.5px] cursor-pointer"
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[#5C5043] font-medium block">Base URL（OpenAI 兼容地址）</label>
            <input
              type="text"
              value={draft.baseUrl}
              onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
              placeholder="例如 http://localhost:11434/v1 或 https://api.openai.com/v1"
              className="w-full px-3 py-2 rounded-xl bg-[#F9F4E1] border border-[#E2D6BE] focus:outline-none focus:border-[#C86D51] text-[#3A3229]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[#5C5043] font-medium block">
              API Key <span className="text-[11px] text-[#9A8C7B] font-normal">（本地 Ollama 可留空）</span>
            </label>
            <input
              type="password"
              value={draft.apiKey}
              onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
              placeholder="sk-..."
              className="w-full px-3 py-2 rounded-xl bg-[#F9F4E1] border border-[#E2D6BE] focus:outline-none focus:border-[#C86D51] text-[#3A3229]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[#5C5043] font-medium block">模型名称（Model）</label>
            <input
              type="text"
              value={draft.model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              placeholder="例如 gpt-4o-mini / deepseek-chat / qwen2.5:7b"
              className="w-full px-3 py-2 rounded-xl bg-[#F9F4E1] border border-[#E2D6BE] focus:outline-none focus:border-[#C86D51] text-[#3A3229]"
            />
          </div>

          {testResult && (
            <div
              className={`p-2.5 rounded-xl text-[12px] flex items-start gap-2 ${
                testResult.ok
                  ? 'bg-[#E9F2EA] text-[#3D6B47]'
                  : 'bg-[#F9E6E2] text-[#A93E2F]'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span className="break-all">{testResult.text}</span>
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              disabled={testing}
              onClick={handleTest}
              className="px-3 py-1.5 rounded-lg bg-[#F3ECDA] hover:bg-[#E8DEC8] text-[#5C5043] flex items-center gap-1.5 cursor-pointer"
            >
              {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>测试连接</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg text-[#7A6D5E] hover:bg-[#F3ECDA] cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[#C86D51] hover:bg-[#B85E42] text-[#FFFDF9] font-medium cursor-pointer"
              >
                保存配置
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
