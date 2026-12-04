/**
 * The shared navigation contract, owned by the UI library.
 *
 * The `Navigator` context lives here (not in the app) so the shared UI can
 * navigate by route name — `useNavigator().go('editor', { documentId })` —
 * without importing a navigation library. The app (`screenwriter_app_rn`)
 * supplies the concrete `Navigator` (its react-navigation adapter) and mounts
 * `NavigatorProvider` at its root; every component below, in this library or the
 * app, reads it through `useNavigator`. Typed over the shared
 * {@link ScreenwriterRoutes} map.
 *
 * Mirrors `@sudobility/screenwriter_ui`'s web routing: the same destinations,
 * reached the same way, so a component moved between native and web navigates
 * identically.
 */
import { createNavigatorContext } from '@sudobility/routing/react';
import type { ScreenwriterRoutes } from './routes';

const ctx = createNavigatorContext<ScreenwriterRoutes>();

export const NavigatorProvider = ctx.NavigatorProvider;
export const useNavigator = ctx.useNavigator;
