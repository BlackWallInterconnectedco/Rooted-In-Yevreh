# Isolated Creator Studio acceptance preview

This branch is only for signed-out/owner testing. It has no public form handler and no live visitor records. Do not merge it into the production branch.

- `ROOTED_PREVIEW_AUTH_URL` and `ROOTED_PREVIEW_PUBLISHABLE_KEY` must identify the isolated Supabase project.
- Use a separate `ROOTED_PREVIEW_USER_IDS` and `ROOTED_PREVIEW_OWNER_EMAIL` for the disposable test owner. No production fallback.
- Set the exact Vercel branch preview HTTPS origin as `ROOTED_ADMIN_AUTH_ORIGIN`, and activate `ROOTED_ADMIN_ACCOUNT_SETUP` only once the approved test owner and Auth emails are configured. See [owner account setup](./OWNER-ACCOUNT-SETUP.md).
- Smoke test setup, sign-in, password reset, new password sign-in and private draft retention; verify the old password fails. Do not invite the customer, publish content, transfer visitor data, or use production mail in this branch.
