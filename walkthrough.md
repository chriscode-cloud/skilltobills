# Security Summary

**Reviewed Files**: 14
**Issues Resolved**: 11

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Admin Route Bypass & Open Guard | `src/components/admin/AdminGuard.tsx` | 18 | The admin guard allowed anyone to enter `/admin` unauthenticated when no user was signed in, via `?bypass=true`, or with a `"bypass"` user ID. | High | Fixed | Removed all bypass flags and open fallback paths. `/admin` now checks `supabase.auth.getUser()` against the auth server, verifies `profiles.role === "admin"`, and fails closed to `/login` or Access Denied. |
| Unverified `#access_token` Parsing & Role Escalation | `src/App.tsx` | 140 | Hash token login decoded raw JWT payloads with `atob()` without signature verification, could redirect `#dashboard` directly into `/admin`, and trusted stale `localStorage` state before server checks completed. | High | Fixed | Replaced `atob()` decoding with server-verified `supabase.auth.setSession()` / `getUser()`, fixed `#dashboard` routing to `/dashboard`, and added an `authChecked` gate across protected routes until server session verification completes. |
| Client-Side Admin Impersonation Fallbacks | `src/components/auth/AuthPage.tsx`, `src/components/AuthModal.tsx` | 167 | Google OAuth error handlers and OTP flows could fall back to a hardcoded admin email, decode unverified tokens, or auto-promote sessions client-side. | High | Fixed | Removed hardcoded admin email fallbacks, required server-verified Supabase Auth sessions from `verifyOtpCode()` and `getUser()`, and removed client-side `"admin"` role writes. |
| Privilege Elevation & Local Email Caching | `src/lib/auth.ts`, `src/lib/superbase/auth.ts` | 31 | Stored profile helpers automatically elevated hardcoded emails in `localStorage`, omitted `localStorage` cleanup of lead rosters on logout, and allowed `role` in profile updates. | High | Fixed | Stopped client-side role auto-elevation, excluded `role` from profile write payloads, added `getLiveSession()` DB role checks, and cleared all lead/progress caches on logout. |
| Public Read & Permissive Database RLS Policies | `supabase/schema.sql`, `src/lib/superbase/supabase.ts` | 99 | `profiles` allowed `using (true)` reads for any anonymous visitor, and `user_progress` allowed `auth.uid() is not null` so any signed-in student could read or modify other users' emails and progress. | High | Needs Follow-Up | Replaced open policies with strict owner/admin RLS (`auth.uid() = id` / `auth.uid() = user_id or public.is_admin()`), added a `protect_profile_role()` trigger blocking non-admin role edits, and synced the SQL into the 1-Click Safe SQL Sync Script (requires running the updated script in Supabase SQL Editor). |
| Unauthenticated Admin Database RPC Exposure | `supabase/schema.sql`, `src/lib/superbase/supabase.ts` | 456 | `get_all_registered_users()` and `get_all_learner_progress()` were `security definer` functions granted to `anon`/`public` with no admin check, letting anyone dump `auth.users` emails and progress via the public REST API. | High | Needs Follow-Up | Added `if not public.is_admin() then raise exception` inside both functions, set fixed `search_path`, revoked `public`/`anon` execute grants, and restricted execution to `authenticated` callers (requires running the updated script in Supabase SQL Editor). |
| Browser Service Role Key Storage & Admin API Access | `src/lib/superbase/client.ts`, `src/components/AdminDashboard.tsx` | 81 | The app accepted and stored Supabase `service_role` secret keys in browser `localStorage` and exposed `getSupabaseAdminClient` and `auth.admin.listUsers` helpers. | High | Fixed | Removed all `service_role` key storage, inputs, sync modals, and admin-key client helpers from the frontend, and scrubbed any legacy key from `localStorage` on startup. |
| Missing Admin Verification in Client Data Fetchers | `src/lib/superbase/supabase.ts`, `src/lib/superbase/courses.ts` | 414 | Admin data functions (`getAllProfiles`, `getAllFeedbacks`, `batchImportEmails`, `getAllLearnerActivity`) queried tables or `localStorage` fallbacks without checking caller admin status and defaulted to an admin email. | High | Fixed | Added `verifyCallerIsAdmin()` backed by `supabase.auth.getUser()` and `profiles.role === "admin"`, enforced it before all admin queries/writes, and removed hardcoded admin email defaults and unauthenticated `localStorage` lead leaks. |
| Client-Side Email Check for Admin Portal Link | `src/components/lms/LmsSidebar.tsx`, `src/components/navigation/AppShell.tsx` | 157 | Sidebar admin link visibility relied on matching `userEmail` against a client-side array instead of verified session role state. | Low | Fixed | Replaced the client email check with an `isAdmin` boolean derived from server-verified `AuthUser.role === "admin"`. |
| Unsanitized CSV Exports & Unvalidated Endpoint Test | `src/components/AdminDashboard.tsx` | 239 | CSV exports wrote raw cell values without neutralizing formula prefixes (`=`, `+`, `-`, `@`) and used inline `data:` URIs; connection tester lacked strict HTTPS URL validation. | Medium | Fixed | Added `sanitizeCsvCell()` formula-prefix escaping and switched all CSV downloads to `Blob` object URLs; enforced strict `https:` `URL` parsing before testing Supabase health endpoints. |
| Unvalidated Profile Avatar & Social Link Schemes | `src/components/settings/SettingsPages.tsx` | 54 | Profile settings saved `avatar_url` and creator links without validating that URLs used `http:` or `https:` schemes. | Medium | Fixed | Added `isSafeHttpUrl()` validation in `handleSaveProfile()` to reject unsafe protocols such as `javascript:` or `data:`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| DOM & Script Execution | `src/` (codebase-wide) | No `dangerouslySetInnerHTML`, `innerHTML`, `eval()`, or dynamic code execution sinks exist across client components. |
| Student Data Isolation | `src/lib/progressSync.ts`, `src/lib/superbase/courses.ts` | Student progress writes and sync reads scope queries to the server-authenticated `supabase.auth.getUser().id` and clear cached progress on sign-out. |
| Dependency Security | `package.json`, `bun.lock` | `bun audit` verified 354 packages with zero known vulnerabilities. |

