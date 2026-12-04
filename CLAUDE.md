# screenwriter_ui_rn

React Native mirror of `@sudobility/screenwriter_ui` (the shared ViaInk app UI). **Presentational only** —
the native counterpart to the web UI lib, part of the ViaInk RN port (see also `writing_ui_rn`,
`screenwriter_app_rn`).

## Hard rules (same as the web stack)

- **No business logic, no network, no storage in components.** All of it lives in
  `@sudobility/screenwriter_lib` (hooks/flows) + `@sudobility/screenwriter_client` (HTTP). Components read lib
  hooks and render; they never call endpoints, local storage, or business logic directly.
- **No localized strings baked in.** Strings arrive as `labels`/`*Label` props, or larger panels call the
  injected `Localizer` via `useLocalization()` (`localization/localization.tsx` — byte-identical to the web
  seam). This package ships no i18next.
- **No navigation library.** Components navigate by route name through `useNavigator()` (`navigation/`),
  typed over `ScreenwriterRoutes`. The app shell supplies the concrete react-navigation adapter.
- **The editor is `@sudobility/writing_ui_rn`.** This package does not reimplement the script editor.

## Boundary vs the app shell (`screenwriter_app_rn`)

This lib ports the reusable **panels/sections/catalog/AI-assist** components and the **seams** (localization,
navigation contract, injected config/host/auth/paywall *contracts*). The 12 web pages become **screens** in
the app shell, which also provides the concrete auth/paywall/config providers, offline store and navigation.

## Stack / build

Vite library build (`tsc && vite build && node scripts/fix-esm-imports.mjs`) → `dist/index.esm.js` + `.cjs` +
`.d.ts`. `react-native` entry points at `src/index.ts` (Metro reads source; tsc/jest read `dist`). Jest uses
the `react-native` preset. Styling is RN `StyleSheet` + `@sudobility/design` color seam (no NativeWind
`className` in components), matching `writing_ui_rn`.

## Sibling resolution (non-obvious)

`@sudobility/writing_ui_rn` and the `screenwriter_lib/client/types` are co-developed local siblings in
`~/projects` and (except `writing_ui_rn`, still unpublished) also real npm deps. tsc/jest resolve them from
`node_modules/@sudobility/<pkg>/dist`; after changing a sibling, rebuild it and copy its `dist` +
`package.json` into this package's `node_modules` (the unpublished `writing_ui_rn` is linked from the local
build). Vite/Metro read sibling `src` via the `react-native` entry.
