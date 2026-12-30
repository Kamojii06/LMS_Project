import "server-only";

import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "./db";
import { env } from "./env";
import { emailOTP, admin } from "better-auth/plugins";
import { resend } from "./resend";

export const auth = betterAuth({
    database: prismaAdapter(prisma, {
        provider: "postgresql",
    }),
    session: {
        cookieCache: {
            enabled: true,
            maxAge: 300,
        },
    },
    emailAndPassword: {
        enabled: true, // Dùng nội bộ cho /api/demo-login (không hiện ô password trên UI)
    },
    socialProviders: {
        github: {
            clientId: env.AUTH_GITHUB_CLIENT_ID,
            clientSecret: env.AUTH_GITHUB_SECRET,
        },
        ...(env.AUTH_GOOGLE_CLIENT_ID && env.AUTH_GOOGLE_CLIENT_SECRET
            ? {
                google: {
                    clientId: env.AUTH_GOOGLE_CLIENT_ID,
                    clientSecret: env.AUTH_GOOGLE_CLIENT_SECRET,
                },
            }
            : {}),
    },

    plugins: [
        emailOTP({
            async sendVerificationOTP({ email, otp }) {
                const { error } = await resend.emails.send({
                    from: env.EMAIL_FROM || 'LMS <onboarding@resend.dev>',
                    to: [email],
                    subject: 'LMS - Verify your email',
                    html: `<p>Your OTP is <strong>${otp}</strong></p>`
                });

                if (error) {
                    console.error("Failed to send verification OTP:", error);
                    throw new Error(error.message || "Failed to send verification email");
                }
            },
        }),
        admin(),
    ],
});