import { ACADEMY_TIME_ZONE, academyMonthStart } from "./academyLocale";

export const offerStart = academyMonthStart(
  new Date("2026-12-15")
).toISOString();
export const offerEnd = academyMonthStart(new Date("2027-01-15")).toISOString();
export const balanceDeadline = academyMonthStart(
  new Date("2027-02-15")
).toISOString();

export function commercialQuote(
  upgrade: boolean,
  now = new Date().toISOString()
) {
  const december = now >= offerStart && now < offerEnd;
  const oldPrice = upgrade ? 100000 : 170000;
  const newPrice = upgrade ? 180000 : 250000;
  return {
    now,
    december,
    offerEnd,
    balanceDeadline,
    oldPrice,
    newPrice,
    amount: now < offerEnd ? oldPrice : newPrice,
    minimum: oldPrice / 2,
  };
}

export type Transfer = { paidAt: string; amount: number };
export function balance(
  upgrade: boolean,
  entries: Transfer[],
  approved: boolean,
  now = new Date().toISOString()
) {
  const q = commercialQuote(upgrade, now);
  let paid = 0,
    december = 0,
    byDeadline = 0;
  for (const e of entries) {
    if (
      !Number.isSafeInteger(e.amount) ||
      e.amount <= 0 ||
      new Date(e.paidAt).toISOString() !== e.paidAt ||
      e.paidAt > now ||
      e.paidAt < offerStart
    )
      throw Error("Verify the actual transfer date and amount.");
    paid += e.amount;
    if (e.paidAt < offerEnd) december += e.amount;
    if (e.paidAt < balanceDeadline) byDeadline += e.amount;
  }
  const qualified = december >= q.minimum || (approved && december > 0);
  const reserved =
    qualified && (now < balanceDeadline || byDeadline >= q.oldPrice);
  const due = reserved ? q.oldPrice : q.amount;
  return {
    ...q,
    paid,
    decemberPaid: december,
    reserved,
    due,
    remaining: due - paid,
    expired: qualified && !reserved,
  };
}

// datetime-local input for the actual bank transfer, independent of device timezone.
export function transferInstant(local: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(local))
    throw Error("Enter the bank transfer date and time in Palestine.");
  const nominal = Date.parse(local + ":00Z");
  const fmt = new Intl.DateTimeFormat("sv-SE", {
    timeZone: ACADEMY_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const candidates = Array.from(
    { length: 6 },
    (_, i) => new Date(nominal - i * 3600000)
  ).filter(d => fmt.format(d).replace(" ", "T") === local);
  if (candidates.length !== 1)
    throw Error("Check the transfer time in Palestine.");
  return candidates[0].toISOString();
}
