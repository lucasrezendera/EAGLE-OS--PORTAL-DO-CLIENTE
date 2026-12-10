import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppProviders, useNavigation, useSession } from './app/providers';
import { AppShell } from './app/layout';
import { NotFoundPage } from './app/layout/NotFoundPage';
import { APP_ROUTE_PATTERNS } from './app/navigation/routes';
import { ErrorBoundary } from './app/supabase/ErrorBoundary';
import { EagleLogo } from './shared/ui';

const AuthScreen = lazy(() =>
  import('./modules/auth').then((m) => ({ default: m.AuthScreen })),
);
const BrandOnboardingScreen = lazy(() =>
  import('./modules/clients/BrandOnboardingScreen').then((m) => ({
    default: m.BrandOnboardingScreen,
  })),
);
const AwaitingAccessScreen = lazy(() =>
  import('./modules/clients/AwaitingAccessScreen').then((m) => ({
    default: m.AwaitingAccessScreen,
  })),
);
const OverviewPage = lazy(() =>
  import('./modules/overview').then((m) => ({ default: m.OverviewPage })),
);
const ProjectsPage = lazy(() =>
  import('./modules/projects').then((m) => ({ default: m.ProjectsPage })),
);
const ApprovalsPage = lazy(() =>
  import('./modules/approvals').then((m) => ({ default: m.ApprovalsPage })),
);
const CalendarPage = lazy(() =>
  import('./modules/calendar').then((m) => ({ default: m.CalendarPage })),
);
const ResultsPage = lazy(() =>
  import('./modules/results').then((m) => ({ default: m.ResultsPage })),
);
const ConversationsPage = lazy(() =>
  import('./modules/conversations').then((m) => ({ default: m.ConversationsPage })),
);
const FinancialPage = lazy(() =>
  import('./modules/financial').then((m) => ({ default: m.FinancialPage })),
);
const FilesPage = lazy(() =>
  import('./modules/files').then((m) => ({ default: m.FilesPage })),
);
const SettingsPage = lazy(() =>
  import('./modules/settings').then((m) => ({ default: m.SettingsPage })),
);
const PrivacyPolicyPage = lazy(() =>
  import('./modules/legal/LegalPages').then((m) => ({ default: m.PrivacyPolicyPage })),
);
const TermsOfUsePage = lazy(() =>
  import('./modules/legal/LegalPages').then((m) => ({ default: m.TermsOfUsePage })),
);

function SectionFallback() {
  return (
    <div className="min-h-[40vh] flex flex-col items-center justify-center gap-3 text-ink-secondary">
      <div className="inline-flex items-center gap-2 animate-pulse">
        <EagleLogo size={22} />
      </div>
      <p className="text-[13px]">Carregando módulo...</p>
    </div>
  );
}

function AuthenticatedPortalRouter() {
  const {
    authReady,
    brandsLoaded,
    isAuthenticated,
    isSystemAdmin,
    passwordRecoveryRequired,
    mfaRequired,
    hasBrands,
  } = useSession();
  const { activeSection } = useNavigation();

  if (!authReady || (isAuthenticated && !brandsLoaded)) {
    return (
      <div className="min-h-screen bg-canvas text-ink-primary flex flex-col items-center justify-center gap-4">
        <div className="inline-flex items-center gap-2.5 animate-pulse">
          <EagleLogo size={26} />
        </div>
        <p className="text-[13px] text-ink-secondary">Sincronizando sua sessão...</p>
      </div>
    );
  }

  if (passwordRecoveryRequired || mfaRequired) {
    return (
      <Suspense fallback={<SectionFallback />}>
        <AuthScreen />
      </Suspense>
    );
  }

  if (!isAuthenticated) {
    return (
      <Suspense fallback={<SectionFallback />}>
        <Routes>
          {APP_ROUTE_PATTERNS.map((pattern) => (
            <Route key={pattern} path={pattern} element={<AuthScreen />} />
          ))}
          <Route path="*" element={<NotFoundPage standalone />} />
        </Routes>
      </Suspense>
    );
  }

  if (!hasBrands) {
    const NoBrandScreen = isSystemAdmin ? BrandOnboardingScreen : AwaitingAccessScreen;
    return (
      <Suspense fallback={<SectionFallback />}>
        <Routes>
          {APP_ROUTE_PATTERNS.map((pattern) => (
            <Route key={pattern} path={pattern} element={<NoBrandScreen />} />
          ))}
          <Route path="*" element={<NotFoundPage standalone />} />
        </Routes>
      </Suspense>
    );
  }

  const activePage = (
    <AppShell>
      <Suspense fallback={<SectionFallback />}>
        {activeSection === 'overview' && <OverviewPage />}
        {activeSection === 'projects' && <ProjectsPage />}
        {activeSection === 'approvals' && <ApprovalsPage />}
        {activeSection === 'calendar' && <CalendarPage />}
        {activeSection === 'results' && <ResultsPage />}
        {activeSection === 'conversations' && <ConversationsPage />}
        {activeSection === 'financial' && <FinancialPage />}
        {activeSection === 'files' && <FilesPage />}
        {activeSection === 'settings' && <SettingsPage />}
      </Suspense>
    </AppShell>
  );

  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      {APP_ROUTE_PATTERNS.filter((pattern) => pattern !== '/login').map((pattern) => (
        <Route key={pattern} path={pattern} element={activePage} />
      ))}
      <Route
        path="*"
        element={
          <AppShell>
            <NotFoundPage />
          </AppShell>
        }
      />
    </Routes>
  );
}

function PortalRouter() {
  const location = useLocation();
  const normalizedPath = location.pathname.replace(/\/+$/, '') || '/';

  if (normalizedPath === '/privacidade') {
    return (
      <Suspense fallback={<SectionFallback />}>
        <PrivacyPolicyPage />
      </Suspense>
    );
  }

  if (normalizedPath === '/termos') {
    return (
      <Suspense fallback={<SectionFallback />}>
        <TermsOfUsePage />
      </Suspense>
    );
  }

  return <AuthenticatedPortalRouter />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AppProviders>
          <PortalRouter />
        </AppProviders>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
