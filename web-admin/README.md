# NC-FMS Treasury Dashboard (web-admin)

The control center for the Nyamira Conference treasury. Next.js 16 (App Router) +
Supabase Auth, talking to the Django API in `../backend`.

## How it fits together

```
Browser ──(Supabase session cookie)──▶ Next.js server ──(Authorization: Bearer <Supabase JWT>)──▶ Django API
                 ▲                                                                                   │
                 └──────────── sign in / reset password ──── Supabase Auth ◀── verifies JWT (JWKS) ──┘
```

- **Auth**: staff sign in with email + password through Supabase Auth (`/login`).
  `proxy.ts` refreshes the session on every request and sends signed-out visitors to `/login`.
- **RBAC lives in Django.** Django verifies the Supabase JWT, maps it to a staff user and
  scopes every query by `StaffRole` (`users/permissions.py`). The UI hides what a role can't
  use, but the API is the real gate:
  | Role | Sees | Can manage |
  |---|---|---|
  | Conference Admin | whole conference | funds, organization, staff |
  | Conference Treasurer | whole conference | funds, resolve payments in review |
  | District Pastor | churches in their district | — |
  | Local Clerk | their church only | — |
- **Data** is fetched in Server Components; the token never reaches browser JavaScript and
  Django needs no CORS entry for the dashboard. Transactions use server-side pagination
  (`?page=&page_size=` in the URL → Django `PageNumberPagination`).
- **Mutations** are Server Actions (`app/(console)/*/actions.ts`).

## Pages

| Route | Who | What |
|---|---|---|
| `/dashboard` | all staff | KPIs, weekly trend, fund split, station/church breakdowns (by role) |
| `/transactions` | all staff | filterable, server-paginated table; CSV/Excel export |
| `/transactions/[reference]` | all staff | split by fund, gateway re-check, resolve “needs review” (treasurer/admin) |
| `/funds` | treasurer, admin | Fund management: add/edit offering categories, open/close for giving |
| `/organization` | admin | stations, districts, churches |
| `/staff` | admin | add staff (creates their Supabase sign-in), change role/scope, disable |

## Setup

1. `cp .env.example .env.local` and fill in the Supabase URL + publishable (or anon) key and `API_URL`.
2. In the Supabase dashboard:
   - **Authentication → Sign In / Providers → Email**: turn **off** “Allow new users to sign up”
     (only accounts the conference creates may exist).
   - **Authentication → URL Configuration**: set Site URL to the dashboard URL and add
     `https://<dashboard>/auth/callback` (and `http://localhost:3000/auth/callback`) to Redirect URLs.
3. Configure the backend (`../backend/.env.example`): `SUPABASE_URL`, and
   `SUPABASE_SERVICE_ROLE_KEY` so admins can create staff sign-ins from `/staff`.
4. Create the first admin: `python manage.py create_staff_admin --email you@example.org --phone 07XXXXXXXX`.
5. `npm install && npm run dev`, open http://localhost:3000.

Existing staff (created before Supabase) link automatically the first time they sign in
with a Supabase account that has the same email.
