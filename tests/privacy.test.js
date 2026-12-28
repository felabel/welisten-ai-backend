// Checks that public endpoints never return users' emails or password hashes.
// The MongoDB driver calls are faked, so no database is needed.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { hash } from "bcryptjs";

process.env.OPENAI_API_KEY = "test-key";
process.env.JWT_SECRET = "test-secret";

const { default: User } = await import("../models/User.js");
const { default: Feedback } = await import("../models/Feedback.js");
const { default: Comment } = await import("../models/Comment.js");
const { getFeedbackById, getFeedbacks } = await import(
  "../controllers/feedbackController.js"
);
const { getCommentsByFeedbackId } = await import(
  "../controllers/commentController.js"
);
const { login } = await import("../controllers/authController.js");

const id = () => new mongoose.Types.ObjectId();
const passwordHash = await hash("secret123", 4);
let author, feedback, comment;

// Apply an include/exclude projection the way MongoDB does for top-level fields.
const project = (doc, projection = {}) => {
  const entries = Object.entries(projection);
  if (entries.some(([, v]) => v === 1 || v === true)) {
    const keep = ["_id", ...entries.filter(([, v]) => v).map(([k]) => k)];
    return Object.fromEntries(
      Object.entries(doc).filter(([k]) => keep.includes(k))
    );
  }
  const drop = entries.filter(([, v]) => !v).map(([k]) => k);
  return Object.fromEntries(
    Object.entries(doc).filter(([k]) => !drop.includes(k))
  );
};

const fakeCollection = (Model, getDoc) => {
  Model.collection.findOne = async (_f, o) => project(getDoc(), o?.projection);
  Model.collection.find = (_f, o) => ({
    toArray: async () => [project(getDoc(), o?.projection)],
  });
};

const call = async (handler, req) => {
  let body;
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      body = JSON.stringify(data);
    },
  };
  await handler(req, res);
  return { status: res.statusCode, body };
};

const assertPrivate = (body) => {
  assert.ok(!body.includes(passwordHash), "password hash was exposed");
  assert.ok(!body.includes("ada@example.com"), "email was exposed");
  assert.ok(body.includes("ada"), "username should still be returned");
};

beforeEach(() => {
  author = {
    _id: id(),
    username: "ada",
    email: "ada@example.com",
    password: passwordHash,
    role: "user",
  };
  feedback = { _id: id(), title: "Dark mode", user: author._id };
  comment = {
    _id: id(),
    feedback: feedback._id,
    user: author._id,
    text: "Yes please",
    replies: [{ _id: id(), user: author._id, text: "Agreed" }],
  };
  fakeCollection(User, () => author);
  fakeCollection(Feedback, () => feedback);
  fakeCollection(Comment, () => comment);
});

test("a single feedback item hides the author's email and password", async () => {
  const { status, body } = await call(getFeedbackById, {
    params: { id: String(feedback._id) },
  });
  assert.equal(status, 200);
  assertPrivate(body);
});

test("comments and replies hide emails and passwords", async () => {
  const { status, body } = await call(getCommentsByFeedbackId, {
    params: { feedbackId: String(feedback._id) },
  });
  assert.equal(status, 200);
  assertPrivate(body);
});

test("the feedback list removes private user fields", async (t) => {
  let pipeline;
  t.mock.method(Feedback, "aggregate", async (p) => {
    pipeline = p;
    return [];
  });
  t.mock.method(Feedback, "countDocuments", async () => 0);
  const { status } = await call(getFeedbacks, { query: {} });
  assert.equal(status, 200);
  const projection = pipeline.find((stage) => stage.$project).$project;
  for (const field of ["password", "email", "role"]) {
    assert.equal(projection[`user.${field}`], 0, `${field} is not removed`);
  }
});

test("login still accepts the right password and rejects a wrong one", async () => {
  const email = "ada@example.com";
  const ok = await call(login, { body: { email, password: "secret123" } });
  assert.equal(ok.status, 200);
  assert.ok(JSON.parse(ok.body).token);
  assert.ok(!ok.body.includes(passwordHash));

  const bad = await call(login, { body: { email, password: "wrong" } });
  assert.equal(bad.status, 400);
});
