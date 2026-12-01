import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { PublicLanding } from './pages/PublicLanding';
import { Login } from './pages/Login';
import { ForgotPassword } from './pages/ForgotPassword';
import { AcceptInvite } from './pages/AcceptInvite';
import { RegisterInstitution } from './pages/RegisterInstitution';
import { Dashboard } from './pages/Dashboard';
import { HealthCheck } from './pages/HealthCheck';
import { SuperAdminHQ } from './pages/SuperAdminHQ';
import { PublicPortal } from './pages/PublicPortal';

export const App: React.FC = () => {
  return (
    <AppProvider>
      <BrowserRouter>
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors">
          <Navbar />
          <div className="flex-1">
            <Routes>
              <Route path="/" element={<PublicLanding />} />
              <Route path="/login" element={<Login />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/accept-invite" element={<AcceptInvite />} />
              <Route path="/register" element={<RegisterInstitution />} />
              <Route path="/portal" element={<PublicPortal />} />
              <Route path="/portal/:slug" element={<PublicPortal />} />
              <Route path="/swordnex-hq" element={<SuperAdminHQ />} />
              <Route path="/dashboard/*" element={<Dashboard />} />
              <Route path="/health" element={<HealthCheck />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </div>
      </BrowserRouter>
    </AppProvider>
  );
};

export default App;
