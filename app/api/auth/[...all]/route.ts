import { auth } from "@/lib/auth";
import { DEMO_READ_ONLY_MESSAGE, isDemoUser } from "@/lib/demo-account";
import ip from "@arcjet/ip";
import arcjet from "@/lib/arcjet";
import {
  type ArcjetDecision,
  type BotOptions,
  type EmailOptions,
  type ProtectSignupOptions,
  type SlidingWindowRateLimitOptions,
  detectBot,
  protectSignup,
  slidingWindow,
} from "@arcjet/next";
import { toNextJsHandler } from "better-auth/next-js";
import { NextRequest } from "next/server";

const emailOptions = {
  mode: "LIVE",
  deny: ["DISPOSABLE", "INVALID", "NO_MX_RECORDS"],
} satisfies EmailOptions;

const botOptions = {
  mode: "LIVE",
  allow: [],
} satisfies BotOptions;

const rateLimitOptions = {
  mode: "LIVE",
  interval: "2m",
  max: 5,
} satisfies SlidingWindowRateLimitOptions<[]>;

const signupOptions = {
  email: emailOptions,
  bots: botOptions,
  rateLimit: rateLimitOptions,
} satisfies ProtectSignupOptions<[]>;

async function protect(req: NextRequest): Promise<ArcjetDecision> {
  const session = await auth.api.getSession({
    headers: req.headers,
  });

  let userId: string;
  if (session?.user.id) {
    userId = session.user.id;
  } else {
    userId = ip(req) || "127.0.0.1";
  }

  if (
    req.nextUrl.pathname.startsWith("/api/auth/sign-up") ||
    req.nextUrl.pathname.startsWith("/api/auth/email-otp/send-verification-otp")
  ) {
    let email: unknown = undefined;
    try {
      const body = await req.clone().json();
      email = body?.email;
    } catch {
      email = undefined;
    }

    if (typeof email === "string" && email.length > 0) {
      return arcjet
        .withRule(protectSignup(signupOptions))
        .protect(req, { email, fingerprint: userId });
    }

    return arcjet
      .withRule(detectBot(botOptions))
      .withRule(slidingWindow(rateLimitOptions))
      .protect(req, { fingerprint: userId });
  }

  if (req.nextUrl.pathname.startsWith("/api/auth/sign-in/email-otp")) {
    return arcjet
      .withRule(detectBot(botOptions))
      .withRule(slidingWindow(rateLimitOptions))
      .protect(req, { fingerprint: userId });
  }

  return arcjet
    .withRule(detectBot(botOptions))
    .protect(req, { fingerprint: userId });
}

const ALLOWED_DEMO_AUTH_POST_PREFIXES = [
  "/api/auth/sign-out",
  "/api/auth/sign-in",
  "/api/auth/sign-up",
  "/api/auth/email-otp",
  "/api/auth/callback",
];

const authHandlers = toNextJsHandler(auth.handler);

export const GET = async (req: NextRequest) => {
  if (req.nextUrl.pathname.startsWith("/api/auth/admin")) {
    const session = await auth.api.getSession({ headers: req.headers });
    if (isDemoUser(session?.user)) {
      return Response.json(
        { error: DEMO_READ_ONLY_MESSAGE },
        { status: 403 }
      );
    }
  }
  return authHandlers.GET(req);
};

export const POST = async (req: NextRequest) => {
  const pathname = req.nextUrl.pathname;
  const isAllowedSwitchRoute = ALLOWED_DEMO_AUTH_POST_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );
  if (!isAllowedSwitchRoute) {
    const session = await auth.api.getSession({ headers: req.headers });
    if (isDemoUser(session?.user)) {
      return Response.json(
        { error: DEMO_READ_ONLY_MESSAGE },
        { status: 403 }
      );
    }
  }

  const decision = await protect(req);

  if (decision.isDenied()) {
    if (decision.reason.isRateLimit()) {
      return Response.json(
        { message: "Too many attempts. Please try again shortly." },
        { status: 429 }
      );
    } else if (decision.reason.isEmail()) {
      let message: string;

      if (decision.reason.emailTypes.includes("INVALID")) {
        message = "Email address format is invalid. Is there a typo?";
      } else if (decision.reason.emailTypes.includes("DISPOSABLE")) {
        message = "We do not allow disposable email addresses.";
      } else if (decision.reason.emailTypes.includes("NO_MX_RECORDS")) {
        message =
          "Your email domain does not have an MX record. Is there a typo?";
      } else {
        message = "Invalid email.";
      }

      return Response.json({ message }, { status: 400 });
    } else {
      return Response.json({ message: "Access denied." }, { status: 403 });
    }
  }

  return authHandlers.POST(req);
};
