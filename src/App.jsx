import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import { SidebarProvider } from './context/SidebarContext';
import { DatabaseProvider } from './context/DatabaseContext';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import './App.css';
import Home from './components/Home';
import About from './components/About';
import Login from './components/Login';
import Feedback from './components/Feedback';

function App() {
  return (
    <Router>
      <div className="App">
        <AuthProvider>
          <SidebarProvider>
            <DatabaseProvider>
              <ThemeProvider>
                <Routes>
                  <Route path="/" element={<Home />} />
                  <Route path="/layout" element={<Layout />} />
                  <Route path="/about" element={<About />} />
                  <Route path="/login" element={<Login />} />
                  <Route path="/feedback" element={<Feedback />} />
                </Routes>
              </ThemeProvider>
            </DatabaseProvider>
          </SidebarProvider>
        </AuthProvider>
      </div>
    </Router>
  );
}

export default App;
