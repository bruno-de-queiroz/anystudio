import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { Toaster } from '../components';
import type { AppRouter } from '../routes';
import { Providers, type Backend, type Finish, type Storage } from '../state';
import { RunnerContext, type Runner } from './runner';
import { ShellProvider } from './ShellProvider';

export const createQueryClient = () => new QueryClient({ defaultOptions: { queries: { retry: 1 } } });

interface Props {
  router: AppRouter;
  queries: QueryClient;
  backend: Backend;
  finish: Finish;
  runner: Runner;
  storage?: Storage;
}

/** What every screen stands on: the shared state, the server's data, the route and the messages. */
export function App({ router, queries, backend, finish, runner, storage }: Props) {
  return (
    <Providers backend={backend} finish={finish} storage={storage}>
      <QueryClientProvider client={queries}>
        <RunnerContext value={runner}>
          <ShellProvider router={router}>
            <RouterProvider router={router} />
          </ShellProvider>
        </RunnerContext>
        <Toaster />
      </QueryClientProvider>
    </Providers>
  );
}
