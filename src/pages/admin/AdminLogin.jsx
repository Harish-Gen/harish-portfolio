import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Lock } from 'lucide-react';
import { adminLogin } from '../../services/adminApi';

export default function AdminLogin({ onSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await adminLogin(email, password);
      onSuccess(data.admin);
    } catch (err) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-login-wrap">
      <div className="admin-login-card">
        <div className="admin-brand">
          <span className="admin-dot" aria-hidden="true" />
          <span className="admin-brand-title">HARISH.AI // ADMIN</span>
        </div>

        <h1 className="admin-login-heading">Knowledge Control</h1>
        <p className="admin-login-desc">
          Authorized administrators only. Sign in to manage resume versions and RAG documents.
        </p>

        {error && (
          <div className="admin-alert is-error" role="alert">
            ERR // {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="admin-field">
            <label className="admin-label" htmlFor="admin-email">
              Admin Email
            </label>
            <input
              id="admin-email"
              type="email"
              className="admin-input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <div className="admin-field">
            <label className="admin-label" htmlFor="admin-password">
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              className="admin-input"
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          <button
            type="submit"
            className="admin-btn admin-btn-primary"
            style={{ width: '100%', minHeight: '42px', marginTop: '6px' }}
            disabled={loading}
          >
            <Lock size={13} />
            <span>{loading ? 'VERIFYING...' : 'SIGN IN'}</span>
          </button>
        </form>

        <div style={{ marginTop: '20px', textAlign: 'center' }}>
          <Link to="/" className="admin-btn" style={{ border: 'none', color: 'var(--secondary)' }}>
            <ArrowLeft size={13} />
            <span>BACK TO PORTFOLIO</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
