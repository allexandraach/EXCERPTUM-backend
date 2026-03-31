import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import "dotenv/config";

declare global {
  namespace Express {
    interface Request {
      user?: jwt.JwtPayload | string;
    }
  }
}

const secret_key = process.env.secret_key;
if (!secret_key) throw new Error("secret_key is not set");

const verifyToken = (req: Request, res: Response, next: NextFunction): void => {
  const authHeader = req.header("Authorization");
  if (!authHeader) {
    res.status(401).json({ error: "You must be logged in to access this resource" });
    return;
  }

  const userToken = authHeader.split(" ")[1];
  jwt.verify(userToken, secret_key, (err, decoded) => {
    if (decoded) {
      req.user = decoded;
      return next();
    } else if (err?.name === "TokenExpiredError") {
      return res.status(400).json({ error: "Expired Token" });
    } else {
      return res.status(400).json({ error: "Invalid Token" });
    }
  });
};

export default verifyToken;
