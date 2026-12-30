import React from 'react';
// motion is consumed in JSX member elements, which core ESLint does not count as variable usage.
// eslint-disable-next-line no-unused-vars
import { motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize from 'rehype-sanitize';
import { FileText } from 'lucide-react';
import TypingIndicator from './TypingIndicator';

export default function ChatMessage({ message }) {
  const isUser = message.role === 'user';
  const showTyping = !isUser && message.streaming && !message.content;

  return (
    <motion.div
      className={`chat-message ${isUser ? 'is-user' : 'is-assistant'}`}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="chat-message-meta">
        <span>{isUser ? 'YOU' : 'HARISH.AI'}</span>
        {message.streaming && !isUser ? <span className="chat-live-tag">LIVE</span> : null}
      </div>

      <div className="chat-bubble">
        {showTyping ? (
          <TypingIndicator />
        ) : isUser ? (
          <p className="chat-user-text">{message.content}</p>
        ) : (
          <div className="chat-markdown">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={[rehypeSanitize]}
              components={{
                a: ({ href, children }) => (
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    {children}
                  </a>
                ),
              }}
            >
              {message.content}
            </ReactMarkdown>
          </div>
        )}
      </div>

      {!isUser && message.sources && message.sources.length > 0 && !message.streaming ? (
        <div className="chat-sources" aria-label="Sources">
          <span className="chat-sources-label">SOURCES:</span>
          {message.sources.map((src, idx) =>
            src.type === 'resume' ? (
              <a
                key={`${src.title}-${idx}`}
                href="/harish-kumar-cv.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className="chat-source-chip is-link"
                title="Open Harish Kumar's Resume PDF"
              >
                <FileText size={10} aria-hidden="true" />
                <span>{src.title}</span>
              </a>
            ) : (
              <span key={`${src.title}-${idx}`} className="chat-source-chip">
                <FileText size={10} aria-hidden="true" />
                <span>{src.title}</span>
              </span>
            )
          )}
        </div>
      ) : null}
    </motion.div>
  );
}
