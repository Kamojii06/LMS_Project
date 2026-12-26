// app/api/demo-login/route.ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { DEMO_ADMIN_EMAIL, DEMO_LEARNER_EMAIL } from "@/lib/demo-account";

const DEMO_ACCOUNTS = {
  user: {
    email: DEMO_LEARNER_EMAIL,
    password: "DemoLearner@2026!",
    name: "Demo Learner",
    role: "user",
  },
  admin: {
    email: DEMO_ADMIN_EMAIL,
    password: "DemoAdmin@2026!",
    name: "Demo Admin",
    role: "admin",
  },
} as const;

export async function POST(req: NextRequest) {
  // Cho phép tắt nhanh bằng biến môi trường nếu sau này không muốn mở demo nữa
  if (process.env.DISABLE_DEMO_LOGIN === "true") {
    return NextResponse.json({ error: "Demo login is disabled" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const role = body?.role as keyof typeof DEMO_ACCOUNTS;

    if (role !== "user" && role !== "admin") {
      return NextResponse.json({ error: "Invalid demo role" }, { status: 400 });
    }

    const account = DEMO_ACCOUNTS[role];

    // 1. Tự tạo tài khoản demo trong DB nếu chưa tồn tại (chỉ chạy đúng 1 lần đầu)
    const existingUser = await prisma.user.findUnique({
      where: { email: account.email },
    });

    if (!existingUser) {
      await auth.api.signUpEmail({
        body: {
          email: account.email,
          password: account.password,
          name: account.name,
        },
      });

      await prisma.user.update({
        where: { email: account.email },
        data: {
          role: account.role,
          emailVerified: true,
        },
      });
    }

    // 2. Đăng nhập bằng Better-Auth và trả thẳng Response kèm Set-Cookie đã ký chuẩn
    const response = await auth.api.signInEmail({
      body: {
        email: account.email,
        password: account.password,
      },
      headers: req.headers,
      asResponse: true,
    });

    return response;
  } catch (error) {
    console.error("Demo login failed:", error);
    return NextResponse.json(
      { error: "Failed to sign in with demo account" },
      { status: 500 }
    );
  }
}