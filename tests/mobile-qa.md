# Mobile UI regression checks

Run `npm test` with Node 24, then open a development build or Expo Go and go to **Profile → Preview UI feedback**. The sample polls, deletion and retry actions on that screen use local data. Repeat the picker checks at the default font size and with enlarged text. On Android, a useful second pass is 160% on a small portrait screen.

| Check | Steps | Expected result |
| --- | --- | --- |
| Weekday alignment | Open **Practice polls → Date & time → Choose a time**. Navigate to a future month that starts midweek. | The first and last dates sit below the correct weekday headings. In the compact layout each button includes its weekday. Blank slots never shift the other dates. |
| Month change | Browse forward one month without tapping a day. Try to continue. Go back to the original month. | The disabled **Pick a day** button prevents using a hidden date. Returning to the original month restores the highlight. |
| Minute precision | Pick a future date, then **Choose time**. Select PM, 8, 35 and tap plus once. Tap **Set time**. | The poll shows the chosen day at 8:36 PM or its local equivalent. No poll has started yet. |
| Keyboard and validation | Select **Custom**. Enter 0, then replace it with 2. | The numeric keyboard, field, Done button and error are visible together. The error clears when the value becomes valid. |
| Android Back | Press Back with the keyboard open, then again in the changed poll. Press Back on the discard dialog. | The keyboard closes first. The next press asks whether to discard. The last press keeps the date and timer. Back inside a date picker dismisses only that picker. |
| Submit once | With two choices and two hours selected, tap the start button twice quickly. | The editor closes once and the preview reports two choices and two hours. |
| Retry | Scroll to **Connection recovery**, tap **Retry**, then simulate another error. | The sample shows progress, a success toast and a repeatable error. No account changes occur. |
| Connectivity | After the preview loads, disconnect an emulator, then restore connectivity. | The offline bar is visible without covering controls. It clears on reconnect and a single back-online toast appears. |

For a layout failure, record the device, OS, display size, font scale, local date, selected month and screenshot. A passing unit test for weekday arithmetic cannot detect shifting button widths.

## Plan chat

Use a test project with the updated rules and two separate accounts. These checks use real Firestore writes, unlike the feedback preview.

1. Host an invite-only plan in the future. Confirm that the host sees **Plan chat** and the invited guest sees no chat while undecided or marked Maybe.
2. Mark the guest Going. Open the room on both devices. Send “Jom! Jumpa kat mana? 👋” and reply from the other account. Check sender, host label, timestamp and delivery without refreshing.
3. Open chat from both the plan and a preview. Type with the Android keyboard open. The composer should sit directly above the keyboard, with the latest bubble immediately above it. Tap Send once. Verify one new bubble on both devices, the input clears and the keyboard stays open. Type a second message without tapping the input. Repeat with enlarged text, multiple lines and a rapid double-tap. Expect one message per send. Spaces alone should leave Send disabled.
4. Type another message. Press Android Back to close the keyboard, then Back again. Choose **Keep editing** and verify the text survives. Disconnect, check that Send is disabled, reconnect and send.
5. Leave the chat and change the guest RSVP to Maybe. The chat entry should disappear. A new copy of the plan should start with an empty chat once published.

On Android, check both an edge-to-edge device where the keyboard covers the window and a device where Android shrinks it. With the keyboard open, toggle the emoji panel and return to typing. The latest bubble, input and Send button should stay visible without a keyboard-sized gap. Dismiss the keyboard and check that the input returns above the system gesture bar.

## Unread chats and previews

1. With two accounts marked Going, send two messages from one account while the other is on Home. Expect a single-line preview of the second message, a **New** badge and a My plans badge of **1** for the recipient. The sender sees **You** without a badge.
2. On the receiving device, open the plan title. Check that the Plan chat entry shows the preview and stays unread. Return to **My plans → Unread** and tap the preview itself. It should open the chat directly and clear the badge as the latest message comes into view.
3. Restart on the same device and account. The chat should stay read. Repeat with two plans and check that reading one leaves the other unread.
4. Scroll up until the newest bubble is offscreen or background the receiving app. Send a message from the other device. Keep it unread until the receiving app is active and the latest bubble is visible.
5. Switch the recipient to Maybe and confirm the preview disappears. Check a past plan separately. Its preview should be visible under **Past** without increasing the upcoming chat count.

## Reactions, replies and deletion

Use the current Firestore rules and two current clients. Try both normal and enlarged text.

1. Hold a message near the top and bottom of the thread with the keyboard open. Verify that only a small row floats beside the bubble, the draft stays intact and tapping outside dismisses it. Pick the same reaction on two devices. Check that the count reaches two, your choice is highlighted, and the chat stays read. Tap **+**, search for a flag or skin tone, then select it. Hold the message and tap that emoji again to remove it.
2. Tap **Reply**. Check that the original appears above the keyboard. Type a draft, cancel the reply with **×**, then reselect **Reply** and send. The draft should survive and both accounts should see the quote.
3. Only the sender should see **Delete message**. Cancel once and check that nothing changes. Repeat and choose **Delete for everyone**. Both screens should show **Message deleted**, including in quotes. Existing replies should retain their own text.
4. Start another reply and delete its original from the other device. Send should be disabled until the reply is cancelled. Keep the draft text. Delete the latest message and verify that no old text or new unread badge appears on its plan card.
5. Check Android Back from the confirmation and message actions. Each press should close one layer. While offline, confirm that reactions, deletion and sending are disabled.
