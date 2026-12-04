-- Existing users are retained as legacy accounts; no rows or verification claims are backfilled.
CREATE TABLE "RegistrationVerification" (
  "userId" INTEGER NOT NULL,
  "codeHash" TEXT,
  "expiresAt" TIMESTAMP(3),
  "lastSentAt" TIMESTAMP(3),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "verifiedAt" TIMESTAMP(3),
  CONSTRAINT "RegistrationVerification_pkey" PRIMARY KEY ("userId"),
  CONSTRAINT "RegistrationVerification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
