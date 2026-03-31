import { Request, Response } from "express";
import { User } from "../models/User.js";
import Token from "../models/Token.js";
import dayjs from "dayjs";
import "dotenv/config";
import jwt from "jsonwebtoken";

const secret_key = process.env.secret_key || process.env.SECRET_KEY;
if (!secret_key) {
    throw new Error("Missing secret_key environment variable");
}

// 24 hours
const token_exp_seconds = 24 * 60 * 60;

import util from "util";
import bcrypt from "bcrypt";
import { encryptData } from "../utils/security/encryptData.js";
import {
    verificationLinkEmail,
    activateAccountReminderEmail,
    accountDeletedDueToInactivationEmail
} from "../services/emailService.js";

// converts bcrypt.compare fct, which uses a callback, into a promise
const validatePassword = util.promisify(bcrypt.compare);

const login = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            res.status(400).json({ error: 'Email and password are required' });
            return;
        }

        const user = await User.findOne({ email }).select('+password');
        if (!user) {
            res.status(404).json({ error: 'We could not find an account associated with this email' });
            return;
        }

        if (user.emailVerified === false) {
            res.status(400).json({ error: 'The account associated with this email has not been activated' });
            return;
        }

        if (user.role === 'admin') {
            res.status(403).json({ error: 'You do not have access to this resource' });
            return;
        }

        const isPasswordValid = await validatePassword(password, user.password as string);
        if (!isPasswordValid) {
            res.status(401).json({ error: 'The password is not valid' });
            return;
        }

        const payload = {
            email,
            role: user.role,
            exp: Math.floor(Date.now() / 1000) + token_exp_seconds * 7,
        };

        const token = `Bearer ${jwt.sign(payload, secret_key)}`;

        const safeUser = { ...user.toObject() };
        delete (safeUser as any).password;
        delete (safeUser as any).id;

        res.status(200).json({ token, user: safeUser });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

const resendVerificationLink = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email } = req.body;
        if (!email) {
            res.status(400).json({ error: 'Email is required' });
            return;
        }

        const user = await User.findOne({ email });
        if (!user) {
            res.status(404).json({ error: 'No account associated with this email address.' });
            return;
        }

        const payload = {
            email,
            role: user.role,
            exp: Math.floor(Date.now() / 1000) + token_exp_seconds * 2
        };

        const token = jwt.sign(payload, secret_key);

        await verificationLinkEmail(email, user.username, token, user._id.toString());

        res.status(200).json({ message: 'Confirmation link was successfully resent.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

const register = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, username, password } = req.body;
        if (!email || !username || !password) {
            res.status(400).json({ error: 'Email, username and password are required' });
            return;
        }

        const emailAlreadyUsed = await User.findOne({ email });
        if (emailAlreadyUsed) {
            res.status(400).json({ error: 'There is already an account associated with this e-mail address.' });
            return;
        }

        const usernameAlreadyUsed = await User.exists({ username });
        if (usernameAlreadyUsed) {
            res.status(400).json({ error: 'This username is not available.' });
            return;
        }

        const hashedPassword = await encryptData(password);
        if (!hashedPassword) {
            res.status(500).json({ error: 'Error occurred while hashing password.' });
            return;
        }

        let newUser = new User({
            ...req.body,
            password: hashedPassword
        });

        newUser = await newUser.save();
        if (!newUser) {
            res.status(500).json({ error: 'User could not be saved to db.' });
            return;
        }

        const expires = Math.floor(Date.now() / 1000) + token_exp_seconds * 2;
        const payload = {
            email,
            role: newUser.role,
            exp: expires
        };

        const newToken = `Bearer ${jwt.sign(payload, secret_key)}`;

        const tokenForDb = new Token({
            type: 'accountActivation',
            userId: newUser._id,
            email,
            token: newToken,
            expires
        });

        await tokenForDb.save();

        res.status(201).json({ token: newToken });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error occurred while processing the request.' });
    }
};

const activateAccount = async (userId: string): Promise<boolean> => {
    try {
        const user = await User.findById(userId);
        if (!user) return false;

        const updatedUser = await User.findByIdAndUpdate(userId, { emailVerified: true }, { new: true });
        return Boolean(updatedUser);
    } catch (error) {
        console.error(error);
        return false;
    }
};

const sendActivateAccountReminderEmail = async (): Promise<void> => {
    try {
        const startOfPreviousDay = dayjs().subtract(1, 'day').startOf('day').toDate();
        const endOfPreviousDay = dayjs().subtract(1, 'day').endOf('day').toDate();
        const users = await User.find({
            emailVerified: false,
            createdAt: { $gte: startOfPreviousDay, $lte: endOfPreviousDay }
        });

        for (const user of users) {
            const tokenDoc = await Token.findOne({ type: 'accountActivation', userId: user._id });
            if (!tokenDoc) continue;

            const extractedToken = tokenDoc.token.split(' ')[1];
            await activateAccountReminderEmail(user.email, user.username, extractedToken, user._id.toString());
        }
    } catch (error) {
        console.error(error);
    }
};

const deleteAccountDueToInactivation = async (): Promise<void> => {
    try {
        const startOf3DaysAgo = dayjs().subtract(3, 'day').startOf('day').toDate();
        const endOf3DaysAgo = dayjs().subtract(3, 'day').endOf('day').toDate();
        const users = await User.find({
            emailVerified: false,
            createdAt: { $gte: startOf3DaysAgo, $lte: endOf3DaysAgo }
        });

        for (const user of users) {
            await User.findByIdAndDelete(user._id);
            await accountDeletedDueToInactivationEmail(user.email, user.username);
        }
    } catch (error) {
        console.error(error);
    }
};

export {
    login,
    register,
    activateAccount,
    resendVerificationLink,
    sendActivateAccountReminderEmail,
    deleteAccountDueToInactivation
}