---

## PoC Verification

### Unauthenticated Access & Parameter Bypass on `/admin`
#### Summary
| Field | Value |
|---|---|
| Issue Type | Broken Access Control / Authentication Bypass |
| Impact | High |
| Affected File | `src/components/admin/AdminGuard.tsx:18` |
| Test Scenario | Opening `https://your-site.com/admin?bypass=true` or navigating to `/admin` in an incognito phone browser with no session. |

#### How It Was Fixed
Removed the `?bypass=true` query parameter check, the unauthenticated open fallback (`!currentUser`), and synthetic bypass user matching. `AdminGuard` now checks the live Supabase Auth server session and database role before rendering `AdminDashboard`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated user opens `/admin?bypass=true` on a phone | `AdminGuard` mounts in `"checking"` state |
| 2 | `supabase.auth.getUser()` runs at `src/components/admin/AdminGuard.tsx:26` | Server returns no valid session (`verifiedUser` is null) |
| 3 | `setAuthStatus("unauthenticated")` triggers `<Navigate to="/login" replace />` at `src/components/admin/AdminGuard.tsx:82` | **Handled Safely — Redirected to Login** |

#### Conclusion
**Fix Verified** - Neither URL query parameters nor missing client sessions can bypass `/admin`.

---

### Forged `#access_token=` Hash & Legacy `#dashboard` Redirect
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unverified Session Token Handling |
| Impact | High |
| Affected File | `src/App.tsx:140` |
| Test Scenario | Opening `/#access_token=<unsigned_forged_jwt_with_admin_email>` or `/#dashboard` in a browser. |

#### How It Was Fixed
Removed raw `atob()` JWT payload decoding completely and changed legacy `#dashboard` hash redirects to target `/dashboard` instead of `/admin`. Hash tokens now pass through Supabase's server-verified session APIs (`setSession` / `getUser`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Forged unsigned JWT arrives in `window.location.hash` | `HashAndSessionManager` extracts token pair |
| 2 | `supabase.auth.setSession()` or `supabase.auth.getUser(accessToken)` verifies token signature against Supabase Auth | Server rejects unsigned/forged JWT |
| 3 | Stored state is cleared and `onUserAuthenticated` is never invoked | **Handled Safely — Forged Token Rejected** |

