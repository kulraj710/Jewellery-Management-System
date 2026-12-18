"use client";

import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { GST_RATE_PERCENT, formatINR, toNum } from "@/lib/invoice-math";

type Totals = {
  subtotal: number;
  discountAmount: number;
  net: number;
  cgst: number;
  sgst: number;
  total: number;
};

type Props = {
  totals: Totals;
  discount: string;
  setDiscount: (value: string) => void;
  payment: string;
  setPayment: (value: string) => void;
  children?: React.ReactNode;
};

const Row = ({
  label,
  value,
  muted = false,
  testId,
}: {
  label: string;
  value: string;
  muted?: boolean;
  testId?: string;
}) => (
  <div className="flex items-center justify-between text-sm">
    <span className="text-muted-foreground">{label}</span>
    <span
      className={cn("tabular-nums", muted && "text-muted-foreground")}
      data-testid={testId}
    >
      {value}
    </span>
  </div>
);

const BillingCard = ({
  totals,
  discount,
  setDiscount,
  payment,
  setPayment,
  children,
}: Props) => {
  const outstanding = totals.total - toNum(payment);
  const hasItems = totals.subtotal !== 0;
  const isPercent = discount.trim().endsWith("%");

  return (
    <Card className="shadow-sm">
      <CardHeader className="p-4 pb-3">
        <CardTitle className="text-base">Bill summary</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 p-4 pt-0">
        <Row label="Items total" value={formatINR(totals.subtotal)} testId="sum-subtotal" />

        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="discount" className="text-sm font-normal text-muted-foreground">
            Discount
          </Label>
          <div className="flex items-center gap-2">
            {isPercent && totals.discountAmount !== 0 && (
              <span className="text-xs tabular-nums text-muted-foreground">
                −{formatINR(totals.discountAmount)}
              </span>
            )}
            <Input
              id="discount"
              placeholder="500 or 5%"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
              onFocus={(e) => e.target.select()}
              className="h-8 w-28 text-right tabular-nums"
              inputMode="decimal"
              autoComplete="off"
            />
          </div>
        </div>

        <div className="space-y-2 border-t pt-3">
          <Row label="Net amount" value={formatINR(totals.net)} testId="sum-net" />
          <Row
            label={`CGST (${GST_RATE_PERCENT}%)`}
            value={formatINR(totals.cgst)}
            muted
            testId="sum-cgst"
          />
          <Row
            label={`SGST (${GST_RATE_PERCENT}%)`}
            value={formatINR(totals.sgst)}
            muted
            testId="sum-sgst"
          />
        </div>

        <div className="flex items-baseline justify-between rounded-lg bg-primary px-3 py-2.5 text-primary-foreground">
          <span className="text-sm font-medium">Total</span>
          <span className="text-xl font-semibold tabular-nums" data-testid="sum-total">
            {formatINR(totals.total)}
          </span>
        </div>

        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="payment" className="text-sm font-normal text-muted-foreground">
              Payment received
            </Label>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-2 text-xs"
                disabled={!hasItems}
                onClick={() => setPayment(totals.total.toFixed(2))}
              >
                Full
              </Button>
              <Input
                id="payment"
                type="number"
                inputMode="decimal"
                step="any"
                placeholder="0"
                value={payment}
                onChange={(e) => setPayment(e.target.value)}
                onFocus={(e) => e.target.select()}
                onWheel={(e) => e.currentTarget.blur()}
                className="h-8 w-28 text-right tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">
              {outstanding < -0.005 ? "Excess paid" : "Outstanding"}
            </span>
            <span
              className={cn(
                "font-semibold tabular-nums",
                Math.abs(outstanding) < 0.005
                  ? "text-emerald-600"
                  : outstanding > 0
                    ? "text-red-600"
                    : "text-amber-600"
              )}
              data-testid="sum-outstanding"
            >
              {hasItems && Math.abs(outstanding) < 0.005
                ? "Paid in full"
                : formatINR(Math.abs(outstanding))}
            </span>
          </div>
        </div>

        {children && <div className="space-y-2 border-t pt-3">{children}</div>}
      </CardContent>
    </Card>
  );
};

export default BillingCard;
