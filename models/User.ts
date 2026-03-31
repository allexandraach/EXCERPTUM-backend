import mongoose from "mongoose";

const Schema = mongoose.Schema;

const UserSchema = new Schema(
    {
        email: {
            type: String,
            required: true,
            unique: true
        },
        username: {
            type: String,
            required: true,
            unique: true
        },
        password: {
            type: String,
            select: false
        },
        role: {
            type: String,
            default: 'user'
        },
        newsletter: {
            type: Boolean,
            default: false
        },
        emailVerified: {
            type: Boolean,
            default: false
        }
    }, { timestamps: true });

const User = mongoose.model("User", UserSchema);

export { User };
