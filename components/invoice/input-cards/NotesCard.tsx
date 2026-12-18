import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";

const NotesCard = ({ invoiceData, setInvoiceData }: any) => {
  return (
    <Card className="shadow-sm">
      <CardHeader className="p-4 pb-3">
        <CardTitle className="text-base">Notes</CardTitle>
      </CardHeader>
      <CardContent className="p-4 pt-0">
        <Textarea
          id="note"
          placeholder="Anything written here is printed on the invoice."
          value={invoiceData.note ?? ""}
          onChange={(e) =>
            setInvoiceData({ ...invoiceData, note: e.target.value })
          }
          className="h-20 min-h-0 resize-none"
        />
      </CardContent>
    </Card>
  );
};

export default NotesCard;
