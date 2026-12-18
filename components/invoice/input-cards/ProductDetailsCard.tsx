"use client";

import React, { useMemo, useRef, useState } from "react";
import { CornerDownLeft, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  calcLine,
  formatINR,
  formatWeight,
  toNum,
  type InvoiceLine,
} from "@/lib/invoice-math";

// The entry row keeps what was typed as text so a field can be empty and
// decimals such as "12.50" survive while typing.
export type DraftLine = {
  pd: string;
  hsn: string;
  pcs: string;
  gr: string;
  net: string;
  rate: string;
  lbr: string;
  huid: string;
  ochrg: string;
};

export const emptyDraft: DraftLine = {
  pd: "",
  hsn: "",
  pcs: "",
  gr: "",
  net: "",
  rate: "",
  lbr: "",
  huid: "",
  ochrg: "",
};

export const isDraftEmpty = (draft: DraftLine) =>
  Object.values(draft).every((value) => String(value).trim() === "");

const asText = (value: unknown) =>
  value === undefined || value === null || value === 0 || value === "0"
    ? ""
    : String(value);

type Props = {
  products: InvoiceLine[];
  setProducts: (lines: InvoiceLine[]) => void;
  draft: DraftLine;
  setDraft: React.Dispatch<React.SetStateAction<DraftLine>>;
  error?: string | null;
  clearError?: () => void;
};

const numberFields: Array<{
  key: keyof DraftLine;
  label: string;
  placeholder: string;
}> = [
  { key: "pcs", label: "Pcs", placeholder: "0" },
  { key: "gr", label: "Gross Wt", placeholder: "0.000" },
  { key: "net", label: "Net Wt", placeholder: "0.000" },
  { key: "rate", label: "Rate", placeholder: "0" },
  { key: "lbr", label: "Labour", placeholder: "0" },
  { key: "huid", label: "HUID", placeholder: "0" },
  { key: "ochrg", label: "Other Chrg", placeholder: "0" },
];

