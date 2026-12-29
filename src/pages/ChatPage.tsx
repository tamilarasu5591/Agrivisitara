import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Send,
  Mic,
  Volume2,
  Copy,
  Trash2,
  Plus,
  MessageSquare,
  AlertCircle,
  Loader2,
  Check,
} from 'lucide-react';
import { apiFetch } from '../utils/api';
import { useAuth } from '../contexts/AuthContext';
import { SUPPORTED_LANGUAGES } from '../utils/indiaData';
import { formatDateTimeIN } from '../utils/currency';

interface ChatMessage {
  role: 'user' | 'model';
  content: string;
  timestamp: string;
}

interface Conversation {
  conversationId: string;
  title: string;
  language: string;
  messages: ChatMessage[];
  updatedAt: string;
}

const STARTER_CHIPS = [
  'How do I control tomato early blight organically?',
  'Best fertilizer schedule for paddy in Tamil Nadu',
  'Which government schemes help small farmers buy a tractor?',
  'How should I irrigate cotton during dry weather?',
];

export const ChatPage: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [followUps, setFollowUps] = useState<string[]>([]);
  const [sources, setSources] = useState<{ type: string; reference: string }[]>([]);
  const [language, setLanguage] = useState(user?.preferredLanguage || 'English');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [listening, setListening] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadHistory = useCallback(() => {
    if (!isAuthenticated) return;
    apiFetch<{ items: Conversation[] }>('/api/chat/history')
      .then((res) => setConversations(res.items || []))
      .catch(() => setConversations([]));
  }, [isAuthenticated]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    if (!isAuthenticated) {
      setError('Please sign in to chat with the AI Crop Advisor.');
      return;
    }

    setError('');
    setInput('');
    const now = new Date().toISOString();
    setMessages((prev) => [...prev, { role: 'user', content: text, timestamp: now }]);
    setSending(true);
    try {
      const res = await apiFetch<{
        conversationId: string;
        response: string;
        suggestedFollowUps: string[];
        sources: { type: string; reference: string }[];
      }>('/api/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: text,
          language,
          conversationId: activeConvId || undefined,
        }),
      });
      setActiveConvId(res.conversationId);
      setMessages((prev) => [
        ...prev,
        { role: 'model', content: res.response, timestamp: new Date().toISOString() },
      ]);
      setFollowUps(res.suggestedFollowUps || []);
      setSources(res.sources || []);
      loadHistory();
    } catch (err: any) {
      setMessages((prev) => prev.slice(0, -1));
      setInput(text);
      setError(err?.message || 'Unable to get an AI response right now.');
    } finally {
      setSending(false);
    }
  };

  const handleSelectConversation = (conv: Conversation) => {
    setActiveConvId(conv.conversationId);
    setMessages(Array.isArray(conv.messages) ? conv.messages : []);
    setLanguage(conv.language || 'English');
    setFollowUps([]);
    setSources([]);
    setError('');
  };

  const handleNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setFollowUps([]);
    setSources([]);
    setError('');
  };

  const handleDeleteConv = async (id: string) => {
    try {
      await apiFetch(`/api/chat/history/${id}`, { method: 'DELETE' });
      setConversations((prev) => prev.filter((c) => c.conversationId !== id));
      if (activeConvId === id) handleNewChat();
    } catch (err: any) {
      setError(err?.message || 'Failed to delete conversation.');
    }
  };

  const handleVoiceInput = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Voice input is not supported in this browser.');
      return;
    }
    const rec = new SpeechRecognition();
    const langObj = SUPPORTED_LANGUAGES.find((l) => l.code === language);
    rec.lang = langObj?.bcp47 || 'en-IN';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const handleSpeak = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    const langObj = SUPPORTED_LANGUAGES.find((l) => l.code === language);
    utt.lang = langObj?.bcp47 || 'en-IN';
    window.speechSynthesis.speak(utt);
  };

  const handleCopy = (text: string, idx: number) => {
    navigator.clipboard?.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[calc(100vh-10rem)]">
      <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4 flex flex-col">
        <button
          type="button"
          onClick={handleNewChat}
          className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#15803D] hover:bg-[#16A34A] text-white text-sm font-medium mb-4"
        >
          <Plus className="w-4 h-4" />
          New Conversation
        </button>

        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-2">
          Saved Chats
        </div>
        <div className="flex-1 overflow-y-auto space-y-1">
          {!isAuthenticated ? (
            <p className="text-xs text-slate-500 p-2">
              <Link to="/login" state={{ from: '/chat' }} className="text-[#15803D] font-medium">
                Sign in
              </Link>{' '}
              to save conversations.
            </p>
          ) : conversations.length === 0 ? (
            <p className="text-xs text-slate-500 p-2">No saved conversations yet.</p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.conversationId}
                className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs cursor-pointer transition-colors ${
                  activeConvId === conv.conversationId
                    ? 'bg-emerald-50 text-[#15803D] font-medium'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
                onClick={() => handleSelectConversation(conv)}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate">{conv.title}</div>
                  <div className="text-[10px] text-slate-400">
                    {formatDateTimeIN(conv.updatedAt)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteConv(conv.conversationId);
                  }}
                  className="text-slate-400 hover:text-red-600 p-1 opacity-70 hover:opacity-100"
                  aria-label="Delete conversation"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="lg:col-span-9 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#15803D]" />
            <span className="font-display font-semibold text-sm text-slate-900">
              AgriVistara AI Advisor
            </span>
          </div>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#15803D]"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F8FAFC]/60">
          {messages.length === 0 ? (
            <div className="py-10 text-center max-w-lg mx-auto">
              <h3 className="font-display text-lg font-bold text-slate-900 mb-2">
                Ask anything about your crops, soil, or markets
              </h3>
              <p className="text-xs text-slate-600 mb-6">
                Responses incorporate Indian agricultural guidance, cached weather, recent leaf
                scans, and matching market prices.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {STARTER_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => sendMessage(chip)}
                    className="p-3 rounded-lg bg-white border border-slate-200 hover:border-[#15803D]/60 text-xs text-slate-700 transition-colors"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#15803D] text-white'
                      : 'bg-white border border-slate-200 text-slate-800'
                  }`}
                >
                  {msg.content}
                  {msg.role === 'model' && (
                    <div className="mt-2 pt-2 border-t border-slate-100 flex items-center gap-3 text-slate-400">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.content, idx)}
                        className="inline-flex items-center gap-1 text-[11px] hover:text-slate-700"
                      >
                        {copiedIdx === idx ? (
                          <Check className="w-3 h-3 text-[#15803D]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        {copiedIdx === idx ? 'Copied' : 'Copy'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSpeak(msg.content)}
                        className="inline-flex items-center gap-1 text-[11px] hover:text-slate-700"
                      >
                        <Volume2 className="w-3 h-3" />
                        Listen
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#15803D]" />
              Thinking...
            </div>
          )}

          {sources.length > 0 && (
            <div className="text-[11px] text-slate-500 pt-1">
              Context used: {sources.map((s) => s.reference).join(' · ')}
            </div>
          )}

          {followUps.length > 0 && !sending && (
            <div className="flex flex-wrap gap-2 pt-1">
              {followUps.map((f, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => sendMessage(f)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-[#15803D] text-xs text-slate-700"
                >
                  {f}
                </button>
              ))}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {error && (
          <div className="mx-4 mt-3 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-4 border-t border-slate-200 bg-white flex items-center gap-2"
        >
          <button
            type="button"
            onClick={handleVoiceInput}
            title="Voice input"
            aria-label="Voice input"
            className={`p-2.5 rounded-lg border transition-colors ${
              listening
                ? 'border-red-400 bg-red-50 text-red-600'
                : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Mic className="w-4 h-4" />
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about crop pests, fertilizer, irrigation, or schemes..."
            className="flex-1 px-3.5 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#16A34A] disabled:opacity-50 text-white text-sm font-medium"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </div>
  );
};
