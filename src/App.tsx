import { AppProviders, useNavigation, useSession } from './app/providers';
import { AppShell } from './app/layout';
import { ErrorBoundary } from './app/firebase/ErrorBoundary';
import { AuthScreen } from './modules/auth';
import { BrandOnboardingScreen } from './modules/clients/BrandOnboardingScreen';
import { OverviewPage } from './modules/overview';
import { ProjectsPage } from './modules/projects';
import { ApprovalsPage } from './modules/approvals';
import { CalendarPage } from './modules/calendar';
import { ResultsPage } from './modules/results';
import { ConversationsPage } from './modules/conversations';
import { FinancialPage } from './modules/financial';
import { FilesPage } from './modules/files';
import { SettingsPage } from './modules/settings';
import { ComponentCatalogPage } from './modules/design-system';
import { EagleMark } from './shared/ui';

function PortalRouter() {
  const { authReady, brandsLoaded, isAuthenticated, hasBrands } = useSession();
  const { activeSection } = useNavigation();

  if (!authReady || (isAuthenticated && !brandsLoaded)) {
    return (
      <div className="min-h-screen bg-canvas text-ink-primary flex flex-col items-center justify-center gap-4">
        <div className="inline-flex items-center gap-2.5 animate-pulse">
          <EagleMark size={26} />
          <span className="text-[19px] font-semibold tracking-tight text-ink-strong lowercase">
            eagle
          </span>
        </div>
        <p className="text-[13px] text-ink-secondary">Sincronizando sua sessão...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AuthScreen />;
  }

  if (!hasBrands) {
    return <BrandOnboardingScreen />;
  }

  return (
    <AppShell>
      {activeSection === 'overview' && <OverviewPage />}
      {activeSection === 'projects' && <ProjectsPage />}
      {activeSection === 'approvals' && <ApprovalsPage />}
      {activeSection === 'calendar' && <CalendarPage />}
      {activeSection === 'results' && <ResultsPage />}
      {activeSection === 'conversations' && <ConversationsPage />}
      {activeSection === 'financial' && <FinancialPage />}
      {activeSection === 'files' && <FilesPage />}
      {activeSection === 'settings' && <SettingsPage />}
      {activeSection === 'catalog' && <ComponentCatalogPage />}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProviders>
        <PortalRouter />
      </AppProviders>
    </ErrorBoundary>
  );
}
