// Give an existing account the admin role.
// Usage: node scripts/make-admin.js you@example.com
import "../utils/loadEnv.js";
import mongoose from "mongoose";
import connectDB from "../utils/db.js";
import User from "../models/User.js";

const email = process.argv[2]?.toLowerCase();
if (!email) {
  console.error("Usage: node scripts/make-admin.js you@example.com");
  process.exit(1);
}

await connectDB();
const user = await User.findOneAndUpdate({ email }, { role: "admin" });
console.log(user ? `${email} is now an admin` : `No account found for ${email}`);
await mongoose.disconnect();
process.exit(user ? 0 : 1);
