import React, {useEffect} from 'react';
import {Routes,Route,Navigate,useLocation} from 'react-router-dom';
import {Home} from './pages/Home.jsx';
import QRPage from './pages/QRPage.jsx';
import Login from './pages/LoginPage.jsx';
import Setup from './pages/SetupPage.jsx';
import Dashboard from './pages/DashboardPage.jsx';
import {IS_STATIC_PAGES} from './services.js';
export default function App() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (pathname === '/admin' || (!IS_STATIC_PAGES && pathname.startsWith('/admin'))) {
      import('./admin.css').catch(error => console.error('Could not load admin styles.', error));
    }
  }, [pathname]);

  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/qr.html" element={<QRPage />} />
      <Route path="/admin/setup" element={IS_STATIC_PAGES ? <Navigate to="/" replace /> : <div className="center"><Setup /></div>} />
      <Route path="/admin" element={<div className="center"><Login /></div>} />
      <Route path="/admin/dashboard" element={IS_STATIC_PAGES ? <Navigate to="/" replace /> : <Dashboard />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
