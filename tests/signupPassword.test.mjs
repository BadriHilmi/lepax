import test from "node:test";
import assert from "node:assert/strict";
import { checkSignupPassword } from "../utils/signupPassword.js";

test("seven characters with punctuation still fails the length rule", () => {
  assert.deepEqual(checkSignupPassword("123456!"), { longEnough: false, hasSpecial: true });
});

test("exactly eight characters including one symbol passes both rules", () => {
  for (const symbol of ["!", "@", "#", "$", "_", "-", "\\", "~"]) {
    assert.deepEqual(checkSignupPassword("abcdefg" + symbol), { longEnough: true, hasSpecial: true });
  }
});

test("letters, digits and whitespace alone do not satisfy the symbol rule", () => {
  for (const password of ["", "12345678", "abcdefg ", "abcD1234", "abcdefghé"]) {
    assert.equal(checkSignupPassword(password).hasSpecial, false);
  }
});
