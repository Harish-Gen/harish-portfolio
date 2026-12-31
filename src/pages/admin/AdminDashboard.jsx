import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  FileText,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  adminLogout,
  deleteAdminDocument,
  listAdminDocuments,
  replaceAdminDocument,
  reprocessAdminDocument,
  uploadAdminDocument,
} from '../../services/adminApi';

function formatBytes(bytes) {
  if (!bytes || Number(bytes) <= 0) return '—';
  const n = Number(bytes);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export default function AdminDashboard({
  admin,
  storageProvider: initialStorage,
  darkTheme,
  onToggleTheme,
  onLogout,
}) {
  const [documents, setDocuments] = useState([]);
  const [storageProvider, setStorageProvider] = useState(initialStorage || 'local');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [banner, setBanner] = useState({ type: '', text: '' });

  const [title, setTitle] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [isLatestResume, setIsLatestResume] = useState(false);
  const [uploading, setUploading] = useState(false);

  const fileInputRef = useRef(null);
  const replaceInputRef = useRef(null);
  const replaceTargetRef = useRef(null);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listAdminDocuments();
      setDocuments(Array.isArray(data.documents) ? data.documents : []);
      if (data.storageProvider) setStorageProvider(data.storageProvider);
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to load documents.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setBanner({ type: 'error', text: 'Select a PDF or DOCX file first.' });
      return;
    }

    setBanner({ type: '', text: '' });
    setUploading(true);
    try {
      const res = await uploadAdminDocument({
        file: selectedFile,
        title,
        isLatestResume,
      });
      setBanner({
        type: 'success',
        text: `INDEXED // "${res.document.title}" (${res.document.chunkCount} chunks, v${res.document.version})`,
      });
      setTitle('');
      setSelectedFile(null);
      setIsLatestResume(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadDocuments();
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Upload failed.' });
      await loadDocuments();
    } finally {
      setUploading(false);
    }
  };

  const triggerReplace = (doc) => {
    replaceTargetRef.current = doc;
    replaceInputRef.current?.click();
  };

  const handleReplaceFile = async (e) => {
    const file = e.target.files?.[0];
    const target = replaceTargetRef.current;
    e.target.value = '';
    if (!file || !target) return;

    setBusyId(target.id);
    setBanner({ type: '', text: '' });
    try {
      const res = await replaceAdminDocument(target.id, { file, title: target.title });
      setBanner({
        type: 'success',
        text: `REPLACED // "${res.document.title}" now at v${res.document.version} (${res.document.chunkCount} chunks)`,
      });
      await loadDocuments();
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Replace failed.' });
    } finally {
      setBusyId(null);
      replaceTargetRef.current = null;
    }
  };

  const handleReprocess = async (doc) => {
    setBusyId(doc.id);
    setBanner({ type: '', text: '' });
    try {
      const res = await reprocessAdminDocument(doc.id);
      setBanner({
        type: 'success',
        text: `REPROCESSED // "${res.document.title}" v${res.document.version} (${res.document.chunkCount} chunks)`,
      });
      await loadDocuments();
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Reprocess failed.' });
      await loadDocuments();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (doc) => {
    if (confirmDeleteId !== doc.id) {
      setConfirmDeleteId(doc.id);
      return;
    }
    setConfirmDeleteId(null);
    setBusyId(doc.id);
    setBanner({ type: '', text: '' });
    try {
      await deleteAdminDocument(doc.id);
      setBanner({ type: 'success', text: `DELETED // "${doc.title}" and its vector chunks removed.` });
      await loadDocuments();
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Delete failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleLogout = async () => {
    try {
      await adminLogout();
    } finally {
      onLogout();
    }
  };

  const readyCount = documents.filter((d) => d.status === 'ready' && d.is_active).length;
  const totalChunks = documents
    .filter((d) => d.is_active && d.status === 'ready')
    .reduce((sum, d) => sum + Number(d.chunk_count || 0), 0);

  return (
    <div className="admin-container">
      <header className="admin-topbar">
        <div className="admin-brand">
          <span className="admin-dot" aria-hidden="true" />
          <div>
            <span className="admin-brand-title">HARISH.AI // KNOWLEDGE BASE</span>
            <span className="admin-brand-sub">SIGNED IN AS {admin?.email}</span>
          </div>
        </div>

        <div className="admin-topbar-actions">
          <Link to="/" className="admin-btn">
            <ArrowLeft size={13} />
            <span>Portfolio</span>
          </Link>
          <button type="button" className="admin-btn" onClick={onToggleTheme}>
            {darkTheme ? <Sun size={13} /> : <Moon size={13} />}
            <span>{darkTheme ? 'Light' : 'Dark'}</span>
          </button>
          <button type="button" className="admin-btn" onClick={handleLogout}>
            <LogOut size={13} />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      <section className="admin-stats" aria-label="Knowledge base metrics">
        <div className="admin-stat-card">
          <span className="admin-stat-label">Documents</span>
          <span className="admin-stat-value">{documents.length}</span>
        </div>
        <div className="admin-stat-card">
          <span className="admin-stat-label">Active & Ready</span>
          <span className="admin-stat-value">{readyCount}</span>
        </div>
        <div className="admin-stat-card">
          <span className="admin-stat-label">Vector Chunks</span>
          <span className="admin-stat-value">{totalChunks}</span>
        </div>
        <div className="admin-stat-card">
          <span className="admin-stat-label">Storage</span>
          <span className="admin-stat-value" style={{ fontSize: '18px', textTransform: 'uppercase' }}>
            {storageProvider}
          </span>
        </div>
      </section>

      {banner.text && (
        <div className={`admin-alert ${banner.type === 'error' ? 'is-error' : 'is-success'}`} role="status">
          {banner.text}
        </div>
      )}

      <section className="admin-panel">
        <h2 className="admin-panel-title">01. Upload Knowledge Document</h2>
        <form onSubmit={handleUpload}>
          <div className="admin-upload-grid">
            <div className="admin-field" style={{ marginBottom: 0 }}>
              <label className="admin-label" htmlFor="doc-title">
                Document Title
              </label>
              <input
                id="doc-title"
                type="text"
                className="admin-input"
                placeholder="e.g., GRC Architecture Notes"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={140}
              />
            </div>

            <div className="admin-field" style={{ marginBottom: 0 }}>
              <label className="admin-label" htmlFor="doc-file">
                PDF or DOCX (Max 10 MB)
              </label>
              <input
                ref={fileInputRef}
                id="doc-file"
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="admin-file-input"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              />
            </div>

            <button
              type="submit"
              className="admin-btn admin-btn-primary"
              style={{ height: '42px', padding: '0 18px' }}
              disabled={uploading || !selectedFile}
            >
              <Upload size={13} />
              <span>{uploading ? 'Indexing...' : 'Upload & Index'}</span>
            </button>
          </div>

          <div className="admin-upload-footer">
            <label className="admin-checkbox">
              <input
                type="checkbox"
                checked={isLatestResume}
                onChange={(e) => setIsLatestResume(e.target.checked)}
                disabled={Boolean(selectedFile && !selectedFile.name.toLowerCase().endsWith('.pdf'))}
              />
              <span>Mark as latest Resume PDF (replaces active resume version)</span>
            </label>
            <span className="admin-hint">
              Files are stored privately, magic-byte validated, chunked, and embedded via Gemini.
            </span>
          </div>
        </form>
      </section>

      <section className="admin-panel">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '16px',
            gap: '12px',
          }}
        >
          <h2 className="admin-panel-title" style={{ margin: 0 }}>
            02. Indexed Documents
          </h2>
          <button type="button" className="admin-btn" onClick={loadDocuments} disabled={loading}>
            <RefreshCw size={12} />
            <span>Refresh</span>
          </button>
        </div>

        <input
          ref={replaceInputRef}
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          style={{ display: 'none' }}
          onChange={handleReplaceFile}
        />

        {loading ? (
          <div className="admin-empty">LOADING KNOWLEDGE SOURCES...</div>
        ) : documents.length === 0 ? (
          <div className="admin-empty">NO DOCUMENTS INDEXED YET.</div>
        ) : (
          <div className="admin-doc-list">
            {documents.map((doc) => {
              const isBusy = busyId === doc.id;
              const confirming = confirmDeleteId === doc.id;
              return (
                <article key={doc.id} className="admin-doc-row">
                  <div className="admin-doc-main">
                    <div className="admin-doc-title-line">
                      <FileText size={14} aria-hidden="true" />
                      <h3 className="admin-doc-title">{doc.title}</h3>
                      <span className={`admin-badge is-${doc.status}`}>{doc.status}</span>
                      {doc.is_latest_resume ? (
                        <span className="admin-badge is-resume">LATEST RESUME</span>
                      ) : null}
                      {!doc.is_active && doc.status !== 'failed' ? (
                        <span className="admin-badge">INACTIVE</span>
                      ) : null}
                    </div>

                    <div className="admin-doc-meta">
                      <span>TYPE: {String(doc.source_type).toUpperCase()}</span>
                      <span>v{doc.version}</span>
                      <span>{doc.chunk_count} CHUNKS</span>
                      <span>{formatBytes(doc.file_size_bytes)}</span>
                      <span>UPDATED: {formatDate(doc.updated_at)}</span>
                    </div>

                    {doc.error_message ? (
                      <div className="admin-doc-error">ERR // {doc.error_message}</div>
                    ) : null}
                  </div>

                  <div className="admin-doc-actions">
                    <button
                      type="button"
                      className="admin-btn"
                      onClick={() => triggerReplace(doc)}
                      disabled={isBusy}
                    >
                      <Upload size={12} />
                      <span>Replace</span>
                    </button>
                    <button
                      type="button"
                      className="admin-btn"
                      onClick={() => handleReprocess(doc)}
                      disabled={isBusy}
                    >
                      <RefreshCw size={12} />
                      <span>{doc.status === 'failed' ? 'Retry' : 'Reprocess'}</span>
                    </button>
                    <button
                      type="button"
                      className={`admin-btn admin-btn-danger ${confirming ? 'is-confirming' : ''}`}
                      onClick={() => handleDelete(doc)}
                      onBlur={() => setConfirmDeleteId(null)}
                      disabled={isBusy}
                    >
                      <Trash2 size={12} />
                      <span>{confirming ? 'Confirm?' : 'Delete'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
