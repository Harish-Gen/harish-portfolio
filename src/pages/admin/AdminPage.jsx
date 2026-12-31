import React, { useEffect, useState } from 'react';
import { getAdminSession } from '../../services/adminApi';
import AdminLogin from './AdminLogin';
import AdminDashboard from './AdminDashboard';
import './admin.css';

export default function AdminPage() {
  const [darkTheme, setDarkTheme] = useState(true);
  const [checking, setChecking] = useState(true);
  const [admin, setAdmin] = useState(null);
  const [storageProvider, setStorageProvider] = useState('local');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkTheme ? 'dark' : 'light');
  }, [darkTheme]);

  useEffect(() => {
    let active = true;
    getAdminSession()
      .then((data) => {
        if (!active) return;
        setAdmin(data.admin);
        if (data.storageProvider) setStorageProvider(data.storageProvider);
      })
      .catch(() => {
        if (!active) return;
        setAdmin(null);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="admin-shell">
      {checking ? (
        <div className="admin-login-wrap">
          <div className="admin-empty" style={{ minWidth: '260px' }}>
            VERIFYING ADMIN SESSION...
          </div>
        </div>
      ) : admin ? (
        <AdminDashboard
          admin={admin}
          storageProvider={storageProvider}
          darkTheme={darkTheme}
          onToggleTheme={() => setDarkTheme((prev) => !prev)}
          onLogout={() => setAdmin(null)}
        />
      ) : (
        <AdminLogin
          onSuccess={(loggedInAdmin) => {
            setAdmin(loggedInAdmin);
          }}
        />
      )}
    </div>
  );
}
