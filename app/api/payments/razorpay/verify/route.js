import { z } from "zod";
import { prisma } from "../../../../../lib/prisma";
import { toPlainNumbers } from "../../../../../lib/billing";
import { errorResponse, internalError } from "../../../../../lib/api";
import { createRazorpayClient, getRazorpayCredentials, verifyHmacSignature } from "../../../../../lib/razorpay";
import { finalizeRazorpayPayment } from "../../../../../lib/razorpay-settlement";

export const runtime = "nodejs";

const schema = z.object({
  sessionId: z.string().min(1).max(36),
  razorpay_order_id: z.string().min(1).max(100),
  razorpay_payment_id: z.string().min(1).max(100),
  razorpay_signature: z.string().regex(/^[a-f\d]{64}$/i),
}).strict();

export async function POST(request) {
  let body;
  try {
    body = schema.parse(await request.json());
  } catch {
    return errorResponse("Invalid Razorpay payment verification details.", 400);
  }

  const credentials = getRazorpayCredentials();
  if (!credentials) return errorResponse("Online payment verification is not configured.", 503);
  if (!verifyHmacSignature(
    `${body.razorpay_order_id}|${body.razorpay_payment_id}`,
    body.razorpay_signature,
    credentials.keySecret,
  )) {
    return errorResponse("Razorpay payment signature is invalid.", 400);
  }

  try {
    const invoice = await prisma.invoices.findFirst({
      where: {
        session_id: body.sessionId,
        razorpay_order_id: body.razorpay_order_id,
      },
      select: { id: true, payment_status: true },
    });
    if (!invoice) return errorResponse("No pending invoice matches this payment.", 404);
    if (invoice.payment_status === "paid") {
      return Response.json(
        { invoice: toPlainNumbers(await prisma.invoices.findUnique({ where: { id: invoice.id } })) },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const razorpay = createRazorpayClient(credentials);
    let payment = await razorpay.payments.fetch(body.razorpay_payment_id);
    if (payment.order_id !== body.razorpay_order_id || payment.currency !== "INR") {
      return errorResponse("The Razorpay payment does not match this order.", 409);
    }
    if (payment.status === "authorized") {
      payment = await razorpay.payments.capture(payment.id, payment.amount, payment.currency);
    }
    if (payment.status !== "captured") {
      return errorResponse("The Razorpay payment is not captured for this order yet.", 409);
    }

    const result = await prisma.$transaction((tx) => finalizeRazorpayPayment(tx, {
      orderId: body.razorpay_order_id,
      paymentId: body.razorpay_payment_id,
      amount: Number(payment.amount),
      currency: payment.currency,
    }));
    if (!result.invoice) return errorResponse("No invoice matches this Razorpay order.", 404);
    return Response.json({ invoice: toPlainNumbers(result.invoice) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error.status) return errorResponse(error.message, error.status);
    return internalError(error);
  }
}
