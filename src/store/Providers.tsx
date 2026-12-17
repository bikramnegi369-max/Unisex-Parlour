"use client";

import { Provider } from 'react-redux';
import { QueryClientProvider } from '@tanstack/react-query';
import { store } from './index';
import { queryClient } from '@/lib/api/queryClient';
import { useCrossTabSync } from '@/lib/api/crossTabSync';
import ErrorBoundary from '@/components/errors/ErrorBoundary';
import GlobalUnhandledErrorGuard from '@/components/errors/GlobalUnhandledErrorGuard';
import NetworkGuard from '@/components/guards/NetworkGuard';

function CrossTabSyncListener() {
  useCrossTabSync();
  return null;
}

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <GlobalUnhandledErrorGuard />
        <CrossTabSyncListener />
        <NetworkGuard>
          <ErrorBoundary boundaryName="ProvidersRoot" variant="full">
            {children}
          </ErrorBoundary>
        </NetworkGuard>
      </QueryClientProvider>
    </Provider>
  );
}
