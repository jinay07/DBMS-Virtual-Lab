import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import '../styles/Feedback.css';
import logo from '../kjsieit-logo.svg';

const Feedback = () => {
    const { user, loading, showNotification } = useAuth();
    const navigate = useNavigate();

    useEffect(() => {
        if (!loading && !user) {
            navigate('/login', { state: { message: 'Please log in to submit feedback.' } });
        }
    }, [user, loading, navigate]);
    
    const [formData, setFormData] = useState({
        name: user?.displayName || user?.name || '',
        email: user?.email || '',
        type: 'general',
        module: 'general',
        contextAnswer: 'yes',
        rating: 5,
        comments: ''
    });

    useEffect(() => {
        if (user) {
            setFormData(prev => ({
                ...prev,
                name: prev.name || user.displayName || user.name || '',
                email: prev.email || user.email || ''
            }));
        }
    }, [user]);
    
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleRating = (ratingValue) => {
        setFormData(prev => ({ ...prev, rating: ratingValue }));
    };

    const toggleMobileMenu = () => {
        setIsMobileMenuOpen(!isMobileMenuOpen);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        
        if (!formData.comments.trim()) {
            if (showNotification) showNotification('Please provide some comments.', 'error');
            else alert('Please provide some comments.');
            return;
        }

        setIsSubmitting(true);
        try {
            await addDoc(collection(db, 'feedbacks'), {
                userId: user?.uid || 'guest',
                userName: formData.name || 'guest',
                userEmail: formData.email || 'guest',
                type: formData.type,
                module: formData.module,
                contextAnswer: formData.module !== 'general' ? formData.contextAnswer : null,
                rating: formData.rating,
                comments: formData.comments,
                timestamp: serverTimestamp()
            });
            
            if (showNotification) showNotification('Feedback submitted successfully. Thank you!', 'success', true);
            else alert('Feedback submitted successfully. Thank you!');
            
            navigate('/layout');
        } catch (error) {
            console.error('Error submitting feedback:', error);
            if (showNotification) showNotification('Error submitting feedback. Try again later.', 'error');
            else alert('Error submitting feedback.');
        } finally {
            setIsSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="feedback-body" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
                <span className="loader" style={{ borderColor: '#A50C22', borderBottomColor: 'transparent', width: '48px', height: '48px' }}></span>
            </div>
        );
    }

    if (!user) {
        return null;
    }

    return (
        <div className="feedback-body">
            <div className="gradient-orb orb-1"></div>
            <div className="gradient-orb orb-2"></div>
            
            <header className="always-light">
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
                            <li><Link to="/">Home</Link></li>
                            <li><Link to="/about">About</Link></li>
                            {user ? (
                                <li><Link to="/layout">Virtual Lab</Link></li>
                            ) : (
                                <li><Link to="/login" className="btn-login">Login</Link></li>
                            )}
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
                    <li><Link to="/" onClick={toggleMobileMenu}>Home</Link></li>
                    <li><Link to="/about" onClick={toggleMobileMenu}>About</Link></li>
                    {user ? (
                        <li><Link to="/layout" onClick={toggleMobileMenu}>Virtual Lab</Link></li>
                    ) : (
                        <li><Link to="/login" onClick={toggleMobileMenu}>Login</Link></li>
                    )}
                </ul>
            </div>

            <main className="feedback-content">
                <div className="feedback-card">
                    <div className="feedback-illustration">
                        <div className="illustration-content">
                            <div className="feedback-icon-wrapper">
                                <svg className="feedback-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
                                </svg>
                            </div>
                            <h2 className="illustration-title">We Value Your Feedback</h2>
                            <p className="illustration-subtitle">
                                Help us make the DBMS Virtual Lab better for everyone. Your insights drive our improvements.
                            </p>
                        </div>
                    </div>

                    <div className="feedback-form-section">
                        <h1 className="feedback-title">Send us your thoughts</h1>
                        <p className="feedback-subtitle">Let us know what you think about the platform</p>
                        
                        <form onSubmit={handleSubmit} className="feedback-form">
                            <div className="form-group" style={{ display: 'flex', gap: '15px' }}>
                                <div style={{ flex: 1 }}>
                                    <label>Name</label>
                                    <div className="input-wrapper">
                                        <input 
                                            type="text"
                                            name="name"
                                            value={formData.name}
                                            onChange={handleInputChange}
                                            className="form-input"
                                            placeholder="Your Name"
                                            required
                                            disabled={!!(user?.displayName || user?.name)}
                                            style={{ cursor: (user?.displayName || user?.name) ? 'not-allowed' : 'text', backgroundColor: (user?.displayName || user?.name) ? '#e9ecef' : '#f8fafc' }}
                                        />
                                    </div>
                                </div>
                                <div style={{ flex: 1 }}>
                                    <label>Email</label>
                                    <div className="input-wrapper">
                                        <input 
                                            type="email"
                                            name="email"
                                            value={formData.email}
                                            onChange={handleInputChange}
                                            className="form-input"
                                            placeholder="Your Email"
                                            required
                                            disabled={!!user?.email}
                                            style={{ cursor: user?.email ? 'not-allowed' : 'text', backgroundColor: user?.email ? '#e9ecef' : '#f8fafc' }}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="form-group">
                                <label>Virtual Lab Module</label>
                                <div className="input-wrapper select-wrapper" style={{ position: 'relative', width: '100%' }}>
                                    <select 
                                        name="module" 
                                        value={formData.module} 
                                        onChange={handleInputChange}
                                        className="form-input custom-select"
                                        style={{ appearance: 'none', width: '100%' }}
                                    >
                                        <option value="general">General Platform</option>
                                        <option value="sql_queries">SQL Queries</option>
                                        <option value="er_diagrams">ER Diagrams</option>
                                        <option value="normalization">Normalization</option>
                                        <option value="transactions">Transactions</option>
                                        <option value="migration">Database Migration</option>
                                    </select>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="#5a6c7d" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ position: 'absolute', right: '16px', top: '50%', transform: 'translateY(-50%)', width: '16px', height: '16px', pointerEvents: 'none' }}>
                                        <polyline points="6 9 12 15 18 9"></polyline>
                                    </svg>
                                </div>
                            </div>

                            <div className="form-group">
                                <label>Feedback Type</label>
                                <div className="input-wrapper select-wrapper" style={{ position: 'relative', width: '100%' }}>
                                    <select 
                                        name="type" 
                                        value={formData.type} 
                                        onChange={handleInputChange}
                                        className="form-input custom-select"
                                        style={{ appearance: 'none', width: '100%' }}
                                    >
                                        <option value="general">General Feedback</option>
                                        <option value="bug">Bug Report</option>
                                        <option value="feature">Feature Request</option>
                                    </select>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="#5a6c7d" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ position: 'absolute', right: '16px', top: '50%', transform: 'translateY(-50%)', width: '16px', height: '16px', pointerEvents: 'none' }}>
                                        <polyline points="6 9 12 15 18 9"></polyline>
                                    </svg>
                                </div>
                            </div>

                            {formData.module !== 'general' && (
                                <div className="form-group">
                                    <label>
                                        {formData.module === 'sql_queries' && "Did your queries execute seamlessly?"}
                                        {formData.module === 'er_diagrams' && "Were the visual relationships clear and easy to understand?"}
                                        {formData.module === 'normalization' && "Was the normalization process intuitive?"}
                                        {formData.module === 'transactions' && "Did the transactions simulate correctly?"}
                                        {formData.module === 'migration' && "Were the migration scripts helpful?"}
                                    </label>
                                    <div className="input-wrapper select-wrapper" style={{ position: 'relative', width: '100%' }}>
                                        <select 
                                            name="contextAnswer" 
                                            value={formData.contextAnswer} 
                                            onChange={handleInputChange}
                                            className="form-input custom-select"
                                            style={{ appearance: 'none', width: '100%' }}
                                        >
                                            <option value="yes">Yes, absolutely</option>
                                            <option value="partially">Partially / Somewhat</option>
                                            <option value="no">No, needs improvement</option>
                                        </select>
                                        <svg viewBox="0 0 24 24" fill="none" stroke="#5a6c7d" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ position: 'absolute', right: '16px', top: '50%', transform: 'translateY(-50%)', width: '16px', height: '16px', pointerEvents: 'none' }}>
                                            <polyline points="6 9 12 15 18 9"></polyline>
                                        </svg>
                                    </div>
                                </div>
                            )}

                            <div className="form-group">
                                <label>How would you rate your experience?</label>
                                <div className="rating-container">
                                    {[1, 2, 3, 4, 5].map((star) => (
                                        <button
                                            key={star}
                                            type="button"
                                            className={`star-btn ${formData.rating >= star ? 'active' : ''}`}
                                            onClick={() => handleRating(star)}
                                        >
                                            <svg viewBox="0 0 24 24" fill={formData.rating >= star ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2">
                                                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                                            </svg>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="form-group">
                                <label htmlFor="comments">Comments *</label>
                                <div className="input-wrapper">
                                    <textarea
                                        id="comments"
                                        name="comments"
                                        value={formData.comments}
                                        onChange={handleInputChange}
                                        placeholder="Tell us more about your experience..."
                                        className="form-input textarea"
                                        rows="5"
                                        disabled={isSubmitting}
                                    ></textarea>
                                </div>
                            </div>

                            <button type="submit" className="submit-btn" disabled={isSubmitting}>
                                {isSubmitting ? <span className="loader"></span> : 'Submit Feedback'}
                            </button>
                        </form>
                    </div>
                </div>
            </main>
        </div>
    );
};

export default Feedback;
