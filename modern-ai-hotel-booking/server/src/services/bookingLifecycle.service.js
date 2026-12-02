/**
 * Compatibility hook for existing Customer/Admin/Review callers.
 * A calendar date alone is NOT proof of checkout. The Owner booking action
 * now completes a stay explicitly (or reconciles a verified past stay).
 * Keep this hook as a no-op so existing imports do not break and so a read
 * request cannot release a physical allocation or permit a premature review.
 */
export const completePastBookings = async () => 0;
