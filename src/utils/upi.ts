/** Payment link that UPI apps read from a QR, with the amount filled in. */
export function buildUpiPaymentUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
}): string {
  // Some UPI apps reject an escaped "@" in the payee address
  const payee = encodeURIComponent(params.upiId.trim()).replace('%40', '@');
  const name = encodeURIComponent(params.payeeName.trim());
  return `upi://pay?pa=${payee}&pn=${name}&am=${params.amount.toFixed(
    2,
  )}&cu=INR`;
}

/** Exact amount plus the round sums a customer is likely to hand over. */
export function quickCashAmounts(total: number): number[] {
  const rounded = [100, 500, 1000].map(note => Math.ceil(total / note) * note);
  return [...new Set([total, ...rounded])].sort((a, b) => a - b);
}
