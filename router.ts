import express from "express";

const router = express.Router();

import authRouter from "./routes/authRouter.js";

// /api/v1
router.use("/auth", authRouter);

export default router;