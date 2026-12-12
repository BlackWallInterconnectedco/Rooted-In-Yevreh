# Creator Studio owner account setup (preview only)

The feature ships disabled. Existing sign-in and record authorization are unchanged.
No public registration, owner invitation, production changes, or Auth settings are made by this commit.

## Isolated acceptance before enabling an owner

1. Use a disposable Auth environment and mailbox. Configure verified Auth SMTP; transactional form delivery is not proof that Auth email works. Keep credentials in the provider settings. Disable click tracking for Auth messages. No real visitor data is needed.
2. Scope `ROOTED_ADMIN_ACCOUNT_SETUP=true`, `ROOTED_ADMIN_AUTH_ORIGIN` (exact HTTPS preview origin, no trailing slash), and `ROOTED_ADMIN_OWNER_EMAIL` to the owner acceptance deployment only. The existing approved user ID, trusted app metadata `rooted_admin_role=owner`, confirmed address and active matching `user_roles` admin row must all refer to the same account. The hardcoded Auth project allowlist must match the explicitly approved test environment before running there; do not reuse real owner credentials.
3. Allowlist the exact `/admin/` callback. The React-free HTML reads a URL fragment, clears it from the address bar, and POSTs the token hash only to its own origin. In the isolated project's Invite and Recovery templates respectively, use:
   - `{{ .RedirectTo }}#flow=invite&token_hash={{ .TokenHash }}`
   - `{{ .RedirectTo }}#flow=recovery&token_hash={{ .TokenHash }}`
   Ensure rendered links land on the exact approved recipient-facing origin and do not contain credentials forwarded by Vercel protection. Do not alter shared production templates to test.
4. From a fresh signed-out browser, open the real invitation from the test mailbox, set a password, then sign in and confirm owner access. Sign out, request forgot-password, use the real reset email on another fresh browser, verify old password is rejected and new password opens the same account with the same private draft. Confirm ordinary, revoked, expired and replayed links cannot write owner credentials through the Studio route. Confirm no Vercel team login is necessary on the eventual handoff URL. Clean up the synthetic account and mail.
5. Obtain approval of the actual owner invitation draft and recipient before sending it. Do not share a one-time token, credentials or a protected preview link via an unrelated channel.

Run `node --test tests/admin-*.test.mjs` for mocked-provider API and role regression tests. Passing these tests does not prove SMTP delivery, Auth configuration or production readiness.
