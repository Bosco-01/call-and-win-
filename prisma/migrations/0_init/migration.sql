-- CreateSchema

-- CreateEnum
CREATE TYPE "Network" AS ENUM ('MTN', 'AIRTEL', 'GLO', 'NINE_MOBILE', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "PrizeType" AS ENUM ('CASH', 'AIRTIME', 'DATA');

-- CreateEnum
CREATE TYPE "PrizeSource" AS ENUM ('GAME', 'LUCKY');

-- CreateEnum
CREATE TYPE "PrizeStatus" AS ENUM ('UNCLAIMED', 'PROCESSING', 'PAID', 'CREDITED', 'FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "ClaimChannel" AS ENUM ('CALL', 'WEB', 'ADMIN');

-- CreateEnum
CREATE TYPE "AdminRole" AS ENUM ('SUPER', 'OPERATIONS', 'FINANCE', 'SUPPORT');

-- CreateTable
CREATE TABLE "Caller" (
    "phone" TEXT NOT NULL,
    "network" "Network" NOT NULL DEFAULT 'UNKNOWN',
    "blacklisted" BOOLEAN NOT NULL DEFAULT false,
    "blacklistReason" TEXT,
    "blacklistedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastCallAt" TIMESTAMP(3),

    CONSTRAINT "Caller_pkey" PRIMARY KEY ("phone")
);

-- CreateTable
CREATE TABLE "Call" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "externalId" TEXT,
    "phone" TEXT NOT NULL,
    "network" "Network" NOT NULL DEFAULT 'UNKNOWN',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "durationSec" INTEGER,
    "billedMinutes" INTEGER,
    "dayCount" INTEGER,
    "state" JSONB NOT NULL,
    "transcript" JSONB NOT NULL DEFAULT '[]',
    "endReason" TEXT,

    CONSTRAINT "Call_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Draw" (
    "minute" TIMESTAMP(3) NOT NULL,
    "number" INTEGER NOT NULL,
    "secret" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Draw_pkey" PRIMARY KEY ("minute")
);

-- CreateTable
CREATE TABLE "Play" (
    "id" TEXT NOT NULL,
    "callId" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "game" INTEGER NOT NULL,
    "picks" INTEGER[],
    "drawMinute" TIMESTAMP(3) NOT NULL,
    "won" BOOLEAN NOT NULL,
    "sandbox" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Play_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Prize" (
    "id" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "type" "PrizeType" NOT NULL,
    "source" "PrizeSource" NOT NULL DEFAULT 'GAME',
    "amountKobo" INTEGER NOT NULL,
    "dataBundle" TEXT,
    "network" "Network" NOT NULL DEFAULT 'UNKNOWN',
    "status" "PrizeStatus" NOT NULL DEFAULT 'UNCLAIMED',
    "playId" TEXT,
    "luckyMilestone" INTEGER,
    "wonAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "claimedVia" "ClaimChannel",
    "bankCode" TEXT,
    "bankName" TEXT,
    "accountMasked" TEXT,
    "accountName" TEXT,
    "accountEnc" TEXT,
    "sandbox" BOOLEAN NOT NULL DEFAULT false,
    "settledAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextRetryAt" TIMESTAMP(3),
    "lastError" TEXT,

    CONSTRAINT "Prize_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayoutAttempt" (
    "id" TEXT NOT NULL,
    "prizeId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "response" JSONB,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayoutAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DayCounter" (
    "day" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DayCounter_pkey" PRIMARY KEY ("day")
);

-- CreateTable
CREATE TABLE "LuckyAward" (
    "id" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "milestone" INTEGER NOT NULL,
    "phone" TEXT NOT NULL,
    "prizeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LuckyAward_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Setting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "Admin" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "AdminRole" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLoginAt" TIMESTAMP(3),

    CONSTRAINT "Admin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "adminId" TEXT,
    "action" TEXT NOT NULL,
    "target" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OtpCode" (
    "id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OtpCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FraudFlag" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "resolvedBy" TEXT,

    CONSTRAINT "FraudFlag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactMessage" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "handled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContactMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Call_startedAt_idx" ON "Call"("startedAt");

-- CreateIndex
CREATE INDEX "Call_phone_startedAt_idx" ON "Call"("phone", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Call_provider_externalId_key" ON "Call"("provider", "externalId");

-- CreateIndex
CREATE INDEX "Play_createdAt_idx" ON "Play"("createdAt");

-- CreateIndex
CREATE INDEX "Play_drawMinute_idx" ON "Play"("drawMinute");

-- CreateIndex
CREATE UNIQUE INDEX "Prize_ref_key" ON "Prize"("ref");

-- CreateIndex
CREATE UNIQUE INDEX "Prize_playId_key" ON "Prize"("playId");

-- CreateIndex
CREATE INDEX "Prize_phone_status_idx" ON "Prize"("phone", "status");

-- CreateIndex
CREATE INDEX "Prize_status_expiresAt_idx" ON "Prize"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "Prize_wonAt_idx" ON "Prize"("wonAt");

-- CreateIndex
CREATE UNIQUE INDEX "PayoutAttempt_reference_key" ON "PayoutAttempt"("reference");

-- CreateIndex
CREATE INDEX "PayoutAttempt_prizeId_idx" ON "PayoutAttempt"("prizeId");

-- CreateIndex
CREATE INDEX "LuckyAward_day_phone_idx" ON "LuckyAward"("day", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "LuckyAward_day_milestone_key" ON "LuckyAward"("day", "milestone");

-- CreateIndex
CREATE UNIQUE INDEX "Admin_email_key" ON "Admin"("email");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "OtpCode_phone_createdAt_idx" ON "OtpCode"("phone", "createdAt");

-- CreateIndex
CREATE INDEX "FraudFlag_status_createdAt_idx" ON "FraudFlag"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "Call" ADD CONSTRAINT "Call_phone_fkey" FOREIGN KEY ("phone") REFERENCES "Caller"("phone") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Play" ADD CONSTRAINT "Play_callId_fkey" FOREIGN KEY ("callId") REFERENCES "Call"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Play" ADD CONSTRAINT "Play_phone_fkey" FOREIGN KEY ("phone") REFERENCES "Caller"("phone") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Play" ADD CONSTRAINT "Play_drawMinute_fkey" FOREIGN KEY ("drawMinute") REFERENCES "Draw"("minute") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prize" ADD CONSTRAINT "Prize_phone_fkey" FOREIGN KEY ("phone") REFERENCES "Caller"("phone") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prize" ADD CONSTRAINT "Prize_playId_fkey" FOREIGN KEY ("playId") REFERENCES "Play"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayoutAttempt" ADD CONSTRAINT "PayoutAttempt_prizeId_fkey" FOREIGN KEY ("prizeId") REFERENCES "Prize"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE SET NULL ON UPDATE CASCADE;

