import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import '../styles/Login.css';
import logo from '../kjsieit-logo.svg';

const Login = () => {
    const [isLogin, setIsLogin] = useState(true);
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        password: ''
    });
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(false);
    const [errors, setErrors] = useState({
        email: '',
        password: '',
        name: '',
        auth: ''
    });
    const [touched, setTouched] = useState({
        email: false,
        password: false,
        name: false
    });
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

    const { login, signup, loginWithGoogle, loginAsGuest, user, showNotification, resetPassword } = useAuth();

    const navigate = useNavigate();

    // Redirect if already logged in
    useEffect(() => {
        if (user) {
            navigate('/');
        }
    }, [user, navigate]);

    // Email validation - must be @somaiya.edu
    const validateEmail = (email) => {
        if (!email) return 'Email is required';
        const emailRegex = /^[a-zA-Z0-9._-]+@somaiya\.edu$/;
        if (!emailRegex.test(email)) {
            if (!email.includes('@')) return 'Email must contain @';
            if (!email.endsWith('@somaiya.edu')) return 'Only @somaiya.edu emails are allowed';
            return 'Invalid email format';
        }
        return '';
    };

    // Password validation - First letter capital, one special char, one number
    const validatePassword = (password) => {
        if (!password) return 'Password is required';
        if (password.length < 8) return 'Password must be at least 8 characters';
        if (!/^[A-Z]/.test(password)) return 'First letter must be capital';
        if (!/[0-9]/.test(password)) return 'Must contain at least one number';
        if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
            return 'Must contain at least one special character';
        }
        return '';
    };

    // Name validation
    const validateName = (name) => {
        if (!name) return 'Name is required';
        if (name.length < 2) return 'Name must be at least 2 characters';
        if (!/^[a-zA-Z\s]+$/.test(name)) return 'Name can only contain letters and spaces';
        return '';
    };

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
        setErrors(prev => ({ ...prev, auth: '' })); // Clear auth error on change

        // Real-time validation when field is touched
        if (touched[name] || value.length > 0) {
            setTouched(prev => ({ ...prev, [name]: true }));
            let error = '';
            if (name === 'email') error = validateEmail(value);
            else if (name === 'password') error = validatePassword(value);
            else if (name === 'name') error = validateName(value);

            setErrors(prev => ({ ...prev, [name]: error }));
        }
    };

    const handleBlur = (field) => {
        setTouched(prev => ({ ...prev, [field]: true }));

        let error = '';
        if (field === 'email') error = validateEmail(formData.email);
        else if (field === 'password') error = validatePassword(formData.password);
        else if (field === 'name') error = validateName(formData.name);

        setErrors(prev => ({ ...prev, [field]: error }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setErrors(prev => ({ ...prev, auth: '' }));

        // Mark all as touched
        setTouched({ email: true, password: true, name: !isLogin });

        // Validate all fields
        const emailError = validateEmail(formData.email);
        const passwordError = validatePassword(formData.password);
        const nameError = !isLogin ? validateName(formData.name) : '';

        setErrors(prev => ({
            ...prev,
            email: emailError,
            password: passwordError,
            name: nameError
        }));

        if (!emailError && !passwordError && (isLogin || !nameError)) {
            setIsSubmitting(true);
            try {
                if (isLogin) {
                    await login(formData.email, formData.password, rememberMe);
                    showNotification('Logged in successfully!', 'success', true);
                } else {
                    await signup(formData.email, formData.password, formData.name);
                    showNotification('Account created successfully!', 'success', true);
                }
                navigate('/');
            } catch (error) {
                let message = '';

                // Specific error messages based on error codes
                if (error.code === 'auth/user-not-found') {
                    message = 'No account found with this email. Please sign up first.';
                } else if (error.code === 'auth/wrong-password') {
                    message = 'Incorrect password. Please try again.';
                } else if (error.code === 'auth/invalid-credential') {
                    message = isLogin
                        ? 'Invalid email or password. Please check your credentials or sign up if you don\'t have an account.'
                        : 'Invalid credentials. Please try again.';
                } else if (error.code === 'auth/email-already-in-use') {
                    message = 'This email is already registered. Please login instead.';
                } else if (error.code === 'auth/network-request-failed') {
                    message = 'Network error. Please check your internet connection.';
                } else if (error.code === 'auth/too-many-requests') {
                    message = 'Too many failed attempts. Please try again later.';
                } else if (error.code === 'auth/invalid-email') {
                    message = 'Invalid email format.';
                } else if (error.message) {
                    message = error.message;
                } else {
                    message = 'Authentication failed. Please try again.';
                }

                setErrors(prev => ({ ...prev, auth: message }));
            } finally {
                setIsSubmitting(false);
            }
        }
    };

    const handleGoogleLogin = async () => {
        setErrors(prev => ({ ...prev, auth: '' }));
        setIsSubmitting(true);
        try {
            await loginWithGoogle();
            showNotification('Google authentication successful!', 'success', true);
            navigate('/');
        } catch (error) {
            setErrors(prev => ({ ...prev, auth: error.message }));
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleGuestLogin = async () => {
        setErrors(prev => ({ ...prev, auth: '' }));
        setIsSubmitting(true);
        try {
            await loginAsGuest();
            showNotification('Logged in as Guest!', 'success', true);
            navigate('/layout'); // Direct guest to virtual lab directly
        } catch (error) {
            setErrors(prev => ({ ...prev, auth: error.message }));
        } finally {
            setIsSubmitting(false);
        }
    };

    const getInputStatus = (field) => {
        if (!touched[field] || !formData[field]) return '';
        return errors[field] ? 'error' : 'success';
    };

    const toggleAuthMode = () => {
        setIsLogin(!isLogin);
        setFormData({ name: '', email: '', password: '' });
        setErrors({ email: '', password: '', name: '', auth: '' });
        setTouched({ email: false, password: false, name: false });
    };

    const toggleMobileMenu = () => {
        setIsMobileMenuOpen(!isMobileMenuOpen);
    };

    const handleForgotPassword = async (e) => {
        if (e) e.preventDefault();

        if (!formData.email) {
            setErrors(prev => ({ ...prev, email: 'Please enter your email to reset password', auth: '' }));
            setTouched(prev => ({ ...prev, email: true }));
            return;
        }

        const emailError = validateEmail(formData.email);
        if (emailError) {
            setErrors(prev => ({ ...prev, email: emailError }));
            setTouched(prev => ({ ...prev, email: true }));
            return;
        }

        setIsSubmitting(true);
        try {
            await resetPassword(formData.email);
            showNotification('Password reset email sent! Check your inbox.', 'success', true);
            setErrors(prev => ({ ...prev, auth: '' }));
        } catch (error) {
            let message = 'Failed to send reset email.';
            if (error.code === 'auth/user-not-found') message = 'No account found with this email.';
            setErrors(prev => ({ ...prev, auth: message }));
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="auth-body">
            <div className="gradient-orb orb-1"></div>
            <div className="gradient-orb orb-2"></div>
            <div className="gradient-orb orb-3"></div>

            {/* Header */}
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
                            <li><Link to="/login" className="btn-login">Login</Link></li>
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
                    <li><Link to="/login" onClick={toggleMobileMenu}>Login</Link></li>
                </ul>
            </div>

            {/* Main Content (Hero) */}
            <main className="auth-content">
                <div className="auth-card">
                    {/* Left Side - Illustration */}
                    <div className="auth-illustration">
                        <div className="illustration-content">
                            <div className="auth-icon-wrapper">
                                <svg className="auth-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                                    <circle cx="12" cy="7" r="4" />
                                </svg>
                            </div>

                            <h2 className="illustration-title">
                                {isLogin ? 'Welcome Back!' : 'Join Us Today!'}
                            </h2>
                            <p className="illustration-subtitle">
                                {isLogin
                                    ? 'Access your DBMS Virtual Lab account and continue your learning journey'
                                    : 'Create your account and start building amazing database projects'
                                }
                            </p>
                        </div>
                    </div>

                    {/* Right Side - Form */}
                    <div className="auth-form-section">
                        <h1 className="auth-title">
                            {isLogin ? 'Login to your Account' : 'Create your Account'}
                        </h1>
                        <p className="auth-subtitle">
                            {isLogin ? 'Enter your credentials to access your account' : 'Fill in your details to get started'}
                        </p>

                        <form onSubmit={handleSubmit} className="auth-form">
                            {/* Auth Error Message */}
                            {errors.auth && (
                                <div className="auth-error-banner">
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <circle cx="12" cy="12" r="10" />
                                        <line x1="12" y1="8" x2="12" y2="12" />
                                        <line x1="12" y1="16" x2="12.01" y2="16" />
                                    </svg>
                                    <span>{errors.auth}</span>
                                </div>
                            )}

                            {/* Name Field - Only for Signup */}
                            {!isLogin && (
                                <div className="form-group">
                                    <label htmlFor="name">Name *</label>
                                    <div className={`input-wrapper ${getInputStatus('name')}`}>
                                        <input
                                            type="text"
                                            id="name"
                                            name="name"
                                            value={formData.name}
                                            onChange={handleInputChange}
                                            onBlur={() => handleBlur('name')}
                                            placeholder="Enter your full name"
                                            className="form-input"
                                            disabled={isSubmitting}
                                        />
                                        {touched.name && formData.name && (
                                            <span className="input-icon">
                                                {errors.name ? (
                                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#e74c3c" strokeWidth="2">
                                                        <circle cx="12" cy="12" r="10" />
                                                        <line x1="12" y1="8" x2="12" y2="12" />
                                                        <line x1="12" y1="16" x2="12.01" y2="16" />
                                                    </svg>
                                                ) : (
                                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#27ae60" strokeWidth="2">
                                                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                                                        <polyline points="22 4 12 14.01 9 11.01" />
                                                    </svg>
                                                )}
                                            </span>
                                        )}
                                    </div>
                                    {touched.name && errors.name && (
                                        <span className="error-message">{errors.name}</span>
                                    )}
                                </div>
                            )}

                            {/* Email Field */}
                            <div className="form-group">
                                <label htmlFor="email">Email *</label>
                                <div className={`input-wrapper ${getInputStatus('email')}`}>
                                    <input
                                        type="text"
                                        id="email"
                                        name="email"
                                        value={formData.email}
                                        onChange={handleInputChange}
                                        onBlur={() => handleBlur('email')}
                                        placeholder="name@somaiya.edu"
                                        className="form-input"
                                        disabled={isSubmitting}
                                    />
                                    {touched.email && formData.email && (
                                        <span className="input-icon">
                                            {errors.email ? (
                                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#e74c3c" strokeWidth="2">
                                                    <circle cx="12" cy="12" r="10" />
                                                    <line x1="12" y1="8" x2="12" y2="12" />
                                                    <line x1="12" y1="16" x2="12.01" y2="16" />
                                                </svg>
                                            ) : (
                                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#27ae60" strokeWidth="2">
                                                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                                                    <polyline points="22 4 12 14.01 9 11.01" />
                                                </svg>
                                            )}
                                        </span>
                                    )}
                                </div>
                                {touched.email && errors.email && (
                                    <span className="error-message">{errors.email}</span>
                                )}
                            </div>

                            {/* Password Field */}
                            <div className="form-group">
                                <label htmlFor="password">Password *</label>
                                <div className={`input-wrapper ${getInputStatus('password')}`}>
                                    <input
                                        type={showPassword ? 'text' : 'password'}
                                        id="password"
                                        name="password"
                                        value={formData.password}
                                        onChange={handleInputChange}
                                        onBlur={() => handleBlur('password')}
                                        placeholder="Enter your password"
                                        className="form-input"
                                        disabled={isSubmitting}
                                    />
                                    {touched.password && formData.password && (
                                        <span className="input-icon">
                                            {errors.password ? (
                                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#e74c3c" strokeWidth="2">
                                                    <circle cx="12" cy="12" r="10" />
                                                    <line x1="12" y1="8" x2="12" y2="12" />
                                                    <line x1="12" y1="16" x2="12.01" y2="16" />
                                                </svg>
                                            ) : (
                                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#27ae60" strokeWidth="2">
                                                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                                                    <polyline points="22 4 12 14.01 9 11.01" />
                                                </svg>
                                            )}
                                        </span>
                                    )}
                                    <button
                                        type="button"
                                        className="password-toggle"
                                        onClick={() => setShowPassword(!showPassword)}
                                        disabled={isSubmitting}
                                    >
                                        {showPassword ? (
                                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                                                <line x1="1" y1="1" x2="23" y2="23" />
                                            </svg>
                                        ) : (
                                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                                <circle cx="12" cy="12" r="3" />
                                            </svg>
                                        )}
                                    </button>
                                </div>
                                {touched.password && errors.password && (
                                    <span className="error-message">{errors.password}</span>
                                )}
                            </div>

                            {/* Remember Me & Forgot Password - Login Only */}
                            {isLogin && (
                                <div className="form-options">
                                    <label className="checkbox-label">
                                        <input
                                            type="checkbox"
                                            checked={rememberMe}
                                            onChange={(e) => setRememberMe(e.target.checked)}
                                            disabled={isSubmitting}
                                        />
                                        <span>Remember me</span>
                                    </label>
                                    <button type="button" onClick={handleForgotPassword} className="forgot-link" disabled={isSubmitting}>Forgot Password?</button>
                                </div>
                            )}

                            {/* Submit Button */}
                            <button type="submit" className="submit-btn" disabled={isSubmitting}>
                                {isSubmitting ? (
                                    <span className="loader"></span>
                                ) : (
                                    isLogin ? 'Login' : 'Sign Up'
                                )}
                            </button>

                            {/* Divider */}
                            <div className="divider">
                                <span>Or</span>
                            </div>

                            {/* Google Sign In */}
                            <button
                                type="button"
                                className="google-btn"
                                onClick={handleGoogleLogin}
                                disabled={isSubmitting}
                            >
                                <svg width="20" height="20" viewBox="0 0 24 24">
                                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                                </svg>
                                {isSubmitting ? 'Processing...' : `Sign ${isLogin ? 'in' : 'up'} with Google`}
                            </button>

                            {/* Guest Sign In */}
                            <button
                                type="button"
                                className="guest-btn"
                                onClick={handleGuestLogin}
                                disabled={isSubmitting}
                                style={{ marginTop: '10px' }}
                            >
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                                    <circle cx="12" cy="7" r="4"></circle>
                                </svg>
                                Continue as Guest
                            </button>

                            {/* Toggle Auth Mode */}
                            <div className="toggle-auth">
                                {isLogin ? "Don't have an account? " : "Already have an account? "}
                                <button type="button" onClick={toggleAuthMode} className="toggle-link" disabled={isSubmitting}>
                                    {isLogin ? 'Sign Up' : 'Log In'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </main>

            {/* Footer */}
            <footer className="auth-footer">
                <p>&copy; 2025 DBMS Virtual Lab. All rights reserved.</p>
            </footer>
        </div>
    );
};

export default Login;
