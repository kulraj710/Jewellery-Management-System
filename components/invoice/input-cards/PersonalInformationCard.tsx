import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface Props {
  invoiceData: any;
  setInvoiceData: any;
}

const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;
const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

const PersonalInformationCard = ({ invoiceData, setInvoiceData }: Props) => {
  const update = (field: string, value: string) =>
    setInvoiceData({ ...invoiceData, [field]: value });

  const gstin = String(invoiceData.gstin ?? "");
  const pan = String(invoiceData.pan ?? "");
  const gstinLooksWrong = gstin.length > 0 && !GSTIN_PATTERN.test(gstin);
  const panLooksWrong = pan.length > 0 && !PAN_PATTERN.test(pan);

  return (
    <Card className="shadow-sm">
      <CardHeader className="p-4 pb-3">
        <CardTitle className="text-base">Customer</CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-x-3 gap-y-2.5 p-4 pt-0 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1 lg:col-span-2">
          <Label htmlFor="fullName" className="text-xs text-muted-foreground">
            Full name
          </Label>
          <Input
            id="fullName"
            placeholder="Customer name"
            value={invoiceData.name ?? ""}
            onChange={(e) => update("name", e.target.value)}
            autoComplete="off"
          />
        </div>
        <div className="space-y-1 lg:col-span-2">
          <Label htmlFor="phone" className="text-xs text-muted-foreground">
            Phone
          </Label>
          <Input
            id="phone"
            type="tel"
            inputMode="tel"
            placeholder="Phone number"
            value={invoiceData.phone ?? ""}
            onChange={(e) => update("phone", e.target.value)}
            autoComplete="off"
          />
        </div>
        <div className="space-y-1 lg:col-span-2">
          <Label htmlFor="gst" className="text-xs text-muted-foreground">
            GSTIN <span className="font-normal">(optional)</span>
          </Label>
          <Input
            id="gst"
            placeholder="15-character GSTIN"
            value={gstin}
            maxLength={15}
            onChange={(e) => update("gstin", e.target.value.toUpperCase().trim())}
            className="uppercase placeholder:normal-case"
            autoComplete="off"
          />
          {gstinLooksWrong && (
            <p className="text-xs text-amber-600">
              This doesn&apos;t look like a valid GSTIN — check it before printing.
            </p>
          )}
        </div>
        <div className="space-y-1 lg:col-span-2">
          <Label htmlFor="pan" className="text-xs text-muted-foreground">
            PAN <span className="font-normal">(optional)</span>
          </Label>
          <Input
            id="pan"
            placeholder="10-character PAN"
            value={pan}
            maxLength={10}
            onChange={(e) => update("pan", e.target.value.toUpperCase().trim())}
            className="uppercase placeholder:normal-case"
            autoComplete="off"
          />
          {panLooksWrong && (
            <p className="text-xs text-amber-600">
              This doesn&apos;t look like a valid PAN — check it before printing.
            </p>
          )}
        </div>
        <div className="space-y-1 sm:col-span-2 lg:col-span-4">
          <Label htmlFor="address" className="text-xs text-muted-foreground">
            Address
          </Label>
          <Textarea
            id="address"
            placeholder="Address"
            value={invoiceData.address ?? ""}
            onChange={(e) => update("address", e.target.value)}
            className="h-16 min-h-0 resize-none"
          />
        </div>
      </CardContent>
    </Card>
  );
};

export default PersonalInformationCard;
