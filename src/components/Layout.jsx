import React, { useContext } from 'react';
import Header from './Header';
import LeftPanel from './LeftPanel';
import RightPanel from './RightPanel';
import { SidebarContext } from '../context/SidebarContext';
import '../styles/Layout.css';

const Layout = () => {
  const { sidebarVisible, closeSidebar } = useContext(SidebarContext);

  return (
    <div className={`layout ${sidebarVisible ? 'sidebar-visible' : ''}`}>
      <Header />
      <div className={`panels-container ${sidebarVisible ? 'sidebar-visible' : ''}`}>
        <LeftPanel />
        <RightPanel />
      </div>
      {sidebarVisible && <div className="sidebar-overlay" onClick={closeSidebar}></div>}
    </div>
  );
};

export default Layout; 