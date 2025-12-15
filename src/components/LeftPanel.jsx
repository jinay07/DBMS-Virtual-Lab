import React, { useContext, useEffect } from 'react';
import ChatBox from './ChatBox';
import HistorySidebar from './HistorySidebar';
import { SidebarContext } from '../context/SidebarContext';
import '../styles/LeftPanel.css';

const LeftPanel = () => {
  const { sidebarVisible, closeSidebar } = useContext(SidebarContext);

  // Close sidebar when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      // Check if click is outside the sidebar and not on the hamburger menu button
      if (sidebarVisible && 
          !event.target.closest('.history-sidebar') && 
          !event.target.closest('.menu-btn')) {
        closeSidebar();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [sidebarVisible, closeSidebar]);

  return (
    <div className="left-panel">
      <HistorySidebar />
      <div className="panel-content">
        <ChatBox />
      </div>
    </div>
  );
};

export default LeftPanel; 