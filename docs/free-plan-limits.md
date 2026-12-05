# Keeping the free plan alive (build 16)

Supabase's free plan (checked on supabase.com/pricing, December 2026): **500 MB database, 1 GB file storage, 50,000 monthly users, 5 GB traffic**, and **free projects are paused after 1 week of inactivity**. A paused project means the whole app stops until you press Restore in the Supabase dashboard.

## 1. See how full you are
Run `031_account_deletion.sql` in Supabase. The moderator Dashboard then shows a **Free plan usage** card under System health: database, photo storage and accounts. It turns amber at 70% and red at 90%. If it says "Run migration 031", the migration has not been run.

If the plan changes, edit the numbers in `lib/usageMeter.js`.

## 2. Keep the project awake (and get an alert if the app is down), free
The app answers `https://YOUR-SITE/api/health` with `{"ok":true,"database":true,...}` and reads one row from the database. A checker that opens it every 5 minutes keeps Supabase active and emails you when it fails.

1. Go to uptimerobot.com and make a free account.
2. **Add New Monitor** → type **HTTP(s)** → URL `https://YOUR-SITE/api/health` → interval 5 minutes.
3. Under Alert contacts, add your email.
4. Optional, in the monitor settings: look for the keyword `"ok":true`, so an error page counts as down.
5. Open the address in a browser once. You should see `{"ok":true,"database":true,...}`.

If it ever answers 503, the database is not answering: check Supabase for a paused project (press Restore).

## 3. When a bar gets high
- **Photo storage:** photos are already shrunk before upload. Options: ask neighbours to report once (duplicate check), or move to a paid plan before the pilot grows.
- **Database:** mostly reports and the error log (cleaned after 60 days). A paid plan is the real answer if you pass 70% in the pilot.
- **Accounts:** 50,000 monthly users is far away for one assembly.
- The paid plan is a "money" item, so it stays last. This card is how you will know when the time has come.
