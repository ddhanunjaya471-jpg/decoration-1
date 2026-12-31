import React, {lazy, Suspense, useEffect} from 'react';
import {Routes,Route,Navigate,useLocation} from 'react-router-dom';
import {Home} from './pages/Home.jsx';
import {IS_STATIC_PAGES} from './services.js';

const QRPage = lazy(() => import('./pages/QRPage.jsx'));
const Login = lazy(() => import('./pages/LoginPage.jsx'));
const Setup = lazy(() => import('./pages/SetupPage.jsx'));
const Dashboard = lazy(() => import('./pages/DashboardPage.jsx'));
export default function App() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (pathname === '/admin' || (!IS_STATIC_PAGES && pathname.startsWith('/admin'))) {
      import('./admin.css').catch(error => console.error('Could not load admin styles.', error));
    }
  }, [pathname]);

  return (
    <Suspense fallback={<p role="status">Loading page...</p>}>
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/qr.html" element={<QRPage />} />
      <Route path="/admin/setup" element={IS_STATIC_PAGES ? <Navigate to="/" replace /> : <div className="center"><Setup /></div>} />
      <Route path="/admin" element={<div className="center"><Login /></div>} />
      <Route path="/admin/dashboard" element={IS_STATIC_PAGES ? <Navigate to="/" replace /> : <Dashboard />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  );
}
