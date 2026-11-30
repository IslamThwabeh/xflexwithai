import { useRef, useState } from "react";
import { getLegalVersionLinks } from "@/lib/legalVersions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function LegalDocumentLinks({
  version,
  language,
  printable = false,
}: {
  version: string | null | undefined;
  language: "ar" | "en";
  printable?: boolean;
}) {
  const ar = language === "ar",
    links = getLegalVersionLinks(version);
  const [selected, setSelected] = useState<"terms" | "refund" | null>(null);
  const [loaded, setLoaded] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  if (!links)
    return (
      <p className="text-sm text-amber-800" role="status">
        {ar
          ? "النسخة المسجّلة من المستند غير متاحة. يرجى التواصل مع الدعم لمراجعتها."
          : "The recorded document version is unavailable. Please ask Support to review it."}
      </p>
    );
  const title = (kind: "terms" | "refund") =>
    kind === "terms"
      ? ar
        ? `الشروط المقبولة ${version}`
        : `Accepted terms ${version}`
      : ar
        ? `سياسة الاسترداد ${version}`
        : `Refund policy ${version}`;
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        {(["terms", "refund"] as const).map(kind => (
          <div key={kind} className="flex flex-wrap items-center gap-2">
            <a
              href={links[kind]}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-emerald-700 underline underline-offset-4"
            >
              {title(kind)}
            </a>
            {printable && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={
                  ar
                    ? `عرض وطباعة ${title(kind)}`
                    : `View and print ${title(kind)}`
                }
                onClick={() => {
                  setLoaded(false);
                  setSelected(kind);
                }}
              >
                {ar ? "طباعة / حفظ PDF" : "Print / save PDF"}
              </Button>
            )}
          </div>
        ))}
      </div>
      <Dialog
        open={selected !== null}
        onOpenChange={open => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent
          className="w-[calc(100%_-_1rem)] max-w-4xl max-h-[92svh] overflow-y-auto p-4 sm:p-6"
          dir={ar ? "rtl" : "ltr"}
        >
          <DialogHeader>
            <DialogTitle>{selected ? title(selected) : ""}</DialogTitle>
            <DialogDescription>
              {ar
                ? "راجع المستند، ثم اختر الطباعة أو الحفظ بصيغة PDF من نافذة الطباعة."
                : "Review the document, then choose printing or saving as PDF in the print dialog."}
            </DialogDescription>
          </DialogHeader>
          {selected && (
            <iframe
              key={selected}
              ref={frame}
              title={title(selected)}
              src={links[selected]}
              className="h-[52svh] sm:h-[60svh] w-full rounded border bg-white"
              onLoad={() => setLoaded(true)}
            />
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={!loaded}
              onClick={() => {
                frame.current?.contentWindow?.focus();
                frame.current?.contentWindow?.print();
              }}
            >
              {ar ? "طباعة / حفظ PDF" : "Print / save PDF"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSelected(null)}
            >
              {ar ? "إغلاق" : "Close"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
