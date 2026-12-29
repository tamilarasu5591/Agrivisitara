import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { AppShell } from './components/AppShell';
import { AdminRoute, ProtectedRoute } from './components/ProtectedRoute';
import { ErrorBoundary } from './components/ErrorBoundary';

import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { ProfileCompletionPage } from './pages/ProfileCompletionPage';
import { DashboardPage } from './pages/DashboardPage';
import { DiseasePage } from './pages/DiseasePage';
import { WeatherPage } from './pages/WeatherPage';
import { MarketPage } from './pages/MarketPage';
import { ChatPage } from './pages/ChatPage';
import { SchemesPage } from './pages/SchemesPage';
import { RentalsPage } from './pages/RentalsPage';
import { ListEquipmentPage } from './pages/ListEquipmentPage';
import { MyRentalsPage } from './pages/MyRentalsPage';
import { SupportPage } from './pages/SupportPage';
import { AdminPage } from './pages/AdminPage';

const WithShell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AppShell>{children}</AppShell>
);

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<AuthPage />} />

            <Route
              path="/dashboard"
              element={
                <WithShell>
                  <DashboardPage />
                </WithShell>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <WithShell>
                    <ProfileCompletionPage />
                  </WithShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile-completion"
              element={
                <ProtectedRoute>
                  <WithShell>
                    <ProfileCompletionPage />
                  </WithShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/disease"
              element={
                <WithShell>
                  <DiseasePage />
                </WithShell>
              }
            />
            <Route
              path="/weather"
              element={
                <WithShell>
                  <WeatherPage />
                </WithShell>
              }
            />
            <Route
              path="/market"
              element={
                <WithShell>
                  <MarketPage />
                </WithShell>
              }
            />
            <Route
              path="/chat"
              element={
                <WithShell>
                  <ChatPage />
                </WithShell>
              }
            />
            <Route
              path="/schemes"
              element={
                <WithShell>
                  <SchemesPage />
                </WithShell>
              }
            />
            <Route
              path="/rentals"
              element={
                <WithShell>
                  <RentalsPage />
                </WithShell>
              }
            />
            <Route
              path="/rentals/list"
              element={
                <ProtectedRoute>
                  <WithShell>
                    <ListEquipmentPage />
                  </WithShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/rentals/my"
              element={
                <ProtectedRoute>
                  <WithShell>
                    <MyRentalsPage />
                  </WithShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/support"
              element={
                <WithShell>
                  <SupportPage />
                </WithShell>
              }
            />

            <Route
              path="/admin"
              element={
                <AdminRoute>
                  <WithShell>
                    <AdminPage section="overview" />
                  </WithShell>
                </AdminRoute>
              }
            />
            <Route
              path="/admin/market"
              element={
                <AdminRoute>
                  <WithShell>
                    <AdminPage section="market" />
                  </WithShell>
                </AdminRoute>
              }
            />
            <Route
              path="/admin/schemes"
              element={
                <AdminRoute>
                  <WithShell>
                    <AdminPage section="schemes" />
                  </WithShell>
                </AdminRoute>
              }
            />
            <Route
              path="/admin/rentals"
              element={
                <AdminRoute>
                  <WithShell>
                    <AdminPage section="rentals" />
                  </WithShell>
                </AdminRoute>
              }
            />
            <Route
              path="/admin/storage"
              element={
                <AdminRoute>
                  <WithShell>
                    <AdminPage section="storage" />
                  </WithShell>
                </AdminRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <AdminRoute>
                  <WithShell>
                    <AdminPage section="users" />
                  </WithShell>
                </AdminRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
