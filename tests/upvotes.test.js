import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { start, stop, reset, makeUser, Feedback } from "./helpers.js";

before(start);
after(stop);
beforeEach(reset);

test("each user counts once, even with quick repeat clicks", async () => {
  const ada = await makeUser("ada");
  const tunde = await makeUser("tunde");
  const item = await Feedback.create({ title: "Dark", user: ada.user });
  const path = `/${item._id}/upvote`;
  const clicks = await Promise.all(
    Array.from({ length: 5 }, () => ada.call("POST", path))
  );
  assert.equal(clicks.filter((c) => c.status === 200).length, 1);
  assert.equal(clicks.filter((c) => c.status === 409).length, 4);
  const second = await tunde.call("POST", path);
  assert.equal(second.body.upvotes, 2);
  assert.ok(!("upvotedBy" in second.body.feedback), "voters stay private");
});
