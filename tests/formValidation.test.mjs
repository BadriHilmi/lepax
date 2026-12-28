import test from "node:test";
import assert from "node:assert/strict";
import { authErrors, planErrors } from "../utils/formValidation.js";

const login = { mode: "login", email: " ali@example.org ", password: "old" };
const form = {
  title: "Kopi",
  date: new Date("2027-03-02T17:00:00Z"),
  online: true,
  place: "Discord",
  link: "",
  budget: "",
  capacity: "",
};
const now = Date.parse("2027-03-01T17:00:00Z");
const validate = (changes, draft = false) =>
  planErrors({ ...form, ...changes }, draft, now);

test("login, reset and signup apply only their own password rules", () => {
  assert.deepEqual(authErrors(login), {});
  assert.deepEqual(authErrors({ ...login, mode: "reset", password: "" }), {});
  assert.ok(authErrors({ ...login, mode: "signup" }).password);
  assert.ok(
    authErrors({ ...login, mode: "signup", password: "12345678" }).password,
  );
  assert.deepEqual(
    authErrors({ ...login, mode: "signup", password: "1234567!" }),
    {},
  );
  assert.deepEqual(
    Object.keys(authErrors({ ...login, email: "bad", password: "" })),
    ["email", "password"],
  );
});

test("username setup accepts a handle and flags invalid or reserved names", () => {
  assert.deepEqual(authErrors({ setup: true, username: " @Ali_90 " }), {});
  for (const username of ["", "ab", "Ali!", "__admin__", "a".repeat(25)]) {
    assert.ok(authErrors({ setup: true, username }).username);
  }
});

test("publishing identifies the first missing detail, incomplete drafts can still be saved", () => {
  const empty = { title: " ", date: null, place: " " };
  assert.deepEqual(Object.keys(validate(empty)), ["title", "date", "place"]);
  assert.deepEqual(validate(empty, true), {});
  assert.deepEqual(validate({}), {});
  assert.ok(validate({ date: new Date(now) }).date);
  assert.ok(validate({ date: new Date(NaN) }).date);
  assert.match(validate({ online: false, place: "" }).place, /place/);
  assert.match(validate({ place: "" }).place, /platform/);
});

test("only online plans validate the optional room link", () => {
  assert.ok(validate({ link: "http://example.org" }).link);
  assert.ok(validate({ link: "wrong" }, true).link);
  assert.deepEqual(validate({ link: " https://example.org/room " }), {});
  assert.deepEqual(validate({ online: false, link: "invalid" }), {});
});

test("budget and capacity reuse the existing save checks even for drafts", () => {
  for (const draft of [false, true]) {
    assert.deepEqual(validate({ budget: "15.50", capacity: "1" }, draft), {});
    assert.deepEqual(validate({ budget: "0", capacity: "" }, draft), {});
    for (const budget of ["-3", "15.123", "RM5", "1."])
      assert.ok(validate({ budget }, draft).budget);
    for (const capacity of ["0", "-1", "1.5", "five"])
      assert.ok(validate({ capacity }, draft).capacity);
  }
});
