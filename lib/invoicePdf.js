import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

import { getOrderMeta } from "./order-labels";

const amount = (value) => `Rs. ${Number(value || 0).toFixed(2)}`;
const paymentLabel = (method) => ({
  cash: "Cash",
  counter_upi: "Counter UPI",
  upi_online: "Online UPI",
  upi: "Online UPI",
  card: "Card",
}[method] || method || "Not recorded");

export function downloadGstInvoicePdf({ restaurant, table, session, rounds, invoice, bill }) {
  const doc = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const invoiceDate = invoice?.paid_at || invoice?.created_at || new Date();
  const invoiceNumber = invoice?.invoice_number || "UNPAID BILL PREVIEW";
  const items = (rounds || []).flatMap((round) => {
    const roundItems = round.order_items || round.items || [];
    return roundItems.map((item) => {
      const quantity = Number(item.quantity ?? item.q ?? 0);
      const unitPrice = Number(item.unit_price ?? item.p ?? 0);
      const itemName = item.item_name || item.name || "Item";
      const portion = item.portion ? String(item.portion).replace(/^./, (letter) => letter.toUpperCase()) : "Full";
      return [
        `Round ${round.round_number ?? round.n ?? ""}`.trim(),
        itemName,
        portion,
        String(quantity),
        amount(unitPrice),
        amount(quantity * unitPrice),
      ];
    });
  });
  const subtotal = Number(bill?.subtotal ?? invoice?.subtotal ?? 0);
  const discount = Number(bill?.discount ?? invoice?.discount_amount ?? 0);
  const cgst = Number(bill?.cgst ?? invoice?.cgst_amount ?? 0);
  const sgst = Number(bill?.sgst ?? invoice?.sgst_amount ?? 0);
  const grandTotal = Number(bill?.grandTotal ?? invoice?.grand_total ?? subtotal - discount + cgst + sgst);
  const left = 15;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(restaurant?.name || "Restaurant", left, 20);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  let y = 27;
  [restaurant?.address, restaurant?.phone ? `Phone: ${restaurant.phone}` : null, restaurant?.gstin ? `GSTIN: ${restaurant.gstin}` : null]
    .filter(Boolean)
    .forEach((line) => {
      const wrapped = doc.splitTextToSize(String(line), pageWidth - 30);
      doc.text(wrapped, left, y);
      y += 5 * wrapped.length;
    });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(invoice ? "TAX INVOICE" : "GST BILL PREVIEW - NOT PAID", left, y + 6);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const detailsY = y + 13;
  doc.text(`Invoice: ${invoiceNumber}`, left, detailsY);
  doc.text(`Date: ${new Date(invoiceDate).toLocaleString("en-IN")}`, left, detailsY + 5);
  const orderMeta = getOrderMeta({
    orderType: table?.order_type ?? session?.order_type ?? session?.orderType ?? invoice?.order_type ?? invoice?.table_sessions?.order_type,
    tokenNo: table?.token_no ?? session?.token_no ?? session?.tokenNo ?? invoice?.token_no ?? invoice?.table_sessions?.token_no,
    vehicleNo: table?.vehicle_no ?? session?.vehicle_no ?? session?.vehicleNo ?? invoice?.vehicle_no ?? invoice?.table_sessions?.vehicle_no,
    tableNumber: table?.table_number ?? table?.number,
  });
  doc.text(orderMeta.orderType === "dine_in" ? `Table: ${orderMeta.tableCode}` : orderMeta.receiptLabel, pageWidth / 2, detailsY);
  doc.text(`Payment: ${paymentLabel(invoice?.payment_method)}`, pageWidth / 2, detailsY + 5);
  if (session?.guest_name || session?.guestName) {
    doc.text(`Guest: ${session.guest_name || session.guestName}`, pageWidth / 2, detailsY + 10);
  }

  autoTable(doc, {
    startY: detailsY + 15,
    head: [["Round", "Item", "Portion", "Qty", "Unit price", "Amount"]],
    body: items.length ? items : [["", "No items", "", "", "", amount(0)]],
    margin: { left, right: 15 },
    styles: { font: "helvetica", fontSize: 8, cellPadding: 2.5, overflow: "linebreak" },
    headStyles: { fillColor: [28, 25, 23], textColor: 255 },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: "auto" },
      2: { cellWidth: 19 },
      3: { cellWidth: 12, halign: "right" },
      4: { cellWidth: 24, halign: "right" },
      5: { cellWidth: 24, halign: "right" },
    },
  });

  let totalY = doc.lastAutoTable.finalY + 8;
  if (totalY > 255) {
    doc.addPage();
    totalY = 20;
  }
  const summary = [
    ["Subtotal", amount(subtotal)],
    ...(discount ? [["Discount", `- ${amount(discount)}`]] : []),
    ["CGST (2.5%)", amount(cgst)],
    ["SGST (2.5%)", amount(sgst)],
    ["Grand Total", amount(grandTotal)],
  ];
  summary.forEach(([label, value], index) => {
    const lineY = totalY + index * 6;
    doc.setFont("helvetica", index === summary.length - 1 ? "bold" : "normal");
    doc.setFontSize(index === summary.length - 1 ? 11 : 9);
    doc.text(label, pageWidth - 75, lineY);
    doc.text(value, pageWidth - 15, lineY, { align: "right" });
  });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(invoice ? "Thank you for dining with us." : "This is an unpaid bill preview, not a tax invoice.", left, 282);
  doc.save(`${invoice?.invoice_number || `${orderMeta.orderType === "dine_in" ? `table-${table?.table_number ?? "bill"}` : orderMeta.tokenNo || orderMeta.orderType}-preview`}.pdf`);
}
