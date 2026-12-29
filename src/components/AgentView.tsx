import React, { useRef, useState, useEffect, useMemo } from "react";
import {
  AlertTriangle,
  Check,
  Loader2,
  Mic,
  MicOff,
  Package,
  Send,
  Shirt,
  Trash2,
  TrendingUp,
  Users,
  Volume2,
  VolumeX,
  Coins,
} from "lucide-react";
import { ChatMessage, ProposedAgentAction, ShopState } from "../types";
import { useI18n } from "../i18n/translations";
import { getInstantLocalAnswer } from "../utils/instantAgent";

interface AgentViewProps {
  state: ShopState;
  messages: ChatMessage[];
  onAddMessage: (msg: ChatMessage) => void;
  onApplyAction: (messageId: string, action: ProposedAgentAction) => void;
  onClearChat: () => void;
}

// Window type extension for Web Speech API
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
  onAddMessage,
  onApplyAction,
  onClearChat,
}: AgentViewProps) {
  const { lang, t } = useI18n();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  // Clean up any ongoing speech synthesis when unmounting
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

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    // Stop audio readout if currently speaking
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

    // Check instant local answer first for 0ms lightning-fast response
    const localAnswer = getInstantLocalAnswer(trimmed, state, lang);
    if (localAnswer) {
      onAddMessage({
        id: `msg-${Date.now()}-a`,
        role: "assistant",
        text: localAnswer,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        toolsUsed: ["database_csv_instant"],
      });
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
      });
      return;
    }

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
            movements: state.movements,
            purchaseOrders: state.purchaseOrders,
          },
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        // Fallback to local instant answer if server fails
        const fallback = getInstantLocalAnswer(trimmed, state, lang);
        if (fallback) {
          onAddMessage({
            id: `msg-${Date.now()}-a`,
            role: "assistant",
            text: fallback,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            toolsUsed: ["database_csv_fallback"],
          });
        } else {
          onAddMessage({
            id: `msg-${Date.now()}-e`,
            role: "assistant",
            text: data.error || (lang === "bn" ? "এজেন্টের সাথে যোগাযোগ করা সম্ভব হয়নি।" : "Unable to reach the AI shop agent right now."),
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            error: true,
          });
        }
      } else {
        const assistantMsgId = `msg-${Date.now()}-a`;
        onAddMessage({
          id: assistantMsgId,
          role: "assistant",
          text: data.reply || (lang === "bn" ? "উত্তর প্রস্তুত।" : "Completed."),
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          toolsUsed: Array.isArray(data.toolsUsed) ? data.toolsUsed : [],
          proposedActions: Array.isArray(data.proposedActions) ? data.proposedActions : [],
        });
      }
    } catch {
      const fallback = getInstantLocalAnswer(trimmed, state, lang);
      if (fallback) {
        onAddMessage({
          id: `msg-${Date.now()}-a`,
          role: "assistant",
          text: fallback,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          toolsUsed: ["database_csv_fallback"],
        });
      } else {
        onAddMessage({
          id: `msg-${Date.now()}-e`,
          role: "assistant",
          text: lang === "bn" ? "সার্ভারে নেটওয়ার্ক সমস্যা হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।" : "Network error while contacting the shop agent endpoint.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          error: true,
        });
      }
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

  // Web Speech Recognition for voice input
  const toggleVoiceInput = () => {
    const SpeechRecognition =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance }).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert(t.agent.speechNotSupported);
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

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: SpeechRecognitionResultEvent) => {
        const transcript = event.results[0]?.[0]?.transcript || "";
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
        setIsListening(false);
      };

      recognition.onerror = () => {
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  // Text-to-Speech audio readout for low-literacy users
  const handleSpeak = (messageId: string, text: string) => {
    if (!("speechSynthesis" in window)) {
      alert(lang === "bn" ? "আপনার ব্রাউজারে ভয়েস স্পিকার নেই।" : "Speech playback is not supported on this device.");
      return;
    }

    if (speakingMessageId === messageId) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
      return;
    }

    window.speechSynthesis.cancel();

    // Strip markdown formatting symbols so it speaks smoothly
    const cleanText = text
      .replace(/[#*_`~]/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/^[-+*]\s+/gm, "")
      .replace(/\n+/g, " ");

    const utterance = new SpeechSynthesisUtterance(cleanText);

    // Pick matching voice
    const voices = window.speechSynthesis.getVoices();
    const isBengali = lang === "bn" || /[\u0980-\u09FF]/.test(cleanText);

    if (isBengali) {
      const bnVoice = voices.find((v) => v.lang.toLowerCase().includes("bn"));
      if (bnVoice) {
        utterance.voice = bnVoice;
      }
      utterance.lang = "bn-BD";
    } else {
      const enVoice = voices.find((v) => v.lang.toLowerCase().startsWith("en"));
      if (enVoice) {
        utterance.voice = enVoice;
      }
      utterance.lang = "en-US";
    }

    utterance.rate = 0.95; // Friendly and clear pace
    utterance.onend = () => setSpeakingMessageId(null);
    utterance.onerror = () => setSpeakingMessageId(null);

    setSpeakingMessageId(messageId);
    window.speechSynthesis.speak(utterance);
  };

  // Big, friendly 1-tap touch cards for low-literacy shop workers
  const easyActionTiles = useMemo(() => {
    if (lang === "bn") {
      return [
        {
          id: "att",
          icon: Users,
          bg: "bg-blue-50 border-blue-200 text-blue-900 hover:bg-blue-100",
          iconBg: "bg-blue-600 text-white",
          label: "আজকের হাজিরা",
          sub: "কারা কাজে এসেছেন?",
          query: "আজকে আমাদের দোকানে কোন কোন কর্মচারী উপস্থিত আছেন এবং কারা ছুটিতে আছেন সহজ কথায় জানাও।",
        },
        {
          id: "stock",
          icon: Shirt,
          bg: "bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100",
          iconBg: "bg-emerald-600 text-white",
          label: "দোকানের সব মাল",
          sub: "মোট কত জামা আছে?",
          query: "দোকানে মোট কত পিস পোশাক রয়েছে এবং ক্যাটাগরি অনুযায়ী স্টকের হিসাব সংক্ষেপে সহজ কথায় জানাও।",
        },
        {
          id: "low",
          icon: AlertTriangle,
          bg: "bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100",
          iconBg: "bg-amber-600 text-white",
          label: "শেষ হওয়া সাইজ",
          sub: "কোন পোশাকের স্টক শেষ?",
          query: "কোন কোন পোশাকের নির্দিষ্ট সাইজ একদম শেষ হয়ে গেছে বা কম আছে পরিষ্কার করে জানাও।",
        },
        {
          id: "pay",
          icon: Coins,
          bg: "bg-purple-50 border-purple-200 text-purple-900 hover:bg-purple-100",
          iconBg: "bg-purple-600 text-white",
          label: "চলতি মাসের বেতন",
          sub: "মোট কত মজুরি দিতে হবে?",
          query: "চলতি মাসের মোট বেতন-ভাতা কত হয়েছে এবং কর্মচারীদের বেতনের হিসাব সংক্ষেপে সহজ করে বলো।",
        },
        {
          id: "po",
          icon: Package,
          bg: "bg-indigo-50 border-indigo-200 text-indigo-900 hover:bg-indigo-100",
          iconBg: "bg-indigo-600 text-white",
          label: "সাপ্লায়ার অর্ডার",
          sub: "নতুন মাল আসার খবর",
          query: "সাপ্লায়ারদের সাথে চলমান ক্রয় অর্ডার ও চালানের অবস্থা কী বিস্তারিত জানাও।",
        },
        {
          id: "top",
          icon: TrendingUp,
          bg: "bg-teal-50 border-teal-200 text-teal-900 hover:bg-teal-100",
          iconBg: "bg-teal-600 text-white",
          label: "বেশি বিক্রি পোশাক",
          sub: "সেরা বিক্রয়কর্মী কারা?",
          query: "দোকানের সেরা বিক্রয়কর্মী কারা এবং তারা চলতি মাসে কত টাকার বিক্রি করেছেন?",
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
        sub: "Who is working today?",
        query: "List today's staff attendance: who is present, on leave, or working half-day.",
      },
      {
        id: "stock",
        icon: Shirt,
        bg: "bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100",
        iconBg: "bg-emerald-600 text-white",
        label: "Garment Stock",
        sub: "Total store units & value",
        query: "Summarize our total garment inventory units, total retail valuation, and main categories.",
      },
      {
        id: "low",
        icon: AlertTriangle,
        bg: "bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100",
        iconBg: "bg-amber-600 text-white",
        label: "Low Stock Alert",
        sub: "Sold-out sizes & restocks",
        query: "Which garments have zero-stock sizes or are below their reorder threshold?",
      },
      {
        id: "pay",
        icon: Coins,
        bg: "bg-purple-50 border-purple-200 text-purple-900 hover:bg-purple-100",
        label: "Monthly Payroll",
        sub: "Salary & net payouts",
        query: "Summarize this month's payroll totals, draft payouts, and overtime amounts.",
      },
      {
        id: "po",
        icon: Package,
        bg: "bg-indigo-50 border-indigo-200 text-indigo-900 hover:bg-indigo-100",
        iconBg: "bg-indigo-600 text-white",
        label: "Purchase Orders",
        sub: "Supplier deliveries & POs",
        query: "List active supplier purchase orders and deliveries awaiting receipt.",
      },
      {
        id: "top",
        icon: TrendingUp,
        bg: "bg-teal-50 border-teal-200 text-teal-900 hover:bg-teal-100",
        iconBg: "bg-teal-600 text-white",
        label: "Top Sales Floor",
        sub: "Best sellers & commission",
        query: "Who are our top sales employees and what commission have they earned this month?",
      },
    ];
  }, [lang]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Agent Conversation Panel */}
      <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col h-[calc(100vh-165px)] min-h-[580px] overflow-hidden shadow-sm">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/60">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900">{t.agent.title}</h3>
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                {lang === "bn" ? "পূর্ণ ডাটাবেজ যুক্ত" : "Full DB Access"}
              </span>
            </div>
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

        {/* Big Friendly 1-Tap Touch Cards for Illiterate/Low-Literacy Users */}
        <div className="px-4 py-3 bg-slate-100/70 border-b border-slate-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <span>⚡</span> {t.agent.easyTilesTitle}
            </span>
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
                  disabled={loading}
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

        {/* Chat Message Scroll Area */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="py-10 px-4 max-w-lg mx-auto text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-2xl">
                🤖
              </div>
              <h4 className="text-base font-semibold text-slate-900">
                {t.agent.emptyHeading} {state.shopName}
              </h4>
              <p className="text-sm text-slate-600 leading-relaxed">{t.agent.emptyBody}</p>
              <div className="pt-2 text-xs text-slate-500">
                {lang === "bn"
                  ? "💡 পরামর্শ: উপরে যেকোনো বাটন চাপুন অথবা নিচে মাইক বাটনে চেপে সরাসরি মুখে কথা বলুন।"
                  : "💡 Tip: Tap any card above, or tap the microphone button below to speak directly."}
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

                {/* Assistant Audio Readout & Action Bar for Illiterate Users */}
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
                      title={speakingMessageId === msg.id ? t.agent.stopSpeaking : t.agent.speakAnswer}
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
                        ) : (
                          <button
                            type="button"
                            onClick={() => onApplyAction(msg.id, action)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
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
            <div className="flex items-center gap-2 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 w-fit px-3 py-2 rounded-lg">
              <Loader2 className="w-4 h-4 animate-spin text-[#1E3A5F]" />
              {t.agent.reviewing}
            </div>
          )}
        </div>

        {/* Input Bar with Voice Recognition Mic Button */}
        <form
          onSubmit={handleSubmit}
          className="p-3 sm:p-4 border-t border-slate-200 bg-slate-50/80 flex items-center gap-2"
        >
          {/* Microphone Voice Button */}
          <button
            type="button"
            onClick={toggleVoiceInput}
            title={isListening ? t.agent.listening : t.agent.voiceInput}
            className={`inline-flex items-center justify-center p-2.5 rounded-lg border transition-all cursor-pointer shrink-0 ${
              isListening
                ? "bg-red-600 text-white border-red-700 animate-pulse ring-4 ring-red-200"
                : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
            }`}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-blue-700" />}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={isListening ? t.agent.listening : t.agent.inputPlaceholder}
            disabled={loading}
            className={`flex-1 px-3.5 py-2.5 text-sm bg-white border rounded-lg focus:outline-none transition-colors disabled:opacity-60 ${
              isListening ? "border-red-400 ring-2 ring-red-100" : "border-slate-300 focus:border-[#1E3A5F]"
            }`}
          />

          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">{t.agent.sendBtn}</span>
          </button>
        </form>
      </section>

      {/* Right Rail: Quick Prompts Only */}
      <aside className="lg:col-span-4 space-y-5">
        <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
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
      </aside>
    </div>
  );
}
