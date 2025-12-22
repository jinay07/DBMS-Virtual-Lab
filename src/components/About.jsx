import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import '../styles/About.css';
import logo from '../kjsieit-logo.svg';
import collegeBuilding from '../college-building.png';
import labSetup from '../lab-setup.png';

const About = () => {
  const [cursorPos, setCursorPos] = useState({ x: 0, y: 0 });
  const [followerPos, setFollowerPos] = useState({ x: 0, y: 0 });
  const [particles, setParticles] = useState([]);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [lastCursorParticleTime, setLastCursorParticleTime] = useState(0);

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
      { type: 'default', isText: true, text: 'DEFAULT' },
    ];

    const colors = [
      'rgba(165, 12, 34, 0.95)',
      'rgba(185, 32, 54, 0.95)',
      'rgba(145, 0, 24, 0.95)',
      'rgba(205, 42, 64, 0.95)',
    ];

    const randomParticle =
      particleTypes[Math.floor(Math.random() * particleTypes.length)];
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
      size: isAuto ? Math.random() * 10 + 8 : Math.random() * 8 + 6,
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
            textShadow: `0 0 ${size / 2}px ${particle.color}`,
            transform: `rotate(${particle.rotation}deg)`,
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
      boxShadow: `0 0 ${size}px ${particle.color}`,
    };

    if (particle.type === 'circle' || particle.type === 'dot') {
      return <div style={{ ...shapeStyles, borderRadius: '50%' }} />;
    }

    if (particle.type === 'square') {
      return <div style={{ ...shapeStyles, borderRadius: '2px' }} />;
    }

    if (particle.type === 'triangle') {
      return (
        <div
          style={{
            width: 0,
            height: 0,
            borderLeft: `${size / 2}px solid transparent`,
            borderRight: `${size / 2}px solid transparent`,
            borderBottom: `${size}px solid particle.color`,
            filter: `drop-shadow(0 0 ${size}px ${particle.color})`,
          }}
        />
      );
    }

    return null;
  };

  const toggleMobileMenu = () => {
    setIsMobileMenuOpen(!isMobileMenuOpen);
  };

  return (
    <div className="body">
      {/* Background Orbs */}
      <div className="gradient-orb orb-1"></div>
      <div className="gradient-orb orb-2"></div>
      <div className="gradient-orb orb-3"></div>

      {/* Custom Cursor */}
      <div
        className="cursor"
        style={{ left: `${cursorPos.x}px`, top: `${cursorPos.y}px` }}
      ></div>
      <div
        className="cursor-follower"
        style={{ left: `${followerPos.x}px`, top: `${followerPos.y}px` }}
      ></div>

      {/* Particles */}
      {particles.map((particle) => (
        <div
          key={particle.id}
          className={`particle ${
            particle.isAuto ? 'auto-particle' : 'cursor-particle'
          }`}
          style={{
            left: `${particle.x}px`,
            top: `${particle.y}px`,
            animationDelay: `${particle.delay}s`,
          }}
        >
          {renderParticle(particle)}
        </div>
      ))}

      {/* Header */}
      <header>
        <nav>
          <div className="logo">
            <Link to="/">
              <img src={logo} alt="KJSIEIT Logo" />
            </Link>
          </div>

          <div className="hamburger" onClick={toggleMobileMenu}>
            <span className={isMobileMenuOpen ? 'active' : ''}></span>
            <span className={isMobileMenuOpen ? 'active' : ''}></span>
            <span className={isMobileMenuOpen ? 'active' : ''}></span>
          </div>

          <div className="desktop-nav">
            <ul className="nav-links">
              <li>
                <Link to="/">Home</Link>
              </li>
              <li>
                <Link to="/about">About</Link>
              </li>
              <li>
                <a href="#demo" className="btn-login">
                  Login
                </a>
              </li>
            </ul>
          </div>
        </nav>
      </header>

      {/* Mobile Menu */}
      <div
        className={`mobile-menu-overlay ${isMobileMenuOpen ? 'active' : ''}`}
      >
        <div className="mobile-menu-close" onClick={toggleMobileMenu}>
          <span></span>
          <span></span>
        </div>
        <ul className="mobile-menu-links">
          <li>
            <Link to="/" onClick={toggleMobileMenu}>
              Home
            </Link>
          </li>
          <li>
            <Link to="/about" onClick={toggleMobileMenu}>
              About
            </Link>
          </li>
          <li>
            <a href="#demo" onClick={toggleMobileMenu}>
              Login
            </a>
          </li>
        </ul>
      </div>

      {/* Hero Section */}
      <section className="about-hero">
        <div className="about-hero-content">
          <h1>
            About{' '}
            <span className="gradient-text">
              DBMS Virtual Lab
            </span>
          </h1>
          <p className="about-subtitle">
            Empowering students to master database management through innovative,
            hands-on learning experiences.
          </p>
        </div>
      </section>

      {/* Content */}
      <section className="about-content">
        <div className="about-container">
          {/* About KJSIT */}
          <div className="about-section">
            <div className="about-text-block">
              <h2 className="section-heading">About KJSIT</h2>
              <p className="section-paragraph">
                K J Somaiya Institute of Technology (KJSIT) is an engineering
                college established in 2001 by the Somaiya Trust at Ayurvihar
                campus, Sion. It has four branches: Computer Engineering,
                Electronics and Telecommunication Engineering, Information
                Technology, and Artificial Intelligence and Data Science. The
                Electronics Department was established in 2004 and the
                institute has been recognized by the All India Council for
                Technical Education (AICTE) and the Govt. of Maharashtra.
                KJSIT is accredited by the National Assessment and Accreditation
                Council (NAAC) and has received awards such as the "Best College
                Award" by the University of Mumbai and "Best Engineering College
                Award" by CSI local chapter and ISTE Maharashtra and Goa
                Section.
              </p>
              <p className="section-paragraph">
                The institute has introduced a Post Graduate engineering program
                in Artificial Intelligence and an undergraduate engineering
                program in Artificial Intelligence and Data Science. The
                University Grants Commission has conferred Autonomous Status to
                KJSIT for 10 years from 2021-22 to 2030-31.
              </p>
            </div>
            <div className="about-image-block">
              <img
                src={collegeBuilding}
                alt="KJSIEIT College Building"
                className="about-image"
              />
            </div>
          </div>

          {/* About Computer Engg */}
          <div className="about-section">
            <div className="about-image-block">
              <img
                src={labSetup}
                alt="Virtual Lab Setup"
                className="about-image"
              />
            </div>
            <div className="about-text-block">
              <h2 className="section-heading">About Computer Engineering</h2>
              <p className="section-paragraph">
                The Computer Engineering department, established in 2001, is
                committed to imparting quality education through well-qualified
                and motivated faculty, strong support staff, and state-of-the-art
                laboratory facilities. Students actively participate in
                professional bodies such as IET, CSI, IEEE, and NSS, and are
                provided multiple platforms including project competitions,
                technical and cultural festivals, and international conferences
                to showcase their talents. The department regularly organizes
                industrial visits, expert talks, workshops, internships, and
                certification courses, and students have won accolades at
                national and international levels. Strong industry interaction
                and alumni support offer excellent opportunities for
                internships, projects, placements, and higher studies.
              </p>
              <p className="section-paragraph">
                The department was accredited by NBA in 2018, and the intake
                increased to 120 from the academic year 2019–20. It offers
                B.Tech in Computer Engineering and M.Tech in Artificial
                Intelligence. With autonomous status granted by UGC from
                2021–22, the UG and PG curricula have been revised to include
                skill-based, activity-based, and technology-based exposure
                courses. Project-Based Learning (PBL) is implemented from
                Semester III to VIII through mini, minor, and major projects.
                The department boasts high placement records in leading
                companies such as Infosys, TCS, Accenture, Cognizant, and
                others, while several students pursue higher education at
                reputed institutions in India and abroad.
              </p>
            </div>
          </div>

          {/* Vision & Mission */}
          <div className="vision-mission-section">
            <div className="vision-block">
              <h2 className="section-heading centered">VISION</h2>
              <div className="vision-content">
                <p className="vision-paragraph">
                  The Vision emphasizes establishing a reputation as a benchmark
                  of quality, excellence, and commitment in engineering
                  education. It aspires to create an environment where students
                  are nurtured with the right knowledge, skills, and ethical
                  values, ensuring they evolve into competent, future-ready
                  engineers.
                </p>
                <p className="vision-paragraph">
                  By nurturing talent, the goal is to provide an education
                  system that fosters innovation, critical thinking, and
                  problem-solving abilities. This is achieved through a holistic
                  curriculum, hands-on experience, and industry exposure,
                  equipping students to meet real-world challenges.
                </p>
                <p className="vision-paragraph">
                  Transforming young minds signifies a commitment to mentorship,
                  research, and cutting-edge technology, enabling students to
                  realize their full potential. The institution strives to
                  develop engineers who are not only technically proficient but
                  also leaders, innovators, and responsible professionals.
                </p>
                <p className="vision-paragraph">
                  Ultimately, this vision reflects a dedication to continuous
                  improvement, ensuring that graduates excel globally and
                  contribute meaningfully to society through engineering
                  solutions.
                </p>
              </div>
            </div>

            <div className="mission-block">
              <h2 className="section-heading centered">MISSION</h2>
              <div className="mission-grid">
                <div className="mission-card">
                  <p>
                    To provide students with a thorough knowledge of engineering
                    to refine their professional skills.
                  </p>
                </div>
                <div className="mission-card">
                  <p>
                    To nurture creativity and innovation while encouraging
                    multidisciplinary interaction.
                  </p>
                </div>
                <div className="mission-card">
                  <p>
                    To train students to be industry-ready and capable of
                    working effectively as an individual and in a team.
                  </p>
                </div>
                <div className="mission-card">
                  <p>
                    To inculcate ethical behavior, responsibility, and
                    commitment among students.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* (Optional) Legacy mission block if you were using it somewhere */}
          {/* <div className="about-mission">
            <p className="mission-text">
              ...
            </p>
          </div> */}
        </div>
      </section>

      {/* Footer */}
      <footer>
        <p>© 2025 DBMS Virtual Lab. All rights reserved.</p>
      </footer>
    </div>
  );
};

export default About;
