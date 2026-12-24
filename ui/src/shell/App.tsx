import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { Toaster } from '../components';
import { MakeRoot } from '../make/MakeRoot';
import type { Prompts, Stage } from '../make/tools';
import type { AppRouter } from '../routes';
import { Providers, type Backend, type Finish, type Storage } from '../state';
import { ShellProvider } from './ShellProvider';

export const createQueryClient = () => new QueryClient({ defaultOptions: { queries: { retry: 1 } } });

interface Props {
  router: AppRouter;
  queries: QueryClient;
  backend: Backend;
  finish: Finish;
  prompts: Prompts;
  stage: Stage;
  storage?: Storage;
}

/** What every screen stands on: the shared state, the server's data, the route and the messages. */
export function App({ router, queries, backend, finish, prompts, stage, storage }: Props) {
  return (
    <Providers backend={backend} finish={finish} storage={storage}>
      <QueryClientProvider client={queries}>
        <MakeRoot
          prompts={prompts}
          stage={stage}
          go={(to, from) => {
            if (router.state.location.pathname === `/frame/${from}`) void router.navigate({ to: '/frame/$frame', params: { frame: to } });
          }}
        >
          <ShellProvider router={router}>
            <RouterProvider router={router} />
          </ShellProvider>
        </MakeRoot>
        <Toaster />
      </QueryClientProvider>
    </Providers>
  );
}
