import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { ConversationLaunchDraft, NavSection } from '../../shared/types/domain';
import {
  loadLayoutMode,
  saveLayoutMode,
  type LayoutMode,
} from '../navigation/layoutMode';
import { buildRoutePath, parseRoutePath } from '../navigation/routes';
import {
  applyThemeToDocument,
  loadThemeMode,
  saveThemeMode,
  type ThemeMode,
} from '../navigation/themeMode';

interface NavigationContextValue {
  activeSection: NavSection;
  focusedItemId: string | null;
  conversationLaunchDraft: ConversationLaunchDraft | null;
  layoutMode: LayoutMode;
  themeMode: ThemeMode;
  navigateTo: (section: NavSection, itemId?: string | null) => void;
  clearFocusedItem: () => void;
  openNewConversationWithContext: (draft: ConversationLaunchDraft) => void;
  clearConversationLaunchDraft: () => void;
  setLayoutMode: (mode: LayoutMode) => void;
  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;
}

const NavigationContext = createContext<NavigationContextValue | null>(null);

function getBrowserStorage() {
  return typeof window !== 'undefined' ? window.localStorage : null;
}

export function NavigationProvider({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [consumedFocusPath, setConsumedFocusPath] = useState<string | null>(null);
  const [conversationLaunchDraft, setConversationLaunchDraft] =
    useState<ConversationLaunchDraft | null>(null);
  const [layoutMode, setLayoutModeState] = useState<LayoutMode>(() =>
    loadLayoutMode(getBrowserStorage()),
  );
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() =>
    loadThemeMode(getBrowserStorage()),
  );

  const parsedRoute = useMemo(() => parseRoutePath(location.pathname), [location.pathname]);
  const activeSection = parsedRoute.section;
  const focusedItemId =
    consumedFocusPath === location.pathname ? null : parsedRoute.itemId;

  useEffect(() => {
    applyThemeToDocument(themeMode);
  }, [themeMode]);

  const navigateTo = useCallback(
    (section: NavSection, itemId?: string | null) => {
      setConsumedFocusPath(null);
      navigate(buildRoutePath(section, itemId));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [navigate],
  );

  const clearFocusedItem = useCallback(() => {
    setConsumedFocusPath(location.pathname);
  }, [location.pathname]);

  const openNewConversationWithContext = useCallback(
    (draft: ConversationLaunchDraft) => {
      setConversationLaunchDraft(draft);
      setConsumedFocusPath(null);
      navigate(buildRoutePath('conversations'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [navigate],
  );

  const clearConversationLaunchDraft = useCallback(() => {
    setConversationLaunchDraft(null);
  }, []);

  const setLayoutMode = useCallback((mode: LayoutMode) => {
    setLayoutModeState(mode);
    saveLayoutMode(mode, getBrowserStorage());
  }, []);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
    saveThemeMode(mode, getBrowserStorage());
  }, []);

  const toggleThemeMode = useCallback(() => {
    setThemeModeState((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      saveThemeMode(next, getBrowserStorage());
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      activeSection,
      focusedItemId,
      conversationLaunchDraft,
      layoutMode,
      themeMode,
      navigateTo,
      clearFocusedItem,
      openNewConversationWithContext,
      clearConversationLaunchDraft,
      setLayoutMode,
      setThemeMode,
      toggleThemeMode,
    }),
    [
      activeSection,
      focusedItemId,
      conversationLaunchDraft,
      layoutMode,
      themeMode,
      navigateTo,
      clearFocusedItem,
      openNewConversationWithContext,
      clearConversationLaunchDraft,
      setLayoutMode,
      setThemeMode,
      toggleThemeMode,
    ],
  );

  return <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>;
}

export function useNavigation(): NavigationContextValue {
  const ctx = useContext(NavigationContext);
  if (!ctx) throw new Error('useNavigation must be used within NavigationProvider');
  return ctx;
}
