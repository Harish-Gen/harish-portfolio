import React from 'react';

export default function TypingIndicator() {
  return (
    <div className="chat-typing" role="status" aria-label="AI is typing">
      <span className="chat-typing-dot" />
      <span className="chat-typing-dot" />
      <span className="chat-typing-dot" />
      <span className="chat-typing-label">THINKING</span>
    </div>
  );
}
