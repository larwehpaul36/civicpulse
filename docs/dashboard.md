# Moderator dashboard (build 14)

No new migration. The desk at /admin is rebuilt as a dashboard. Nothing it does changed: every old screen (reports, follow-up, activity, office staff, errors...) is still there, now in a side menu.

## What is new
- **Who is signed in:** top of the menu: initials, name (made from the email), the email, and a "Moderator" badge. Sign out and Refresh are in the top bar, with the time it last updated.
- **Side menu, grouped:** Dashboard / Reports / Review and follow up / Records / Team and offices / System. Count badges; yellow ones mean something needs a moderator (Needs action, Suspicious, Follow-up, Errors). On a phone the menu is a strip you swipe sideways.
- **Dashboard (the new first screen):**
  - four number cards: needs action (and how long the oldest has waited), with offices (and follow-ups due), fixed (and the average days to fix), to review (flagged and suspicious). Tap a card to open that list.
  - new reports per day, last 14 days; where all reports are (needs action / with offices / fixed / rejected).
  - "Needs you first": the five most urgent unsent reports (hazards first, then most confirmed, then oldest).
  - most reported problems, open reports by seriousness, recent activity (from the Activity record), quick actions, and system health (open app errors).
- **Search:** a box on every report list: type words, a category or an office name.
- "Add an office" moved to its own menu item.

## Not changed
Every number comes from data the desk already loads. Recent activity needs migration 028; if it is missing the card just says nothing is recorded. System health needs 030, and shows "No app errors" if it is missing.

## Needs
Builds 11, 12 and 13 merged first (the page uses the Suspicious, Activity and Errors screens).

## Test plan
1. Open /admin on a computer and a phone (light and dark). You should see your name, email and "Moderator" at the top of the menu.
2. Dashboard numbers match the counts in the menu.
3. Tap each menu item: every old screen opens, with its own title.
4. On a report list, type a word in Search: the list narrows. Tick reports: the bulk bar still works.
5. Tap a number card (for example Needs action): it opens that list.
6. Phone: the menu strip scrolls sideways, no sideways scrolling of the whole page.
