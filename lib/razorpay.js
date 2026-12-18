import { createHmac, timingSafeEqual } from "node:crypto";
import Razorpay from "razorpay";

export function getRazorpayCredentials() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) return null;
  return { keyId, keySecret };
}

export function createRazorpayClient(credentials = getRazorpayCredentials()) {
  if (!credentials) return null;
  return new Razorpay({
    key_id: credentials.keyId,
    key_secret: credentials.keySecret,
  });
}

export function verifyHmacSignature(message, suppliedSignature, secret) {
  if (!secret || typeof suppliedSignature !== "string" || !/^[a-f\d]{64}$/i.test(suppliedSignature)) {
    return false;
  }
  const expected = createHmac("sha256", secret).update(message).digest();
  const supplied = Buffer.from(suppliedSignature, "hex");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
