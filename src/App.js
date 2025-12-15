import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import { SidebarProvider } from './context/SidebarContext';
import { DatabaseProvider } from './context/DatabaseContext';
import './App.css';
import Home from './components/Home';

function App() {
  return (
    <Router>
      <div className="App">
        <SidebarProvider>
          <DatabaseProvider>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/layout" element={<Layout />} />
            </Routes>
          </DatabaseProvider>
        </SidebarProvider>
      </div>
    </Router>
  );  
}

export default App;
