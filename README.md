# @sudobility/screenwriter_ui_rn

The presentational **ViaInk** screenwriter UI for React Native apps — the native mirror of
[`@sudobility/screenwriter_ui`](https://github.com/Sudobility/screenwriter_ui).

Components here hold **no business logic, no network, and no localized strings**:

- state comes from `@sudobility/screenwriter_lib` hooks,
- the screenplay editor is `@sudobility/writing_ui_rn`,
- strings are injected via a `Localizer` (or passed as `labels` props),
- navigation goes through the `useNavigator()` contract (never a navigation library directly).

The 12 web **pages** are not mirrored here; those become native screens in the app shell
(`screenwriter_app_rn`), which supplies the concrete `Navigator`. This package ports the reusable
editor panels, catalog, AI-assist surfaces and the shared seams.

## Scripts

- `bun run typecheck` — `tsc --noEmit`
- `bun run build` — `tsc` + Vite library build (`dist/index.esm.js` + `.cjs` + `.d.ts`) + ESM-import fixups
- `bun run test:unit` — Jest (`react-native` preset)
- `bun run verify` — format check + typecheck + lint + tests + build

## Styling

React Native `StyleSheet` + the design system's color seam (via `@sudobility/design`), the same approach as
`@sudobility/writing_ui_rn`. No `className`/NativeWind in components.
