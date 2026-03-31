import express, { Request, Response, NextFunction } from "express";
import { createGzip, createBrotliCompress } from "zlib";
import cors, { CorsOptions } from "cors";
import router from "./router.js";
import "dotenv/config";
import mongoose from "mongoose";

const app = express();

const PORT = process.env.NODE_PORT || 8002;

// connect to mongodb
const dbURI = process.env.EXCERPTUM_DB_URI;
if (!dbURI) throw new Error("EXCERPTUM_DB_URI is not set");

// middleware to parse JSON requests
app.use(express.json());

const rawWhitelist = process.env.WHITELIST;
if (!rawWhitelist) throw new Error("WHITELIST is not set");
const whitelist: string[] = rawWhitelist.split(",");

const corsOptions: CorsOptions = {
    origin: (origin, callback) => {
        if (origin && whitelist.includes(origin)) {
            callback(null, true);
        } else {
            callback(new Error("Not allowed by CORS"));
        }
    },
};

app.use(cors(corsOptions));


app.use("/api/v1", router);

// Custom compression setup
app.use((req: Request, res: Response, next: NextFunction) => {
    const acceptEncoding = req.headers["accept-encoding"] ?? "";
    if (acceptEncoding.includes("br")) {
        res.setHeader("Content-Encoding", "br");
        res.setHeader("Content-Type", "application/json");
        const brotliStream = createBrotliCompress();
        req.pipe(brotliStream).pipe(res);
    } else if (acceptEncoding.includes("gzip")) {
        res.setHeader("Content-Encoding", "gzip");
        res.setHeader("Content-Type", "application/json");
        const gzipStream = createGzip();
        req.pipe(gzipStream).pipe(res);
    } else {
        next();
    }
});

mongoose
    .connect(dbURI)
    .then(() => console.log("mongodb up."))
    .catch((err) => console.log(err));

app.listen(PORT);
