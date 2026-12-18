// Invoice calculations, kept in one place so the form, the preview and the
// saved document always agree. The formulas match what the app has always
// stored: line amount = rate x net weight (rounded), GST = 1.5% CGST + 1.5% SGST
// on the net amount after discount.

export const GST_RATE_PERCENT = 1.5;

export type InvoiceLine = {
  id: number | string;
  sno?: number;
  pd: string;
  hsn: string;
  pcs: number;
  gr: number;
  net: number;
  rate: number;
  amt: number;
  lbr: number;
  huid: number;
  ochrg: number;
  tval: number;
};

/** Parses anything a user can type into a number; blank or invalid becomes 0. */
export const toNum = (value: unknown): number => {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const parsed = parseFloat(String(value ?? "").trim());
  return Number.isFinite(parsed) ? parsed : 0;
};

export function calcLine(line: {
  net: unknown;
  rate: unknown;
  lbr: unknown;
  huid: unknown;
  ochrg: unknown;
}) {
  const amt = Math.round(toNum(line.rate) * toNum(line.net));
  const tval = Math.round(
    amt + toNum(line.lbr) + toNum(line.huid) + toNum(line.ochrg)
  );
  return { amt, tval };
}

/** Discount is typed as either a flat amount ("500") or a percentage ("5%"). */
export function parseDiscount(discount: unknown, subtotal: number) {
  const raw = String(discount ?? "").trim();
  const value = parseFloat(raw) || 0;
  const isPercent = raw.endsWith("%");
  const amount = isPercent ? subtotal * (value / 100) : value;
  return { raw, value, isPercent, amount };
}

export function calcTotals(lines: Array<{ tval?: unknown }>, discount: unknown) {
  const subtotal = lines.reduce((sum, line) => sum + toNum(line.tval), 0);
  const discountInfo = parseDiscount(discount, subtotal);
  const net = subtotal - discountInfo.amount;
  const cgst = (net * GST_RATE_PERCENT) / 100;
  const sgst = (net * GST_RATE_PERCENT) / 100;
  const total = net + cgst + sgst;
  return { subtotal, discountAmount: discountInfo.amount, net, cgst, sgst, total };
}

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const formatINR = (amount: unknown) => inr.format(toNum(amount));

const weight = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });

export const formatWeight = (value: unknown) => weight.format(toNum(value));
