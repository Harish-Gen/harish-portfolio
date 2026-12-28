import React from 'react';

export default function SuggestedPrompts({ prompts, onSelect, disabled }) {
  return (
    <div className="chat-suggestions" aria-label="Suggested questions">
      <span className="chat-suggestions-label">SUGGESTED QUERIES</span>
      <div className="chat-suggestions-list">
        {prompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            className="chat-suggestion-chip"
            onClick={() => onSelect(prompt)}
            disabled={disabled}
          >
            {prompt}
          </button>
        ))}
      </div>
    </div>
  );
}
