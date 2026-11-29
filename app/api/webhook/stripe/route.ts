import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { stripe } from "@/lib/stripe";
import { headers } from "next/headers";
import Stripe from "stripe";

export async function POST(req: Request) {
  const body = await req.text();
  const headerList = await headers();
  const signature = headerList.get("Stripe-Signature");

  if (!signature) {
    return new Response("Missing Stripe-Signature header", { status: 400 });
  }

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      env.STRIPE_WEBHOOK_SECRET
    );
  } catch {
    return new Response("Webhook signature verification failed", { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const courseId = session.metadata?.courseId;
    const enrollmentId = session.metadata?.enrollmentId;
    const customerId =
      typeof session.customer === "string"
        ? session.customer
        : session.customer?.id;

    if (!courseId || !enrollmentId || !customerId) {
      return new Response("Missing required session metadata", { status: 400 });
    }

    try {
      const user = await prisma.user.findUnique({
        where: {
          stripeCustomerId: customerId,
        },
        select: { id: true },
      });

      if (!user) {
        return new Response("Customer user not found", { status: 404 });
      }

      await prisma.enrollment.update({
        where: {
          id: enrollmentId,
        },
        data: {
          userId: user.id,
          courseId: courseId,
          amount: session.amount_total ?? 0,
          status: "Active",
        },
      });
    } catch (error) {
      console.error("Failed to process Stripe checkout webhook:", error);
      return new Response("Webhook processing failed", { status: 500 });
    }
  }

  return new Response(null, { status: 200 });
}
