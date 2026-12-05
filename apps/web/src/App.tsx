import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider, RequireAuth } from './lib/auth';
import { I18nProvider } from './lib/i18n';
import { KnowledgeProvider } from './lib/knowledge';
import { Campaign } from './pages/Campaign';
import { Home } from './pages/Home';
import { Table } from './pages/Table';

export function App() {
  return (
    <I18nProvider>
      <BrowserRouter>
        <KnowledgeProvider>
          <Routes>
            {/* The table screen has no account; it pairs with a campaign by code. */}
            <Route path="/table" element={<Table />} />
            <Route
              path="/*"
              element={
                <AuthProvider>
                  <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/c/:id" element={<RequireAuth>{(user) => <Campaign user={user} />}</RequireAuth>} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </AuthProvider>
              }
            />
          </Routes>
        </KnowledgeProvider>
      </BrowserRouter>
    </I18nProvider>
  );
}
