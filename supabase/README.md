# Live players counter

The landing counter and the play-page heartbeat use Supabase only when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set at build time. With them unset the game makes no request, and every portal build withholds them.

## 1. Create the presence functions

Open the Supabase SQL editor for the project and run [`presence.sql`](presence.sql). It creates `public.player_presence` with row level security on, plus three functions the anonymous client may call:

- `touch_presence(p_session text)` records a heartbeat and clears rows older than an hour.
- `leave_presence(p_session text)` removes a player who leaves the page.
- `online_now()` returns how many players were seen in the last 90 seconds.

## 2. Set the build variables

Use the project URL and the **publishable** key (the one that starts with `sb_publishable_`). Never use a secret key, the database password, or a `service_role` key in this repository or in a `VITE_` variable.

Local: copy `.env.example` to `.env.local` and fill both values.

Vercel: Project Settings → Environment Variables, then redeploy:

```text
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
```

The counter shows red at 0 and green from 1, under “Jugar ya”.
