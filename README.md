# Live Nearby

Live music, a short walk away. A live map where bands and venues post their own shows, for Old Town Alexandria, VA and Cape May, NJ.

Website: https://getlivenearby.com (once connected)

## What's in this folder

| File | What it is |
| --- | --- |
| `index.html` | The main page: towns, map, filters, show list, posting |
| `admin.html` | Your admin page: approve venues, fix map pins, remove posts |
| `assets/config.js` | The two Supabase settings. Empty = demo mode with sample shows |
| `assets/app.js`, `assets/admin.js`, `assets/common.js` | The site's code |
| `assets/style.css`, `assets/logo.svg` | Look and logo |
| `assets/vendor/` | The map (Leaflet) and database (Supabase) libraries, bundled so the site doesn't depend on other servers |
| `supabase/schema.sql` | Sets up the database: tables, security rules, both towns and their venues |

There is no build step: these files are the website as-is.

## Going live (one time)

1. **Supabase**: create a project, open SQL Editor, paste all of `supabase/schema.sql`, press Run.
2. **Supabase → Authentication → URL Configuration**: set Site URL to `https://getlivenearby.com` and add `https://getlivenearby.com/**` and your `vercel.app` address to Redirect URLs.
3. **Settings**: copy the Project URL and the anon / publishable key into `assets/config.js`.
4. **GitHub**: put this folder in a repository.
5. **Vercel**: import the repository (Framework: Other, no build command). Then add `getlivenearby.com` under Settings → Domains and copy the DNS records it shows into your domain company's settings.
6. **Make yourself admin**: sign in on the site once, then run the last lines of `schema.sql` (the `update public.profiles …` line) with your email.

## How it works

- Anyone can browse. Posting needs a free sign-in by email link (no password).
- New shows appear right away. Weekly shows repeat automatically.
- Suggested venues wait for your approval on the admin page.
- People can only remove their own posts; admins can remove anything.
- Map pins start at approximate positions. Fix any of them on the admin page by dragging.
- Map tiles come from OpenStreetMap. If traffic grows a lot, switch to a map provider with a free key (e.g. MapTiler or Stadia Maps) in `assets/app.js` and `assets/admin.js`.
