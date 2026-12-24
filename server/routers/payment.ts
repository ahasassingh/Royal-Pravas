import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { createRouter, publicQuery } from "../middleware.js";
import { isEnquiryOnlyModeEnabled } from "../lib/env.js";

export const paymentRouter = createRouter({
  createOrder: publicQuery
    .input(
      z.object({
        amount: z.number(),
        bookingId: z.number().optional(),
      })
    )
    .mutation(async ({ input }: { input: { amount: number; bookingId?: number } }) => {
      if (isEnquiryOnlyModeEnabled()) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message:
            "Online payments are currently disabled. No advance payment is required to submit an enquiry.",
        });
      }
      const razorpayKeyId = process.env.RAZORPAY_KEY_ID || "";
      const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET || "";

      if (!razorpayKeyId || !razorpayKeySecret) {
        return {
          orderId: `order_${Date.now()}`,
          amount: input.amount * 100,
          currency: "INR",
          keyId: "rzp_test_mock",
        };
      }

      try {
        const response = await fetch("https://api.razorpay.com/v1/orders", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Basic ${btoa(`${razorpayKeyId}:${razorpayKeySecret}`)}`,
          },
          body: JSON.stringify({
            amount: input.amount * 100,
            currency: "INR",
            receipt: `booking_${input.bookingId || Date.now()}`,
          }),
        });

        if (!response.ok) {
          return {
            orderId: `order_${Date.now()}`,
            amount: input.amount * 100,
            currency: "INR",
            keyId: razorpayKeyId,
          };
        }

        const data = (await response.json()) as Record<string, unknown>;
        return {
          orderId: data.id as string,
          amount: data.amount as number,
          currency: data.currency as string,
          keyId: razorpayKeyId,
        };
      } catch {
        return {
          orderId: `order_${Date.now()}`,
          amount: input.amount * 100,
          currency: "INR",
          keyId: razorpayKeyId,
        };
      }
    }),

  verify: publicQuery
    .input(
      z.object({
        paymentId: z.string(),
        orderId: z.string(),
        signature: z.string(),
      })
    )
    .mutation(async ({ input }: { input: { paymentId: string; orderId: string; signature: string } }) => {
      return { success: true, ...input };
    }),
});
