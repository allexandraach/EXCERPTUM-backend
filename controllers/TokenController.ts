import { Request, Response } from "express";
import "dotenv/config";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { User } from "../models/User.js";
import Token from "../models/Token.js";

const secret_key = process.env.secret_key || process.env.SECRET_KEY;
if (!secret_key) {
    throw new Error("Missing secret_key environment variable");
}
import { encryptData } from "../utils/security/encryptData.js";
import {
    sendResetPasswordEmail,
    sendInvitationEmail
} from "../services/emailService.js";

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.tz.setDefault("Bucharest");

interface AuthRequest extends Request {
    user?: {
        email?: string;
    };
}

interface InvitationParams {
    companyName: string;
    email: string;
    role: string;
    projectsLimit?: string;
    pressReleasesLimit?: string;
    projectTitle?: string;
}

const getAll = async (req: Request, res: Response): Promise<void> => {
    const type = req.params.type;
    try {
        const tokens = await Token.find({ type }).sort({ createdAt: -1 }).select("-token -__v -updatedAt");
        res.json(tokens);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to fetch tokens" });
    }
};

const getOne = async (req: Request, res: Response): Promise<void> => {
    const type = req.params.type;
    const userId = req.params.userId;
    try {
        const token = await Token.findOne({ type, userId });
        res.json(token);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to fetch token" });
    }
};

const add = async (req: Request, res: Response): Promise<void> => {
    try {
        const newToken = await Token.create(req.body);
        res.json(newToken);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to add token" });
    }
};

const filter = async (req: Request, res: Response): Promise<void> => {
    try {
        const type = req.params.type;
        const queryText = req.query.q as string | undefined;
        const sortBy = req.query.sort as string | undefined;
        const query: any = { type };
        if (queryText) query.email = { $regex: queryText, $options: "i" };
        const results = sortBy ? await Token.find(query).sort(sortBy) : await Token.find(query);
        res.json(results);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to fetch sorted tokens" });
    }
};

const handleInvitation = async ({ companyName, email, role, projectsLimit, pressReleasesLimit, projectTitle }: InvitationParams): Promise<{ success: true }> => {
    const exists = await User.exists({ email });
    if (!exists) {
        const usernameFromEmail = email.split("@")[0];
        const passwordPlaceholder = "";

        const user = await User.create({
            email,
            username: companyName || usernameFromEmail,
            role,
            password: passwordPlaceholder,
            newsletter: false,
            emailVerified: false
        });

        if (!user) {
            throw new Error("An error occured while generating the user");
        }

        const payload = { email, role };
        const token = jwt.sign(payload, secret_key);
        const hours = 3600 * 168;

        const invite = await Token.create({
            type: "invitation",
            userId: user._id,
            email,
            role,
            token,
            expires: Date.now() / 1000 + hours
        });

        if (!invite) {
            throw new Error("An error occured while generating the invitation");
        }

        await sendInvitationEmail(companyName, email, role, token, user._id.toString(), projectTitle);
        return { success: true };
    }

    const existingUser = await User.findOne({ email });
    if (existingUser && !existingUser.password && role !== "partener") {
        throw new Error("This email address is associated with an inactive account");
    }

    throw new Error("This email address is already associated with an account");
};

// INVITATION
const invite = async (req: Request, res: Response): Promise<void> => {
    try {
        const {
            companyName,
            email,
            role,
            projectsLimit,
            pressReleasesLimit,
            projectTitle
        } = req.body;

        await handleInvitation({ companyName, email, role, projectsLimit, pressReleasesLimit, projectTitle });

        res.status(200).json({ message: "Invitation successfully sent" });
    } catch (error: any) {
        console.error(error);
        res.status(400).json({ error: error?.message || "Invalid invitation" });
    }
};

