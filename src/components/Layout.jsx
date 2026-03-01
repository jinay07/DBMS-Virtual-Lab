import React, { useContext, useState, useEffect } from 'react';
import Header from './Header';
import LeftPanel from './LeftPanel';
import RightPanel from './RightPanel';
import { SidebarContext } from '../context/SidebarContext';
import { useDatabaseContext } from '../context/DatabaseContext';
import { useTheme } from '../context/ThemeContext';
import '../styles/Layout.css';

const Layout = () => {
  const { sidebarVisible, closeSidebar } = useContext(SidebarContext);
  const { setActiveTab } = useDatabaseContext();
  const { isDarkMode } = useTheme();
  const [mobileTab, setMobileTab] = useState('chat');

  useEffect(() => {
    document.body.setAttribute('data-theme', isDarkMode ? 'dark' : 'light');
  }, [isDarkMode]);

  useEffect(() => {
    const handleSwitch = (e) => handleMobileTabClick(e.detail);
    window.addEventListener('switchMobileTab', handleSwitch);
    return () => window.removeEventListener('switchMobileTab', handleSwitch);
  }, []);

  const handleMobileTabClick = (tab) => {
    setMobileTab(tab);
    // Sync with RightPanel's activeTab when switching to diagram/migration/query
    if (tab !== 'chat') {
      setActiveTab(tab);
    }
  };

  return (
    <div className={`layout ${sidebarVisible ? 'sidebar-visible' : ''}`} data-mobile-tab={mobileTab}>
      <Header />

      {/* Mobile Navigation - Hidden on desktop via CSS */}
      <div className="mobile-nav">
        <button
          className={`mobile-nav-btn ${mobileTab === 'chat' ? 'active' : ''}`}
          onClick={() => handleMobileTabClick('chat')}
        >
          <span className="mobile-nav-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
              <path d="M14 1a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-2.5a2 2 0 0 0-1.6.8L8 14.333 6.1 11.8a2 2 0 0 0-1.6-.8H2a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1h12zM2 0a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2.5l3.5 4.667L11.5 12h2.5a2 2 0 0 0 2-2V2a2 2 0 0 0-2-2H2z" />
              <path d="M3 5.5a1 1 0 1 1 2 0 1 1 0 0 1-2 0zm4 0a1 1 0 1 1 2 0 1 1 0 0 1-2 0zm4 0a1 1 0 1 1 2 0 1 1 0 0 1-2 0z" />
            </svg>
          </span>
          Chat
        </button>
        <button
          className={`mobile-nav-btn ${mobileTab === 'diagram' ? 'active' : ''}`}
          onClick={() => handleMobileTabClick('diagram')}
        >
          <span className="mobile-nav-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M6.5 9V11.1C6.5 13.3402 6.5 14.4603 6.93597 15.316C7.31947 16.0686 7.93139 16.6805 8.68404 17.064C9.53969 17.5 10.6598 17.5 12.9 17.5H15M5.6 9H7.4C7.96005 9 8.24008 9 8.45399 8.89101C8.64215 8.79513 8.79513 8.64215 8.89101 8.45399C9 8.24008 9 7.96005 9 7.4V5.6C9 5.03995 9 4.75992 8.89101 4.54601C8.79513 4.35785 8.64215 4.20487 8.45399 4.10899C8.24008 4 7.96005 4 7.4 4H5.6C5.03995 4 4.75992 4 4.54601 4.10899C4.35785 4.20487 4.20487 4.35785 4.10899 4.54601C4 4.75992 4 5.03995 4 5.6V7.4C4 7.96005 4 8.24008 4.10899 8.45399C4.20487 8.64215 4.35785 8.79513 4.54601 8.89101C4.75992 9 5.03995 9 5.6 9ZM16.6 20H18.4C18.9601 20 19.2401 20 19.454 19.891C19.6422 19.7951 19.7951 19.6422 19.891 19.454C20 19.2401 20 18.9601 20 18.4V16.6C20 16.0399 20 15.7599 19.891 15.546C19.7951 15.3578 19.6422 15.2049 19.454 15.109C19.2401 15 18.9601 15 18.4 15H16.6C16.0399 15 15.7599 15 15.546 15.109C15.3578 15.2049 15.2049 15.3578 15.109 15.546C15 15.7599 15 16.0399 15 16.6V18.4C15 18.9601 15 19.2401 15.109 19.454C15.2049 19.6422 15.3578 19.7951 15.546 19.891C15.7599 20 16.0399 20 16.6 20Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          Diagram
        </button>
        <button
          className={`mobile-nav-btn ${mobileTab === 'migration' ? 'active' : ''}`}
          onClick={() => handleMobileTabClick('migration')}
        >
          <span className="mobile-nav-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" fill="currentColor" viewBox="0 0 16 16">
              <path d="M5 4a.5.5 0 0 0 0 1h6a.5.5 0 0 0 0-1H5zm-.5 2.5A.5.5 0 0 1 5 6h6a.5.5 0 0 1 0 1H5a.5.5 0 0 1-.5-.5zM5 8a.5.5 0 0 0 0 1h6a.5.5 0 0 0 0-1H5zm0 2a.5.5 0 0 0 0 1h3a.5.5 0 0 0 0-1H5z" />
              <path d="M2 2a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V2zm10-1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1z" />
            </svg>
          </span>
          Migrations
        </button>
        <button
          className={`mobile-nav-btn ${mobileTab === 'query' ? 'active' : ''}`}
          onClick={() => handleMobileTabClick('query')}
        >
          <span className="mobile-nav-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
              <path d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14zm0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16z" />
              <path d="M5.255 5.786a.237.237 0 0 0 .241.247h.825c.138 0 .248-.113.266-.25.09-.656.54-1.134 1.342-1.134.686 0 1.314.343 1.314 1.168 0 .635-.374.927-.965 1.371-.673.489-1.206 1.06-1.168 1.987l.003.217a.25.25 0 0 0 .25.246h.811a.25.25 0 0 0 .25-.25v-.105c0-.718.273-.927 1.01-1.486.609-.463 1.244-.977 1.244-2.056 0-1.511-1.276-2.241-2.673-2.241-1.267 0-2.655.59-2.75 2.286zm1.557 5.763c0 .533.425.927 1.01.927.609 0 1.028-.394 1.028-.927 0-.552-.42-.94-1.029-.94-.584 0-1.009.388-1.009.94z" />
            </svg>
          </span>
          Query
        </button>
      </div>

      <div className={`panels-container ${sidebarVisible ? 'sidebar-visible' : ''}`}>
        <LeftPanel />
        <RightPanel />
      </div>
      {sidebarVisible && <div className="sidebar-overlay" onClick={closeSidebar}></div>}
    </div>
  );
};

export default Layout;