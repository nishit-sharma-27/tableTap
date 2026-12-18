import { z } from "zod";
import { prisma } from "../../../../../lib/prisma";
import { toPlainNumbers } from "../../../../../lib/billing";
import { errorResponse, internalError } from "../../../../../lib/api";
import { verifyHmacSignature } from "../../../../../lib/razorpay";
import { finalizeRazorpayPayment } from "../../../../../lib/razorpay-settlement";

export const runtime = "nodejs";

const capturedPaymentSchema = z.object({
  id: z.string().min(1).max(100),
  order_id: z.string().min(1).max(100),
  amount: z.number().int().positive(),
  currency: z.string().length(3),
}).passthrough();

export async function POST(request) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) return errorResponse("Razorpay webhook verification is not configured.", 503);

  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature") || "";
  if (!verifyHmacSignature(rawBody, signature, webhookSecret)) {
    return errorResponse("Razorpay webhook signature is invalid.", 400);
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return errorResponse("Invalid Razorpay webhook payload.", 400);
  }
  if (payload.event !== "payment.captured") {
    return Response.json({ received: true }, { headers: { "Cache-Control": "no-store" } });
  }

  const parsedPayment = capturedPaymentSchema.safeParse(payload.payload?.payment?.entity);
  if (!parsedPayment.success) return errorResponse("Invalid captured payment details.", 400);

  try {
    const payment = parsedPayment.data;
    const result = await prisma.$transaction((tx) => finalizeRazorpayPayment(tx, {
      orderId: payment.order_id,
      paymentId: payment.id,
      amount: payment.amount,
      currency: payment.currency,
    }));
    if (!result.invoice) return errorResponse("No invoice matches this Razorpay order.", 404);
    return Response.json({
      received: true,
      alreadyPaid: result.alreadyPaid,
      invoice: toPlainNumbers(result.invoice),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error.status) return errorResponse(error.message, error.status);
    return internalError(error);
  }
}
