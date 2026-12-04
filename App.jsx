import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/layout/ProtectedRoute";
import AppLayout from "./components/layout/AppLayout";

import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import DashboardPage from "./pages/DashboardPage";
import UploadRegisterPage from "./pages/UploadRegisterPage";
import WatermarkPage from "./pages/WatermarkPage";
import TamperingPage from "./pages/TamperingPage";
import CopyIdentificationPage from "./pages/CopyIdentificationPage";
import VideoAnalysisPage from "./pages/VideoAnalysisPage";
import MediaHistoryPage from "./pages/MediaHistoryPage";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/upload" element={<UploadRegisterPage />} />
            <Route path="/watermark" element={<WatermarkPage />} />
            <Route path="/tampering" element={<TamperingPage />} />
            <Route path="/copy-check" element={<CopyIdentificationPage />} />
            <Route path="/video" element={<VideoAnalysisPage />} />
            <Route path="/history" element={<MediaHistoryPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
