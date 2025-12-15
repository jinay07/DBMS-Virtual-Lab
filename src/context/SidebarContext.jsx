import React, { createContext, useState } from 'react';

// Create a context for the sidebar
export const SidebarContext = createContext();

// Create a provider component
export const SidebarProvider = ({ children }) => {
  const [sidebarVisible, setSidebarVisible] = useState(false);

  // Function to toggle sidebar visibility
  const toggleSidebar = () => {
    setSidebarVisible(!sidebarVisible);
  };

  // Close sidebar
  const closeSidebar = () => {
    setSidebarVisible(false);
  };

  return (
    <SidebarContext.Provider value={{ sidebarVisible, toggleSidebar, closeSidebar }}>
      {children}
    </SidebarContext.Provider>
  );
}; 