import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import '../styles/Home.css';
import logo from '../kjsieit-logo.svg';

const sqlExamples = [
  'CREATE TABLE students (id INT, name VARCHAR(100), age INT);',
  'SELECT * FROM products WHERE price > 100;',
  'INSERT INTO users (name, email) VALUES ("John", "john@email.com");',
  'CREATE TABLE courses (id INT PRIMARY KEY, title VARCHAR(200));'
];

const Home = () => {
  const [cursorPos, setCursorPos] = useState({ x: 0, y: 0 });
  const [followerPos, setFollowerPos] = useState({ x: 0, y: 0 });
  const [promptValue, setPromptValue] = useState('');
  const [particles, setParticles] = useState([]);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [typedText, setTypedText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [loopNum, setLoopNum] = useState(0);
  const [lastCursorParticleTime, setLastCursorParticleTime] = useState(0);
  const [activeSQLColor, setActiveSQLColor] = useState(null);

  useEffect(() => {
    const tick = () => {
      let i = loopNum % sqlExamples.length;
      let fullText = sqlExamples[i];
      let updatedText = isDeleting 
        ? fullText.substring(0, typedText.length - 1) 
        : fullText.substring(0, typedText.length + 1);

      setTypedText(updatedText);

      if (!isDeleting && updatedText === fullText) {
        setTimeout(() => setIsDeleting(true), 2000);
      } else if (isDeleting && updatedText === '') {
        setIsDeleting(false);
        setLoopNum(loopNum + 1);
      }
    };

    let ticker = setInterval(() => {
      tick();
    }, isDeleting ? 50 : 100);

    return () => clearInterval(ticker);
  }, [typedText, isDeleting, loopNum]);

  useEffect(() => {
    const autoGenerateParticles = setInterval(() => {
      const particleCount = Math.floor(Math.random() * 2) + 2;
      for (let i = 0; i < particleCount; i++) {
        const x = Math.random() * window.innerWidth;
        const y = Math.random() * window.innerHeight;
        createParticle(x, y, true);
      }
    }, 1000);

    return () => clearInterval(autoGenerateParticles);
  }, []);

  useEffect(() => {
    const handleMouseMove = (e) => {
      setCursorPos({ x: e.clientX, y: e.clientY });

      setTimeout(() => {
        setFollowerPos({ x: e.clientX, y: e.clientY });
      }, 100);

      const now = Date.now();
      if (now - lastCursorParticleTime > 200 && Math.random() > 0.88) {
        createParticle(e.clientX, e.clientY, false);
        setLastCursorParticleTime(now);
      }
    };

    document.addEventListener('mousemove', handleMouseMove);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
    };
  }, [lastCursorParticleTime]);

  const createParticle = (x, y, isAuto = false) => {
    const particleTypes = [
      { type: 'circle', isText: false },
      { type: 'square', isText: false },
      { type: 'triangle', isText: false },
      { type: 'dot', isText: false },
      { type: 'pk', isText: true, text: 'PK' },
      { type: 'fk', isText: true, text: 'FK' },
      { type: 'unique', isText: true, text: 'UNIQUE' },
      { type: 'not-null', isText: true, text: 'NOT NULL' },
      { type: 'table', isText: true, text: '▦' },
      { type: 'database', isText: true, text: '⚡' },
      { type: 'key', isText: true, text: '🔑' },
      { type: 'index', isText: true, text: 'IDX' },
      { type: 'constraint', isText: true, text: 'CHECK' },
      { type: 'auto-inc', isText: true, text: 'AI' },
      { type: 'default', isText: true, text: 'DEFAULT' }
    ];

    const colors = [
      'rgba(165, 12, 34, 0.95)',
      'rgba(185, 32, 54, 0.95)',
      'rgba(145, 0, 24, 0.95)',
      'rgba(205, 42, 64, 0.95)'
    ];

    const randomParticle = particleTypes[Math.floor(Math.random() * particleTypes.length)];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];

    const newParticle = {
      id: Date.now() + Math.random(),
      x,
      y,
      delay: Math.random() * 0.2,
      type: randomParticle.type,
      isText: randomParticle.isText,
      text: randomParticle.text || '',
      color: randomColor,
      isAuto: isAuto,
      rotation: Math.random() * 360,
      size: isAuto ? (Math.random() * 10 + 8) : (Math.random() * 8 + 6)
    };

    setParticles((prev) => [...prev, newParticle]);

    setTimeout(() => {
      setParticles((prev) => prev.filter((p) => p.id !== newParticle.id));
    }, isAuto ? 5000 : 4000);
  };

  const renderParticle = (particle) => {
    const size = particle.size;

    if (particle.isText) {
      return (
        <span
          style={{
            fontSize: `${size}px`,
            fontWeight: 'bold',
            color: particle.color,
            textShadow: `0 0 ${size * 2}px ${particle.color}`,
            transform: `rotate(${particle.rotation}deg)`
          }}
        >
          {particle.text}
        </span>
      );
    }

    const shapeStyles = {
      width: `${size}px`,
      height: `${size}px`,
      background: particle.color,
      boxShadow: `0 0 ${size}px ${particle.color}`
    };

    if (particle.type === 'circle' || particle.type === 'dot') {
      return <div style={{ ...shapeStyles, borderRadius: '50%' }}></div>;
    }

    if (particle.type === 'square') {
      return <div style={{ ...shapeStyles, borderRadius: '2px' }}></div>;
    }

    if (particle.type === 'triangle') {
      return (
        <div
          style={{
            width: 0,
            height: 0,
            borderLeft: `${size / 2}px solid transparent`,
            borderRight: `${size / 2}px solid transparent`,
            borderBottom: `${size}px solid ${particle.color}`,
            filter: `drop-shadow(0 0 ${size}px ${particle.color})`
          }}
        ></div>
      );
    }
  };

  const handlePromptClick = (text) => {
    setPromptValue(text);
  };

  const toggleMobileMenu = () => {
    setIsMobileMenuOpen(!isMobileMenuOpen);
  };

  return (
    <div className="body">
      <div className="gradient-orb orb-1"></div>
      <div className="gradient-orb orb-2"></div>
      <div className="gradient-orb orb-3"></div>

      <div className="cursor" style={{ left: `${cursorPos.x}px`, top: `${cursorPos.y}px` }}></div>
      <div className="cursor-follower" style={{ left: `${followerPos.x}px`, top: `${followerPos.y}px` }}></div>

      {particles.map((particle) => (
        <div
          key={particle.id}
          className={`particle ${particle.isAuto ? 'auto-particle' : 'cursor-particle'}`}
          style={{
            left: `${particle.x}px`,
            top: `${particle.y}px`,
            animationDelay: `${particle.delay}s`
          }}
        >
          {renderParticle(particle)}
        </div>
      ))}

      <header>
        <nav>
          <div className="logo">
            <img src={logo} alt="KJSIEIT Logo" />
          </div>

          <div className="hamburger" onClick={toggleMobileMenu}>
            <span className={isMobileMenuOpen ? 'active' : ''}></span>
            <span className={isMobileMenuOpen ? 'active' : ''}></span>
            <span className={isMobileMenuOpen ? 'active' : ''}></span>
          </div>

          <div className="desktop-nav">
            <ul className="nav-links">
              <li><Link to="/">Home</Link></li>
              <li><Link to="/about">About</Link></li>
              <li><a href="#demo" className="btn-login">Login</a></li>
            </ul>
          </div>
        </nav>
      </header>

      <div className={`mobile-menu-overlay ${isMobileMenuOpen ? 'active' : ''}`}>
        <div className="mobile-menu-close" onClick={toggleMobileMenu}>
          <span></span>
          <span></span>
        </div>
        <ul className="mobile-menu-links">
          <li><a href="#home" onClick={toggleMobileMenu}>Home</a></li>
          <li><Link to="/about" onClick={toggleMobileMenu}>About</Link></li>
          <li><a href="#demo" onClick={toggleMobileMenu}>Login</a></li>
        </ul>
      </div>

      <section className="hero" id="home">
        <div className="hero-content">
          <div className="hero-text">
            <div className="welcome-badge">
              <span className="badge-icon">✨</span>
              <span className="badge-text">Welcome to DBMS Virtual Lab</span>
            </div>
            <h1>
              Transform your ideas into <span className="gradient-text">SQL Magic</span>
            </h1>
            <p className="subtitle">
              Transform your ideas into structured databases instantly. Just describe what you need, and watch your tables come to life.
            </p>
            <div className="cta-buttons">
              <Link to="/layout" className="btn btn-primary">Start Building</Link>
              <a href="#features" className="btn btn-secondary">Learn More</a>
            </div>
          </div>
        </div>
      </section>

      <section className="sql-preview-section" id="sql-in-action">
        <div className="sql-preview-container">
          <h2 className="section-title" style={{ color: '#A50C22' }}>SQL in Action</h2>
          <p className="section-subtitle">
            Watch as your natural language transforms into executable SQL queries in real-time
          </p>

          <div className="sql-preview">
            <div className="sql-window">
              <div className="sql-header">
                <div className="sql-dots">
                  <div 
                    className="sql-dot" 
                    onClick={() => setActiveSQLColor('red')}
                  ></div>
                  <div 
                    className="sql-dot" 
                    onClick={() => setActiveSQLColor('yellow')}
                  ></div>
                  <div 
                    className="sql-dot" 
                    onClick={() => setActiveSQLColor('green')}
                  ></div>
                </div>
                <div className="sql-label">SQL Terminal</div>
                <div className="sql-actions">
                  <span className="sql-action">⚙</span>
                  <span className="sql-action">⌘</span>
                </div>
              </div>
              <div className="sql-code">
                <div className="line-numbers">
                  <span>1</span>
                </div>
                <div className={`code-content ${activeSQLColor ? `sql-${activeSQLColor}` : ''}`}>
                  <span className="sql-prompt" style={{ color: '#a8ff60' }}>$</span> 
                  <span>{typedText}</span>
                  <span className="cursor-blink">|</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="demo-section" id="demo">
        <div className="demo-container">
          <div className="demo-box">
            <h2 className="demo-title">Try Your SQL Prompt</h2>
            <input
              type="text"
              className="prompt-input"
              placeholder="E.g., Create a table for students with id, name, and age..."
              value={promptValue}
              onChange={(e) => setPromptValue(e.target.value)}
            />
            <div className="example-prompts">
              <span className="example-tag" onClick={() => handlePromptClick('Students table')}>Students table</span>
              <span className="example-tag" onClick={() => handlePromptClick('Products inventory')}>Products inventory</span>
              <span className="example-tag" onClick={() => handlePromptClick('E-commerce orders')}>E-commerce orders</span>
            </div>
          </div>
        </div>
      </section>

      <section className="features" id="features">
        <h2 className="section-title" style={{ color: '#A50C22' }}>Features of DBMS Virtual Lab</h2>
        <div className="features-grid">
          <div className="feature-card">
            <div className="feature-icon">⚡</div>
            <h3>Lightning Fast</h3>
            <p>Generate complex database schemas in seconds with our AI-powered engine. No manual coding required.</p>
          </div>
          <div className="feature-card">
            <div className="feature-icon">🎯</div>
            <h3>Smart Suggestions</h3>
            <p>Get intelligent recommendations for table structures, relationships, and optimizations.</p>
          </div>
          <div className="feature-card">
            <div className="feature-icon">🔒</div>
            <h3>Secure & Reliable</h3>
            <p>Your data is protected with enterprise-grade security and reliability you can trust.</p>
          </div>
        </div>
      </section>

      <section className="team-section" id="team">
        <h2 className="section-title" style={{ color: '#A50C22' }}>Meet Our Team</h2>
        <div className="team-grid">
          <div className="team-card">
            <div className="team-image-wrapper">
              <img src="https://via.placeholder.com/150" alt="Team Member 1" className="team-image" />
            </div>
            <h3 className="team-name">Faizaan Pochi</h3>
            <p className="team-role">Project Member</p>
            <p className="team-description">Expert in building scalable web applications and database solutions.</p>
            <div className="team-social">
              <a href="mailto:faizaan@example.com" className="social-icon" title="Email">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"/>
                </svg>
              </a>
              <a href="https://github.com" target="_blank" rel="noopener noreferrer" className="social-icon" title="GitHub">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.17 6.839 9.49.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.463-1.11-1.463-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.578 9.578 0 0112 6.836c.85.004 1.705.114 2.504.336 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.578.688.48C19.138 20.167 22 16.418 22 12c0-5.523-4.477-10-10-10z"/>
                </svg>
              </a>
              <a href="https://linkedin.com" target="_blank" rel="noopener noreferrer" className="social-icon" title="LinkedIn">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M19 3a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h14m-.5 15.5v-5.3a3.26 3.26 0 00-3.26-3.26c-.85 0-1.84.52-2.32 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 011.4 1.4v4.93h2.79M6.88 8.56a1.68 1.68 0 001.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 00-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/>
                </svg>
              </a>
            </div>
          </div>
          <div className="team-card">
            <div className="team-image-wrapper">
              <img src="https://via.placeholder.com/150" alt="Team Member 2" className="team-image" />
            </div>
            <h3 className="team-name">Jinay Modi</h3>
            <p className="team-role">Project Member</p>
            <p className="team-description">Passionate about creating intuitive and beautiful user experiences.</p>
            <div className="team-social">
              <a href="mailto:jinay@example.com" className="social-icon" title="Email">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"/>
                </svg>
              </a>
              <a href="https://github.com" target="_blank" rel="noopener noreferrer" className="social-icon" title="GitHub">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.17 6.839 9.49.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.463-1.11-1.463-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.578 9.578 0 0112 6.836c.85.004 1.705.114 2.504.336 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.578.688.48C19.138 20.167 22 16.418 22 12c0-5.523-4.477-10-10-10z"/>
                </svg>
              </a>
              <a href="https://linkedin.com" target="_blank" rel="noopener noreferrer" className="social-icon" title="LinkedIn">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M19 3a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h14m-.5 15.5v-5.3a3.26 3.26 0 00-3.26-3.26c-.85 0-1.84.52-2.32 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 011.4 1.4v4.93h2.79M6.88 8.56a1.68 1.68 0 001.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 00-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/>
                </svg>
              </a>
            </div>
          </div>

          <div className="team-card">
            <div className="team-image-wrapper">
              <img src="https://via.placeholder.com/150" alt="Team Member 3" className="team-image" />
            </div>
            <h3 className="team-name">Sarthak Todmal</h3>
            <p className="team-role">Project Member</p>
            <p className="team-description">Specialist in designing high-performance database systems.</p>
            <div className="team-social">
              <a href="mailto:sarthak@example.com" className="social-icon" title="Email">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"/>
                </svg>
              </a>
              <a href="https://github.com" target="_blank" rel="noopener noreferrer" className="social-icon" title="GitHub">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.17 6.839 9.49.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.463-1.11-1.463-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.578 9.578 0 0112 6.836c.85.004 1.705.114 2.504.336 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.578.688.48C19.138 20.167 22 16.418 22 12c0-5.523-4.477-10-10-10z"/>
                </svg>
              </a>
              <a href="https://linkedin.com" target="_blank" rel="noopener noreferrer" className="social-icon" title="LinkedIn">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M19 3a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h14m-.5 15.5v-5.3a3.26 3.26 0 00-3.26-3.26c-.85 0-1.84.52-2.32 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 011.4 1.4v4.93h2.79M6.88 8.56a1.68 1.68 0 001.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 00-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/>
                </svg>
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="mentors-section" id="mentors">
        <h2 className="section-title" style={{ color: '#A50C22' }}>Our Mentors</h2>
        <div className="mentors-grid">
          <div className="mentor-card">
            <div className="mentor-image-wrapper">
              <img src="https://via.placeholder.com/150" alt="Mentor 1" className="mentor-image" />
            </div>
            <h3 className="mentor-name">Dr. Sarita Ambadekar</h3>
            <p className="mentor-role">Head of Department</p>
            <p className="mentor-description">20+ years of experience in database design and optimization.</p>
            <div className="mentor-social">
              <a href="https://linkedin.com" target="_blank" rel="noopener noreferrer" className="social-icon" title="LinkedIn">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">        
                  <path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"/>
                </svg>
                </a>
                <a href="https://linkedin.com" target="_blank" rel="noopener noreferrer" className="social-icon" title="LinkedIn">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M19 3a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h14m-.5 15.5v-5.3a3.26 3.26 0 00-3.26-3.26c-.85 0-1.84.52-2.32 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 011.4 1.4v4.93h2.79M6.88 8.56a1.68 1.68 0 001.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 00-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/>
                  </svg>
                </a>
              </div>
            </div>

            <div className="mentor-card">
              <div className="mentor-image-wrapper">
                <img src="https://via.placeholder.com/150" alt="Mentor 2" className="mentor-image" />
              </div>
              <h3 className="mentor-name">Prof. Kavita Bhate</h3>
              <p className="mentor-role">Project Coordinator</p>
              <p className="mentor-description">Expert in teaching database systems and SQL programming.</p>
              <div className="mentor-social">
                <a href="mailto:david@example.com" className="social-icon" title="Email">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"/>
                  </svg>
                </a>
                <a href="https://linkedin.com" target="_blank" rel="noopener noreferrer" className="social-icon" title="LinkedIn">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M19 3a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h14m-.5 15.5v-5.3a3.26 3.26 0 00-3.26-3.26c-.85 0-1.84.52-2.32 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 011.4 1.4v4.93h2.79M6.88 8.56a1.68 1.68 0 001.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 00-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/>
                  </svg>
                </a>
              </div>
            </div>
          </div>
        </section>

        <footer>
          <p>&copy; 2025 DBMS Virtual Lab. All rights reserved.</p>
        </footer>
      </div>
    );
  };

  export default Home; 
