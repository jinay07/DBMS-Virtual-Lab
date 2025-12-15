import React from 'react';
import DiagramSection from './DiagramSection';
import MigrationSection from './MigrationSection';
import { useDatabaseContext } from '../context/DatabaseContext';
import '../styles/RightPanel.css';

const RightPanel = () => {
  const { activeTab, setActiveTab, schema } = useDatabaseContext();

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
      </div>
      <div className="right-panel-content">
        {activeTab === 'diagram' && <DiagramSection tables={schema?.tables || []} relationships={schema?.relationships || []} />}
        {activeTab === 'migration' && <MigrationSection />}
      </div>
    </div>
  );
};

export default RightPanel; 