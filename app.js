import express from "express";
import { createGzip, createBrotliCompress } from "zlib";
// import cors from "cors";
import router from "./router.js";
import { config } from "dotenv";
import mongoose from "mongoose";

const app = express();

config();

const PORT = process.env.NODE_PORT || 8001;

// connect to mongodb
const dbURI = process.env.DB_URI;

// app.use(cors("*"));

// middleware to parse JSON requests
app.use(express.json());

app.use("/api/v1", router);

// Custom compression setup
app.use((req, res, next) => {
    const acceptEncoding = req.headers["accept-encoding"] || "";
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
        next(); // No compression
    }
});

mongoose
    .connect(dbURI)
    .then(() => console.log("mongodb up."))
    .catch((err) => console.log(err));

app.listen(PORT);
