UPDATE "Booking"
SET "paymentStatus" = 'UNKNOWN'
WHERE "paymentStatus" = 'UNPAID'
  AND "paidAt" IS NULL
  AND "paymentConfirmedById" IS NULL
  AND "createdAt" < '2026-11-28T11:44:19Z';