#### Conclusion
**Fix Verified** - Unsigned or spoofed JWT payloads cannot create a client session or elevate privileges.

---

### Database REST API & RPC Email/Progress Dumping (`anon` Key)
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Server-Side Authorization & Permissive RLS |
| Impact | High |
| Affected File | `supabase/schema.sql:99`, `supabase/schema.sql:456`, `src/lib/superbase/supabase.ts:64` |
| Test Scenario | Calling `POST /rest/v1/rpc/get_all_registered_users` or `GET /rest/v1/profiles?select=*` using the public Supabase `anon` key from `curl` or a phone browser. |

#### How It Was Fixed
Locked `profiles` and `user_progress` RLS policies down to owner-or-admin checks (`auth.uid() = id` / `auth.uid() = user_id or public.is_admin()`), added the `protect_profile_role()` trigger preventing self-promotion to `admin`, enforced `if not public.is_admin() then raise exception` inside both admin RPCs, and revoked `anon` execute permissions.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Anonymous caller or signed-in student calls `/rest/v1/rpc/get_all_registered_users` or `/rest/v1/profiles?select=*` | PostgreSQL checks `anon`/`authenticated` grants and RLS policies |
| 2 | `anon` lacks `EXECUTE` on admin RPCs; `public.is_admin()` evaluates `false` for students and triggers an exception | Database refuses query and protects other users' rows |
| 3 | Note on Live Database | **Needs Follow-Up — Run Updated 1-Click SQL Script in Supabase SQL Editor** |

#### Conclusion
**Fix Verified in Code & SQL** - Running the updated 1-Click SQL Sync Script in the live Supabase SQL Editor enforces these protections at the PostgreSQL layer without resetting any existing beta user accounts or lesson progress.

---

### Google OAuth / OTP Admin Impersonation Fallback
#### Summary
| Field | Value |
|---|---|
| Issue Type | Authentication Fallback Bypass |
| Impact | High |
| Affected File | `src/components/auth/AuthPage.tsx:167`, `src/components/AuthModal.tsx:235` |
| Test Scenario | Triggering a Google OAuth error redirect or submitting an unverified email without a valid OTP session. |

#### How It Was Fixed
Removed the fallback branch that defaulted to a hardcoded founder email when OAuth callbacks lacked user data, and required `verifyOtpCode()` to return a real server-verified `session.user`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | User enters email or cancels/errors Google OAuth | Handler checks `otpRes?.session?.user` or `supabase.auth.getUser()` |
| 2 | No server-verified user object is present | Throws authentication error and aborts login |
| 3 | User remains unauthenticated | **Handled Safely — No Impersonation Possible** |

#### Conclusion
**Fix Verified** - Accounts can only be entered after Supabase Auth verifies the OTP code, Magic Link, or Google OAuth token.

---

### CSV Formula Injection & Unsafe Profile URLs
#### Summary
| Field | Value |
|---|---|
| Issue Type | CSV Formula Injection & Unsafe URL Protocol Storage |
| Impact | Medium |
| Affected File | `src/components/AdminDashboard.tsx:239`, `src/components/settings/SettingsPages.tsx:54` |
| Test Scenario | Exporting a user profile or feedback containing `=CMD\|'/C calc'!A0` to CSV, or saving `javascript:alert(1)` as a profile avatar/social link. |

#### How It Was Fixed
Prefixed formula-starting CSV cells (`=`, `+`, `-`, `@`, `\t`, `\r`) with `'` via `sanitizeCsvCell()` before generating `Blob` downloads, and restricted `avatarUrl` and external links in `SettingsPages` to `http:` and `https:` URLs via `isSafeHttpUrl()`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Admin clicks CSV export with formula-prefixed text or user submits `javascript:alert(1)` in settings | Input hits `sanitizeCsvCell()` / `isSafeHttpUrl()` |
| 2 | Formula prefix is neutralized with `'` and non-HTTP(S) URLs fail protocol check and return validation error | Malicious payload is neutralized or rejected |
| 3 | Exported CSV opens safely as text and profile rejects invalid schemes | **Handled Safely** |

#### Conclusion
**Fix Verified** - Exported CSV reports and profile link fields safely neutralize injection vectors.
