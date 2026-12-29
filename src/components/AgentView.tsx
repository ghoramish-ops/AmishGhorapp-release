import React, { useRef, useState, useEffect, useMemo } from "react";
import {
  AlertTriangle,
  Bot,
  Check,
  Coins,
  Download,
  Info,
  Loader2,
  Mic,
  MicOff,
  Package,
  Send,
  Settings2,
  Shirt,
  Trash2,
  TrendingUp,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  AssistantSettings,
  ChatMessage,
  ProposedAgentAction,
  ShopState,
} from "../types";
import { useI18n } from "../i18n/translations";
import {
  askBusinessAssistant,
  OllamaConnectionResult,
  testOllamaConnection,
} from "../utils/assistantEngine";

interface AgentViewProps {
  state: ShopState;
  messages: ChatMessage[];
  assistantSettings: AssistantSettings;
  onUpdateAssistantSettings: (next: AssistantSettings) => void;
  onAddMessage: (msg: ChatMessage) => void;
  onApplyAction: (messageId: string, action: ProposedAgentAction) => void;
  onDismissAction: (messageId: string, actionId: string) => void;
  onClearChat: () => void;
  onDownloadStandaloneHtml: () => void;
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
}

interface SpeechRecognitionResultEvent extends Event {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
    };
  };
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
}

