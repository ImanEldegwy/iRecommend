# iRecommend

A private community app for compounds and neighborhoods. Verified neighbors recommend finishing workers (plumbers, carpenters, electricians and more) with honest reviews and photos, and ask each other for recommendations. It works on phones and desktops, in Arabic and English.

- **Communities are separate.** Anyone can ask to start a community; a platform admin approves it and the person who asked becomes its leader. Each community's members, workers, reviews and questions are only visible inside that community. One person can belong to several communities and switch between them.

The full product spec and trust scheme live in the project's spec doc. In short:

- **Only verified neighbors get in.** People sign in with Google, open their community's invite link, enter their mobile number, building and unit, and one community leader approves them. Each unit can have at most 2 verified accounts per community.
- **Reviews describe real jobs.** Every review has a trade, a job month, at least one photo, four sub-ratings plus an overall score, a price level, and an optional amount paid. Owners can post as many reviews as they have jobs.
- **Fair scores.** A worker's score averages each owner's average, so one owner can't dominate. Stars appear only after 3 different owners have reviewed a worker for a trade, and jobs older than 2 years count half.
- **Privacy.** Neighbors see each other's first name and building, never phone or unit number. The amount paid is only used for the worker's typical price, never shown next to a reviewer.

These rules are enforced in the database with row-level security, not just in the screens.

## Tech stack

- [Next.js 16](https://nextjs.org) (App Router, Server Actions) with Tailwind CSS 4
- [Supabase](https://supabase.com): Google sign-in, Postgres with row-level security, private photo storage
- Hosting: [Vercel](https://vercel.com)

## Project layout

```
supabase/migrations/   Database schema, access rules, rating math (worker_trade_stats view), storage buckets
supabase/tests/        SQL tests for the access rules and rating math
src/proxy.ts           Refreshes the session and sends signed-out visitors to /login
src/lib/               Supabase clients, auth helpers, Arabic/English text, phone validation
src/app/               Pages: search (/), worker profile, add worker, write review, my account, admin approvals
```

## Running it locally

You need Node.js 20+ and Docker.

```bash
npm install
cp .env.example .env.local
npx supabase start            # starts a local Supabase; prints the API URL and publishable key
# put the printed URL and publishable key into .env.local
npm run dev                   # http://localhost:3000
```

Google sign-in needs an OAuth client even locally. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an OAuth client of type "Web application" with the redirect URI `http://127.0.0.1:54321/auth/v1/callback`, and put its id and secret in `.env.local` before `supabase start`.

### Running the database tests

The tests run against a plain Postgres 16 with small stand-ins for Supabase's `auth` and `storage` schemas:

```bash
createdb irecommend_test
psql -d irecommend_test -v ON_ERROR_STOP=1 \
  -f supabase/tests/stub_supabase.sql \
  $(printf -- "-f %s " supabase/migrations/*.sql) \
  -f supabase/tests/rls_test.sql
```

The last line printed should be `ALL CHECKS PASSED`.

## Going live

1. **Create a Supabase project** at [supabase.com](https://supabase.com) (pick the region closest to Egypt, for example Frankfurt). Run the migration with `npx supabase link` then `npx supabase db push`.
2. **Turn on Google sign-in** in Supabase under Authentication > Sign In / Providers > Google, using an OAuth client from Google Cloud whose redirect URI is `https://YOUR-PROJECT.supabase.co/auth/v1/callback`. Add your site's `/auth/callback` URL under Authentication > URL Configuration.
3. **Deploy to Vercel** by importing this GitHub repo and setting `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (and optionally `ANTHROPIC_API_KEY` for answer summaries on the Ask form).
4. **Make the first platform admin.** Platform admins approve new communities. Sign in once, start a community (which also creates your profile), then run this in the Supabase SQL editor with your email:

   ```sql
   update public.profiles set role = 'admin'
   where id = (select id from auth.users where email = 'you@example.com');
   ```

   Then approve your own community from the My communities page. Community leaders approve their own members and can make other members leaders.

## Costs

The pilot fits in the free Supabase and Vercel plans. For the whole compound (500 to 1,000 households), expect about $25 a month for Supabase Pro, which adds 100 GB of photo storage, daily backups and no pausing. Google sign-in is free.
