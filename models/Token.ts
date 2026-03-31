import mongoose from "mongoose";

const Schema = mongoose.Schema;

const TokenSchema = new Schema(
    {
        token: {
            type: String,
            required: true,
        },
        type: {
            type: String,
            required: true,
            enum: ["accountActivation", "passwordReset", "invitation"]
        },
        userId: {
            type: String,
            required: true,
        },
        email: {
            type: String,
            required: true,
        },
        role: {
            type: String,
            required: false
        },
        expires: {
            type: Number,
            required: true,
        }
    },
    { timestamps: true }
);

const Token = mongoose.model("Token", TokenSchema);

export default Token;