import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { start, stop, reset, makeUser, Feedback } from "./helpers.js";

before(start);
after(stop);
let ada, tunde, admin, item;
beforeEach(async () => {
  await reset();
  ada = await makeUser("ada");
  tunde = await makeUser("tunde");
  admin = await makeUser("boss", "admin");
  item = await Feedback.create({ title: "Dark", detail: "x", user: ada.user });
});

test("only the author or an admin can edit feedback", async () => {
  const path = `/${item._id}`;
  assert.equal((await tunde.call("PUT", path, { title: "Hi" })).status, 403);
  assert.equal((await ada.call("PUT", path, { title: "Mine" })).status, 200);
  assert.equal((await admin.call("PUT", path, { title: "Ok" })).status, 200);
  const saved = await Feedback.findById(item._id);
  assert.equal(saved.title, "Ok");
  assert.equal(saved.detail, "x", "fields that were not sent are kept");
});

test("only admins can change status, by either route", async () => {
  const path = `/${item._id}`;
  const live = { status: "Live" };
  assert.equal((await ada.call("PATCH", `${path}/status`, live)).status, 403);
  assert.equal((await ada.call("PUT", path, live)).status, 403);
  assert.equal((await Feedback.findById(item._id)).status, "Planned");
  assert.equal((await admin.call("PATCH", `${path}/status`, live)).status, 200);
  assert.equal((await Feedback.findById(item._id)).status, "Live");
});
