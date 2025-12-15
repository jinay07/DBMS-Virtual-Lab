import React, { useContext } from 'react';
import { SidebarContext } from '../context/SidebarContext';
import '../styles/HistorySidebar.css';

const HistorySidebar = () => {
  const { sidebarVisible } = useContext(SidebarContext);
  
  return (
    <div className={`history-sidebar ${sidebarVisible ? 'visible' : ''}`}>
      <div className="history-content">
        <ul className="history-list">
          <li className="history-item"></li>
          <li className="history-item"></li>
          <li className="history-item"></li>
          <li className="history-item"></li>
        </ul>
      </div>
    </div>
  );
};

export default HistorySidebar; 