# Delete my account (build 16, migration 031)

Residents can erase their own account from **My reports → Delete my account**. Nobody has to email you.

## What the person sees
1. They open the panel and press **See what would happen**.
2. The screen says what is erased, how many of their reports stay public (without their name), and, if some can be removed completely, offers a choice: keep them, or remove them and their photos too.
3. The red button stays off until they tick "I understand this cannot be undone".

## What happens in the database
| Thing | Result |
|---|---|
| Account, sign-in details (email, phone), settings, update notices, push subscriptions, notice email | Erased |
| Their confirmations, flags, "is it fixed?" answers, sign-in email log | Erased |
| Reports **sent to an office**, **confirmed by a neighbour**, or **the original of a duplicate** | Kept, link to the person cut |
| Other reports (not sent, no confirmations) | Kept without a name, or removed with their photos, as the person chose |
| The confirmation **number** on a report | Unchanged (a number is not personal data) |
| Offices a resident suggested | Kept, creator blank |
| A moderator account | Refused: another moderator must remove them first |

Why some reports stay: they are the public record of whether an office did its job. Removing them would change the tracker's numbers and erase neighbours' confirmations.

## Order of work (so a failure never loses things)
1. The app asks the database for a plan (`my_deletion_plan`).
2. If the person chose removal, the photos of those reports are deleted from storage first. If that fails, **nothing** is deleted and the person is told to try again.
3. `delete_my_account` runs: reports are removed or unlinked, then the account is deleted.
4. This phone signs out and stops push notices.

## Known limits
- Photos of reports that **stay** stay in storage. They were public already, and they sit in a folder named by a random id that no longer belongs to anyone.
- Reports waiting to send on the person's own phone are not touched; they send later from a new anonymous account unless the person removes them from "Saved on this phone".
- Backups made before the deletion still contain the person until they expire. Say so if the Commission asks.
- This is a tool, not legal advice. Have the wording on the Privacy page checked against the Data Protection Act, 2012 (Act 843).

## Test it (on a Vercel preview, with a throwaway account)
1. On a phone, make two reports (one you will not send, one you will). As a moderator, send one to an office.
2. Open My reports → Delete my account → See what would happen. Expect "1 of your reports stays" and "1 of your reports can be removed".
3. Choose remove, tick the box, delete. The page says your account is deleted. Reload: My reports is empty.
4. In Supabase → Authentication, the user is gone. In Table Editor → `issues`, the sent report is there with an empty `reporter_id`.
5. Try it with your moderator account: the button stays off and it tells you to ask another moderator.
