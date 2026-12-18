"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { collection, getDocs, orderBy, query } from "firebase/firestore";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Plus,
  Search,
  X,
} from "lucide-react";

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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { formatINR, toNum } from "@/lib/invoice-math";
import { describeFirebaseError, type FriendlyError } from "@/lib/firebase-errors";
import ViewInvoiceButton from "./invoice-list/ViewInvoiceButton";
import PrintInvoiceButton from "./invoice-list/PrintInvoiceButtons";
import DeleteInvoiceButton from "./invoice-list/DeleteInvoiceButton";
import EditInvoiceButton from "./invoice-list/EditInvoiceButton";

type SortKey = "date" | "invoiceNo" | "name" | "total" | "outstanding";

type Filters = {
  search: string;
  period: string; // "all" | "this-month" | "last-month" | "fy-2025" | "custom"
  from: string; // yyyy-MM-dd
  to: string; // yyyy-MM-dd
  type: string;
  status: "all" | "paid" | "outstanding";
  sortKey: SortKey;
  sortDir: "asc" | "desc";
  pageSize: number;
  page: number;
};

const DEFAULT_FILTERS: Filters = {
  search: "",
  period: "all",
  from: "",
  to: "",
  type: "all",
  status: "all",
  sortKey: "date",
  sortDir: "desc",
  pageSize: 25,
  page: 1,
};

const STORAGE_KEY = "invoice-list-filters";
const PAGE_SIZES = [10, 25, 50];

