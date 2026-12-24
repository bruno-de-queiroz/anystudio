/** Which film, scene, frame or asset is open. The part after # says it, because ComfyUI serves the page as a plain file. */
import { createHashHistory, createRootRoute, createRoute, createRouter, useNavigate, type RouteComponent, type RouterHistory } from '@tanstack/react-router';
import { useMemo } from 'react';
import { z } from 'zod';
import type { Id } from './model';

// what is no number finds no scene or frame, and so goes to the film
const number = z.coerce.number().int().catch(-1);

/** `shell` is the page. The routes draw nothing themselves: the selection follows them, and the page follows that. */
export function createAppRouter(shell?: RouteComponent, history: RouterHistory = createHashHistory()) {
  const root = createRootRoute({ component: shell, notFoundComponent: () => null });
  const parent = () => root;
  const routeTree = root.addChildren([
    createRoute({ getParentRoute: parent, path: '/' }),
    createRoute({
      getParentRoute: parent,
      path: '/scene/$scene',
      params: { parse: (p) => ({ scene: number.parse(p.scene) }), stringify: (p) => ({ scene: String(p.scene) }) },
    }),
    createRoute({
      getParentRoute: parent,
      path: '/frame/$frame',
      params: { parse: (p) => ({ frame: number.parse(p.frame) }), stringify: (p) => ({ frame: String(p.frame) }) },
    }),
    createRoute({ getParentRoute: parent, path: '/asset/$asset' }),
    createRoute({ getParentRoute: parent, path: '/asset/$asset/$state' }),
  ]);
  return createRouter({ routeTree, history });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter;
  }
}

/** Opening another place. Screens use this, not the selection actions. */
export function useGo() {
  const navigate = useNavigate();
  return useMemo(
    () => ({
      film: () => void navigate({ to: '/' }),
      scene: (scene: number) => void navigate({ to: '/scene/$scene', params: { scene } }),
      frame: (frame: number) => void navigate({ to: '/frame/$frame', params: { frame } }),
      asset: (asset: Id, state?: Id) =>
        void (state
          ? navigate({ to: '/asset/$asset/$state', params: { asset, state } })
          : navigate({ to: '/asset/$asset', params: { asset } })),
    }),
    [navigate],
  );
}
