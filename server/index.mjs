import { createServer } from "node:http";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { avatarHandler, cloudinaryUpload } from "./avatar.mjs";

const {
  FIREBASE_PROJECT_ID: projectId,
  CLOUDINARY_CLOUD_NAME: cloud,
  CLOUDINARY_API_KEY: apiKey,
  CLOUDINARY_API_SECRET: secret,
} = process.env;
if (!projectId) throw new Error("FIREBASE_PROJECT_ID required");
const app = initializeApp({ projectId });
const db = getFirestore(app);
const handler = avatarHandler({
  verify: (token) => getAuth(app).verifyIdToken(token, true),
  upload: cloudinaryUpload({ cloud, apiKey, secret }),
  async save(uid, avatarUrl) {
    const batch = db.batch();
    for (const name of ["users", "publicProfiles"])
      batch.update(db.collection(name).doc(uid), { avatarUrl });
    await batch.commit();
  },
});

createServer({ requestTimeout: 30000 }, handler).listen(
  Number(process.env.PORT || 8080),
  process.env.HOST || "127.0.0.1",
);
