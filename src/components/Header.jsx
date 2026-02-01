import React, { useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import '../styles/Header.css';
import { SidebarContext } from '../context/SidebarContext';
import { useDatabaseContext } from '../context/DatabaseContext';
import { useAuth } from '../context/AuthContext';

const Header = () => {
  const { toggleSidebar } = useContext(SidebarContext);
  const { startNewChat, history, currentHistoryId } = useDatabaseContext();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [showLogoutModal, setShowLogoutModal] = React.useState(false);

  const currentSession = history.find(item => item.id === currentHistoryId);
  const sessionName = currentSession?.name?.replace(/_/g, ' ') || (currentHistoryId ? 'Untitled Database' : '');

  const handleLogoutClick = () => {
    setShowLogoutModal(true);
  };

  const confirmLogout = async () => {
    try {
      await logout();
      navigate('/');
      setShowLogoutModal(false);
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  const cancelLogout = () => {
    setShowLogoutModal(false);
  };

  return (
    <div className="header">
      <button
        className="header-btn"
        onClick={() => navigate('/')}
        title="Home"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
          <polyline points="9 22 9 12 15 12 15 22"></polyline>
        </svg>
      </button>

      <button className="header-btn menu-btn" onClick={toggleSidebar} title="Toggle Sidebar">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="3" y1="12" x2="21" y2="12"></line>
          <line x1="3" y1="6" x2="21" y2="6"></line>
          <line x1="3" y1="18" x2="21" y2="18"></line>
        </svg>
      </button>


      <button
        className="header-btn new-chat-btn"
        onClick={startNewChat}
        title="Start New Chat"
        >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="5" x2="12" y2="19"></line>
          <line x1="5" y1="12" x2="19" y2="12"></line>
        </svg>
      </button>

      {sessionName && (
        <span className="header-session-name">{sessionName}</span>
      )}
      
      <button
        className="header-btn"
        onClick={handleLogoutClick}
        style={{ marginLeft: 'auto' }}
        title="Log Out"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
          <polyline points="16 17 21 12 16 7"></polyline>
          <line x1="21" y1="12" x2="9" y2="12"></line>
        </svg>
      </button>

      {/* Logout Confirmation Modal */}
      {showLogoutModal && (
        <div className="logout-modal-overlay">
          <div className="logout-modal-container">
            <h2 className="logout-modal-title">Are you sure you<br />want to log out?</h2>
            <p className="logout-modal-text">
              Log out of DBMS Virtual Lab as <br />
              <span className="logout-email">{user?.email || 'user'}</span>?
            </p>
            <div className="logout-modal-actions">
              <button className="logout-btn-confirm" onClick={confirmLogout}>Log out</button>
              <button className="logout-btn-cancel" onClick={cancelLogout}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Header; 