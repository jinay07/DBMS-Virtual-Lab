import React, { useContext } from 'react';
import { SidebarContext } from '../context/SidebarContext';
import { useDatabaseContext } from '../context/DatabaseContext';
import '../styles/HistorySidebar.css';

const HistorySidebar = () => {
  const { sidebarVisible } = useContext(SidebarContext);
  const { history, loadHistoryItem, currentHistoryId } = useDatabaseContext();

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

  return (
    <div className={`history-sidebar ${sidebarVisible ? 'visible' : ''}`}>
      <div className="history-content">
        <div className="history-header">
          <h3>History</h3>
          <span className="history-count">{history.length}</span>
        </div>
        {history.length === 0 ? (
          <div className="history-empty">
            <p>No databases finalized yet</p>
            <span>Finalize a database to save it here</span>
          </div>
        ) : (
          <ul className="history-list">
            {history.map((item) => (
              <li
                key={item.id}
                className={`history-item ${currentHistoryId === item.id ? 'active' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  loadHistoryItem(item.id);
                }}
              >
                <div className="history-item-icon">
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4" />
                  </svg>
                </div>
                <div className="history-item-content">
                  <div className="history-item-name">{formatName(item.name)}</div>
                  <div className="history-item-meta">
                    <span className="history-item-queries">{item.queries.length} {item.queries.length === 1 ? 'query' : 'queries'}</span>
                    <span className="history-item-dot">•</span>
                    <span className="history-item-time">{formatDate(item.lastModified)}</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default HistorySidebar; 