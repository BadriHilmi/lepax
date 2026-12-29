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
