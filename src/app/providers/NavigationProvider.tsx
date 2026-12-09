import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ConversationLaunchDraft, NavSection } from '../../shared/types/domain';
import {
  loadLayoutMode,
  saveLayoutMode,
  type LayoutMode,
} from '../navigation/layoutMode';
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
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [conversationLaunchDraft, setConversationLaunchDraft] =
    useState<ConversationLaunchDraft | null>(null);
  const [layoutMode, setLayoutModeState] = useState<LayoutMode>(() =>
    loadLayoutMode(getBrowserStorage()),
  );
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() =>
    loadThemeMode(getBrowserStorage()),
  );

  useEffect(() => {
    applyThemeToDocument(themeMode);
  }, [themeMode]);

  const navigateTo = useCallback((section: NavSection, itemId?: string | null) => {
    setActiveSection(section);
    setFocusedItemId(itemId ?? null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const clearFocusedItem = useCallback(() => {
    setFocusedItemId(null);
  }, []);

  const openNewConversationWithContext = useCallback((draft: ConversationLaunchDraft) => {
    setConversationLaunchDraft(draft);
    setFocusedItemId(null);
    setActiveSection('conversations');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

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
