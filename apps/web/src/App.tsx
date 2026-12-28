import { useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import { FeatureProvider } from './context/FeatureContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './components/ui';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout, type ActiveView } from './components/Layout';
import { StudentHomePage } from './pages/StudentHomePage';
import { ExamCatalogPage } from './pages/ExamCatalogPage';
import { PracticePage } from './pages/PracticePage';
import { LearnPage } from './pages/LearnPage';
import { CommunityPage } from './pages/CommunityPage';
import { ProfilePage } from './pages/ProfilePage';
import { CMSPage } from './pages/CMSPage';
import { AdminWorkspacePage } from './pages/AdminWorkspacePage';
import { SystemConsolePage } from './pages/SystemConsolePage';
import { AuthPage } from './pages/AuthPage';

export function App() {
  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [selectedExamId, setSelectedExamId] = useState<string>('');

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <FeatureProvider>
              <Layout activeView={activeView} onNavigate={setActiveView}>
                {activeView === 'home' && (
                  <StudentHomePage
                    onNavigate={setActiveView}
                    onSelectExam={(id) => setSelectedExamId(id)}
                  />
                )}
                {activeView === 'exams' && (
                  <ExamCatalogPage
                    onPracticeExam={(id) => {
                      setSelectedExamId(id);
                      setActiveView('practice');
                    }}
                  />
                )}
                {activeView === 'practice' && (
                  <PracticePage
                    initialExamId={selectedExamId}
                    onRequireAuth={() => setActiveView('auth')}
                  />
                )}
                {activeView === 'learn' && <LearnPage />}
                {activeView === 'community' && (
                  <CommunityPage onRequireAuth={() => setActiveView('auth')} />
                )}
                {activeView === 'profile' && (
                  <ProfilePage onRequireAuth={() => setActiveView('auth')} />
                )}
                {activeView === 'cms' && (
                  <CMSPage onRequireAuth={() => setActiveView('auth')} />
                )}
                {activeView === 'admin' && (
                  <AdminWorkspacePage onRequireAuth={() => setActiveView('auth')} />
                )}
                {activeView === 'console' && <SystemConsolePage />}
                {activeView === 'auth' && <AuthPage onSuccess={() => setActiveView('home')} />}
              </Layout>
            </FeatureProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
