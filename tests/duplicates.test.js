import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { start, stop, reset, makeUser, Feedback, ai } from "./helpers.js";

before(start);
after(stop);
let ada, first;
const again = { title: "Dark theme please", detail: "Add dark mode" };
beforeEach(async () => {
  await reset();
  ada = await makeUser("ada");
  first = await Feedback.create({
    title: "Add a dark mode",
    detail: "For night reading",
    user: ada.user,
  });
});

test("a duplicate is refused and not saved", async () => {
  ai.reply = { duplicate: true, similarTo: [String(first._id)] };
  const res = await ada.call("POST", "/", again);
  assert.equal(res.status, 409);
  assert.deepEqual(res.body.similarTo, [String(first._id)]);
  assert.equal(await Feedback.countDocuments(), 1);
});

test("new feedback is saved once", async () => {
  ai.reply = { duplicate: false, similarTo: [] };
  assert.equal((await ada.call("POST", "/", again)).status, 201);
  assert.equal(await Feedback.countDocuments(), 2);
});

test("feedback is still saved if the AI check is down", async () => {
  ai.reply = null;
  assert.equal((await ada.call("POST", "/", again)).status, 201);
  assert.equal(await Feedback.countDocuments(), 2);
});
