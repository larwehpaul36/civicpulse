# Feedback box (build 17, migration 032)

Residents open **Send feedback** (footer, the phone ☰ menu, and the error page) and choose: something is wrong, an idea, or something that works. They write 5 to 1000 characters and may leave an email if they want an answer.

## What is saved
The note, its kind, the page they came from (path only, never what follows a `?`), the time, and the email **only if they typed one**. No user id, no IP address, no account needed.

## Limits
- 60 notes per hour in total; each is cut at 1000 characters. More than that is refused with a polite message.
- Done notes are deleted after 90 days and every note after a year.
- Offline: nothing is queued. The person is asked to try again.

## For moderators
Desk → System → **Feedback**. Each note shows its kind, time, page and email (if any). Buttons: **Mark as done** / **Reopen**, and **Delete this note** (tap twice), for example when someone asks for their address to be removed. "Show notes already done" lists the finished ones.

## Test it (Vercel preview)
1. Open `/feedback` on a phone. Press Send with the box empty: the message "Please write a few words" appears under the box and the cursor goes there.
2. Write a note, type a wrong email (`ama@`): "That email address does not look right…". Fix it and send. "Thank you" appears.
3. As a moderator open the desk → Feedback: the note is there with the page it came from. Mark it done, reopen it, delete it.
4. Switch the phone to aeroplane mode and send: "You seem to be offline…" and the note stays in the box.

Run `032_feedback.sql` in Supabase first, then its CHECK query (`false, true, false, true`). Without it the Feedback tab says "Run migration 032" and the form says it could not send.
