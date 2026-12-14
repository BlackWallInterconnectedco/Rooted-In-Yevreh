# Rooted React admin comparison
The protected isolated deployment serves the comparison at `/admin/react/`. The existing `/admin/` remains the fallback and is unchanged. Do not deploy this comparison to the public site or invite clients from it.

React owns the signed-in Overview and read-only record screens. The existing account flow and API remain unchanged; the creator editor is the established implementation in a separate module, loaded with its CSS only when opened. Settings and communications remain on the existing controller. This is not yet a full React migration. The old reader and account links continue to resolve to the established admin path.

Build with `npm ci && npm run build` in this directory. Use `ROOTED_BASELINE=/path/to/isolated-source npm run check` for the mobile-width Chromium fixture; add `ROOTED_COMPARE=1` for a cold comparison with throttling. The fixture uses synthetic owner/editor responses only; it is not a handset or hosted sign-in test.

Do not consider a switch until signed-in performance is measured on a real phone and the editor's existing draft and preview behavior remains intact.
