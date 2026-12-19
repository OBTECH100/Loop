"use client";

<<<<<<< HEAD
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintButton() {
  return (
    <Button variant="secondary" onClick={() => window.print()}>
      <Printer size={16} aria-hidden="true" />
      Print
=======
import { FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";

/** "Export PDF" opens the browser's print dialog; choose "Save as PDF". The app chrome is hidden in print styles. */
export function PrintButton({ label = "Export PDF" }: { label?: string }) {
  return (
    <Button variant="secondary" onClick={() => window.print()}>
      <FileDown size={16} aria-hidden="true" />
      {label}
>>>>>>> 31732737518c62a3d87db328790d0f31136cd3fd
    </Button>
  );
}
