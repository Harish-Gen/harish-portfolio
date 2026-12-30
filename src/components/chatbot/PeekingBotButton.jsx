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

  const isTyping = isOpen && isStreaming;

  // Section-aware thought cloud based on the section currently in view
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

  // Smooth 60fps cursor tracking: eye blocks + white core pupils + subtle ±4° head tilt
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
      const pupilTransform = `translate(${(currentX * 0.3).toFixed(2)}px, ${(currentY * 0.4).toFixed(2)}px)`;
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
      const centerY = rect.top + rect.height * 0.56;
      const dx = e.clientX - centerX;
      const dy = e.clientY - centerY;

      const normX = Math.max(-1, Math.min(1, dx / 260));
      const normY = Math.max(-1, Math.min(1, dy / 220));
      targetX = normX * 5.2;
      targetY = normY * 3.4;
      targetTilt = normX * 3.8;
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
        className={`peeking-bot-btn ${isOpen ? 'is-open' : ''} ${isTyping ? 'is-typing' : ''}`}
        onClick={onToggle}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        aria-label={isOpen ? 'Close AI assistant' : 'Open AI assistant'}
        aria-expanded={isOpen}
        whileTap={{ scale: 0.97 }}
      >
        <svg
          ref={svgRef}
          className="peeking-bot-svg"
          width="128"
          height="74"
          viewBox="0 0 128 74"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            {/* Subtle dot-matrix texture inside the bot's visor */}
            <pattern id="bot-visor-dots" width="5" height="5" patternUnits="userSpaceOnUse">
              <circle cx="2.5" cy="2.5" r="0.65" fill="rgba(255,255,255,0.08)" />
            </pattern>
            {/* Soft LED bloom for the red pixel eyes and antenna */}
            <filter id="bot-led-glow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="2.1" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            {/* Matte hardware bevel gradient */}
            <linearGradient id="bot-chassis-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(255,255,255,0.12)" />
              <stop offset="28%" stopColor="rgba(255,255,255,0)" />
              <stop offset="100%" stopColor="rgba(0,0,0,0.22)" />
            </linearGradient>
          </defs>

          {/* Outer lift group — rises cleanly above the mini keyboard when typing */}
          <g className={`bot-lift-group ${isTyping ? 'is-typing' : ''}`}>
            {/* Tilting head assembly */}
            <g ref={headGroupRef} className={`bot-head-tilt ${isTyping ? 'is-typing' : ''}`}>
              {/* Antenna */}
              <line x1="64" y1="18" x2="64" y2="10" stroke="var(--text)" strokeWidth="1.8" />
              <circle
                className="bot-antenna-pulse"
                cx="64"
                cy="8"
                r="3.2"
                fill="none"
                stroke="var(--red)"
                strokeWidth="1.2"
              />
              <circle cx="64" cy="8" r="3" fill="var(--red)" filter="url(#bot-led-glow)" />

              {/* Left & right rounded ear caps */}
              <rect
                x="26"
                y="32"
                width="7"
                height="20"
                rx="3"
                fill="var(--surface)"
                stroke="var(--text)"
                strokeWidth="1.8"
              />
              <rect
                x="95"
                y="32"
                width="7"
                height="20"
                rx="3"
                fill="var(--surface)"
                stroke="var(--text)"
                strokeWidth="1.8"
              />

              {/* Main chassis */}
              <rect
                x="32"
                y="18"
                width="64"
                height="48"
                rx="10"
                fill="var(--bg)"
                stroke="var(--text)"
                strokeWidth="2"
              />
              <rect
                x="32"
                y="18"
                width="64"
                height="48"
                rx="10"
                fill="url(#bot-chassis-grad)"
                pointerEvents="none"
              />
              {/* Subtle top highlight bevel */}
              <line
                x1="42"
                y1="20.5"
                x2="86"
                y2="20.5"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1"
                strokeLinecap="round"
              />

              {/* Deep matte inset visor + dot-matrix grid */}
              <rect
                x="38"
                y="24"
                width="52"
                height="35"
                rx="6"
                fill="#0b0b0c"
                stroke="var(--line)"
                strokeWidth="1.2"
              />
              <rect x="38" y="24" width="52" height="35" rx="6" fill="url(#bot-visor-dots)" />

              {/* Eye states */}
              {isTyping ? (
                <g className="bot-eyes-thinking" filter="url(#bot-led-glow)">
                  <rect x="47" y="38" width="9" height="6" rx="1.5" fill="var(--red)" />
                  <rect x="50" y="39.5" width="3" height="2" fill="#ffffff" />
                  <rect x="72" y="38" width="9" height="6" rx="1.5" fill="var(--red)" />
                  <rect x="75" y="39.5" width="3" height="2" fill="#ffffff" />
                </g>
              ) : isOpen ? (
                <g
                  className="bot-close-eyes"
                  stroke="var(--red)"
                  strokeWidth="2.8"
                  strokeLinecap="square"
                  filter="url(#bot-led-glow)"
                >
                  <line x1="48" y1="36" x2="56" y2="44" />
                  <line x1="56" y1="36" x2="48" y2="44" />
                  <line x1="72" y1="36" x2="80" y2="44" />
                  <line x1="80" y1="36" x2="72" y2="44" />
                </g>
              ) : isHovered ? (
                <g
                  className="bot-eyes-happy"
                  stroke="var(--red)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  filter="url(#bot-led-glow)"
                >
                  <polyline points="47,43 52,36 57,43" />
                  <polyline points="71,43 76,36 81,43" />
                </g>
              ) : (
                <g ref={eyesGroupRef} className="bot-eyes-track">
                  <g className="bot-eyes-blink" filter="url(#bot-led-glow)">
                    {/* Left LED eye */}
                    <rect x="47" y="34" width="9" height="13" rx="2" fill="var(--red)" />
                    <rect ref={leftPupilRef} x="50" y="38" width="3.5" height="3.5" rx="0.6" fill="#ffffff" />
                    {/* Right LED eye */}
                    <rect x="72" y="34" width="9" height="13" rx="2" fill="var(--red)" />
                    <rect ref={rightPupilRef} x="75" y="38" width="3.5" height="3.5" rx="0.6" fill="#ffffff" />
                  </g>
                </g>
              )}
            </g>
          </g>

          {/* Crisp bottom screen-edge resting ledge */}
          <line
            x1="2"
            y1="66"
            x2="126"
            y2="66"
            stroke="var(--text)"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.72"
          />

          {/* Mask below the ledge so the resting bot sits naturally behind the edge */}
          <rect x="0" y="66.5" width="128" height="8" fill="var(--bg)" opacity="0.92" />

          {/* Slide-up mini hardware keyboard (sits cleanly BELOW the lifted visor) */}
          <AnimatePresence>
            {isTyping && (
              <motion.g
                key="bot-keyboard"
                className="bot-keyboard"
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 20, opacity: 0 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              >
                <rect
                  x="22"
                  y="54"
                  width="84"
                  height="17"
                  rx="2.5"
                  fill="var(--bg)"
                  stroke="var(--text)"
                  strokeWidth="1.6"
                />
                {/* Row 1 keys */}
                <rect className="bot-key bot-key-1" x="26" y="57" width="8" height="4.5" rx="0.8" fill="var(--line)" />
                <rect className="bot-key bot-key-2" x="36" y="57" width="8" height="4.5" rx="0.8" fill="var(--line)" />
                <rect className="bot-key bot-key-3" x="46" y="57" width="8" height="4.5" rx="0.8" fill="var(--line)" />
                <rect className="bot-key bot-key-4" x="56" y="57" width="8" height="4.5" rx="0.8" fill="var(--line)" />
                <rect className="bot-key bot-key-5" x="66" y="57" width="8" height="4.5" rx="0.8" fill="var(--line)" />
                <rect className="bot-key bot-key-6" x="76" y="57" width="8" height="4.5" rx="0.8" fill="var(--line)" />
                <rect className="bot-key bot-key-7" x="86" y="57" width="16" height="4.5" rx="0.8" fill="var(--line)" />
                {/* Row 2 keys + spacebar + red Enter key */}
                <rect className="bot-key bot-key-3" x="26" y="63.5" width="12" height="4.5" rx="0.8" fill="var(--line)" />
                <rect className="bot-key bot-key-5" x="40" y="63.5" width="38" height="4.5" rx="0.8" fill="var(--line)" />
                <rect className="bot-key bot-key-2" x="80" y="63.5" width="10" height="4.5" rx="0.8" fill="var(--line)" />
                <rect className="bot-key bot-key-4" x="92" y="63.5" width="10" height="4.5" rx="0.8" fill="var(--red)" />
              </motion.g>
            )}
          </AnimatePresence>

          {/* Left gripping pixel hand */}
          <g className={`bot-hand-left ${isTyping ? 'is-typing' : ''}`}>
            <rect
              x="12"
              y="58"
              width="16"
              height="12"
              rx="3"
              fill="var(--bg)"
              stroke="var(--text)"
              strokeWidth="2"
            />
            <line x1="17.3" y1="59.5" x2="17.3" y2="68.5" stroke="var(--text)" strokeWidth="1.5" />
            <line x1="22.6" y1="59.5" x2="22.6" y2="68.5" stroke="var(--text)" strokeWidth="1.5" />
          </g>

          {/* Right gripping pixel hand */}
          <g className={`bot-hand-right ${isTyping ? 'is-typing' : ''}`}>
            <rect
              x="100"
              y="58"
              width="16"
              height="12"
              rx="3"
              fill="var(--bg)"
              stroke="var(--text)"
              strokeWidth="2"
            />
            <line x1="105.3" y1="59.5" x2="105.3" y2="68.5" stroke="var(--text)" strokeWidth="1.5" />
            <line x1="110.6" y1="59.5" x2="110.6" y2="68.5" stroke="var(--text)" strokeWidth="1.5" />
          </g>
        </svg>
      </motion.button>
    </div>
  );
}
