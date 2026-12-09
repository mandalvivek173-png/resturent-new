import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Bill, RestaurantSettings } from '../types';
import { formatCurrency, formatDisplayDate } from './helpers';

export function downloadInvoicePdf(bill: Bill, settings: RestaurantSettings): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const rawSym = settings.currencySymbol || '₹';
  // jsPDF's built-in Helvetica font uses WinAnsi encoding and cannot render the Unicode ₹ glyph
  const sym = rawSym === '₹' ? 'Rs. ' : rawSym;

  // Header block
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 595.28, 96, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(settings.restaurantName || 'TableFlow Dining', 40, 44);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(settings.address || '', 40, 62);
  doc.text([settings.phone, settings.email].filter(Boolean).join('  |  '), 40, 77);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('INVOICE', 555, 44, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(bill.billId, 555, 62, { align: 'right' });
  doc.text(`Date: ${formatDisplayDate(bill.billDate)}`, 555, 77, { align: 'right' });

  // Customer & Order metadata
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Billed To', 40, 128);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(bill.customerName, 40, 145);
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`Table: ${bill.tableNumber}  |  Order: ${bill.orderCode}`, 40, 161);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.text('Payment Details', 380, 128);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`Status: ${bill.paymentStatus}`, 380, 145);
  doc.text(`Method: ${bill.paymentMethod}`, 380, 161);

  // Line items table
  autoTable(doc, {
    startY: 185,
    head: [['Item', 'Category', 'Qty', 'Unit Price', 'Amount']],
    body: bill.items.map((item) => [
      item.name,
      item.category,
      String(item.quantity),
      formatCurrency(item.price, sym),
      formatCurrency(item.total, sym),
    ]),
    theme: 'striped',
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    bodyStyles: {
      fontSize: 9.5,
      textColor: [15, 23, 42],
    },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
    },
    margin: { left: 40, right: 40 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 320;
  const summaryX = 360;
  let y = finalY + 26;

  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text('Subtotal', summaryX, y);
  doc.text(formatCurrency(bill.subtotal, sym), 555, y, { align: 'right' });

  if (bill.discountAmount > 0) {
    y += 18;
    const discLabel =
      bill.discountType === 'percent' ? `Discount (${bill.discountValue}%)` : 'Discount';
    doc.text(discLabel, summaryX, y);
    doc.text(`-${formatCurrency(bill.discountAmount, sym)}`, 555, y, { align: 'right' });
  }

  y += 18;
  doc.text(`Tax (${bill.taxRate}%)`, summaryX, y);
  doc.text(formatCurrency(bill.tax, sym), 555, y, { align: 'right' });

  y += 12;
  doc.setDrawColor(226, 232, 240);
  doc.line(summaryX, y, 555, y);

  y += 20;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Grand Total', summaryX, y);
  doc.text(formatCurrency(bill.grandTotal, sym), 555, y, { align: 'right' });

  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(22, 163, 74);
  doc.text('Amount Paid', summaryX, y);
  doc.text(formatCurrency(bill.paidAmount, sym), 555, y, { align: 'right' });

  const balance = Math.max(0, bill.grandTotal - bill.paidAmount);
  if (balance > 0) {
    y += 16;
    doc.setTextColor(220, 38, 38);
    doc.text('Balance Due', summaryX, y);
    doc.text(formatCurrency(balance, sym), 555, y, { align: 'right' });
  }

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(9);
  doc.text('Thank you for dining with us.', 297.64, Math.min(790, y + 60), { align: 'center' });

  doc.save(`${bill.billId}.pdf`);
}
