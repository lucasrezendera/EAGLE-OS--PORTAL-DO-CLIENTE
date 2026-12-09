import React from 'react';
import { MotionConfig } from 'motion/react';
import { ToastProvider } from './ToastProvider';
import { NavigationProvider } from './NavigationProvider';
import { PortalStoreProvider } from './PortalStoreProvider';

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <NavigationProvider>
          <PortalStoreProvider>{children}</PortalStoreProvider>
        </NavigationProvider>
      </ToastProvider>
    </MotionConfig>
  );
}
