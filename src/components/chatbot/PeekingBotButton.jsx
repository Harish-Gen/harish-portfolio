import React, { useEffect, useRef, useState } from 'react';
// motion is consumed in JSX member elements, which core ESLint does not count as variable usage.
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence } from 'framer-motion';

const SECTION_PROMPTS = {
  home: 'Wanna ask something?',
  about: 'Want my full stack?',
  projects: 'Ask about the GRC engine',
  experience: 'Quick career summary?',
  contact: 'Or ask me right here',
};

const SECTION_IDS = ['home', 'about', 'projects', 'experience', 'contact'];

export default function PeekingBotButton({ isOpen, isStreaming = false, onToggle }) {
  const [activeSection, setActiveSection] = useState('home');
  const [isHovered, setIsHovered] = useState(false);
  const [showCloud, setShowCloud] = useState(true);

  const svgRef = useRef(null);
  const headGroupRef = useRef(null);
  const eyesGroupRef = useRef(null);
  const leftPupilRef = useRef(null);
  const rightPupilRef = useRef(null);

  // 1. Section-aware thought cloud based on the section currently in view
  useEffect(() => {
    let frameId = 0;
    const detectSection = () => {
      frameId = 0;
      const markerLine = window.innerHeight * 0.42;
      let next = 'home';
      for (const id of SECTION_IDS) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= markerLine) {
          next = id;
        }
      }
      setActiveSection(next);
    };
    const onScroll = () => {
      if (!frameId) frameId = window.requestAnimationFrame(detectSection);
    };

    detectSection();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // 2. Smooth 60fps cursor tracking: eye sockets + inner pupils + subtle ±4° head tilt
  useEffect(() => {
    if (isOpen) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

    let frameId = 0;
    let targetX = 0;
    let targetY = 0;
    let targetTilt = 0;
    let currentX = 0;
    let currentY = 0;
    let currentTilt = 0;

    const applyTransforms = () => {
      frameId = 0;
      currentX += (targetX - currentX) * 0.24;
      currentY += (targetY - currentY) * 0.24;
      currentTilt += (targetTilt - currentTilt) * 0.18;

      if (headGroupRef.current) {
        headGroupRef.current.style.transform = `rotate(${currentTilt.toFixed(2)}deg)`;
      }
      if (eyesGroupRef.current) {
        eyesGroupRef.current.style.transform = `translate(${currentX.toFixed(2)}px, ${currentY.toFixed(2)}px)`;
      }
      const pupilTransform = `translate(${(currentX * 0.35).toFixed(2)}px, ${(currentY * 0.45).toFixed(2)}px)`;
      if (leftPupilRef.current) leftPupilRef.current.style.transform = pupilTransform;
      if (rightPupilRef.current) rightPupilRef.current.style.transform = pupilTransform;

      if (
        Math.abs(targetX - currentX) > 0.05 ||
        Math.abs(targetY - currentY) > 0.05 ||
        Math.abs(targetTilt - currentTilt) > 0.05
      ) {
        frameId = window.requestAnimationFrame(applyTransforms);
      }
    };

    const schedule = () => {
      if (!frameId) frameId = window.requestAnimationFrame(applyTransforms);
    };

    const onMouseMove = (e) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height * 0.58;
      const dx = e.clientX - centerX;
      const dy = e.clientY - centerY;

      const normX = Math.max(-1, Math.min(1, dx / 260));
      const normY = Math.max(-1, Math.min(1, dy / 220));
      targetX = normX * 4.6;
      targetY = normY * 3.2;
      targetTilt = normX * 4.2;
      schedule();
    };

    const onMouseLeave = () => {
      targetX = 0;
      targetY = 0;
      targetTilt = 0;
      schedule();
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    document.addEventListener('mouseleave', onMouseLeave);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseleave', onMouseLeave);
    };
  }, [isOpen]);

  const cloudText = SECTION_PROMPTS[activeSection] || SECTION_PROMPTS.home;

  return (
    <div className={`peeking-bot-anchor ${isOpen ? 'is-open' : ''}`}>
      <AnimatePresence mode="wait">
        {!isOpen && showCloud && (
          <motion.div
            key={cloudText}
            className="bot-cloud"
            role="button"
            tabIndex={0}
            aria-label={`Open AI chat: ${cloudText}`}
            onClick={onToggle}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onToggle();
              }
            }}
            initial={{ opacity: 0, y: 6, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.95 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="bot-cloud-dot" aria-hidden="true" />
            <span className="bot-cloud-text">{cloudText}</span>
            <button
              type="button"
              className="bot-cloud-dismiss"
              aria-label="Hide hint bubble"
              onClick={(e) => {
                e.stopPropagation();
                setShowCloud(false);
              }}
            >
              ×
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        type="button"
        className={`peeking-bot-btn ${isOpen ? 'is-open' : ''} ${isStreaming ? 'is-thinking' : ''}`}
        onClick={onToggle}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        aria-label={isOpen ? 'Close AI assistant' : 'Open AI assistant'}
        aria-expanded={isOpen}
        whileTap={{ scale: 0.96 }}
      >
        <svg
          ref={svgRef}
          className="peeking-bot-svg"
          width="96"
          height="58"
          viewBox="0 0 96 58"
          fill="none"
          aria-hidden="true"
        >
          {/* Tilting head assembly (bobs gently while typing) */}
          <g ref={headGroupRef} className={`bot-head-tilt ${isOpen && isStreaming ? 'is-typing' : ''}`}>
            {/* Side ears */}
            <rect x="19" y="20" width="6" height="19" rx="2" fill="var(--bg)" stroke="var(--text)" strokeWidth="2" />
            <rect x="71" y="20" width="6" height="19" rx="2" fill="var(--bg)" stroke="var(--text)" strokeWidth="2" />

            {/* Main boxy head peeking up from bottom edge */}
            <rect x="24" y="10" width="48" height="46" rx="8" fill="var(--bg)" stroke="var(--text)" strokeWidth="2" />
            <rect x="29" y="15" width="38" height="36" rx="4" fill="var(--surface)" stroke="var(--line)" strokeWidth="1.2" />

            {/* Pulsing red antenna signal */}
            <line x1="48" y1="10" x2="48" y2="5" stroke="var(--text)" strokeWidth="1.6" />
            <circle className="bot-antenna-pulse" cx="48" cy="4" r="3" fill="none" stroke="var(--red)" strokeWidth="1.2" />
            <circle cx="48" cy="4" r="2.6" fill="var(--red)" />

            {/* Eye states: focused typing scan -> open close X -> hover happy ^ ^ -> tracking + blink */}
            {isOpen && isStreaming ? (
              <g className="bot-eyes-thinking">
                <rect x="35" y="30" width="7" height="5" rx="1" fill="var(--red)" />
                <rect x="54" y="30" width="7" height="5" rx="1" fill="var(--red)" />
              </g>
            ) : isOpen ? (
              <g className="bot-close-eyes" stroke="var(--red)" strokeWidth="2.4" strokeLinecap="square">
                <line x1="36" y1="27" x2="42" y2="33" />
                <line x1="42" y1="27" x2="36" y2="33" />
                <line x1="54" y1="27" x2="60" y2="33" />
                <line x1="60" y1="27" x2="54" y2="33" />
              </g>
            ) : isHovered ? (
              <g
                className="bot-eyes-happy"
                stroke="var(--red)"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="35,32 39,26 43,32" />
                <polyline points="53,32 57,26 61,32" />
              </g>
            ) : (
              <g ref={eyesGroupRef} className="bot-eyes-track">
                <g className="bot-eyes-blink">
                  {/* Left pixel LED eye */}
                  <rect x="35" y="25" width="7" height="11" rx="1.5" fill="var(--red)" />
                  <rect ref={leftPupilRef} x="37" y="29" width="3" height="3" fill="#ffffff" />
                  {/* Right pixel LED eye */}
                  <rect x="54" y="25" width="7" height="11" rx="1.5" fill="var(--red)" />
                  <rect ref={rightPupilRef} x="56" y="29" width="3" height="3" fill="#ffffff" />
                </g>
              </g>
            )}
          </g>

          {/* Mini hardware keyboard that slides up from the bottom screen edge when typing */}
          <AnimatePresence>
            {isOpen && isStreaming && (
              <motion.g
                key="bot-keyboard"
                className="bot-keyboard"
                initial={{ y: 24, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 24, opacity: 0 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              >
                {/* Keyboard body */}
                <rect x="14" y="42" width="68" height="15" rx="2" fill="var(--bg)" stroke="var(--text)" strokeWidth="1.6" />
                {/* Row 1 mini keycaps */}
                <rect className="bot-key bot-key-1" x="18" y="45" width="6" height="4" rx="0.8" fill="var(--line)" />
                <rect className="bot-key bot-key-2" x="26" y="45" width="6" height="4" rx="0.8" fill="var(--line)" />
                <rect className="bot-key bot-key-3" x="34" y="45" width="6" height="4" rx="0.8" fill="var(--line)" />
                <rect className="bot-key bot-key-4" x="42" y="45" width="6" height="4" rx="0.8" fill="var(--line)" />
                <rect className="bot-key bot-key-5" x="50" y="45" width="6" height="4" rx="0.8" fill="var(--line)" />
                <rect className="bot-key bot-key-6" x="58" y="45" width="6" height="4" rx="0.8" fill="var(--line)" />
                <rect className="bot-key bot-key-7" x="66" y="45" width="12" height="4" rx="0.8" fill="var(--line)" />
                {/* Row 2 mini keycaps + spacebar */}
                <rect className="bot-key bot-key-3" x="18" y="51" width="9" height="4" rx="0.8" fill="var(--line)" />
                <rect className="bot-key bot-key-5" x="29" y="51" width="30" height="4" rx="0.8" fill="var(--line)" />
                <rect className="bot-key bot-key-2" x="61" y="51" width="7" height="4" rx="0.8" fill="var(--line)" />
                <rect className="bot-key bot-key-4" x="70" y="51" width="8" height="4" rx="0.8" fill="var(--red)" />
              </motion.g>
            )}
          </AnimatePresence>

          {/* Left pixel hand (grips bottom edge OR hops onto the keyboard while typing) */}
          <g className={`bot-hand-left ${isOpen && isStreaming ? 'is-typing' : ''}`}>
            <rect x="10" y="41" width="13" height="10" rx="2.5" fill="var(--bg)" stroke="var(--text)" strokeWidth="2" />
            <line x1="14" y1="42" x2="14" y2="50" stroke="var(--text)" strokeWidth="1.4" />
            <line x1="18.5" y1="42" x2="18.5" y2="50" stroke="var(--text)" strokeWidth="1.4" />
          </g>

          {/* Right pixel hand */}
          <g className={`bot-hand-right ${isOpen && isStreaming ? 'is-typing' : ''}`}>
            <rect x="73" y="41" width="13" height="10" rx="2.5" fill="var(--bg)" stroke="var(--text)" strokeWidth="2" />
            <line x1="77.5" y1="42" x2="77.5" y2="50" stroke="var(--text)" strokeWidth="1.4" />
            <line x1="82" y1="42" x2="82" y2="50" stroke="var(--text)" strokeWidth="1.4" />
          </g>
        </svg>
      </motion.button>
    </div>
  );
}