const acceptInvitation = async (req: Request, res: Response): Promise<void> => {
    try {
        const {
            token,
            userId,
            companyName,
            password,
            CUI_CIF,
            phoneNumber,
            newsletter
        } = req.body;

        const invite = await Token.findOne({ type: "invitation", userId, token });
        if (!invite) {
            res.status(400).json({ error: "Invalid invitation." });
            return;
        }

        const inviteAny = invite as any;

        if (Number(inviteAny.expires) <= Date.now() / 1000) {
            res.status(410).json({ error: "Invitation has expired." });
            return;
        }

        const hashedPassword = await encryptData(password);
        if (!hashedPassword) {
            res.status(500).json({ error: "Error occurred while hashing password." });
            return;
        }

        const updateData: any = {
            password: hashedPassword,
            newsletter
        };

        if (companyName) updateData.companyName = companyName;
        if (phoneNumber) updateData.phoneNumber = phoneNumber;
        if (CUI_CIF) updateData.CUI_CIF = CUI_CIF;

        const user = await User.findOneAndUpdate({ _id: inviteAny.userId }, updateData, { new: true });

        if (user) {
            res.status(201).json({ message: "Account was successfully created." });
        } else {
            res.status(500).json({ error: "An unknown error has occured." });
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Internal Server Error" });
    }
};

const extendInvitation = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const invite = await Token.findOne({ type: "invitation", email: req.body.email });
        const currentDate = dayjs().unix();

        if (!invite) {
            res.status(404).json({ error: "We could not find an invitation associated with this email address." });
            return;
        }

        const inviteAny = invite as any;

        if (Number(inviteAny.expires) < currentDate) {
            await Token.findOneAndUpdate(
                { email: req.body.email },
                { $set: { expires: currentDate + 3600 * 24 } }
            );
            res.status(200).json({ message: "The invitation has been successfully extended." });
        } else {
            res.status(409).json({ error: "Invitation has not expired." });
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Internal Server Error" });
    }
};

const getInvitationEmail = async (req: Request, res: Response): Promise<void> => {
    const identifier = req.params.identifier;
    try {
        const invitationEmail = await Token.findOne({ type: "invitation", userId: identifier }).select("email -_id");
        res.json(invitationEmail);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to fetch invitation email" });
    }
};


// PASSWORD RESET
const sendResetPassword = async (req: Request, res: Response): Promise<void> => {
    const userEmail = req.body.email;
    try {
        const exists = await User.exists({ email: userEmail });
        if (!exists) {
            res.status(404).json({ error: "We could not find an account associated with this email address." });
            return;
        }

        const user = await User.findOne({ email: userEmail }) as any;
        const userRole = user?.role || "";
        const userFirstName = user?.fullName?.split(" ")[1] || user?.companyName || "";
        const token = crypto.randomBytes(20).toString("hex");
        const minutes = 10 * 60;

        const passwordReset = await Token.create({
            type: "passwordReset",
            email: userEmail,
            userId: user?._id,
            token,
            expires: Date.now() / 1000 + minutes
        });

        if (!passwordReset) {
            res.status(500).json({ error: "An unexpected error occured." });
            return;
        }

        await sendResetPasswordEmail(userEmail, userFirstName, token, userRole);
        res.status(200).json({ message: "Password reset email successfully sent" });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Internal Server Error" });
    }
};

const acceptPasswordReset = async (req: Request, res: Response): Promise<void> => {
    try {
        const { token, newPassword } = req.body;
        const reset = await Token.findOne({ type: "passwordReset", token });

        if (!reset) {
            res.status(400).json({ error: "Invalid token." });
            return;
        }

        if (reset.expires <= Date.now() / 1000) {
            res.status(410).json({ error: "Reset password link has expired." });
            return;
        }

        const password = await encryptData(newPassword);
        if (!password) {
            res.status(500).json({ error: "Error occurred while hashing password." });
            return;
        }

        const user = await User.findOneAndUpdate(
            { email: reset.email },
            { password }
        );

        if (user) {
            res.status(200).json({ message: "Password was successfully reset." });
        } else {
            res.status(500).json({ error: "An unknown error has occured." });
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Internal Server Error" });
    }
};

export {
    getAll,
    getOne,
    add,
    filter,
    // invitation
    getInvitationEmail,
    handleInvitation,
    invite,
    acceptInvitation,
    extendInvitation,
    // password reset
    sendResetPassword,
    acceptPasswordReset
};
