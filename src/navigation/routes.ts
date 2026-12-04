/**
 * The shared ViaInk route registry the native UI navigates against.
 *
 * Routes are declared with `@sudobility/routing`'s `defineRoutes`/`route` (the
 * same framework-agnostic grammar `characterbuilder_lib` uses): names + param
 * shapes + pure path↔route functions, no navigation library. The app shell
 * (`screenwriter_app_rn`) binds a concrete `Navigator` (its react-navigation
 * adapter) to this registry; components navigate by NAME —
 * `useNavigator().go('editor', { documentId })`.
 *
 * Paths carry NO `/:lang` prefix (URL localization is an app concern). Only the
 * SHARED in-app destinations live here; app-only marketing/content/login
 * screens (home, about, docs, login, …) are added by the app via
 * `extendRoutes` and navigated through its own router — exactly as the
 * characterbuilder stack does.
 *
 * TODO(parity): once `@sudobility/screenwriter_lib` owns a route registry (the
 * web app currently routes with react-router-dom directly), move this there so
 * web and native share one source of truth, and re-export it from here.
 */
import { defineRoutes, route, type Navigator } from '@sudobility/routing';

export const screenwriterRoutes = defineRoutes({
  /** The project list (the signed-in landing). */
  dashboard: route('/dashboard'),
  /** The current user's account dashboard. */
  userDashboard: route('/account'),
  /** API keys / developer settings. */
  keys: route('/keys'),
  /** The full-window script editor for one document. */
  editor: route<{ documentId: string }>('/d/:documentId'),
});

/** The shared route map type — what `useNavigator().go(name, params)` checks against. */
export type ScreenwriterRoutes = typeof screenwriterRoutes.routes;

/** The navigation contract shared UI depends on, typed over the shared routes. */
export type ScreenwriterNavigator = Navigator<ScreenwriterRoutes>;

export type ScreenwriterRouteName = keyof ScreenwriterRoutes;
