import React, { useMemo, useRef, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  Loader2,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { ChatMessage, ProposedAgentAction, ShopState } from "../types";
import { useI18n } from "../i18n/translations";
import { buildStandaloneAgentHtml } from "../utils/exportAgentHtml";
import { downloadTextFile } from "../utils/storage";

interface AgentViewProps {
  state: ShopState;
  messages: ChatMessage[];
  onAddMessage: (msg: ChatMessage) => void;
  onApplyAction: (messageId: string, action: ProposedAgentAction) => void;
  onClearChat: () => void;
}

export function AgentView({
  state,
  messages,
  onAddMessage,
  onApplyAction,
  onClearChat,
}: AgentViewProps) {
  const { lang, t } = useI18n();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [showHtmlModal, setShowHtmlModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const standaloneHtml = useMemo(() => buildStandaloneAgentHtml(state, lang), [state, lang]);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: "user",
      text: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    onAddMessage(userMsg);
    setInput("");
    setLoading(true);

    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    });

    try {
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          language: lang,
          history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
          snapshot: {
            shopName: state.shopName,
            currency: state.currency,
            currentPeriod: state.currentPeriod,
            employees: state.employees,
            inventory: state.inventory,
            payroll: state.payroll,
            suppliers: state.suppliers,
          },
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        onAddMessage({
          id: `msg-${Date.now()}-e`,
          role: "assistant",
          text: data.error || "Unable to reach the AI shop agent right now.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          error: true,
        });
      } else {
        onAddMessage({
          id: `msg-${Date.now()}-a`,
          role: "assistant",
          text: data.reply || "Completed.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          toolsUsed: Array.isArray(data.toolsUsed) ? data.toolsUsed : [],
          proposedActions: Array.isArray(data.proposedActions) ? data.proposedActions : [],
        });
      }
    } catch {
      onAddMessage({
        id: `msg-${Date.now()}-e`,
        role: "assistant",
        text: "Network error while contacting the shop agent endpoint.",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        error: true,
      });
    } finally {
      setLoading(false);
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
      });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const handleDownloadHtml = () => {
    downloadTextFile(
      "loomledger-ai-agent.html",
      standaloneHtml,
      "text/html;charset=utf-8"
    );
  };

  const handleCopyHtml = async () => {
    try {
      await navigator.clipboard.writeText(standaloneHtml);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Agent Conversation Panel */}
      <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col h-[calc(100vh-165px)] min-h-[540px] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{t.agent.title}</h3>
            <p className="text-xs text-slate-500">{t.agent.subtitle}</p>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t.agent.clearBtn}
            </button>
          )}
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="py-10 px-4 max-w-lg mx-auto text-center space-y-3">
              <h4 className="text-base font-semibold text-slate-900">
                {t.agent.emptyHeading} {state.shopName}
              </h4>
              <p className="text-sm text-slate-600 leading-relaxed">{t.agent.emptyBody}</p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === "user"
                      ? "bg-[#1E3A5F] text-white"
                      : msg.error
                      ? "bg-red-50 text-red-800 border border-red-200"
                      : "bg-slate-50 text-slate-800 border border-slate-200"
                  }`}
                >
                  {msg.text}
                </div>

                {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                  <div className="mt-1 text-[11px] font-mono text-slate-400">
                    {t.agent.checkedPrefix}: {msg.toolsUsed.join(" · ")}
                  </div>
                )}

                {msg.proposedActions && msg.proposedActions.length > 0 && (
                  <div className="mt-2.5 w-full max-w-[88%] space-y-2">
                    {msg.proposedActions.map((action) => (
                      <div
                        key={action.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900">
                            {action.title}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">{action.summary}</div>
                        </div>
                        {action.applied ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                            <Check className="w-3.5 h-3.5" />
                            {t.agent.applied}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onApplyAction(msg.id, action)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {t.agent.applyUpdate}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-1 text-[11px] text-slate-400">{msg.timestamp}</div>
              </div>
            ))
          )}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#1E3A5F]" />
              {t.agent.reviewing}
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-4 border-t border-slate-200 bg-slate-50/50 flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.agent.inputPlaceholder}
            disabled={loading}
            className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F] disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {t.agent.sendBtn}
          </button>
        </form>
      </section>

      {/* Right Rail: Quick Prompts & Standalone Offline HTML Agent */}
      <aside className="lg:col-span-4 space-y-5">
        <section className="bg-white border border-slate-200 rounded-xl p-5">
          <h4 className="text-sm font-semibold text-slate-900">{t.agent.quickPromptsTitle}</h4>
          <p className="text-xs text-slate-500 mt-0.5 mb-3">{t.agent.quickPromptsSub}</p>
          <div className="space-y-2">
            {t.agent.prompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={loading}
                onClick={() => void sendPrompt(prompt)}
                className="w-full text-left px-3 py-2.5 text-xs text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">{t.agent.standaloneTitle}</h4>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">{t.agent.standaloneBody}</p>
          </div>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {t.agent.downloadHtmlBtn}
            </button>
            <button
              type="button"
              onClick={() => setShowHtmlModal(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5" />
              {t.agent.previewHtmlBtn}
            </button>
          </div>
        </section>
      </aside>

      {/* Preview / Copy HTML Modal */}
      {showHtmlModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[88vh] flex flex-col shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  loomledger-ai-agent.html
                </h3>
                <p className="text-xs text-slate-500">
                  {state.employees.length} · {state.inventory.length} SKUs · {state.currentPeriod}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyHtml()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copied ? t.agent.copied : t.agent.copySource}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadHtml}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-md cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t.agent.download}
                </button>
                <button
                  type="button"
                  onClick={() => setShowHtmlModal(false)}
                  aria-label={t.payroll.close}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-950 p-4">
              <pre className="text-xs font-mono text-slate-200 whitespace-pre-wrap break-all leading-relaxed">
                {standaloneHtml}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
