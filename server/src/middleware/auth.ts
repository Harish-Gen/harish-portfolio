import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const ADMIN_COOKIE_NAME = 'harish_admin_token';

export interface AdminTokenPayload {
  id: string;
  email: string;
  role: 'admin';
}

declare global {
  namespace Express {
    interface Request {
      adminUser?: AdminTokenPayload;
    }
  }
}

export function isAdminAuthConfigured(): boolean {
  return Boolean(env.JWT_SECRET && env.JWT_SECRET.length >= 16);
}

export function signAdminToken(payload: AdminTokenPayload): string {
  if (!env.JWT_SECRET) {
    throw new Error('JWT_SECRET is not configured on the server.');
  }
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: '24h' });
}

export function getAdminCookieOptions() {
  const isProd = env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    // Cross-origin Vercel frontend <-> Render backend requires SameSite=None; Secure in production
    sameSite: (isProd ? 'none' : 'lax') as 'none' | 'lax',
    path: '/api/admin',
    maxAge: 24 * 60 * 60 * 1000,
  };
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!env.JWT_SECRET) {
    res.status(503).json({ error: 'Admin authentication is not configured on the server.' });
    return;
  }

  const token = req.cookies?.[ADMIN_COOKIE_NAME];
  if (!token || typeof token !== 'string') {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as AdminTokenPayload;
    if (!decoded?.id || decoded.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    req.adminUser = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
}
