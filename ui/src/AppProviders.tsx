import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { Toaster } from './components';
import type { AppRouter } from './routes';

export const createQueryClient = () => new QueryClient({ defaultOptions: { queries: { retry: 1 } } });

/** What every screen stands on: the server's data, the route and the messages. */
export function AppProviders({ router, queries }: { router: AppRouter; queries: QueryClient }) {
  return (
    <QueryClientProvider client={queries}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>
  );
}
