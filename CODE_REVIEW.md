# Lepax code review and implementation plan

Reviewed main at `fd6b05d`. Start with the path from finding a friend's plan to showing up at the right place and time. Defer QR invites, voting and templates until that path works across accounts.

## How the app fits together

`App.js` loads fonts and mounts toast and auth providers. `navigation/AppNavigator.js` switches between authentication and three tabs, with plan and friend actions in stack screens. The eight screens call Firebase directly. The user profile listener supplies friend IDs. Plans store the host, attendees, an ISO date string, optional coordinates, itinerary and fork metadata. Photon supplies place suggestions, a WebView renders the map, and Cloudinary handles avatars.

## 1. Make feeds and scheduling reliable

| Finding | Change | Acceptance test |
|---|---|---|
| [Friends](screens/HomeScreen.js#L194) selects by visibility alone. It never uses the friend list. Explore also listens to public plans. | Query for accepted friends' plans and the viewer's own plans separately, merge by ID and keep general public discovery in Explore. Bound reads and add listener error states. | With a host, a friend and a stranger, the friend's public plan appears once in Friends. The stranger's public plan appears only in Explore. A failed query offers retry. |
| [Your next plan](screens/HomeScreen.js#L255) takes the first match in creation order and misses private plans. | Select the earliest valid future start across hosted and joined plans independently of the visible feed. Refresh on focus and when a start time passes. | Create tomorrow's event first and next week's second. Tomorrow wins even when private. Undated drafts never win. |
| [Venue editing](screens/CreatePlanScreen.js#L215) retains the previous pin if the text stays nonempty. [Explore](screens/HomeScreen.js#L232) silently skips the selected radius without a device location. | Invalidate old coordinates on manual edits, cancel stale suggestions and show when radius filtering is unavailable. | Select venue A, replace it with B without clearing, save and reopen. A's pin is gone. Denying location leaves the active filter accurately labeled. |
| [Plan detail](screens/PlanDetailScreen.js#L46) reads once. A rejected read leaves loading active and other attendees' updates are invisible. | Subscribe while viewing, clean up on exit, and handle missing, failed and deleted plans explicitly. | Join from a second device, then cancel as host. Both screens update without reopening. An offline failure can be retried. |

Before shipping, exercise the final feed queries against staging and commit any required indexes. [The index manifest](firestore.indexes.json) is empty. The deployed index state was not checked.

## 2. Complete the social features

1. **Repair friend acceptance.** [FriendRequestsScreen](screens/FriendRequestsScreen.js#L52) marks the request accepted before two separate profile writes. Commit the three changes atomically and handle repeated acceptance. Refresh [Free Now](screens/FreeNowScreen.js#L45) when friendships change. Test an interrupted write and a list of 12 friends. Both users should agree on the friendship and all 12 should be reachable.
2. **Make availability truthful.** [Free Now](screens/FreeNowScreen.js#L58) loads ten profiles at most, prints “No plans today” for every row and broadcasts to the full friend list. Immediately use neutral wording. Then define availability, preferably an explicit status with an expiry. Use the same eligible set for rows and broadcasts. Test an expired status, a busy friend and a day boundary in Malaysia.
3. **Finish nudge delivery.** [The send paths](screens/FreeNowScreen.js#L68) write individual and broadcast records. No recipient screen consumes them. Add an in-app inbox with per-recipient read state before push notifications. Verify that two broadcast recipients can dismiss independently.
4. **Make forks editable.** [Forking](screens/PlanDetailScreen.js#L101) immediately saves an undated private copy, drops coordinates and opens a detail view without editing. Prefill [Create Plan](screens/CreatePlanScreen.js#L308) with the itinerary, venue, pin, tags and credit. Require a new date before publishing. Commit the copy and an atomic source-count increment together. Test cancellation, retry and two simultaneous forks. Two saved copies should add exactly two to the count.

## 3. Handle startup failures and make checks repeatable

- [Signup](screens/AuthScreen.js#L42) creates the account before writing the profile. [AuthContext](context/AuthContext.js#L33) can expose a signed-in user with no profile. [Navigation](navigation/AppNavigator.js#L108) checks only the user. Add profile loading, setup recovery and retry before screens use profile.username. Test a failed profile write followed by relaunch.
- Handle font load errors in [App.js](App.js#L16) with fallback fonts. Show retry for profile and feed failures so an error is distinguishable from an empty list.
- Extract scheduling, venue and eligibility logic into pure functions with unit tests. Add emulator integration tests for friendship and fork writes. Run these and both mobile exports in CI. The current package scripts provide no automated tests or lint command.
- Standardize on npm for the committed lockfile or commit a Yarn lockfile to match the package manager declaration. Update [Readme](Readme) to reflect the existing map picker, actual setup files and incomplete nudge flow.

## Review evidence

The locked npm install completed with lifecycle scripts disabled. Babel parsed all 24 project JavaScript files. Running the actual next-plan selector with synthetic future events in creation order returned day seven ahead of day one. The remaining findings come from source inspection. Acceptance tests above are proposed work. No device, live Firebase, Cloudinary or map-service tests were performed.

Offline Expo production exports passed for Android and iOS using Node 24.24.0. Each Hermes bundle was about 5.6 MB. These exports verify bundling only.
