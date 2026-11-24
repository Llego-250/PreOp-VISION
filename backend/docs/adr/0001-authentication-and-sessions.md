# ADR-0001: Authentication, Session Security, Lockout, and Guest Access

- **Status:** Accepted
- **Date:** 2026-11-24
- **References:** SRS v2.0 §3.1, §8.2, §11.2, FR-001, D-01, NFR-007, NFR-013; Testing Plan TC-01, TC-02, TC-03

## Context
PreOp Vision requires secure account authentication across five RBAC roles (`learner`, `clinician`, `educator`, `content_admin`, `system_admin`), stateless horizontal scalability for API instances (NFR-013), brute-force lockout protection (TC-02), and configurable support for optional guest access pending product-owner decision D-01.

## Decision
1. **Primary API authentication: JWT with Refresh Token Rotation & Server-Side Blacklisting** (`djangorestframework-simplejwt` + `token_blacklist`):
   - Short-lived access tokens (default 30 min, configurable via `PREOP_JWT_ACCESS_MINUTES`).
   - Rotating refresh tokens (default 7 days, configurable via `PREOP_JWT_REFRESH_DAYS`); every refresh call mints a new refresh token and blacklists the prior one.
   - Explicit revocation on `POST /api/v1/auth/logout/` blacklists the supplied refresh token immediately.
   - Frontend clients MUST store access tokens in memory and avoid persisting raw tokens in untrusted script-accessible storage.
2. **Secondary Browser Session Support**:
   - Django `SessionAuthentication` remains enabled for Django Admin and optional cookie-based SPA deployments, configured with `SESSION_COOKIE_HTTPONLY = True`, `SESSION_COOKIE_SAMESITE = "Lax"`, `SESSION_COOKIE_SECURE = True` (in production), and CSRF middleware protection.
3. **Password & Lockout Policy (NFR-007, TC-02)**:
   - Minimum 12-character password policy enforced via Django's `AUTH_PASSWORD_VALIDATORS` and PBKDF2/Scrypt hashers.
   - Consecutive failed logins increment `User.failed_login_attempts` inside a committed transaction; reaching `PREOP_MAX_FAILED_LOGIN_ATTEMPTS` (default 5) locks the account for `PREOP_LOCKOUT_DURATION_MINUTES` (default 15) and returns HTTP `423 Locked` with error code `ACCOUNT_LOCKED`.
4. **D-01 Guest Access Gate (`PREOP_ALLOW_GUEST_ACCESS`)**:
   - Defaults to `False` (guests blocked with `401` on all catalogue/manifest/study endpoints per TC-03).
   - When explicitly set to `True`, read-only published endpoints allow anonymous `GET` requests while `/api/v1/users/me/*`, `/api/v1/educator/*`, and `/api/v1/admin/*` strictly require authentication.
5. **Self-Registration Guard**:
   - `POST /api/v1/auth/register/` permits only `learner`, `clinician`, and `educator`; requesting `content_admin` or `system_admin` returns `403 ROLE_NOT_SELF_ASSIGNABLE`.
