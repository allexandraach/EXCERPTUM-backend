import express from "express";
import rateLimit from "express-rate-limit";

const authRouter = express.Router();

// Create rate limiter: allow 5 requests per day
const dailyLimit = rateLimit({
  windowMs: 24 * 60 * 60 * 1000, // 24 hours in milliseconds
  max: 5,
  message: "You have exceeded the 5 requests per day limit!",
  headers: true, // Send rate limit info in headers (X-RateLimit-Limit, etc.)
});

import {
  login,
  register,
  resendVerificationLink
} from "../controllers/AuthController.js";

// /api/v1/auth
authRouter.post("/login", login);
authRouter.post("/register", register);
authRouter.post("/register/resend-confirmation-email", dailyLimit, resendVerificationLink);

export default authRouter;