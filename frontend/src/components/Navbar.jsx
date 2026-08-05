import { useState, useEffect } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import api from '../api/axios';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { dark, toggleDark } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [unreadAlerts, setUnreadAlerts] = useState(0);

  const navItems = [
    { to: '/', label: 'Dashboard', icon: '▦' },
    { to: '/risk', label: 'Risk Score', icon: '◈' },
    { to: '/history', label: 'Login History', icon: '⇄' },
    { to: '/devices', label: 'Trusted Devices', icon: '⌁' },
    { to: '/alerts', label: 'Security Alerts', icon: '⚠', badge: unreadAlerts },
    { to: '/reports', label: 'Reports', icon: '▤' },
    { to: '/profile', label: 'Profile', icon: '☺' },
    { to: '/settings', label: 'Settings', icon: '⚙' },
  ];

  if (user?.isOwner) {
    navItems.splice(1, 0, { to: '/approval', label: 'Approvals', icon: '✓' });
    navItems.splice(2, 0, { to: '/users', label: 'Users', icon: '☺' });
  }

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!user) return;
    const fetchUnread = async () => {
      try {
        const { data } = await api.get('/alerts/unread-count');
        setUnreadAlerts(data.data.unread);
      } catch {
        setUnreadAlerts(0);
      }
    };
    fetchUnread();
    const timer = setInterval(fetchUnread, 60000);
    return () => clearInterval(timer);
  }, [user]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <nav className="navbar">
      <div className="navbar-brand">
        <span className="brand-mark">◈</span>
        <Link to="/" className="brand-name">
          AI Identity
          {user?.isOwner && <span className="owner-badge">Owner</span>}
        </Link>
      </div>

      <ul className={`navbar-links ${menuOpen ? 'open' : ''}`}>
        {navItems.map((item) => (
          <li key={item.to}>
            <NavLink to={item.to} className={({ isActive }) => (isActive ? 'active' : '')}>
              <span className="nav-icon">{item.icon}</span> {item.label}
              {item.badge > 0 && <span className="nav-badge">{item.badge}</span>}
            </NavLink>
          </li>
        ))}
      </ul>

      <div className="navbar-user">
        <button className="theme-toggle" onClick={toggleDark} title="Toggle theme">
          {dark ? '☀' : '☾'}
        </button>
        <span className="user-chip">{user?.fullName?.[0] || 'U'}</span>
        <span className="user-name">{user?.fullName}</span>
        <button className="btn btn-ghost btn-sm" onClick={handleLogout}>Logout</button>
      </div>

      <button className="hamburger" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle menu">
        ☰
      </button>
    </nav>
  );
}
