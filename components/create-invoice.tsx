"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  updateDoc,
} from "firebase/firestore";
import { AlertTriangle, ArrowLeft, Eye, Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { db } from "../firebase";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import InvoiceDialog from "@/layout/InvoiceDialog";
import { AddDatePicker } from "./invoice/AddDatePicker";
import PersonalInformationCard from "./invoice/input-cards/PersonalInformationCard";
import ProductDetailsCard, {
  emptyDraft,
  isDraftEmpty,
  type DraftLine,
} from "./invoice/input-cards/ProductDetailsCard";
import BillingCard from "./invoice/input-cards/BillingCard";
import NotesCard from "./invoice/input-cards/NotesCard";
import { calcTotals, toNum, type InvoiceLine } from "@/lib/invoice-math";
import { describeFirebaseError, type FriendlyError } from "@/lib/firebase-errors";

const INVOICE_TYPES = [
  "Gold Tax Invoice",
  "Silver Tax Invoice",
  "Tax Invoice",
  "ESTIMATE",
];

const invoiceDataInitialObject = {
  id: "",
  invoiceNo: "",
  invoiceType: "ESTIMATE",
  name: "",
  phone: "",
  gstin: "",
  pan: "",
  address: "",
  discount: 0,
  netAmt: 0,
  cgst: 0,
  sgst: 0,
  totalAmt: 0,
  payment: 0,
  outstanding: 0,
  note: "",
  invoiceDate: new Date(),
};

const toDate = (value: any): Date => {
  if (!value) return new Date();
  return typeof value.toDate === "function" ? value.toDate() : value;
};

// Older invoices were saved without row ids; the form needs one per row to
// edit or remove the right line.
const withRowIds = (lines: any[] = []): InvoiceLine[] =>
  lines.map((line, index) => ({
    ...line,
    id: line?.id ?? `row-${index}`,
  }));

const blankIfZero = (value: unknown) =>
  value === undefined || value === null || value === 0 || value === "0"
    ? ""
    : String(value);

export function CreateInvoiceComponent({
  invoiceDataState = invoiceDataInitialObject,
  productDataState = [],
  isUpdate = false,
}: {
  invoiceDataState?: any;
  productDataState?: any[];
  isUpdate?: boolean;
}) {
  const router = useRouter();

  const [invoiceData, setInvoiceData] = useState<any>(invoiceDataState);
  const [invoiceDate, setInvoiceDate] = useState<Date>(() =>
    toDate(invoiceDataState?.invoiceDate)
  );
  const [products, setProducts] = useState<InvoiceLine[]>(() =>
    withRowIds(productDataState)
  );
  const [draft, setDraft] = useState<DraftLine>(emptyDraft);
  const [discount, setDiscount] = useState<string>(
    blankIfZero(invoiceDataState?.discount)
  );
  const [payment, setPayment] = useState<string>(
    blankIfZero(invoiceDataState?.payment)
  );

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<FriendlyError | null>(null);
  const [dbError, setDbError] = useState<FriendlyError | null>(null);
  const [itemsError, setItemsError] = useState<string | null>(null);
  const [invoiceNoError, setInvoiceNoError] = useState<string | null>(null);
  const [lastInvoiceNo, setLastInvoiceNo] = useState<number | null>(null);

  const totals = useMemo(() => calcTotals(products, discount), [products, discount]);

  // What gets written to Firestore. Field names and formats are unchanged from
  // earlier versions so existing invoices, the list and the print layout keep
  // working.
  const payload = useMemo(
    () => ({
      invoiceType: invoiceData.invoiceType || "",
      address: invoiceData.address || "",
      cgst: totals.cgst.toFixed(2),
      sgst: totals.sgst.toFixed(2),
      discount: discount.trim() || 0,
      gstin: invoiceData.gstin || "",
      invoiceDate,
      invoiceNo: invoiceData.invoiceNo || 0,
      name: (invoiceData.name || "").trim() || "NO NAME GIVEN",
      phone: invoiceData.phone || "",
      netAmt: totals.net.toFixed(2),
      pan: invoiceData.pan || "",
      payment: toNum(payment),
      totalAmt: totals.total.toFixed(2),
      productTable: products,
      note: invoiceData.note || "",
    }),
    [invoiceData, invoiceDate, products, discount, payment, totals]
  );

  // Warn before leaving with unsaved work.
  const snapshot = useMemo(
    () => JSON.stringify({ ...payload, draft }),
    [payload, draft]
  );
  const initialSnapshot = useRef(snapshot);
  const savedRef = useRef(false);
  const isDirty = snapshot !== initialSnapshot.current;

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (isDirty && !savedRef.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  // On a new invoice, look up the most recent invoice numbers. This doubles as
  // an early check that the database is reachable, so a problem shows up
  // before the whole invoice has been typed in.
  useEffect(() => {
    if (isUpdate) return;
    let cancelled = false;
    (async () => {
      try {
        const recent = await getDocs(
          query(collection(db, "invoice"), orderBy("invoiceDate", "desc"), limit(10))
        );
        if (cancelled) return;
        const numbers = recent.docs
          .map((d) => Number(d.data().invoiceNo))
          .filter((n) => Number.isFinite(n) && n > 0);
        setLastInvoiceNo(numbers.length ? Math.max(...numbers) : null);
        setDbError(null);
      } catch (error) {
        if (cancelled) return;
        console.error("Could not read recent invoices:", error);
        setDbError(describeFirebaseError(error));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isUpdate]);

  const validate = () => {
    let ok = true;

    if (!isDraftEmpty(draft)) {
      toast.error("There's an item you haven't added", {
        description: "Press “Add item” to include it, or clear it, then save.",
      });
      ok = false;
    }
    if (products.length === 0) {
      setItemsError("Add at least one item before saving.");
      ok = false;
    }
    const isEstimate = invoiceData.invoiceType === "ESTIMATE";
    if (!isEstimate && !String(invoiceData.invoiceNo ?? "").trim()) {
      setInvoiceNoError("Tax invoices need an invoice number.");
      ok = false;
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      toast.error("You're offline", {
        description: "Reconnect to the internet, then save the invoice.",
      });
      ok = false;
    }
    return ok;
  };

  const saveInvoice = async () => {
    if (saving) return;
    setSaveError(null);
    if (!validate()) return;

    setSaving(true);
    try {
      if (isUpdate) {
        await updateDoc(doc(db, "invoice", invoiceData.id), payload);
      } else {
        await addDoc(collection(db, "invoice"), payload);
      }
      savedRef.current = true;
      toast.success(isUpdate ? "Invoice updated" : "Invoice saved", {
        description: payload.invoiceNo
          ? `#${payload.invoiceNo} · ${payload.name}`
          : payload.name,
      });
      router.push("/invoices");
    } catch (error) {
      console.error("Error saving invoice:", error);
      const friendly = describeFirebaseError(error);
      setSaveError(friendly);
      toast.error("Invoice not saved", { description: friendly.title });
    } finally {
      setSaving(false);
    }
  };

  const previewData = {
    ...invoiceData,
    ...payload,
    name: invoiceData.name || "",
    invoiceNo: invoiceData.invoiceNo || "",
  };
  const nextInvoiceNo = lastInvoiceNo !== null ? lastInvoiceNo + 1 : null;

  return (
    <div className="mx-auto w-full max-w-[1500px]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/invoices"
            className="mb-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3 w-3" /> All invoices
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">
            {isUpdate
              ? `Edit invoice${invoiceData.invoiceNo ? ` #${invoiceData.invoiceNo}` : ""}`
              : "New invoice"}
          </h1>
        </div>
      </div>

      {dbError && (
        <div
          className="mb-4 flex gap-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
          role="alert"
          data-testid="db-error"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">{dbError.title}</p>
            <p>{dbError.detail}</p>
            <p className="mt-1 text-xs opacity-80">
              You can fill in the form, but saving will fail until this is fixed. (
              {dbError.code})
            </p>
          </div>
        </div>
      )}

      <form
        className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]"
        onSubmit={(e) => e.preventDefault()}
        noValidate
      >
        <div className="min-w-0 space-y-4">
          {/* Invoice details */}
          <Card className="shadow-sm">
            <CardContent className="grid grid-cols-1 gap-x-3 gap-y-2.5 p-4 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="invoiceNo" className="text-xs text-muted-foreground">
                  Invoice no.
                </Label>
                <Input
                  id="invoiceNo"
                  type="number"
                  inputMode="numeric"
                  placeholder="Invoice number"
                  value={invoiceData.invoiceNo ?? ""}
                  onChange={(e) => {
                    setInvoiceNoError(null);
                    setInvoiceData({ ...invoiceData, invoiceNo: e.target.value });
                  }}
                  onWheel={(e) => e.currentTarget.blur()}
                  aria-invalid={!!invoiceNoError}
                  className={invoiceNoError ? "border-red-500" : undefined}
                />
                {invoiceNoError ? (
                  <p className="text-xs font-medium text-red-600" role="alert">
                    {invoiceNoError}
                  </p>
                ) : (
                  !isUpdate &&
                  nextInvoiceNo !== null &&
                  String(invoiceData.invoiceNo ?? "") !== String(nextInvoiceNo) && (
                    <p className="text-xs text-muted-foreground">
                      Last used #{lastInvoiceNo}.{" "}
                      <button
                        type="button"
                        className="font-medium text-foreground underline underline-offset-2"
                        onClick={() =>
                          setInvoiceData({
                            ...invoiceData,
                            invoiceNo: String(nextInvoiceNo),
                          })
                        }
                      >
                        Use #{nextInvoiceNo}
                      </button>
                    </p>
                  )
                )}
              </div>

              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Invoice date</Label>
                <AddDatePicker
                  selectedDate={invoiceDate}
                  setSelectedDate={(date: Date | undefined) => {
                    // Clicking the selected day again un-selects it; keep the date.
                    if (date) setInvoiceDate(date);
                  }}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="invoiceType" className="text-xs text-muted-foreground">
                  Invoice type
                </Label>
                <Select
                  value={invoiceData.invoiceType}
                  onValueChange={(value) => {
                    setInvoiceNoError(null);
                    setInvoiceData({ ...invoiceData, invoiceType: value });
                  }}
                >
                  <SelectTrigger id="invoiceType">
                    <SelectValue placeholder="Select invoice type" />
                  </SelectTrigger>
                  <SelectContent>
                    {INVOICE_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <PersonalInformationCard
            invoiceData={invoiceData}
            setInvoiceData={setInvoiceData}
          />

          <ProductDetailsCard
            products={products}
            setProducts={setProducts}
            draft={draft}
            setDraft={setDraft}
            error={itemsError}
            clearError={() => setItemsError(null)}
          />

          <NotesCard invoiceData={invoiceData} setInvoiceData={setInvoiceData} />
        </div>

        {/* Summary + actions stay in view while the items list grows */}
        <div className="xl:sticky xl:top-0">
          <BillingCard
            totals={totals}
            discount={discount}
            setDiscount={setDiscount}
            payment={payment}
            setPayment={setPayment}
          >
            {saveError && (
              <div
                className="rounded-md border border-red-300 bg-red-50 p-2.5 text-xs text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
                role="alert"
                data-testid="save-error"
              >
                <p className="font-semibold">{saveError.title}</p>
                <p>{saveError.detail}</p>
              </div>
            )}
            <Button
              type="button"
              className="h-10 w-full"
              onClick={saveInvoice}
              disabled={saving}
              data-testid="save-invoice"
            >
              {saving ? <Loader2 className="animate-spin" /> : <Save />}
              {saving
                ? "Saving…"
                : isUpdate
                  ? "Update invoice"
                  : "Save invoice"}
            </Button>
            <InvoiceDialog
              invoiceData={previewData}
              invoiceDate={invoiceDate}
              products={products}
              description="Review the invoice before saving."
              triggerButton={
                <Button type="button" variant="outline" className="w-full">
                  <Eye />
                  Preview
                </Button>
              }
            />
          </BillingCard>
        </div>
      </form>
    </div>
  );
}
