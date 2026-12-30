import rateLimit from 'express-rate-limit';

// Aligned below Gemini free tier (15 RPM) so one visitor cannot starve others.
export const chatRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a moment and try again.' },
});

export const sessionRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many session requests. Please slow down.' },
});
