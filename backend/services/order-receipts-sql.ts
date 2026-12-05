/** Trusted SQL expression only; never interpolate customer-supplied text here. */
export function orderReceivedCashSql(orderIdExpression: string) {
  return `COALESCE((SELECT SUM(l.base_amount_ils_minor) FROM financial_ledger_entries l WHERE l.order_id=${orderIdExpression}
  AND l.status='approved' AND (l.entry_type='payment' OR (l.entry_type='reversal' AND EXISTS(SELECT 1 FROM financial_ledger_entries p WHERE p.id=l.reversal_of_entry_id AND p.entry_type='payment'))
   OR (l.source_type='financial_replacement' AND EXISTS(SELECT 1 FROM financial_ledger_entries p WHERE l.source_reference='ledger:'||p.id||':replacement' AND p.entry_type='payment')))),0)`;
}
