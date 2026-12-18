import Link from "next/link";
import { BookOpen, FilePlus2, FileText, Package } from "lucide-react";

const sections = [
  {
    href: "/invoice-create",
    title: "New invoice",
    description: "Create a tax invoice or an estimate.",
    icon: FilePlus2,
    primary: true,
  },
  {
    href: "/invoices",
    title: "All invoices",
    description: "Search, view, edit and print saved invoices.",
    icon: FileText,
  },
  {
    href: "/inventory-home",
    title: "Inventory",
    description: "Products and stock.",
    icon: Package,
  },
  {
    href: "/cash-ledger",
    title: "Cash ledger",
    description: "Customers, orders and payments.",
    icon: BookOpen,
  },
];

export default function Page() {
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-semibold tracking-tight">Vaibhav Jewellers</h1>
      <p className="mt-1 text-sm text-muted-foreground">What would you like to do?</p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {sections.map(({ href, title, description, icon: Icon, primary }) => (
          <Link
            key={href}
            href={href}
            className={
              primary
                ? "flex items-start gap-4 rounded-xl border bg-primary p-5 text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
                : "flex items-start gap-4 rounded-xl border bg-card p-5 text-card-foreground shadow-sm transition-colors hover:bg-accent"
            }
          >
            <Icon className="mt-0.5 h-6 w-6 shrink-0" />
            <div>
              <div className="font-semibold">{title}</div>
              <div className={primary ? "text-sm opacity-80" : "text-sm text-muted-foreground"}>
                {description}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
