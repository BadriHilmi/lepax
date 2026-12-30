import test from "node:test";
import assert from "node:assert/strict";
import { avatarHandler, cloudinaryUpload } from "./avatar.mjs";

function request(body, headers = {}) {
  return {
    url: "/avatar",
    method: "POST",
    headers: {
      authorization: "Bearer demo",
      "content-type": "text/plain",
      ...headers,
    },
    async *[Symbol.asyncIterator]() {
      yield Buffer.from(body);
    },
  };
}
const photo = Buffer.from([255, 216, 255, 217]).toString("base64");

test("avatar service rejects unauthorized, oversized and unsupported input", async () => {
  const run = avatarHandler({
    verify: (token) => {
      if (token !== "demo") throw new Error();
      return { uid: "test" };
    },
  });
  for (const [req, expected] of [
    [request(photo, { authorization: "" }), 401],
    [request(photo, { authorization: "Bearer other" }), 401],
    [request(photo, { "content-length": "8000000" }), 413],
    [request(photo, { "content-type": "text/html" }), 415],
    [request("PHN2Zz4="), 415],
  ]) {
    let status;
    await run(req, {
      writeHead: (value) => {
        status = value;
      },
      end() {},
    });
    assert.equal(status, expected);
  }
});

test("server signs a fixed avatar for the verified user and rate limits repeats", async () => {
  const saved = [];
  const upload = cloudinaryUpload(
    { cloud: "demo", apiKey: "test", secret: "secret" },
    async (url, { body }) => {
      assert.equal(url, "https://api.cloudinary.com/v1_1/demo/image/upload");
      assert.equal(body.get("public_id"), "avatars/test");
      assert.match(body.get("signature"), /^[0-9a-f]{64}$/);
      assert.equal(body.has("api_secret"), false);
      return {
        ok: true,
        json: () => ({
          public_id: "avatars/test",
          version: 123,
          format: "jpg",
        }),
      };
    },
  );
  const run = avatarHandler({
    verify: () => ({ uid: "test" }),
    upload,
    save: (...args) => saved.push(args),
  });
  const statuses = [];
  const res = { writeHead: (code) => statuses.push(code), end() {} };
  await run(request(photo), res);
  await run(request(photo), res);
  assert.deepEqual(statuses, [204, 429]);
  assert.deepEqual(saved, [
    [
      "test",
      "https://res.cloudinary.com/demo/image/upload/v123/avatars/test.jpg",
    ],
  ]);
});
