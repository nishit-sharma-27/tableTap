import { randomInt } from "node:crypto";
import { calculateBill } from "./billing";

export async function finalizeRazorpayPayment(tx, { orderId, paymentId, amount, currency }) {
  await tx.$queryRaw`SELECT id FROM invoices WHERE razorpay_order_id = ${orderId} FOR UPDATE`;
  let invoice = await tx.invoices.findUnique({ where: { razorpay_order_id: orderId } });
  if (!invoice) return { invoice: null, alreadyPaid: false };
  if (invoice.payment_status === "paid") return { invoice, alreadyPaid: true };
  if (invoice.payment_status !== "pending") {
    throw Object.assign(new Error("This Razorpay invoice is no longer payable."), { status: 409 });
  }

  await tx.$queryRaw`SELECT id FROM restaurants WHERE id = ${invoice.restaurant_id} FOR UPDATE`;
  invoice = await tx.invoices.findUnique({ where: { id: invoice.id } });
  if (invoice.payment_status === "paid") return { invoice, alreadyPaid: true };

  const session = await tx.table_sessions.findUnique({
    where: { id: invoice.session_id },
    include: {
      restaurants: true,
      tables_table_sessions_table_idTotables: true,
      order_rounds: { include: { order_items: true } },
    },
  });
  if (
    !session ||
    !["active", "bill_requested"].includes(session.status) ||
    session.restaurant_id !== invoice.restaurant_id
  ) {
    throw Object.assign(new Error("The associated table session is no longer payable."), { status: 409 });
  }

  const table = session.tables_table_sessions_table_idTotables;
  if (!table || table.active_session_id !== session.id) {
    throw Object.assign(new Error("The associated table no longer has this active session."), { status: 409 });
  }

  const bill = calculateBill(session.order_rounds, session.restaurants);
  const expectedAmount = Math.round(Number(invoice.grand_total) * 100);
  if (currency !== "INR" || amount !== expectedAmount || amount !== Math.round(bill.grandTotal * 100)) {
    throw Object.assign(new Error("The captured payment amount does not match the current bill."), { status: 409 });
  }

  const now = new Date();
  const prefix = `RHD-${now.getFullYear()}-`;
  const latest = await tx.invoices.findFirst({
    where: {
      restaurant_id: invoice.restaurant_id,
      payment_status: "paid",
      invoice_number: { startsWith: prefix },
    },
    orderBy: { invoice_number: "desc" },
    select: { invoice_number: true },
  });
  const previousSequence = Number(latest?.invoice_number.slice(prefix.length)) || 0;
  const invoiceNumber = `${prefix}${String(previousSequence + 1).padStart(6, "0")}`;

  const paidInvoice = await tx.invoices.update({
    where: { id: invoice.id },
    data: {
      invoice_number: invoiceNumber,
      subtotal: bill.subtotal,
      discount_amount: 0,
      cgst_amount: bill.cgst,
      sgst_amount: bill.sgst,
      grand_total: bill.grandTotal,
      payment_method: "upi_online",
      payment_status: "paid",
      razorpay_payment_id: paymentId,
      paid_at: now,
    },
  });
  await tx.table_sessions.update({
    where: { id: session.id },
    data: { status: "paid", closed_at: now },
  });
  await tx.tables.update({
    where: { id: table.id },
    data: {
      status: "free",
      active_session_id: null,
      current_pin: String(randomInt(0, 10000)).padStart(4, "0"),
    },
  });

  return { invoice: paidInvoice, alreadyPaid: false };
}
