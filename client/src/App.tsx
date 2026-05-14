import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import { RequireAuth } from './RequireAuth';
import { HomeRedirect } from './HomeRedirect';
import LoginPage from './pages/Login';
import RegisterPage from './pages/Register';
import MainLayout from './pages/MainLayout';
import ChannelView from './pages/ChannelView';
import DmView from './pages/DmView';
import NewChannelPage from './pages/NewChannel';
import MembersPage from './pages/MembersPage';

function GuestOnly({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  if (token) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route
          path="/login"
          element={
            <GuestOnly>
              <LoginPage />
            </GuestOnly>
          }
        />
        <Route
          path="/register"
          element={
            <GuestOnly>
              <RegisterPage />
            </GuestOnly>
          }
        />
        <Route element={<RequireAuth />}>
          <Route path="/" element={<MainLayout />}>
            <Route index element={<HomeRedirect />} />
            <Route path="members" element={<MembersPage />} />
            <Route path="channels/new" element={<NewChannelPage />} />
            <Route path="channels/:channelId" element={<ChannelView />} />
            <Route path="dm/:conversationId" element={<DmView />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
