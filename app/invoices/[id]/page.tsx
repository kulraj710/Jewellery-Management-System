"use client";

import React from "react";
import Link from "next/link";
import { doc, getDoc } from "firebase/firestore";
import { AlertTriangle, Loader2 } from "lucide-react";
import { CreateInvoiceComponent } from "@/components/create-invoice";
import { Button } from "@/components/ui/button";
import { db } from "@/firebase";
import { describeFirebaseError, type FriendlyError } from "@/lib/firebase-errors";

type InvoicePageProps = {
  readonly params: Promise<{ readonly id: string }>;
};

export default function InvoicePage({ params }: InvoicePageProps) {
  const { id } = React.use(params);

  const [invoice, setInvoice] = React.useState<any>(null);
  const [error, setError] = React.useState<FriendlyError | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    setInvoice(null);
    setError(null);

    (async () => {
      try {
        const snapshot = await getDoc(doc(db, "invoice", id));
        if (cancelled) return;
        if (!snapshot.exists()) {
          setError(describeFirebaseError({ code: "not-found" }));
          return;
        }
        setInvoice({ id: snapshot.id, ...snapshot.data() });
      } catch (err) {
        if (cancelled) return;
        console.error("Error fetching invoice:", err);
        setError(describeFirebaseError(err));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [id]);

  if (error) {
    return (
      <div className="mx-auto max-w-xl">
        <div
          className="flex gap-3 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
          role="alert"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">{error.title}</p>
            <p>{error.detail}</p>
          </div>
        </div>
        <Button asChild variant="outline" className="mt-4">
          <Link href="/invoices">Back to invoices</Link>
        </Button>
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading invoice…
      </div>
    );
  }

  return (
    <CreateInvoiceComponent
      key={invoice.id}
      invoiceDataState={invoice}
      productDataState={invoice?.productTable}
      isUpdate={true}
    />
  );
}
