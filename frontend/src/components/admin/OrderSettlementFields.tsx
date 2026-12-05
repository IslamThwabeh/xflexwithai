import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/contexts/LanguageContext";
export type SettlementAdjustment = {
  adjustmentReason: string;
  waiveRemainder: boolean;
  complimentaryConfirmed: boolean;
};
export const emptySettlementAdjustment: SettlementAdjustment = {
  adjustmentReason: "",
  waiveRemainder: false,
  complimentaryConfirmed: false,
};
export default function OrderSettlementFields({
  quote,
  received,
  value,
  onChange,
}: {
  quote: number;
  received: number;
  value: SettlementAdjustment;
  onChange: (value: SettlementAdjustment) => void;
}) {
  const { language } = useLanguage(),
    ar = language === "ar";
  if (!Number.isFinite(received) || received === quote) return null;
  return (
    <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
      <p>
        {ar ? "السعر المعتمد" : "Reviewed price"}: {(quote / 100).toFixed(2)} ₪
        · {ar ? "المبلغ المتنازل عنه" : "Waived amount"}:{" "}
        {(Math.max(0, quote - received) / 100).toFixed(2)} ₪
      </p>
      <Label className="flex items-start gap-2">
        <Checkbox
          checked={value.waiveRemainder}
          onCheckedChange={checked =>
            onChange({ ...value, waiveRemainder: checked === true })
          }
        />
        {ar
          ? "أعتمد التنازل عن باقي السعر كهدية أو خصم، وليس دفعة جزئية متبقية."
          : "I approve waiving the remaining price as a gift or discount; this is not an outstanding partial payment."}
      </Label>
      {received === 0 && (
        <Label className="flex items-start gap-2">
          <Checkbox
            checked={value.complimentaryConfirmed}
            onCheckedChange={checked =>
              onChange({ ...value, complimentaryConfirmed: checked === true })
            }
          />
          {ar
            ? "أؤكد أنها منحة مجانية ولم نستلم أي مبلغ."
            : "I confirm this is complimentary and no money was received."}
        </Label>
      )}
      <Label>
        {ar
          ? "سبب تغيير المبلغ — مطلوب"
          : "Reason for changing the amount — required"}
      </Label>
      <Textarea
        aria-label={ar ? "سبب تغيير المبلغ" : "Amount adjustment reason"}
        minLength={5}
        maxLength={500}
        value={value.adjustmentReason}
        onChange={event =>
          onChange({ ...value, adjustmentReason: event.target.value })
        }
      />
    </div>
  );
}
