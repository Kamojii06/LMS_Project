"use server";

import { requireUser } from "@/app/data/user/require-user";
import arcjet, { fixedWindow } from "@/lib/arcjet";
import { prisma } from "@/lib/db";
import { DEMO_READ_ONLY_ERROR, isDemoUser } from "@/lib/demo-account";
import { env } from "@/lib/env";
import { stripe } from "@/lib/stripe";
import { ApiResponse } from "@/lib/types";
import { request } from "@arcjet/next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import Stripe from "stripe";

const aj = arcjet.withRule(
  fixedWindow({
    mode: "LIVE",
    window: "1m",
    max: 5,
  })
);

export async function enrollInCourseAction(
  courseId: string
): Promise<ApiResponse | never> {
  const user = await requireUser();
  if (isDemoUser(user)) {
    return DEMO_READ_ONLY_ERROR;
  }

  let checkoutUrl: string | null = null;
  try {
    const req = await request();
    const decision = await aj.protect(req, {
      fingerprint: user.id,
    });

    if (decision.isDenied()) {
      return {
        status: "error",
        message: "Too many requests. Please wait a moment and try again.",
      };
    }

    const course = await prisma.course.findFirst({
      where: {
        id: courseId,
        status: "Published",
      },
      select: {
        id: true,
        title: true,
        price: true,
        slug: true,
        stripePriceId: true,
      },
    });

    if (!course) {
      return {
        status: "error",
        message: "Course not found or unavailable",
      };
    }

    const existingEnrollment = await prisma.enrollment.findUnique({
      where: {
        userId_courseId: {
          userId: user.id,
          courseId: courseId,
        },
      },
      select: {
        status: true,
        id: true,
      },
    });

    if (course.price <= 0) {
      if (existingEnrollment?.status !== "Active") {
        if (existingEnrollment) {
          await prisma.enrollment.update({
            where: { id: existingEnrollment.id },
            data: { amount: 0, status: "Active" },
          });
        } else {
          await prisma.enrollment.create({
            data: {
              userId: user.id,
              courseId: course.id,
              amount: 0,
              status: "Active",
            },
          });
        }
      }

      revalidatePath("/dashboard");
      revalidatePath(`/courses/${course.slug}`);
      checkoutUrl = `/dashboard/${course.slug}`;
    } else {
      let stripeCustomerId: string;

      const userWithStripeCustomerId = await prisma.user.findUnique({
        where: {
          id: user.id,
        },
        select: {
          stripeCustomerId: true,
        },
      });

      if (userWithStripeCustomerId?.stripeCustomerId) {
        stripeCustomerId = userWithStripeCustomerId.stripeCustomerId;
      } else {
        const customer = await stripe.customers.create({
          email: user.email,
          name: user.name ?? undefined,
          metadata: {
            userId: user.id,
          },
        });

        stripeCustomerId = customer.id;

        await prisma.user.update({
          where: {
            id: user.id,
          },
          data: {
            stripeCustomerId: stripeCustomerId,
          },
        });
      }

      if (existingEnrollment?.status === "Active") {
        return {
          status: "success",
          message: "You are already enrolled in this course",
        };
      }

      const amountInCents = course.price * 100;

      const enrollment = existingEnrollment
        ? await prisma.enrollment.update({
            where: {
              id: existingEnrollment.id,
            },
            data: {
              amount: amountInCents,
              status: "Pending",
            },
          })
        : await prisma.enrollment.create({
            data: {
              userId: user.id,
              courseId: course.id,
              amount: amountInCents,
              status: "Pending",
            },
          });

      const checkoutSession = await stripe.checkout.sessions.create({
        customer: stripeCustomerId,
        line_items: [
          {
            price: course.stripePriceId,
            quantity: 1,
          },
        ],
        mode: "payment",
        success_url: `${env.BETTER_AUTH_URL}/payment/success`,
        cancel_url: `${env.BETTER_AUTH_URL}/payment/cancel`,
        metadata: {
          userId: user.id,
          courseId: course.id,
          enrollmentId: enrollment.id,
        },
      });

      if (!checkoutSession.url) {
        return {
          status: "error",
          message: "Failed to initialize checkout session",
        };
      }

      checkoutUrl = checkoutSession.url;
    }
  } catch (error) {
    if (error instanceof Stripe.errors.StripeError) {
      return {
        status: "error",
        message: "Payment system error. Please try again later.",
      };
    }

    return {
      status: "error",
      message: "Failed to enroll in course",
    };
  }

  redirect(checkoutUrl);
}
