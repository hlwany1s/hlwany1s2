// Monthly WhatsApp Business Platform cost estimate for the dashboard.
//
// Since 1 Oct 2026 Meta bills free-form replies inside the 24-hour
// customer service window ("service" messages) per delivered message,
// after a free tier of 1,000 delivered service messages per business
// phone number per calendar month. Egypt is billed in USD at the
// utility/authentication rate, plus 14% Egyptian VAT.
//
// Rates change on Meta's pricing calendar — update these constants
// when they do. EGP_PER_USD is the store's own working rate.
export const SERVICE_FREE_TIER = 1000;
export const SERVICE_RATE_USD = 0.0036;
export const VAT_RATE = 0.14;
export const EGP_PER_USD = 56;

export interface UsageCost {
  serviceDelivered: number;
  freeRemaining: number;
  billableService: number;
  costUsd: number;
  costEgp: number;
}

export function estimateServiceCost(serviceDelivered: number): UsageCost {
  const delivered = Math.max(0, Math.floor(serviceDelivered));
  const billable = Math.max(0, delivered - SERVICE_FREE_TIER);
  const costUsd = billable * SERVICE_RATE_USD * (1 + VAT_RATE);
  return {
    serviceDelivered: delivered,
    freeRemaining: Math.max(0, SERVICE_FREE_TIER - delivered),
    billableService: billable,
    costUsd,
    costEgp: costUsd * EGP_PER_USD,
  };
}

// Meta's billing month runs on UTC calendar months.
export function currentBillingMonthStartUtc(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}
