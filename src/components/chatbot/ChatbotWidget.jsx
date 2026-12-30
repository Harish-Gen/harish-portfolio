import React, { useEffect, useRef, useState } from 'react';
// motion is consumed in JSX member elements, which core ESLint does not count as variable usage.
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, X, Send, Trash2 } from 'lucide-react';
import { SUGGESTED_QUESTIONS, setStoredSessionId, streamChatReply } from '../../services/chatApi';
import ChatMessage from './ChatMessage';
import SuggestedPrompts from './SuggestedPrompts';
import './chatbot.css';

const STORAGE_KEY = 'harish_portfolio_chat_v1';

const WELCOME_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  content:
    "Hi — I'm **Harish.AI**, your guide to Harish Kumar's portfolio, skills, and project experience.\n\nAsk me anything about his **.NET Core** APIs, **React** apps, **AI / OpenCV** work, or **experience**.",
  sources: [],
};

function loadInitialMessages() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [WELCOME_MESSAGE];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((m) => m && typeof m.content === 'string');
    }
  } catch {
    // Ignore storage issues
  }
  return [WELCOME_MESSAGE];
}

function saveMessages(messages) {
  try {
    const stable = messages
      .filter((m) => !m.streaming)
      .slice(-30);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stable));
  } catch {
    // Ignore storage quota or private mode
  }
}

export default function ChatbotWidget({ hidden = false }) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState(loadInitialMessages);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState('');

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const abortRef = useRef(null);

  useEffect(() => {
    saveMessages(messages);
  }, [messages]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, isOpen]);

  useEffect(() => {
    if (isOpen) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 180);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isOpen]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  useEffect(() => () => {
    abortRef.current?.abort();
  }, []);

  if (hidden) return null;

  const sendMessage = async (rawText) => {
    const text = rawText.trim();
    if (!text || isStreaming) return;

    setError('');
    setInput('');

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
    };
    const assistantId = `a-${Date.now() + 1}`;
    const placeholderMsg = {
      id: assistantId,
      role: 'assistant',
      content: '',
      sources: [],
      streaming: true,
    };

    setMessages((prev) => [...prev, userMsg, placeholderMsg]);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const finalReply = await streamChatReply({
        message: text,
        history: messages,
        signal: controller.signal,
        onToken: (partial) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: partial } : m))
          );
        },
      });

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: finalReply.content, sources: finalReply.sources || [], streaming: false }
            : m
        )
      );
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setError(`ERR // ${err?.message || 'FAILED TO GENERATE RESPONSE'}`);
        setMessages((prev) => prev.filter((m) => m.id !== assistantId));
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsStreaming(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleClear = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setError('');
    setMessages([WELCOME_MESSAGE]);
    setStoredSessionId(null);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage issues
    }
  };

  const showSuggestions = messages.length <= 1 && !isStreaming;

  return (
    <div className="chatbot-root">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            className="chatbot-panel"
            role="dialog"
            aria-label="Harish.AI Portfolio Assistant"
            aria-modal="false"
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <header className="chatbot-header">
              <div className="chatbot-header-identity">
                <span className="chatbot-status-dot" aria-hidden="true" />
                <div>
                  <h3 className="chatbot-title">HARISH.AI</h3>
                  <span className="chatbot-subtitle">PORTFOLIO ASSISTANT // AI</span>
                </div>
              </div>
              <div className="chatbot-header-actions">
                <button
                  type="button"
                  className="chatbot-icon-btn"
                  onClick={handleClear}
                  aria-label="Clear conversation"
                  title="Clear conversation"
                >
                  <Trash2 size={14} />
                </button>
                <button
                  type="button"
                  className="chatbot-icon-btn"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close chat"
                  title="Close chat (ESC)"
                >
                  <X size={16} />
                </button>
              </div>
            </header>

            <div className="chatbot-body">
              {messages.map((msg) => (
                <ChatMessage key={msg.id} message={msg} />
              ))}

              {showSuggestions && (
                <SuggestedPrompts
                  prompts={SUGGESTED_QUESTIONS}
                  onSelect={sendMessage}
                  disabled={isStreaming}
                />
              )}

              {error && (
                <div className="chatbot-error" role="alert">
                  {error}
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <form className="chatbot-input-bar" onSubmit={handleSubmit}>
              <input
                ref={inputRef}
                type="text"
                className="chatbot-input"
                placeholder="Ask about skills, GRC, experience..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={1500}
                disabled={isStreaming}
                aria-label="Message Harish.AI"
              />
              <button
                type="submit"
                className="chatbot-send-btn"
                disabled={isStreaming || !input.trim()}
                aria-label="Send message"
              >
                <Send size={14} />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        type="button"
        className={`chatbot-fab ${isOpen ? 'is-open' : ''}`}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? 'Close AI assistant' : 'Open AI assistant'}
        aria-expanded={isOpen}
        whileTap={{ scale: 0.94 }}
      >
        <span className="chatbot-fab-dot" aria-hidden="true" />
        {isOpen ? <X size={16} /> : <MessageSquare size={16} />}
        <span className="chatbot-fab-label">{isOpen ? 'CLOSE' : 'ASK AI'}</span>
      </motion.button>
    </div>
  );
}
