# Lepax security rollout

The repository updates do not change a live Firebase project. Use a staging project and current app build first. Coordinate the client update, database migration and rules change. Previous builds read full user documents and cannot use the new directory.

## Configuration

- Keep local copies of `.env` and `google-services.json` outside the checkout before updating an older clone. Git can remove previously tracked files on checkout. Copy `.env.example` to `.env` for a fresh install. Expo embeds public values in its bundles. The JavaScript SDK uses the Firebase web configuration even on mobile.
- Ignoring files does not erase prior commits or revoke existing credentials. Remove the old public Cloudinary preset variables from build environments. Disable the old unsigned preset at Cloudinary once its replacement is ready. Assume its name is public until disabled.
- The Android application ID is now `com.badri.lepax`, matching the project's Firebase Android registration. Confirm the Play listing and signing identity before distribution. Android treats the old placeholder ID as a separate app. Regenerate ignored native projects in a fresh checkout or reconcile custom native changes before building.
- Keep API restrictions limited to required services. The two installed Firebase keys serve different clients. Check [Firebase's required APIs](https://firebase.google.com/docs/projects/api-keys) for Authentication, token refresh and Firestore. Verify a clean signup, returning login, token refresh, database reads and writes with test keys before changing production. A website referrer rule can break native Expo requests. Validate Android package and signing certificate fingerprints for each build using a native key. Review usage again after release.

## Profile photos

With no avatar endpoint configured, the client crops and compresses a JPEG up to 200 pixels square. The first upload writes a thumbnail and sets both profile references to `avatar:{uid}` in one transaction. Subsequent uploads overwrite that thumbnail. Signed-in users can read individual photos. Displaying them adds Firestore reads. Existing clients need an update to display the new references.

The rules restrict writes to the owner, enforce a five-second replacement interval, and check base64 length (up to 65,536 characters), alphabet and JPEG markers. They cannot decode a file or verify its dimensions. Use server-side validation when that is required.

## Optional Cloudinary service

Run the Node service in `server/` behind HTTPS with a trusted host, no redirects and shared request limits. Set a request body limit of 7 MiB at the gateway and avoid logging tokens or request bodies. The service accepts up to 5 MiB of JPEG data as base64. It verifies Firebase ID tokens and revocation, limits upload frequency per process, signs the Cloudinary upload on the server and writes the resulting avatar URL to both profile documents. Configure a separate production rate limit at the gateway. The service listens on loopback port 8080 unless HOST and PORT are set.

Use Node 24.24.0 and `npm ci --prefix server`. Configure these values only on the service host.

- `FIREBASE_PROJECT_ID` and Application Default Credentials for the intended project. Use a dedicated runtime identity with only the required Firebase Auth user lookup and Firestore write access. Keep emulator variables unset in production.
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` from a server secret store. Never use an Expo public variable for a signing secret.

Start with `npm start --prefix server`. Set `EXPO_PUBLIC_AVATAR_ENDPOINT` to the exact HTTPS URL ending in `/avatar` and build a fresh app. Test with a real photo in staging, check the two avatar fields and verify replacement, cropping and delivery. Unit tests use a simulated Cloudinary response.

## Coordinated Firestore upgrade

1. Save the current rules, database backup and app build. Review existing friend relationships and pending requests for legitimacy. Confirm maintenance access and prevent legacy client writes during migration. Do not expose new collections under permissive legacy wildcard rules.
2. On an authorized migration host, use a dedicated administrator identity, set `FIREBASE_PROJECT_ID` explicitly and check the destination. Run `node server/migrate.mjs` for a read-only preview. This scans all user documents and is intended for a small project. Review any conflicts in protected logs. Correct duplicate handles, invalid profiles, mismatched friendships and reservation conflicts before proceeding.
3. After approval, run `node server/migrate.mjs --apply PROJECT_ID` with the exact destination ID. The script copies only display fields to the directory, reserves handles, fills missing defaults and copies active availability. It leaves historical email fields private. Each batch is atomic. If interrupted, rerun the preview before resuming. Confirm a second preview reports zero pending writes.
4. Publish the reviewed `firestore.rules` from `firebase.json` to the intended project and release the coordinated client. Verify the private, friends and public feeds, search, invitations, acceptance, availability, chat and avatar changes with separate test accounts. Only resume normal access after verification.
5. If checks fail, keep writes paused. Check compatibility before reverting clients or rules. Retain private collection protections and restore the reviewed backup if a data rollback is needed.

The mobile dependency overrides keep Expo 58 and Firebase 12 while updating the nested gRPC, minimatch and CSS selector packages. Revisit them when upstream packages adopt patched versions. Run both npm audits, the tests in [Readme](Readme), an Android export and on-device checks before release.
