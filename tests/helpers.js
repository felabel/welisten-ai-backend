// Runs the real routes against a temporary in-memory MongoDB.
import http from "node:http";
import express from "express";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server-core";

process.env.JWT_SECRET = "test-secret";
process.env.OPENAI_API_KEY = "test-key";

// Stand-in for OpenAI. Tests set `ai.reply`; null means "service is down".
export const ai = { reply: { duplicate: false, similarTo: [] }, calls: 0 };
const aiServer = http
  .createServer((req, res) => {
    ai.calls += 1;
    req.resume();
    res.setHeader("content-type", "application/json");
    if (!ai.reply) {
      res.statusCode = 400;
      return res.end(JSON.stringify({ error: { message: "down" } }));
    }
    const message = { role: "assistant", content: JSON.stringify(ai.reply) };
    res.end(JSON.stringify({ choices: [{ index: 0, message }] }));
  })
  .listen(0);
process.env.OPENAI_BASE_URL = `http://127.0.0.1:${aiServer.address().port}`;

const { default: feedbackRoutes } = await import("../routes/feedbackRoutes.js");
const { default: User } = await import("../models/User.js");
export const { default: Feedback } = await import("../models/Feedback.js");

const app = express().use(express.json());
app.use("/api/feedback", feedbackRoutes);

let mongo, server;
export const start = async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  server = app.listen(0);
};
export const stop = async () => {
  server.close();
  aiServer.close();
  await mongoose.disconnect();
  await mongo.stop();
};
export const reset = () => mongoose.connection.db.dropDatabase();

export const makeUser = async (username, role = "user") => {
  const user = await User.create({
    username,
    role,
    email: `${username}@example.com`,
    password: "secret123",
  });
  const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET);
  const call = async (method, path, body) => {
    const res = await fetch(
      `http://127.0.0.1:${server.address().port}/api/feedback${path}`,
      {
        method,
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: body && JSON.stringify(body),
      }
    );
    return { status: res.status, body: await res.json() };
  };
  return { user, call };
};