export function AgentView({
  state,
  messages,
  assistantSettings,
  onUpdateAssistantSettings,
  onAddMessage,
  onApplyAction,
  onDismissAction,
  onClearChat,
  onDownloadStandaloneHtml,
}: AgentViewProps) {
  const { lang, t } = useI18n();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);

  // Config modal local form state
  const [draftSettings, setDraftSettings] = useState<AssistantSettings>(assistantSettings);
  const [testingOllama, setTestingOllama] = useState(false);
  const [ollamaTestResult, setOllamaTestResult] = useState<OllamaConnectionResult | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    setDraftSettings(assistantSettings);
  }, [assistantSettings]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, loading]);

  useEffect(() => {
    return () => {
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const showTempNotice = (msg: string) => {
    setVoiceNotice(msg);
    window.setTimeout(() => {
      setVoiceNotice((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading || !assistantSettings.enabled) return;

    if ("speechSynthesis" in window && speakingMessageId) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
    }

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: "user",
      text: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    onAddMessage(userMsg);
    setInput("");
    setLoading(true);

    try {
      const reply = await askBusinessAssistant(
        trimmed,
        state,
        messages,
        lang,
        assistantSettings
      );
      onAddMessage({
        id: `msg-${Date.now()}-a`,
        role: "assistant",
        text: reply.text,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        source: reply.source,
        toolsUsed: reply.toolsUsed,
        proposedActions: reply.proposedActions,
      });
    } catch {
      onAddMessage({
        id: `msg-${Date.now()}-e`,
        role: "assistant",
        text:
          lang === "bn"
            ? "অফলাইন অ্যাসিস্ট্যান্ট চালু করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।"
            : "Unable to process request locally. Please try again.",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        error: true,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const toggleVoiceInput = () => {
    const SpeechRecognition =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance })
        .webkitSpeechRecognition;

    if (!SpeechRecognition) {
      showTempNotice(t.agent.speechNotSupported);
      return;
    }

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.lang = lang === "bn" ? "bn-BD" : "en-US";
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => setIsListening(true);
      recognition.onresult = (event: SpeechRecognitionResultEvent) => {
        const transcript = event.results[0]?.[0]?.transcript || "";
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
        setIsListening(false);
      };
      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleSpeak = (messageId: string, text: string) => {
    if (!("speechSynthesis" in window)) {
      showTempNotice(
        lang === "bn"
          ? "আপনার ব্রাউজারে ভয়েস স্পিকার নেই।"
          : "Speech playback is not supported on this device."
      );
      return;
    }

    if (speakingMessageId === messageId) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
      return;
    }

    window.speechSynthesis.cancel();

    const cleanText = text
      .replace(/[#*_`~]/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/^[-+*]\s+/gm, "")
      .replace(/\n+/g, " ");

    const utterance = new SpeechSynthesisUtterance(cleanText);
    const voices = window.speechSynthesis.getVoices();
    const isBengali = lang === "bn" || /[\u0980-\u09FF]/.test(cleanText);

    if (isBengali) {
      const bnVoice = voices.find((v) => v.lang.toLowerCase().includes("bn"));
      if (bnVoice) utterance.voice = bnVoice;
      utterance.lang = "bn-BD";
    } else {
      const enVoice = voices.find((v) => v.lang.toLowerCase().startsWith("en"));
      if (enVoice) utterance.voice = enVoice;
      utterance.lang = "en-US";
    }

    utterance.rate = 0.95;
    utterance.onend = () => setSpeakingMessageId(null);
    utterance.onerror = () => setSpeakingMessageId(null);

    setSpeakingMessageId(messageId);
    window.speechSynthesis.speak(utterance);
  };

  const handleTestOllama = async () => {
    setTestingOllama(true);
    setOllamaTestResult(null);
    const res = await testOllamaConnection(draftSettings.ollamaUrl);
    setOllamaTestResult(res);
    setTestingOllama(false);
  };

  const easyActionTiles = useMemo(() => {
    if (lang === "bn") {
      return [
        {
          id: "att",
          icon: Users,
          bg: "bg-blue-50 border-blue-200 text-blue-900 hover:bg-blue-100",
          iconBg: "bg-blue-600 text-white",
          label: "আজকের হাজিরা",
          sub: "কারা অনুপস্থিত?",
          query: "আজকে কোন কর্মচারী অনুপস্থিত বা ছুটিতে আছেন?",
        },
        {
          id: "stock",
          icon: Shirt,
          bg: "bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100",
          iconBg: "bg-emerald-600 text-white",
          label: "দোকানের সব মাল",
          sub: "মোট জামা ও মূল্য",
          query: "দোকানে মোট কত পিস পোশাক রয়েছে এবং ক্যাটাগরি অনুযায়ী স্টকের হিসাব দেখাও।",
        },
        {
          id: "low",
          icon: AlertTriangle,
          bg: "bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100",
          iconBg: "bg-amber-600 text-white",
          label: "শেষ হওয়া সাইজ",
          sub: "কম স্টক সতর্কতা",
          query: "কোন কোন পোশাকের নির্দিষ্ট সাইজ শেষ হয়ে গেছে বা কম স্টকে আছে?",
        },
        {
          id: "pay",
          icon: Coins,
          bg: "bg-purple-50 border-purple-200 text-purple-900 hover:bg-purple-100",
          iconBg: "bg-purple-600 text-white",
          label: "চলতি মাসের বেতন",
          sub: "মোট প্রদেয় মজুরি",
          query: "চলতি মাসের বেতন-ভাতার সারসংক্ষেপ ও মোট হিসাব দেখাও।",
        },
        {
          id: "po",
          icon: Package,
          bg: "bg-indigo-50 border-indigo-200 text-indigo-900 hover:bg-indigo-100",
          iconBg: "bg-indigo-600 text-white",
          label: "সাপ্লায়ার ও অর্ডার",
          sub: "ক্রয় অর্ডার তালিকা",
          query: "সাপ্লায়ার তালিকা ও চলমান ক্রয় অর্ডার (PO) দেখাও।",
        },
        {
          id: "top",
          icon: TrendingUp,
          bg: "bg-teal-50 border-teal-200 text-teal-900 hover:bg-teal-100",
          iconBg: "bg-teal-600 text-white",
          label: "বিক্রয় ও রিপোর্ট",
          sub: "শীর্ষ বিক্রয়কর্মী",
          query: "দোকানের শীর্ষ বিক্রয়কর্মী কারা এবং সাম্প্রতিক বিক্রয় কত?",
        },
      ];
    }
    return [
      {
        id: "att",
        icon: Users,
        bg: "bg-blue-50 border-blue-200 text-blue-900 hover:bg-blue-100",
        iconBg: "bg-blue-600 text-white",
        label: "Today's Attendance",
        sub: "Who is absent?",
        query: "Who is absent or on leave today?",
      },
      {
        id: "stock",
        icon: Shirt,
        bg: "bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100",
        iconBg: "bg-emerald-600 text-white",
        label: "Garment Stock",
        sub: "Total units & value",
        query: "Summarize total garment inventory units, retail valuation, and categories.",
      },
      {
        id: "low",
        icon: AlertTriangle,
        bg: "bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100",
        iconBg: "bg-amber-600 text-white",
        label: "Low Stock Alert",
        sub: "Sold-out sizes",
        query: "Which garments are low stock or sold out in specific sizes?",
      },
      {
        id: "pay",
        icon: Coins,
        bg: "bg-purple-50 border-purple-200 text-purple-900 hover:bg-purple-100",
        iconBg: "bg-purple-600 text-white",
        label: "Monthly Payroll",
        sub: "Salary & payouts",
        query: "Summarize payroll totals and draft payouts.",
      },
      {
        id: "po",
        icon: Package,
        bg: "bg-indigo-50 border-indigo-200 text-indigo-900 hover:bg-indigo-100",
        iconBg: "bg-indigo-600 text-white",
        label: "Suppliers & POs",
        sub: "Active deliveries",
        query: "List suppliers and active purchase orders.",
      },
      {
        id: "top",
        icon: TrendingUp,
        bg: "bg-teal-50 border-teal-200 text-teal-900 hover:bg-teal-100",
        iconBg: "bg-teal-600 text-white",
        label: "Top Floor Sales",
        sub: "Sellers & commission",
        query: "Who are our top sales staff and what commission have they earned?",
      },
    ];
  }, [lang]);

  const getSourceLabel = (source?: ChatMessage["source"]) => {
    if (source === "ollama") return t.agent.modeOllama;
    if (source === "ollama-fallback") return t.agent.modeFallback;
    return t.agent.modeRules;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Offline Business Assistant Panel */}
      <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col h-[calc(100vh-165px)] min-h-[580px] overflow-hidden shadow-sm">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900">{t.agent.title}</h3>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                  assistantSettings.ollamaEnabled
                    ? "bg-amber-100 text-amber-800"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {assistantSettings.ollamaEnabled ? t.agent.modeOllama : t.agent.modeRules}
              </span>
            </div>
            <p className="text-xs text-slate-500">{t.agent.subtitle}</p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={onDownloadStandaloneHtml}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              title={t.agent.downloadHtmlBtn}
            >
              <Download className="w-3.5 h-3.5" />
              {t.agent.downloadStandaloneBtn}
            </button>
            <button
              type="button"
              onClick={() => {
                setOllamaTestResult(null);
                setShowConfigModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              {t.agent.settingsBtn}
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t.agent.clearBtn}
              </button>
            )}
          </div>
        </div>

        {/* Transparent Rule-Based vs Local LLM Disclosure */}
        <div className="px-5 py-2 bg-slate-50 border-b border-slate-200 flex items-center gap-2 text-[11.5px] text-slate-600">
          <Info className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>{t.agent.offlineDisclosure}</span>
        </div>

        {voiceNotice && (
          <div className="px-5 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-800">
            {voiceNotice}
          </div>
        )}

        {/* Quick 1-Tap Touch Cards */}
        <div className="px-4 py-3 bg-slate-100/70 border-b border-slate-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-700">{t.agent.easyTilesTitle}</span>
            <span className="text-[11px] text-slate-500 hidden sm:inline">
              {t.agent.easyTilesSub}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
            {easyActionTiles.map((tile) => {
              const IconComp = tile.icon;
              return (
                <button
                  key={tile.id}
                  type="button"
                  disabled={loading || !assistantSettings.enabled}
                  onClick={() => void sendPrompt(tile.query)}
                  className={`p-2.5 rounded-lg border text-left transition-all shadow-xs cursor-pointer disabled:opacity-50 flex flex-col items-start gap-1.5 ${tile.bg}`}
                >
                  <div className={`p-1.5 rounded-md ${tile.iconBg} shrink-0`}>
                    <IconComp className="w-4 h-4" />
                  </div>
                  <div className="w-full min-w-0">
                    <div className="text-xs font-bold truncate leading-tight">{tile.label}</div>
                    <div className="text-[10px] opacity-75 truncate leading-tight mt-0.5">
                      {tile.sub}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Chat History Area */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4">
          {!assistantSettings.enabled ? (
            <div className="py-12 px-4 max-w-md mx-auto text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500">
                <Bot className="w-6 h-6" />
              </div>
              <h4 className="text-base font-semibold text-slate-900">{t.agent.disabledTitle}</h4>
              <p className="text-sm text-slate-600">{t.agent.disabledBody}</p>
              <button
                type="button"
                onClick={() =>
                  onUpdateAssistantSettings({ ...assistantSettings, enabled: true })
                }
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] cursor-pointer"
              >
                {t.agent.enableBtn}
              </button>
            </div>
          ) : messages.length === 0 ? (
            <div className="py-10 px-4 max-w-lg mx-auto text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-[#1E3A5F]">
                <Bot className="w-6 h-6" />
              </div>
              <h4 className="text-base font-semibold text-slate-900">
                {t.agent.emptyHeading} {state.shopName}
              </h4>
              <p className="text-sm text-slate-600 leading-relaxed">{t.agent.emptyBody}</p>
              <div className="pt-2 text-xs text-slate-500">
                {lang === "bn"
                  ? "টিপস: উপরের যেকোনো কার্ডে চাপুন অথবা নিচের মাইক বাটনে চেপে মুখে বলুন।"
                  : "Tip: Tap any card above, type a SKU/employee/report query, or tap the mic to speak."}
              </div>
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
                      ? "bg-[#1E3A5F] text-white shadow-xs"
                      : msg.error
                      ? "bg-red-50 text-red-800 border border-red-200"
                      : "bg-slate-50 text-slate-900 border border-slate-200 shadow-xs"
                  }`}
                >
                  {msg.text}
                </div>

                {msg.role === "assistant" && !msg.error && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSpeak(msg.id, msg.text)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors cursor-pointer shadow-2xs ${
                        speakingMessageId === msg.id
                          ? "bg-amber-100 text-amber-900 border-amber-300 animate-pulse"
                          : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                      }`}
                      title={
                        speakingMessageId === msg.id ? t.agent.stopSpeaking : t.agent.speakAnswer
                      }
                    >
                      {speakingMessageId === msg.id ? (
                        <>
                          <VolumeX className="w-3.5 h-3.5 text-amber-700" />
                          <span>{t.agent.stopSpeaking}</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5 text-blue-700" />
                          <span>{t.agent.speakAnswer}</span>
                        </>
                      )}
                    </button>

                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                      {getSourceLabel(msg.source)}
                    </span>

                    {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                      <span className="text-[11px] font-mono text-slate-400">
                        {t.agent.checkedPrefix}: {msg.toolsUsed.join(" · ")}
                      </span>
                    )}
                  </div>
                )}

                {msg.proposedActions && msg.proposedActions.length > 0 && (
                  <div className="mt-2.5 w-full max-w-[88%] space-y-2">
                    {msg.proposedActions.map((action) => (
                      <div
                        key={action.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg px-4 py-3 shadow-2xs"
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
                        ) : action.dismissed ? (
                          <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">
                            {t.agent.dismissed}
                          </span>
                        ) : (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onApplyAction(msg.id, action)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-md transition-colors whitespace-nowrap cursor-pointer shadow-xs"
                            >
                              {t.agent.applyUpdate}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDismissAction(msg.id, action.id)}
                              className="inline-flex items-center px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                            >
                              {t.agent.dismissUpdate}
                            </button>
                          </div>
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
            <div className="flex items-center gap-2 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 w-fit px-3 py-2 rounded-lg">
              <Loader2 className="w-4 h-4 animate-spin text-[#1E3A5F]" />
              {t.agent.reviewing}
            </div>
          )}
        </div>

        {/* Input Bar */}
        <form
          onSubmit={handleSubmit}
          className="p-3 sm:p-4 border-t border-slate-200 bg-slate-50/80 flex items-center gap-2"
        >
          <button
            type="button"
            disabled={!assistantSettings.enabled}
            onClick={toggleVoiceInput}
            title={isListening ? t.agent.listening : t.agent.voiceInput}
            className={`inline-flex items-center justify-center p-2.5 rounded-lg border transition-all cursor-pointer shrink-0 disabled:opacity-50 ${
              isListening
                ? "bg-red-600 text-white border-red-700 animate-pulse ring-4 ring-red-200"
                : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
            }`}
          >
            {isListening ? (
              <MicOff className="w-4 h-4" />
            ) : (
              <Mic className="w-4 h-4 text-blue-700" />
            )}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={isListening ? t.agent.listening : t.agent.inputPlaceholder}
            disabled={loading || !assistantSettings.enabled}
            className={`flex-1 px-3.5 py-2.5 text-sm bg-white border rounded-lg focus:outline-none transition-colors disabled:opacity-60 ${
              isListening
                ? "border-red-400 ring-2 ring-red-100"
                : "border-slate-300 focus:border-[#1E3A5F]"
            }`}
          />

          <button
            type="submit"
            disabled={loading || !input.trim() || !assistantSettings.enabled}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">{t.agent.sendBtn}</span>
          </button>
        </form>
      </section>

      {/* Right Rail: Quick Prompts */}
      <aside className="lg:col-span-4 space-y-5">
        <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <h4 className="text-sm font-semibold text-slate-900">{t.agent.quickPromptsTitle}</h4>
          <p className="text-xs text-slate-500 mt-0.5 mb-3">{t.agent.quickPromptsSub}</p>
          <div className="space-y-2">
            {t.agent.prompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={loading || !assistantSettings.enabled}
                onClick={() => void sendPrompt(prompt)}
                className="w-full text-left px-3 py-2.5 text-xs text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        </section>
      </aside>

      {/* Confirm Clear Chat Modal */}
      {confirmClear && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-6 shadow-xl space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              {t.agent.confirmClearChatTitle}
            </h3>
            <p className="text-sm text-slate-600">{t.agent.confirmClearChatBody}</p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                {t.employees.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearChat();
                  setConfirmClear(false);
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 cursor-pointer"
              >
                {t.agent.clearBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assistant & Ollama Settings Modal */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {t.settings.assistantSectionTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                aria-label={t.payroll.close}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftSettings.enabled}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#1E3A5F] rounded cursor-pointer"
                />
                <span>{t.settings.assistantEnabled}</span>
              </label>

              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftSettings.ollamaEnabled}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({ ...prev, ollamaEnabled: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#1E3A5F] rounded cursor-pointer"
                />
                <span>{t.settings.ollamaEnabled}</span>
              </label>

              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t.settings.ollamaUrl}
                  </label>
                  <input
                    value={draftSettings.ollamaUrl}
                    onChange={(e) =>
                      setDraftSettings((prev) => ({ ...prev, ollamaUrl: e.target.value }))
                    }
                    placeholder="http://localhost:11434"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t.settings.ollamaModel}
                  </label>
                  <input
                    value={draftSettings.ollamaModel}
                    onChange={(e) =>
                      setDraftSettings((prev) => ({ ...prev, ollamaModel: e.target.value }))
                    }
                    placeholder="llama3.2"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                  />
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <button
                    type="button"
                    disabled={testingOllama}
                    onClick={() => void handleTestOllama()}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md cursor-pointer disabled:opacity-60"
                  >
                    {testingOllama ? t.settings.testingConnection : t.settings.testConnection}
                  </button>
                  {ollamaTestResult && (
                    <span
                      className={`text-xs font-medium ${
                        ollamaTestResult.ok ? "text-emerald-700" : "text-amber-700"
                      }`}
                    >
                      {ollamaTestResult.ok
                        ? `${t.settings.ollamaConnected}: ${
                            ollamaTestResult.models.slice(0, 3).join(", ") || "0 models"
                          }`
                        : ollamaTestResult.error || t.settings.ollamaFailed}
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowConfigModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  {t.employees.cancel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateAssistantSettings(draftSettings);
                    setShowConfigModal(false);
                  }}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] cursor-pointer"
                >
                  {t.settings.saveSettings}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