const toDate = (value: any): Date | null => {
  if (!value) return null;
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const dayKey = (date: Date) => format(date, "yyyy-MM-dd");

// Indian financial year: 1 April to 31 March.
const fyStartYear = (date: Date) =>
  date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;

const fyLabel = (startYear: number) =>
  `FY ${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;

// A date typed with the wrong year (e.g. 0024 or 2036) is easy to miss, and it
// pushes the invoice to the wrong end of the list.
const yearLooksWrong = (date: Date) => {
  const year = date.getFullYear();
  return year < 2000 || year > new Date().getFullYear() + 1;
};

function periodRange(period: string): { from: string; to: string } | null {
  const now = new Date();
  if (period === "this-month") {
    return {
      from: dayKey(new Date(now.getFullYear(), now.getMonth(), 1)),
      to: dayKey(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
    };
  }
  if (period === "last-month") {
    return {
      from: dayKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      to: dayKey(new Date(now.getFullYear(), now.getMonth(), 0)),
    };
  }
  if (period.startsWith("fy-")) {
    const start = Number(period.slice(3));
    return { from: `${start}-04-01`, to: `${start + 1}-03-31` };
  }
  return null;
}

function loadFilters(): Filters {
  try {
    const saved = window.sessionStorage.getItem(STORAGE_KEY);
    if (saved) return { ...DEFAULT_FILTERS, ...JSON.parse(saved) };
  } catch {
    // Storage can be unavailable (private mode); filters just don't persist.
  }
  return DEFAULT_FILTERS;
}

export function InvoicesPageComponent() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<FriendlyError | null>(null);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [restored, setRestored] = useState(false);

  // Restore the last search/filters so coming back from editing an invoice
  // lands on the same view.
  useEffect(() => {
    setFilters(loadFilters());
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored) return;
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(filters));
    } catch {
      // Ignore: see loadFilters.
    }
  }, [filters, restored]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const snapshot = await getDocs(
          query(collection(db, "invoice"), orderBy("invoiceDate", "desc"))
        );
        if (cancelled) return;
        setInvoices(
          snapshot.docs.map((d) => {
            const data: any = d.data();
            const date = toDate(data.invoiceDate);
            const total = toNum(data.totalAmt);
            const paid = toNum(data.payment);
            return {
              ...data,
              id: d.id,
              _date: date,
              _day: date ? dayKey(date) : "",
              _total: total,
              _paid: paid,
              _outstanding: total - paid,
              _search: [data.name, data.invoiceNo, data.phone]
                .map((v) => String(v ?? "").toLowerCase())
                .join(" \n "),
            };
          })
        );
      } catch (error) {
        if (cancelled) return;
        console.error("Error fetching invoices:", error);
        setLoadError(describeFirebaseError(error));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Changing any filter goes back to the first page.
  const update = (patch: Partial<Filters>) =>
    setFilters((prev) => ({ ...prev, page: 1, ...patch }));

  const setPeriod = (period: string) => {
    const range = periodRange(period);
    update({ period, from: range?.from ?? "", to: range?.to ?? "" });
  };

  const toggleSort = (key: SortKey) =>
    update(
      filters.sortKey === key
        ? { sortDir: filters.sortDir === "asc" ? "desc" : "asc" }
        : { sortKey: key, sortDir: key === "name" ? "asc" : "desc" }
    );

  const invoiceTypes = useMemo(
    () =>
      Array.from(
        new Set(invoices.map((i) => String(i.invoiceType || "")).filter(Boolean))
      ).sort(),
    [invoices]
  );

  const financialYears = useMemo(() => {
    const years = new Set<number>();
    for (const invoice of invoices) {
      if (invoice._date && !yearLooksWrong(invoice._date)) {
        years.add(fyStartYear(invoice._date));
      }
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [invoices]);

  const filtered = useMemo(() => {
    const term = filters.search.trim().toLowerCase();
    const rows = invoices.filter((invoice) => {
      if (term && !invoice._search.includes(term)) return false;
      if (filters.from && (!invoice._day || invoice._day < filters.from)) return false;
      if (filters.to && (!invoice._day || invoice._day > filters.to)) return false;
      if (filters.type !== "all" && invoice.invoiceType !== filters.type) return false;
      if (filters.status === "paid" && invoice._outstanding > 0.005) return false;
      if (filters.status === "outstanding" && invoice._outstanding <= 0.005) return false;
      return true;
    });

    const direction = filters.sortDir === "asc" ? 1 : -1;
    const value = (invoice: any) => {
      switch (filters.sortKey) {
        case "invoiceNo":
          return toNum(invoice.invoiceNo);
        case "name":
          return String(invoice.name ?? "").toLowerCase();
        case "total":
          return invoice._total;
        case "outstanding":
          return invoice._outstanding;
        default:
          return invoice._date ? invoice._date.getTime() : 0;
      }
    };
    return rows.sort((a, b) => {
      const av = value(a);
      const bv = value(b);
      if (av < bv) return -1 * direction;
      if (av > bv) return 1 * direction;
      return 0;
    });
  }, [invoices, filters]);

  const summary = useMemo(
    () =>
      filtered.reduce(
        (acc, invoice) => {
          acc.total += invoice._total;
          acc.paid += invoice._paid;
          acc.outstanding += invoice._outstanding;
          return acc;
        },
        { total: 0, paid: 0, outstanding: 0 }
      ),
    [filtered]
  );

  const pageCount = Math.max(1, Math.ceil(filtered.length / filters.pageSize));
  const page = Math.min(filters.page, pageCount);
  const pageRows = filtered.slice((page - 1) * filters.pageSize, page * filters.pageSize);
  const firstRow = filtered.length === 0 ? 0 : (page - 1) * filters.pageSize + 1;
  const lastRow = Math.min(page * filters.pageSize, filtered.length);

  const hasActiveFilters =
    filters.search.trim() !== "" ||
    filters.from !== "" ||
    filters.to !== "" ||
    filters.type !== "all" ||
    filters.status !== "all";

  const clearFilters = () =>
    setFilters((prev) => ({
      ...DEFAULT_FILTERS,
      sortKey: prev.sortKey,
      sortDir: prev.sortDir,
      pageSize: prev.pageSize,
    }));

  const handleInvoiceDeleted = (deletedInvoiceId: string) =>
    setInvoices((prev) => prev.filter((invoice) => invoice.id !== deletedInvoiceId));

  const SortHeader = ({
    label,
    sortKey,
    align = "left",
  }: {
    label: string;
    sortKey: SortKey;
    align?: "left" | "right";
  }) => {
    const active = filters.sortKey === sortKey;
    const Icon = !active ? ArrowUpDown : filters.sortDir === "asc" ? ArrowUp : ArrowDown;
    return (
      <TableHead
        className={cn("h-9 text-xs", align === "right" && "text-right")}
        aria-sort={
          active ? (filters.sortDir === "asc" ? "ascending" : "descending") : "none"
        }
      >
        <button
          type="button"
          onClick={() => toggleSort(sortKey)}
          className={cn(
            "inline-flex items-center gap-1 hover:text-foreground",
            active && "font-semibold text-foreground"
          )}
        >
          {label}
          <Icon className={cn("h-3 w-3", !active && "opacity-40")} />
        </button>
      </TableHead>
    );
  };

  return (
    <div className="mx-auto w-full max-w-[1500px]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Invoices</h1>
          <p className="text-sm text-muted-foreground">
            {isLoading
              ? "Loading…"
              : `${invoices.length.toLocaleString("en-IN")} invoices on record`}
          </p>
        </div>
        <Button asChild>
          <Link href="/invoice-create">
            <Plus /> New invoice
          </Link>
        </Button>
      </div>

      <Card className="shadow-sm">
        <CardContent className="space-y-4 p-4">
          {/* Filters */}
          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 md:grid-cols-4 xl:grid-cols-[minmax(0,2fr)_repeat(5,minmax(0,1fr))]">
            <div className="col-span-2 space-y-1 md:col-span-4 xl:col-span-1">
              <Label htmlFor="invoice-search" className="text-xs text-muted-foreground">
                Search
              </Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="invoice-search"
                  placeholder="Customer name, invoice no. or phone"
                  value={filters.search}
                  onChange={(e) => update({ search: e.target.value })}
                  className="pl-8"
                  autoComplete="off"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="filter-period" className="text-xs text-muted-foreground">
                Period
              </Label>
              <Select value={filters.period} onValueChange={setPeriod}>
                <SelectTrigger id="filter-period">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All time</SelectItem>
                  <SelectItem value="this-month">This month</SelectItem>
                  <SelectItem value="last-month">Last month</SelectItem>
                  {financialYears.map((year) => (
                    <SelectItem key={year} value={`fy-${year}`}>
                      {fyLabel(year)}
                    </SelectItem>
                  ))}
                  {filters.period === "custom" && (
                    <SelectItem value="custom">Custom dates</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="filter-from" className="text-xs text-muted-foreground">
                From
              </Label>
              <Input
                id="filter-from"
                type="date"
                value={filters.from}
                max={filters.to || undefined}
                onChange={(e) => update({ from: e.target.value, period: "custom" })}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="filter-to" className="text-xs text-muted-foreground">
                To
              </Label>
              <Input
                id="filter-to"
                type="date"
                value={filters.to}
                min={filters.from || undefined}
                onChange={(e) => update({ to: e.target.value, period: "custom" })}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="filter-type" className="text-xs text-muted-foreground">
                Invoice type
              </Label>
              <Select value={filters.type} onValueChange={(type) => update({ type })}>
                <SelectTrigger id="filter-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {invoiceTypes.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="filter-status" className="text-xs text-muted-foreground">
                Payment
              </Label>
              <Select
                value={filters.status}
                onValueChange={(status) => update({ status: status as Filters["status"] })}
              >
                <SelectTrigger id="filter-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="paid">Paid in full</SelectItem>
                  <SelectItem value="outstanding">Outstanding</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Totals for whatever is currently matched */}
          {!loadError && !isLoading && (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
              <span data-testid="match-count">
                <span className="font-semibold tabular-nums">
                  {filtered.length.toLocaleString("en-IN")}
                </span>{" "}
                <span className="text-muted-foreground">
                  {hasActiveFilters ? "matching" : "invoices"}
                </span>
              </span>
              <span>
                <span className="text-muted-foreground">Billed </span>
                <span className="font-semibold tabular-nums" data-testid="sum-billed">
                  {formatINR(summary.total)}
                </span>
              </span>
              <span>
                <span className="text-muted-foreground">Received </span>
                <span className="font-semibold tabular-nums">{formatINR(summary.paid)}</span>
              </span>
              <span>
                <span className="text-muted-foreground">Outstanding </span>
                <span
                  className={cn(
                    "font-semibold tabular-nums",
                    summary.outstanding > 0.005 && "text-red-600"
                  )}
                  data-testid="sum-outstanding-list"
                >
                  {formatINR(summary.outstanding)}
                </span>
              </span>
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="ml-auto h-7"
                  onClick={clearFilters}
                >
                  <X /> Clear filters
                </Button>
              )}
            </div>
          )}

          {/* Results */}
          {isLoading ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Loading invoices…
            </p>
          ) : loadError ? (
            <div
              className="flex gap-3 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
              role="alert"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">
                  Couldn&apos;t load invoices: {loadError.title}
                </p>
                <p>{loadError.detail}</p>
                <p className="mt-1 text-xs opacity-80">({loadError.code})</p>
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {hasActiveFilters
                ? "No invoices match these filters."
                : "No invoices yet. Create the first one to get started."}
            </p>
          ) : (
            <div className="overflow-hidden rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/60 hover:bg-muted/60">
                    <SortHeader label="Invoice no." sortKey="invoiceNo" />
                    <SortHeader label="Date" sortKey="date" />
                    <SortHeader label="Customer" sortKey="name" />
                    <TableHead className="h-9 text-xs">Phone</TableHead>
                    <TableHead className="h-9 text-xs">Type</TableHead>
                    <SortHeader label="Total" sortKey="total" align="right" />
                    <TableHead className="h-9 text-right text-xs">Received</TableHead>
                    <SortHeader label="Outstanding" sortKey="outstanding" align="right" />
                    <TableHead className="h-9 text-xs">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageRows.map((invoice) => (
                    <TableRow key={invoice.id} className="tabular-nums">
                      <TableCell className="py-2 font-medium">
                        {toNum(invoice.invoiceNo) ? invoice.invoiceNo : "—"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap py-2">
                        {invoice._date ? (
                          <span
                            className={cn(
                              yearLooksWrong(invoice._date) &&
                                "rounded bg-amber-100 px-1 text-amber-900 dark:bg-amber-950 dark:text-amber-300"
                            )}
                            title={
                              yearLooksWrong(invoice._date)
                                ? "This year looks like a typo. Edit the invoice to correct the date."
                                : undefined
                            }
                          >
                            {format(invoice._date, "dd-MM-yyyy")}
                          </span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="py-2">{invoice.name}</TableCell>
                      <TableCell className="whitespace-nowrap py-2 text-muted-foreground">
                        {invoice.phone}
                      </TableCell>
                      <TableCell className="whitespace-nowrap py-2 text-xs text-muted-foreground">
                        {invoice.invoiceType}
                      </TableCell>
                      <TableCell className="py-2 text-right">
                        {formatINR(invoice._total)}
                      </TableCell>
                      <TableCell className="py-2 text-right">
                        {formatINR(invoice._paid)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "py-2 text-right",
                          invoice._outstanding > 0.005
                            ? "font-medium text-red-600"
                            : "text-muted-foreground"
                        )}
                      >
                        {formatINR(invoice._outstanding)}
                      </TableCell>
                      <TableCell className="py-1.5">
                        <div className="flex gap-1.5">
                          <ViewInvoiceButton
                            invoiceData={invoice}
                            invoiceDate={invoice._date}
                            products={invoice.productTable ?? []}
                          />
                          <EditInvoiceButton currentInvoice={invoice} />
                          <PrintInvoiceButton
                            invoiceData={invoice}
                            invoiceDate={invoice._date}
                            products={invoice.productTable ?? []}
                          />
                          <DeleteInvoiceButton
                            invoices={invoices}
                            invoice={invoice}
                            setInvoices={setInvoices}
                            onDelete={handleInvoiceDeleted}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Pagination */}
          {!isLoading && !loadError && filtered.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <span className="text-muted-foreground" data-testid="page-range">
                Showing {firstRow}–{lastRow} of {filtered.length.toLocaleString("en-IN")}
              </span>
              <div className="flex items-center gap-2">
                <Label htmlFor="page-size" className="text-xs text-muted-foreground">
                  Rows
                </Label>
                <Select
                  value={String(filters.pageSize)}
                  onValueChange={(size) => update({ pageSize: Number(size) })}
                >
                  <SelectTrigger id="page-size" className="h-8 w-[72px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAGE_SIZES.map((size) => (
                      <SelectItem key={size} value={String(size)}>
                        {size}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setFilters((prev) => ({ ...prev, page: page - 1 }))}
                  disabled={page <= 1}
                >
                  Previous
                </Button>
                <span className="tabular-nums text-muted-foreground">
                  Page {page} of {pageCount}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setFilters((prev) => ({ ...prev, page: page + 1 }))}
                  disabled={page >= pageCount}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default InvoicesPageComponent;
