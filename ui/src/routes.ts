/** Which film, scene, frame or asset is open. The part after # says it, because ComfyUI serves the page as a plain file. */
import { createHashHistory, createRootRoute, createRoute, createRouter, type RouteComponent, type RouterHistory } from '@tanstack/react-router';
import { z } from 'zod';

/** The screens that the routes show; they come with the next steps. */
export interface Screens {
  film?: RouteComponent;
  scene?: RouteComponent;
  frame?: RouteComponent;
  asset?: RouteComponent;
}

const number = z.coerce.number().int();

export function createAppRouter(screens: Screens = {}, history: RouterHistory = createHashHistory()) {
  const root = createRootRoute();
  const parent = () => root;
  const routeTree = root.addChildren([
    createRoute({ getParentRoute: parent, path: '/', component: screens.film }),
    createRoute({
      getParentRoute: parent,
      path: '/scene/$scene',
      params: { parse: (p) => ({ scene: number.parse(p.scene) }), stringify: (p) => ({ scene: String(p.scene) }) },
      component: screens.scene,
    }),
    createRoute({
      getParentRoute: parent,
      path: '/frame/$frame',
      params: { parse: (p) => ({ frame: number.parse(p.frame) }), stringify: (p) => ({ frame: String(p.frame) }) },
      component: screens.frame,
    }),
    createRoute({ getParentRoute: parent, path: '/asset/$asset', component: screens.asset }),
    createRoute({ getParentRoute: parent, path: '/asset/$asset/$state', component: screens.asset }),
  ]);
  return createRouter({ routeTree, history });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter;
  }
}
