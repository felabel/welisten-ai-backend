import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { start, stop, reset, makeUser, Feedback } from "./helpers.js";

before(start);
after(stop);
let ada;
beforeEach(async () => {
  await reset();
  ada = await makeUser("ada");
});

for (const text of ["Export fails (on mobile)", "*Urgent* crash", "C++ :("]) {
  test(`"${text}" can be submitted and searched`, async () => {
    const res = await ada.call("POST", "/", { title: text, detail: text });
    assert.equal(res.status, 201);
    assert.equal(await Feedback.countDocuments(), 1);
    const word = encodeURIComponent(text);
    const found = await ada.call("GET", `/?search=${word}`);
    assert.equal(found.status, 200);
    assert.equal(found.body.feedbacks.length, 1);
  });
}
