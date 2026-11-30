-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Setting" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "value" JSONB NOT NULL,
    "updatedById" TEXT,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Engagement" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "periodStart" DATETIME NOT NULL,
    "periodEnd" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PLANNING',
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "signedOffById" TEXT,
    "signedOffAt" DATETIME,
    "lockedAt" DATETIME,
    CONSTRAINT "Engagement_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RcmVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "engagementId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "fileName" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "importedById" TEXT NOT NULL,
    "importedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "diff" JSONB,
    "isCurrent" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "RcmVersion_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Risk" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "engagementId" TEXT NOT NULL,
    "rcmVersionId" TEXT NOT NULL,
    "riskRef" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT,
    CONSTRAINT "Risk_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Risk_rcmVersionId_fkey" FOREIGN KEY ("rcmVersionId") REFERENCES "RcmVersion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Control" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "engagementId" TEXT NOT NULL,
    "rcmVersionId" TEXT NOT NULL,
    "controlRef" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "performer" TEXT NOT NULL,
    "performerType" TEXT NOT NULL,
    "frequency" TEXT NOT NULL,
    "isKey" BOOLEAN NOT NULL,
    "nature" TEXT NOT NULL,
    "controlType" TEXT NOT NULL,
    "assertion" TEXT,
    "system" TEXT,
    "itgcReliance" BOOLEAN NOT NULL DEFAULT false,
    "sourceRows" JSONB,
    "plannedSampleSize" INTEGER,
    "sampleSizeBasis" TEXT,
    "sampleSizeOverrideRationale" TEXT,
    "conclusion" TEXT,
    "conclusionRationale" TEXT,
    "concludedById" TEXT,
    "concludedAt" DATETIME,
    CONSTRAINT "Control_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Control_rcmVersionId_fkey" FOREIGN KEY ("rcmVersionId") REFERENCES "RcmVersion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ControlRisk" (
    "controlId" TEXT NOT NULL,
    "riskId" TEXT NOT NULL,

    PRIMARY KEY ("controlId", "riskId"),
    CONSTRAINT "ControlRisk_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "Control" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ControlRisk_riskId_fkey" FOREIGN KEY ("riskId") REFERENCES "Risk" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TestScript" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "controlId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "promptVersion" TEXT,
    "aiModel" TEXT,
    "regenerationInstructions" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "approvedById" TEXT,
    "approvedAt" DATETIME,
    CONSTRAINT "TestScript_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "Control" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TestStep" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scriptId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "instruction" TEXT NOT NULL,
    CONSTRAINT "TestStep_scriptId_fkey" FOREIGN KEY ("scriptId") REFERENCES "TestScript" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Attribute" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scriptId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "criterion" TEXT NOT NULL,
    "evidenceExpected" TEXT NOT NULL,
    "mandatory" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "Attribute_scriptId_fkey" FOREIGN KEY ("scriptId") REFERENCES "TestScript" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Population" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "engagementId" TEXT NOT NULL,
    "controlId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "sheetName" TEXT,
    "rowCount" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "uploadedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Population_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Population_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "Control" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PopulationItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "populationId" TEXT NOT NULL,
    "rowNumber" INTEGER NOT NULL,
    "itemRef" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    CONSTRAINT "PopulationItem_populationId_fkey" FOREIGN KEY ("populationId") REFERENCES "Population" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Sample" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "controlId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "selectionMethod" TEXT NOT NULL,
    "seed" TEXT,
    "selectionIndex" INTEGER,
    "populationId" TEXT,
    "populationItemId" TEXT,
    "periodStart" DATETIME,
    "periodEnd" DATETIME,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Sample_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "Control" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Sample_populationId_fkey" FOREIGN KEY ("populationId") REFERENCES "Population" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Sample_populationItemId_fkey" FOREIGN KEY ("populationItemId") REFERENCES "PopulationItem" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Evidence" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "engagementId" TEXT NOT NULL,
    "controlId" TEXT,
    "sampleId" TEXT,
    "parentId" TEXT,
    "fileName" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "duplicateOfId" TEXT,
    "uploadedById" TEXT NOT NULL,
    "uploadedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "extractionStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "extractionError" TEXT,
    "extractedText" TEXT,
    "locationMap" JSONB,
    "ocrUsed" BOOLEAN NOT NULL DEFAULT false,
    "pageCount" INTEGER,
    CONSTRAINT "Evidence_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Evidence_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "Control" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Evidence_sampleId_fkey" FOREIGN KEY ("sampleId") REFERENCES "Sample" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Evidence_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Evidence" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EvidenceLink" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "evidenceId" TEXT NOT NULL,
    "controlId" TEXT NOT NULL,
    "sampleId" TEXT,
    "source" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "aiConfidence" TEXT,
    "aiRationale" TEXT,
    "aiModel" TEXT,
    "promptVersion" TEXT,
    "decidedById" TEXT,
    "decidedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EvidenceLink_evidenceId_fkey" FOREIGN KEY ("evidenceId") REFERENCES "Evidence" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EvidenceLink_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "Control" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "EvidenceLink_sampleId_fkey" FOREIGN KEY ("sampleId") REFERENCES "Sample" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Match" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sampleId" TEXT NOT NULL,
    "attributeId" TEXT NOT NULL,
    "aiVerdict" TEXT,
    "aiConfidence" TEXT,
    "aiRationale" TEXT,
    "aiFlags" JSONB,
    "aiModel" TEXT,
    "promptVersion" TEXT,
    "aiRunAt" DATETIME,
    "humanDecision" TEXT,
    "humanVerdict" TEXT,
    "humanRationale" TEXT,
    "decidedById" TEXT,
    "decidedAt" DATETIME,
    CONSTRAINT "Match_sampleId_fkey" FOREIGN KEY ("sampleId") REFERENCES "Sample" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Match_attributeId_fkey" FOREIGN KEY ("attributeId") REFERENCES "Attribute" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Citation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "matchId" TEXT NOT NULL,
    "evidenceId" TEXT NOT NULL,
    "location" JSONB NOT NULL,
    "verbatimQuote" TEXT NOT NULL,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "similarity" REAL,
    "source" TEXT NOT NULL DEFAULT 'AI',
    CONSTRAINT "Citation_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Citation_evidenceId_fkey" FOREIGN KEY ("evidenceId") REFERENCES "Evidence" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ControlException" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "engagementId" TEXT NOT NULL,
    "matchId" TEXT,
    "sampleId" TEXT NOT NULL,
    "attributeId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "severity" TEXT,
    "extent" TEXT,
    "managementResponse" TEXT,
    "remediationDate" DATETIME,
    "raisedById" TEXT NOT NULL,
    "raisedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ControlException_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ControlException_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ControlException_sampleId_fkey" FOREIGN KEY ("sampleId") REFERENCES "Sample" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ControlException_attributeId_fkey" FOREIGN KEY ("attributeId") REFERENCES "Attribute" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ReportRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "engagementId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "format" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "generatedById" TEXT NOT NULL,
    "generatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReportRun_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" TEXT,
    "engagementId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "before" JSONB,
    "after" JSONB,
    "details" JSONB,
    "aiModel" TEXT,
    "promptVersion" TEXT,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "costUsd" REAL,
    CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AuditLog_engagementId_fkey" FOREIGN KEY ("engagementId") REFERENCES "Engagement" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "RcmVersion_engagementId_version_key" ON "RcmVersion"("engagementId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "Risk_rcmVersionId_riskRef_key" ON "Risk"("rcmVersionId", "riskRef");

-- CreateIndex
CREATE INDEX "Control_engagementId_idx" ON "Control"("engagementId");

-- CreateIndex
CREATE UNIQUE INDEX "Control_rcmVersionId_controlRef_key" ON "Control"("rcmVersionId", "controlRef");

-- CreateIndex
CREATE UNIQUE INDEX "TestScript_controlId_type_version_key" ON "TestScript"("controlId", "type", "version");

-- CreateIndex
CREATE INDEX "PopulationItem_populationId_idx" ON "PopulationItem"("populationId");

-- CreateIndex
CREATE INDEX "Sample_controlId_idx" ON "Sample"("controlId");

-- CreateIndex
CREATE INDEX "Evidence_engagementId_idx" ON "Evidence"("engagementId");

-- CreateIndex
CREATE INDEX "Evidence_engagementId_sha256_idx" ON "Evidence"("engagementId", "sha256");

-- CreateIndex
CREATE INDEX "EvidenceLink_controlId_idx" ON "EvidenceLink"("controlId");

-- CreateIndex
CREATE INDEX "EvidenceLink_evidenceId_idx" ON "EvidenceLink"("evidenceId");

-- CreateIndex
CREATE UNIQUE INDEX "Match_sampleId_attributeId_key" ON "Match"("sampleId", "attributeId");

-- CreateIndex
CREATE UNIQUE INDEX "ControlException_matchId_key" ON "ControlException"("matchId");

-- CreateIndex
CREATE INDEX "AuditLog_engagementId_at_idx" ON "AuditLog"("engagementId", "at");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");
