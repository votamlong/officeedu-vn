import React from 'react';
import { BrowserRouter, HashRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { IS_STATIC_MODE } from './services/api.js';
import Navbar from './components/Navbar.jsx';
import HomePage from './pages/HomePage.jsx';
import TheoryPage from './pages/TheoryPage.jsx';
import PracticeHubPage from './pages/PracticeHubPage.jsx';
import StudioWorkspacePage from './pages/StudioWorkspacePage.jsx';
import MaterialsPage from './pages/MaterialsPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import TeacherPage from './pages/TeacherPage.jsx';
import AuthPage from './pages/AuthPage.jsx';

export default function App() {
  const Router = IS_STATIC_MODE ? HashRouter : BrowserRouter;

  return (
    <AuthProvider>
      <Router>
        <div className="flex min-h-screen flex-col bg-[#F6F8FB]">
          <Navbar />
          <div className="flex-1">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/ly-thuyet" element={<TheoryPage />} />
              <Route path="/thuc-hanh" element={<PracticeHubPage />} />
              <Route path="/studio/:exerciseId" element={<StudioWorkspacePage />} />
              <Route path="/hoc-lieu" element={<MaterialsPage />} />
              <Route path="/ho-so" element={<ProfilePage />} />
              <Route path="/giao-vien" element={<TeacherPage />} />
              <Route path="/dang-nhap" element={<AuthPage />} />
              <Route path="*" element={<HomePage />} />
            </Routes>
          </div>
          <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
            <div className="mx-auto max-w-7xl px-4">
              <strong>OfficeEdu VN</strong> — Nền tảng Học lý thuyết A–Z &amp; Thực hành Word, Excel, PowerPoint có Tự động chấm bài cho học sinh THCS (Lớp 6–9) • Ôn thi IC3, MOS, ICDL.
            </div>
          </footer>
        </div>
      </Router>
    </AuthProvider>
  );
}
