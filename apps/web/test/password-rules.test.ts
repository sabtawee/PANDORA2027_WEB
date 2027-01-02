import assert from "node:assert/strict";
import { test } from "node:test";
import { checkPasswordChange } from "../src/modules/game-account/password-rules";

const ok = { current: "oldpass1", password: "newpass1", confirm: "newpass1" };
const check = (over: Partial<typeof ok>) => checkPasswordChange({ ...ok, ...over }, "Player_1");
const both = (password: string) => check({ password, confirm: password });

test("accepts a valid change", () => assert.equal(check({}), null));

test("new password follows the sign-up rules", () => {
  assert.equal(both("12345"), "password");
  assert.equal(both("a".repeat(25)), "password");
  assert.equal(both("with space"), "password");
  assert.equal(both("รหัสผ่าน"), "password");
  assert.equal(both("player_1"), "password");
  assert.equal(both("123456"), null);
  assert.equal(both("a".repeat(24)), null);
});

test("rejects a wrong confirmation, an unchanged password and a missing current one", () => {
  assert.equal(check({ confirm: "newpass2" }), "mismatch");
  assert.equal(both("oldpass1"), "same");
  assert.equal(check({ current: "" }), "current");
});
