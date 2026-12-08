-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "initials" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pinHash" TEXT,
    "failedLogins" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "prevLoginAt" TIMESTAMP(3),
    "totpSecret" TEXT,
    "totpEnabled" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Home" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "licenseNumber" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "beds" INTEGER NOT NULL DEFAULT 10,
    "color" TEXT NOT NULL DEFAULT '#2f7358',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Home_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserHome" (
    "userId" TEXT NOT NULL,
    "homeId" TEXT NOT NULL,

    CONSTRAINT "UserHome_pkey" PRIMARY KEY ("userId","homeId")
);

-- CreateTable
CREATE TABLE "TrainingRecord" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "note" TEXT NOT NULL DEFAULT '',
    "loggedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrainingRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderAck" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ackAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderAck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeavePass" (
    "id" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "responsibleParty" TEXT NOT NULL,
    "departAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expectedReturn" TIMESTAMP(3) NOT NULL,
    "returnedAt" TIMESTAMP(3),
    "note" TEXT NOT NULL DEFAULT '',
    "returnNote" TEXT NOT NULL DEFAULT '',
    "outById" TEXT NOT NULL,
    "inById" TEXT,

    CONSTRAINT "LeavePass_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeavePassMed" (
    "id" TEXT NOT NULL,
    "passId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "qtySent" DOUBLE PRECISION NOT NULL,
    "qtyReturned" DOUBLE PRECISION,

    CONSTRAINT "LeavePassMed_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Resident" (
    "id" TEXT NOT NULL,
    "homeId" TEXT,
    "legalStatus" TEXT NOT NULL DEFAULT 'Voluntary',
    "guardian" TEXT NOT NULL DEFAULT '',
    "psychiatrist" TEXT NOT NULL DEFAULT '',
    "selfAdminLevel" TEXT NOT NULL DEFAULT 'ASSIST',
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "preferredName" TEXT,
    "dob" TIMESTAMP(3) NOT NULL,
    "sex" TEXT,
    "room" TEXT NOT NULL,
    "wing" TEXT NOT NULL,
    "avatarColor" TEXT NOT NULL DEFAULT '#0f766e',
    "photo" TEXT,
    "careLevel" INTEGER,
    "allergies" TEXT NOT NULL DEFAULT 'NKDA',
    "diagnoses" TEXT NOT NULL DEFAULT '',
    "codeStatus" TEXT NOT NULL DEFAULT 'Full code',
    "physician" TEXT NOT NULL DEFAULT '',
    "physicianPhone" TEXT NOT NULL DEFAULT '',
    "pharmacy" TEXT NOT NULL DEFAULT '',
    "emergencyContact" TEXT NOT NULL DEFAULT '',
    "dietNotes" TEXT NOT NULL DEFAULT '',
    "passNotes" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "awayReason" TEXT,
    "admittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dischargedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Resident_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MedOrder" (
    "id" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "drugName" TEXT NOT NULL,
    "rxcui" TEXT,
    "ndc" TEXT,
    "appearance" TEXT NOT NULL DEFAULT '',
    "strength" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'MED',
    "form" TEXT NOT NULL,
    "route" TEXT NOT NULL,
    "doseText" TEXT NOT NULL,
    "doseUnits" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "indication" TEXT NOT NULL DEFAULT '',
    "instructions" TEXT NOT NULL DEFAULT '',
    "type" TEXT NOT NULL,
    "injectionDays" INTEGER,
    "psychotropic" BOOLEAN NOT NULL DEFAULT false,
    "highAlert" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changeSummary" TEXT NOT NULL DEFAULT 'New order',
    "times" TEXT NOT NULL DEFAULT '',
    "frequencyText" TEXT NOT NULL DEFAULT '',
    "prnMinHours" DOUBLE PRECISION,
    "prnMaxPerDay" INTEGER,
    "prnFollowUpMins" INTEGER NOT NULL DEFAULT 60,
    "requiredVitals" TEXT NOT NULL DEFAULT '',
    "holdPulseBelow" INTEGER,
    "holdSbpBelow" INTEGER,
    "holdBgBelow" INTEGER,
    "controlled" BOOLEAN NOT NULL DEFAULT false,
    "schedule" TEXT,
    "prescriber" TEXT NOT NULL DEFAULT '',
    "startDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endDate" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "statusReason" TEXT,
    "quantityOnHand" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "refillThreshold" DOUBLE PRECISION NOT NULL DEFAULT 7,
    "refillRequested" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MedOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Administration" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "scheduledFor" TIMESTAMP(3),
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL,
    "rightsChecked" BOOLEAN NOT NULL DEFAULT false,
    "observed" BOOLEAN NOT NULL DEFAULT false,
    "prnBefore" INTEGER,
    "prnAfter" INTEGER,
    "injectionSite" TEXT,
    "givenAt" TEXT,
    "late" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT,
    "note" TEXT,
    "vitals" TEXT,
    "followUpDueAt" TIMESTAMP(3),
    "followUpResult" TEXT,
    "followUpNote" TEXT,
    "followUpAt" TIMESTAMP(3),
    "followUpById" TEXT,
    "userId" TEXT NOT NULL,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "voidReason" TEXT,
    "reofferAt" TIMESTAMP(3),
    "reofferClosedAt" TIMESTAMP(3),
    "offline" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Administration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryEvent" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "balanceAfter" DOUBLE PRECISION NOT NULL,
    "note" TEXT,
    "userId" TEXT NOT NULL,
    "witnessId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShiftCount" (
    "id" TEXT NOT NULL,
    "homeId" TEXT,
    "outgoingId" TEXT NOT NULL,
    "incomingId" TEXT NOT NULL,
    "discrepancies" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShiftCount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShiftCountLine" (
    "id" TEXT NOT NULL,
    "countId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "expected" DOUBLE PRECISION NOT NULL,
    "counted" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "ShiftCountLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShiftNote" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "residentId" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShiftNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "details" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VitalSign" (
    "id" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "takenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "bpSys" INTEGER,
    "bpDia" INTEGER,
    "pulse" INTEGER,
    "temp" DOUBLE PRECISION,
    "resp" INTEGER,
    "spo2" INTEGER,
    "bg" INTEGER,
    "pain" INTEGER,
    "weight" DOUBLE PRECISION,
    "note" TEXT,
    "userId" TEXT NOT NULL,

    CONSTRAINT "VitalSign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Assessment" (
    "id" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "answers" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "totalScore" INTEGER NOT NULL,
    "careLevel" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Assessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarePlanItem" (
    "id" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "need" TEXT NOT NULL,
    "intervention" TEXT NOT NULL,
    "frequency" TEXT NOT NULL,
    "shifts" TEXT NOT NULL DEFAULT 'day',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "CarePlanItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdlEntry" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "shiftDate" TIMESTAMP(3) NOT NULL,
    "shift" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "assist" TEXT,
    "note" TEXT,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdlEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Incident" (
    "id" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "location" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "injury" TEXT NOT NULL DEFAULT 'None observed',
    "actionsTaken" TEXT NOT NULL,
    "witnessed" BOOLEAN NOT NULL DEFAULT false,
    "physicianNotified" TIMESTAMP(3),
    "familyNotified" TIMESTAMP(3),
    "followUp" TEXT NOT NULL DEFAULT '',
    "errorType" TEXT,
    "orderId" TEXT,
    "prescriberNotified" TIMESTAMP(3),
    "prescriberResponse" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "closedAt" TIMESTAMP(3),
    "closedById" TEXT,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Incident_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE INDEX "OrderAck_orderId_userId_idx" ON "OrderAck"("orderId", "userId");

-- CreateIndex
CREATE INDEX "Administration_orderId_scheduledFor_idx" ON "Administration"("orderId", "scheduledFor");

-- CreateIndex
CREATE INDEX "Administration_residentId_recordedAt_idx" ON "Administration"("residentId", "recordedAt");

-- CreateIndex
CREATE INDEX "InventoryEvent_orderId_createdAt_idx" ON "InventoryEvent"("orderId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "VitalSign_residentId_takenAt_idx" ON "VitalSign"("residentId", "takenAt");

-- CreateIndex
CREATE INDEX "AdlEntry_residentId_shiftDate_idx" ON "AdlEntry"("residentId", "shiftDate");

-- AddForeignKey
ALTER TABLE "UserHome" ADD CONSTRAINT "UserHome_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserHome" ADD CONSTRAINT "UserHome_homeId_fkey" FOREIGN KEY ("homeId") REFERENCES "Home"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingRecord" ADD CONSTRAINT "TrainingRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingRecord" ADD CONSTRAINT "TrainingRecord_loggedById_fkey" FOREIGN KEY ("loggedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderAck" ADD CONSTRAINT "OrderAck_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "MedOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderAck" ADD CONSTRAINT "OrderAck_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeavePass" ADD CONSTRAINT "LeavePass_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeavePass" ADD CONSTRAINT "LeavePass_outById_fkey" FOREIGN KEY ("outById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeavePass" ADD CONSTRAINT "LeavePass_inById_fkey" FOREIGN KEY ("inById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeavePassMed" ADD CONSTRAINT "LeavePassMed_passId_fkey" FOREIGN KEY ("passId") REFERENCES "LeavePass"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeavePassMed" ADD CONSTRAINT "LeavePassMed_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "MedOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resident" ADD CONSTRAINT "Resident_homeId_fkey" FOREIGN KEY ("homeId") REFERENCES "Home"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MedOrder" ADD CONSTRAINT "MedOrder_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MedOrder" ADD CONSTRAINT "MedOrder_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Administration" ADD CONSTRAINT "Administration_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "MedOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Administration" ADD CONSTRAINT "Administration_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Administration" ADD CONSTRAINT "Administration_followUpById_fkey" FOREIGN KEY ("followUpById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Administration" ADD CONSTRAINT "Administration_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Administration" ADD CONSTRAINT "Administration_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryEvent" ADD CONSTRAINT "InventoryEvent_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "MedOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryEvent" ADD CONSTRAINT "InventoryEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryEvent" ADD CONSTRAINT "InventoryEvent_witnessId_fkey" FOREIGN KEY ("witnessId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftCount" ADD CONSTRAINT "ShiftCount_homeId_fkey" FOREIGN KEY ("homeId") REFERENCES "Home"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftCount" ADD CONSTRAINT "ShiftCount_outgoingId_fkey" FOREIGN KEY ("outgoingId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftCount" ADD CONSTRAINT "ShiftCount_incomingId_fkey" FOREIGN KEY ("incomingId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftCountLine" ADD CONSTRAINT "ShiftCountLine_countId_fkey" FOREIGN KEY ("countId") REFERENCES "ShiftCount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftCountLine" ADD CONSTRAINT "ShiftCountLine_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "MedOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftNote" ADD CONSTRAINT "ShiftNote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftNote" ADD CONSTRAINT "ShiftNote_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VitalSign" ADD CONSTRAINT "VitalSign_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VitalSign" ADD CONSTRAINT "VitalSign_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarePlanItem" ADD CONSTRAINT "CarePlanItem_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdlEntry" ADD CONSTRAINT "AdlEntry_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "CarePlanItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdlEntry" ADD CONSTRAINT "AdlEntry_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdlEntry" ADD CONSTRAINT "AdlEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_closedById_fkey" FOREIGN KEY ("closedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
