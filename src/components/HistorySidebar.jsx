import React, { useContext, useState, useMemo } from 'react';
import { SidebarContext } from '../context/SidebarContext';
import { useDatabaseContext } from '../context/DatabaseContext';
import '../styles/HistorySidebar.css';

const HistorySidebar = () => {
  const { sidebarVisible, closeSidebar } = useContext(SidebarContext);
  const { history, loadHistoryItem, currentHistoryId, deleteHistoryItem, renameHistoryItem } = useDatabaseContext();
  const [openMenuId, setOpenMenuId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');

  // Format name for display - replace underscores with spaces
  const formatName = (name) => {
    return name ? name.replace(/_/g, ' ') : name;
  };

  const formatDate = (isoString) => {
    const date = new Date(isoString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const handleMenuClick = (e, itemId) => {
    e.stopPropagation();
    setOpenMenuId(openMenuId === itemId ? null : itemId);
  };

  const handleRename = (e, item) => {
    e.stopPropagation();
    setEditingId(item.id);
    setEditName(item.name);
    setOpenMenuId(null);
  };

  const handleRenameSubmit = (e, itemId) => {
    e.stopPropagation();
    if (editName.trim()) {
      renameHistoryItem(itemId, editName.trim());
    }
    setEditingId(null);
    setEditName('');
  };

  const handleRenameKeyDown = (e, itemId) => {
    if (e.key === 'Enter') {
      handleRenameSubmit(e, itemId);
    } else if (e.key === 'Escape') {
      setEditingId(null);
      setEditName('');
    }
  };

  const handleDelete = (e, itemId) => {
    e.stopPropagation();
    deleteHistoryItem(itemId);
    setOpenMenuId(null);
  };

  // Close menu when clicking outside
  const handleOverlayClick = () => {
    setOpenMenuId(null);
  };

  // Memoize sorted history to avoid unnecessary sorts on every render
  const sortedHistory = useMemo(() => {
    return [...history].sort((a, b) => new Date(b.lastModified) - new Date(a.lastModified));
  }, [history]);

  return (
    <div className={`history-sidebar ${sidebarVisible ? 'visible' : ''}`}>
      {openMenuId && <div className="menu-overlay" onClick={handleOverlayClick} />}
      <div className="history-content">
        <div className="history-header">
          <h3>History</h3>
          <span className="history-count">{history.length}</span>
        </div>
        <div className="history-scroll-area">
          {history.length === 0 ? (
            <div className="history-empty">
              <p>No databases finalized yet</p>
              <span>Finalize a database to save it here</span>
            </div>
          ) : (
            <ul className="history-list">
              {sortedHistory.map((item) => (
                <li
                  key={item.id}
                  className={`history-item ${currentHistoryId === item.id ? 'active' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (editingId !== item.id) {
                      loadHistoryItem(item.id);
                      window.dispatchEvent(new CustomEvent('switchMobileTab', { detail: 'chat' }));
                      closeSidebar();
                    }
                  }}
                >
                  <div className="history-item-icon">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4" />
                    </svg>
                  </div>
                  <div className="history-item-content">
                    {editingId === item.id ? (
                      <input
                        type="text"
                        className="history-item-rename-input"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => handleRenameKeyDown(e, item.id)}
                        onBlur={(e) => handleRenameSubmit(e, item.id)}
                        onClick={(e) => e.stopPropagation()}
                        autoFocus
                      />
                    ) : (
                      <div className="history-item-name">{formatName(item.name)}</div>
                    )}
                    <div className="history-item-meta">
                      <span className="history-item-queries">{item.queries.length} {item.queries.length === 1 ? 'query' : 'queries'}</span>
                      <span className="history-item-dot">•</span>
                      <span className="history-item-time">{formatDate(item.lastModified)}</span>
                    </div>
                  </div>
                  <button
                    className="history-item-menu-btn"
                    onClick={(e) => handleMenuClick(e, item.id)}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                      <circle cx="12" cy="5" r="2" />
                      <circle cx="12" cy="12" r="2" />
                      <circle cx="12" cy="19" r="2" />
                    </svg>
                  </button>
                  {openMenuId === item.id && (
                    <div className="history-item-dropdown">
                      <button
                        className="dropdown-item"
                        onClick={(e) => handleRename(e, item)}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                        </svg>
                        Rename
                      </button>
                      <button
                        className="dropdown-item dropdown-item-danger"
                        onClick={(e) => handleDelete(e, item.id)}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                        Delete
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};

export default HistorySidebar;