import React from 'react';
import { PortalProvider, usePortal } from './context/PortalContext';
import { AppShell } from './components/layout/AppShell';
import { AuthScreen } from './modules/auth/AuthScreen';
import { OverviewPage } from './modules/overview/OverviewPage';
import { ProjectsPage } from './modules/projects/ProjectsPage';
import { ApprovalsPage } from './modules/approvals/ApprovalsPage';
import { CalendarPage } from './modules/calendar/CalendarPage';
import { ResultsPage } from './modules/results/ResultsPage';
import { ConversationsPage } from './modules/conversations/ConversationsPage';
import { FinancialPage } from './modules/financial/FinancialPage';
import { FilesPage } from './modules/files/FilesPage';
import { SettingsPage } from './modules/settings/SettingsPage';
import { ComponentCatalogPage } from './modules/design-system/ComponentCatalogPage';

function PortalRouter() {
  const { isAuthenticated, activeSection } = usePortal();

  if (!isAuthenticated) {
    return <AuthScreen />;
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
    <PortalProvider>
      <PortalRouter />
    </PortalProvider>
  );
}
