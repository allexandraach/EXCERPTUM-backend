import express from "express";
const tokenRouter = express.Router();

import {
    getAll,
    getOne,
    add,
    sendResetPassword,
    acceptPasswordReset
} from "../controllers/TokenController.js";

import verifyToken from "../middleware/verifyToken.js";

// /api/v1/tokens
tokenRouter.get("/:type", verifyToken, getAll);
tokenRouter.get("/get-one/:type/:userId", verifyToken, getOne);

// password reset
tokenRouter.post("/password-reset/send", sendResetPassword);
tokenRouter.put("/password-reset/accept", acceptPasswordReset);
// account activation
tokenRouter.post("/account-activation/add", verifyToken, add);

export default tokenRouter;