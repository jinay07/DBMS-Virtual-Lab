import React, { createContext, useState } from 'react';

// Create a context for the sidebar
export const SidebarContext = createContext();

// Create a provider component
export const SidebarProvider = ({ children }) => {
  const [sidebarVisible, setSidebarVisible] = useState(false);

  // Function to toggle sidebar visibility
  const toggleSidebar = React.useCallback(() => {
    setSidebarVisible(prev => !prev);
  }, []);

  // Close sidebar
  const closeSidebar = React.useCallback(() => {
    setSidebarVisible(false);
  }, []);

  const value = React.useMemo(() => ({
    sidebarVisible,
    toggleSidebar,
    closeSidebar
  }), [sidebarVisible, toggleSidebar, closeSidebar]);

  return (
    <SidebarContext.Provider value={value}>
      {children}
    </SidebarContext.Provider>
  );
}; 