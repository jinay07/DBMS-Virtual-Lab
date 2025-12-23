import React from 'react';
import DiagramSection from './DiagramSection';
import MigrationSection from './MigrationSection';
import QuerySection from './QuerySection';
import { useDatabaseContext } from '../context/DatabaseContext';
import '../styles/RightPanel.css';

const RightPanel = () => {
  const { activeTab, setActiveTab, schema, isFinalized } = useDatabaseContext();

  return (
    <div className="right-panel">
      <div className="right-panel-tabs">
        <button 
          className={`tab-btn ${activeTab === 'diagram' ? 'active' : ''}`}
          onClick={() => setActiveTab('diagram')}
        >
          <span className="tab-icon">⊞</span>
          Diagram
        </button>
        <button 
          className={`tab-btn ${activeTab === 'migration' ? 'active' : ''}`}
          onClick={() => setActiveTab('migration')}
        >
          <span className="tab-icon migration-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
              <path d="M5 4a.5.5 0 0 0 0 1h6a.5.5 0 0 0 0-1H5zm-.5 2.5A.5.5 0 0 1 5 6h6a.5.5 0 0 1 0 1H5a.5.5 0 0 1-.5-.5zM5 8a.5.5 0 0 0 0 1h6a.5.5 0 0 0 0-1H5zm0 2a.5.5 0 0 0 0 1h3a.5.5 0 0 0 0-1H5z"/>
              <path d="M2 2a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V2zm10-1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1z"/>
            </svg>
          </span>
          Migrations
        </button>
        <button 
          className={`tab-btn ${activeTab === 'query' ? 'active' : ''} ${isFinalized ? 'finalized' : ''}`}
          onClick={() => setActiveTab('query')}
        >
          <span className="tab-icon query-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
              <path d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14zm0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16z"/>
              <path d="M5.255 5.786a.237.237 0 0 0 .241.247h.825c.138 0 .248-.113.266-.25.09-.656.54-1.134 1.342-1.134.686 0 1.314.343 1.314 1.168 0 .635-.374.927-.965 1.371-.673.489-1.206 1.06-1.168 1.987l.003.217a.25.25 0 0 0 .25.246h.811a.25.25 0 0 0 .25-.25v-.105c0-.718.273-.927 1.01-1.486.609-.463 1.244-.977 1.244-2.056 0-1.511-1.276-2.241-2.673-2.241-1.267 0-2.655.59-2.75 2.286zm1.557 5.763c0 .533.425.927 1.01.927.609 0 1.028-.394 1.028-.927 0-.552-.42-.94-1.029-.94-.584 0-1.009.388-1.009.94z"/>
            </svg>
          </span>
          Query
        </button>
      </div>
      <div className="right-panel-content">
        {activeTab === 'diagram' && <DiagramSection tables={schema?.tables || []} relationships={schema?.relationships || []} />}
        {activeTab === 'migration' && <MigrationSection />}
        {activeTab === 'query' && <QuerySection />}
      </div>
    </div>
  );
};

export default RightPanel; 