const ProductDetailsCard = ({
  products,
  setProducts,
  draft,
  setDraft,
  error,
  clearError,
}: Props) => {
  const [editingId, setEditingId] = useState<InvoiceLine["id"] | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  // Net weight follows gross weight until someone types a different net weight.
  const [netTouched, setNetTouched] = useState(false);
  const descriptionRef = useRef<HTMLInputElement>(null);

  const draftCalc = useMemo(() => calcLine(draft), [draft]);

  const columnTotals = useMemo(
    () => ({
      pcs: products.reduce((sum, p) => sum + toNum(p.pcs), 0),
      gr: products.reduce((sum, p) => sum + toNum(p.gr), 0),
      net: products.reduce((sum, p) => sum + toNum(p.net), 0),
      tval: products.reduce((sum, p) => sum + toNum(p.tval), 0),
    }),
    [products]
  );

  const setField = (key: keyof DraftLine, value: string) => {
    setDraftError(null);
    setDraft((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "gr" && !netTouched) next.net = value;
      return next;
    });
    if (key === "net") setNetTouched(true);
  };

  const resetDraft = () => {
    setDraft(emptyDraft);
    setEditingId(null);
    setNetTouched(false);
    setDraftError(null);
  };

  const commitDraft = () => {
    if (!draft.pd.trim()) {
      setDraftError("Enter a product description.");
      descriptionRef.current?.focus();
      return;
    }
    const { amt, tval } = draftCalc;
    if (tval === 0) {
      setDraftError(
        "This item totals ₹0. Enter net weight and rate, or a charge."
      );
      return;
    }

    const base = {
      pd: draft.pd.trim(),
      hsn: draft.hsn.trim(),
      pcs: toNum(draft.pcs),
      gr: toNum(draft.gr),
      net: toNum(draft.net),
      rate: toNum(draft.rate),
      amt,
      lbr: toNum(draft.lbr),
      huid: toNum(draft.huid),
      ochrg: toNum(draft.ochrg),
      tval,
    };

    if (editingId !== null) {
      setProducts(
        products.map((p) => (p.id === editingId ? { ...p, ...base } : p))
      );
    } else {
      const id = Date.now();
      setProducts([...products, { ...base, id, sno: products.length + 1 }]);
    }

    clearError?.();
    resetDraft();
    descriptionRef.current?.focus();
  };

  const startEdit = (line: InvoiceLine) => {
    setEditingId(line.id);
    setNetTouched(true);
    setDraftError(null);
    setDraft({
      pd: line.pd ?? "",
      hsn: line.hsn ?? "",
      pcs: asText(line.pcs),
      gr: asText(line.gr),
      net: asText(line.net),
      rate: asText(line.rate),
      lbr: asText(line.lbr),
      huid: asText(line.huid),
      ochrg: asText(line.ochrg),
    });
    descriptionRef.current?.focus();
  };

  const removeLine = (id: InvoiceLine["id"]) => {
    setProducts(products.filter((p) => p.id !== id));
    if (editingId === id) resetDraft();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commitDraft();
    } else if (event.key === "Escape" && editingId !== null) {
      event.preventDefault();
      resetDraft();
    }
  };

  return (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 p-4 pb-3">
        <CardTitle className="text-base">Items</CardTitle>
        <span className="text-xs text-muted-foreground">
          {products.length === 0
            ? "No items yet"
            : `${products.length} item${products.length === 1 ? "" : "s"}`}
        </span>
      </CardHeader>

      <CardContent className="space-y-4 p-4 pt-0">
        {/* Entry row */}
        <div
          className={cn(
            "rounded-lg border bg-muted/40 p-3",
            editingId !== null && "border-amber-400 bg-amber-50/60 dark:bg-amber-950/20"
          )}
        >
          {editingId !== null && (
            <p className="mb-2 text-xs font-medium text-amber-700 dark:text-amber-400">
              Editing an item — press Enter to save it, Esc to cancel.
            </p>
          )}

          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:grid-cols-4 lg:grid-cols-6">
            <div className="col-span-2 space-y-1">
              <Label htmlFor="item_pd" className="text-xs text-muted-foreground">
                Product description
              </Label>
              <Input
                id="item_pd"
                ref={descriptionRef}
                placeholder="e.g. Gold chain 22K"
                value={draft.pd}
                onChange={(e) => setField("pd", e.target.value)}
                onKeyDown={onKeyDown}
                className="bg-background"
                autoComplete="off"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="item_hsn" className="text-xs text-muted-foreground">
                HSN code
              </Label>
              <Input
                id="item_hsn"
                placeholder="HSN"
                value={draft.hsn}
                onChange={(e) => setField("hsn", e.target.value)}
                onKeyDown={onKeyDown}
                className="bg-background"
                autoComplete="off"
              />
            </div>

            {numberFields.slice(0, 4).map((field) => (
              <NumberField
                key={field.key}
                id={`item_${field.key}`}
                label={field.label}
                placeholder={field.placeholder}
                value={draft[field.key]}
                onChange={(value) => setField(field.key, value)}
                onKeyDown={onKeyDown}
              />
            ))}

            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Amount</Label>
              <div
                className="flex h-9 items-center justify-end rounded-md border border-dashed bg-muted px-3 text-sm tabular-nums text-muted-foreground"
                title="Rate × Net Wt"
                data-testid="draft-amount"
              >
                {formatINR(draftCalc.amt)}
              </div>
            </div>

            {numberFields.slice(4).map((field) => (
              <NumberField
                key={field.key}
                id={`item_${field.key}`}
                label={field.label}
                placeholder={field.placeholder}
                value={draft[field.key]}
                onChange={(value) => setField(field.key, value)}
                onKeyDown={onKeyDown}
              />
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p
              className={cn(
                "min-h-5 text-xs",
                draftError ? "font-medium text-red-600" : "text-muted-foreground"
              )}
              role={draftError ? "alert" : undefined}
            >
              {draftError ??
                "Amount = Rate × Net Wt. Net Wt copies Gross Wt until you change it."}
            </p>

            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Item total
                </div>
                <div
                  className="text-base font-semibold tabular-nums"
                  data-testid="draft-total"
                >
                  {formatINR(draftCalc.tval)}
                </div>
              </div>
              {(editingId !== null || !isDraftEmpty(draft)) && (
                <Button type="button" variant="ghost" size="sm" onClick={resetDraft}>
                  <X />
                  {editingId !== null ? "Cancel" : "Clear"}
                </Button>
              )}
              <Button type="button" onClick={commitDraft} data-testid="add-item">
                {editingId !== null ? <CornerDownLeft /> : <Plus />}
                {editingId !== null ? "Save item" : "Add item"}
              </Button>
            </div>
          </div>
        </div>

        {/* Added items */}
        {products.length === 0 ? (
          <div
            className={cn(
              "rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground",
              error && "border-red-400 text-red-600"
            )}
            role={error ? "alert" : undefined}
          >
            {error ?? "Fill in the row above and press Enter to add the first item."}
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/60 hover:bg-muted/60">
                  <TableHead className="h-9 w-8 text-xs">#</TableHead>
                  <TableHead className="h-9 min-w-40 text-xs">Description</TableHead>
                  <TableHead className="h-9 text-xs">HSN</TableHead>
                  <TableHead className="h-9 text-right text-xs">Pcs</TableHead>
                  <TableHead className="h-9 text-right text-xs">Gross</TableHead>
                  <TableHead className="h-9 text-right text-xs">Net</TableHead>
                  <TableHead className="h-9 text-right text-xs">Rate</TableHead>
                  <TableHead className="h-9 text-right text-xs">Amount</TableHead>
                  <TableHead className="h-9 text-right text-xs">Labour</TableHead>
                  <TableHead className="h-9 text-right text-xs">HUID</TableHead>
                  <TableHead className="h-9 text-right text-xs">Other</TableHead>
                  <TableHead className="h-9 text-right text-xs">Total</TableHead>
                  <TableHead className="h-9 w-20 text-xs" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((line, index) => (
                  <TableRow
                    key={String(line.id)}
                    className={cn(
                      "tabular-nums",
                      editingId === line.id &&
                        "bg-amber-50 hover:bg-amber-50 dark:bg-amber-950/30 dark:hover:bg-amber-950/30"
                    )}
                  >
                    <TableCell className="py-2 text-muted-foreground">{index + 1}</TableCell>
                    <TableCell className="py-2 font-medium">{line.pd}</TableCell>
                    <TableCell className="py-2">{line.hsn}</TableCell>
                    <TableCell className="py-2 text-right">{toNum(line.pcs) || ""}</TableCell>
                    <TableCell className="py-2 text-right">{formatWeight(line.gr)}</TableCell>
                    <TableCell className="py-2 text-right">{formatWeight(line.net)}</TableCell>
                    <TableCell className="py-2 text-right">{formatINR(line.rate)}</TableCell>
                    <TableCell className="py-2 text-right">{formatINR(line.amt)}</TableCell>
                    <TableCell className="py-2 text-right">{formatINR(line.lbr)}</TableCell>
                    <TableCell className="py-2 text-right">{formatINR(line.huid)}</TableCell>
                    <TableCell className="py-2 text-right">{formatINR(line.ochrg)}</TableCell>
                    <TableCell className="py-2 text-right font-semibold">
                      {formatINR(line.tval)}
                    </TableCell>
                    <TableCell className="py-1">
                      <div className="flex justify-end gap-0.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => startEdit(line)}
                          aria-label={`Edit ${line.pd}`}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40"
                          onClick={() => removeLine(line.id)}
                          aria-label={`Remove ${line.pd}`}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow className="tabular-nums hover:bg-transparent">
                  <TableCell colSpan={3} className="py-2 text-xs uppercase tracking-wide text-muted-foreground">
                    Totals
                  </TableCell>
                  <TableCell className="py-2 text-right">{columnTotals.pcs || ""}</TableCell>
                  <TableCell className="py-2 text-right">{formatWeight(columnTotals.gr)}</TableCell>
                  <TableCell className="py-2 text-right">{formatWeight(columnTotals.net)}</TableCell>
                  <TableCell colSpan={5} />
                  <TableCell className="py-2 text-right font-semibold" data-testid="items-total">
                    {formatINR(columnTotals.tval)}
                  </TableCell>
                  <TableCell />
                </TableRow>
              </TableFooter>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

function NumberField({
  id,
  label,
  placeholder,
  value,
  onChange,
  onKeyDown,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        step="any"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        onFocus={(e) => e.target.select()}
        // Stops the mouse wheel from silently changing a weight or rate.
        onWheel={(e) => e.currentTarget.blur()}
        className="bg-background text-right tabular-nums"
      />
    </div>
  );
}

export default ProductDetailsCard;
