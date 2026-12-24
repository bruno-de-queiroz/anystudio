import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useEffect } from 'react';
import type { Id, Project } from '../model';
import { useFilm, useSelectionActions } from '../state';

interface Where {
  scene?: number;
  frame?: number;
  asset?: Id;
  state?: Id;
}

function exists(p: Project, { scene, frame, asset, state }: Where): 'all' | 'asset' | 'none' {
  const all = (there: boolean) => (there ? 'all' : 'none');
  if (scene !== undefined) return all(p.scenes.some((s) => s.id === scene));
  if (frame !== undefined) return all(p.frames.some((f) => f.id === frame));
  if (asset === undefined) return 'all';
  const found = p.assets.find((a) => a.id === asset);
  if (!found) return 'none';
  return state === undefined || found.states.some((s) => s.id === state) ? 'all' : 'asset';
}

export function useRouteSelection() {
  const route = useRouterState({ select: (s) => s.matches.at(-1)!.routeId as string });
  const params = useRouterState({ select: (s) => JSON.stringify(s.matches.at(-1)!.params) });
  const id = useFilm((s) => s.id);
  const known = useFilm((s) => (s.id === null ? 'all' : exists(s.project, JSON.parse(params) as Where)));
  const navigate = useNavigate();
  const selection = useSelectionActions();

  useEffect(() => {
    if (route === '__root__' || known === 'none') {
      void navigate({ to: '/', replace: true });
      return;
    }
    const { scene, frame, asset, state } = JSON.parse(params) as Where;
    if (known === 'asset') {
      void navigate({ to: '/asset/$asset', params: { asset: asset! }, replace: true });
      return;
    }
    if (asset === undefined) selection.show({ film: id, scene, frame });
    else {
      selection.keep(id);
      selection.openAsset(asset, state);
    }
  }, [route, params, known, id, navigate, selection]);
}
