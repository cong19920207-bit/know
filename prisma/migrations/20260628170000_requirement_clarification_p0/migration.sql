-- CreateTable
CREATE TABLE `RequirementClarificationSession` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `requirementId` VARCHAR(191) NULL,
    `analysisId` VARCHAR(191) NULL,
    `title` VARCHAR(191) NOT NULL,
    `sessionStatus` ENUM('DRAFT', 'CONTEXT_READY', 'ASKING', 'SYNTHESIZING', 'DECISION_REVIEW', 'PRD_DRAFT_CREATED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `readinessStatus` ENUM('NEEDS_CONTEXT', 'NEEDS_EVIDENCE', 'NEEDS_CLARIFICATION', 'BLOCKED_BY_CONFLICT', 'READY_FOR_SYNTHESIS', 'READY_FOR_PRD', 'EXPERIMENT_FIRST', 'NOT_RECOMMENDED') NOT NULL DEFAULT 'NEEDS_CONTEXT',
    `readinessScore` DOUBLE NOT NULL DEFAULT 0,
    `useKnowledgeContext` BOOLEAN NOT NULL DEFAULT true,
    `manualContext` LONGTEXT NULL,
    `selectedUserSegmentIds` JSON NULL,
    `selectedUserProfileIds` JSON NULL,
    `selectedSegmentationModelIds` JSON NULL,
    `businessGoal` TEXT NULL,
    `projectGoal` TEXT NULL,
    `featureGoal` TEXT NULL,
    `riskTags` JSON NULL,
    `summary` LONGTEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `RequirementClarificationSession_projectId_sessionStatus_upda_idx`(`projectId`, `sessionStatus`, `updatedAt`),
    INDEX `RequirementClarificationSession_projectId_readinessStatus_up_idx`(`projectId`, `readinessStatus`, `updatedAt`),
    INDEX `RequirementClarificationSession_requirementId_idx`(`requirementId`),
    INDEX `RequirementClarificationSession_analysisId_idx`(`analysisId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RequirementClarificationTurn` (
    `id` VARCHAR(191) NOT NULL,
    `sessionId` VARCHAR(191) NOT NULL,
    `turnIndex` INTEGER NOT NULL,
    `role` ENUM('SYSTEM', 'ASSISTANT', 'USER') NOT NULL,
    `content` LONGTEXT NOT NULL,
    `questionDimension` VARCHAR(191) NULL,
    `questionWhy` TEXT NULL,
    `structuredExtraction` JSON NULL,
    `sourceRefs` JSON NULL,
    `readinessBefore` VARCHAR(191) NULL,
    `readinessAfter` VARCHAR(191) NULL,
    `skippedReason` TEXT NULL,
    `aiExecutionLogId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `RequirementClarificationTurn_sessionId_createdAt_idx`(`sessionId`, `createdAt`),
    INDEX `RequirementClarificationTurn_aiExecutionLogId_idx`(`aiExecutionLogId`),
    UNIQUE INDEX `RequirementClarificationTurn_sessionId_turnIndex_key`(`sessionId`, `turnIndex`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RequirementClarificationSlot` (
    `id` VARCHAR(191) NOT NULL,
    `sessionId` VARCHAR(191) NOT NULL,
    `dimension` VARCHAR(191) NOT NULL,
    `value` JSON NULL,
    `confidence` DOUBLE NULL,
    `source` VARCHAR(191) NOT NULL DEFAULT 'pending',
    `status` ENUM('MISSING', 'PARTIAL', 'CONFIRMED', 'CONFLICTED', 'NOT_APPLICABLE') NOT NULL DEFAULT 'MISSING',
    `isHardGate` BOOLEAN NOT NULL DEFAULT false,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `RequirementClarificationSlot_sessionId_status_idx`(`sessionId`, `status`),
    UNIQUE INDEX `RequirementClarificationSlot_sessionId_dimension_key`(`sessionId`, `dimension`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RequirementClarificationSource` (
    `id` VARCHAR(191) NOT NULL,
    `sessionId` VARCHAR(191) NOT NULL,
    `sourceType` VARCHAR(191) NOT NULL,
    `sourceId` VARCHAR(191) NULL,
    `title` VARCHAR(191) NOT NULL,
    `excerpt` LONGTEXT NULL,
    `relevance` DOUBLE NULL,
    `includedInContext` BOOLEAN NOT NULL DEFAULT true,
    `metadata` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `RequirementClarificationSource_sessionId_sourceType_idx`(`sessionId`, `sourceType`),
    INDEX `RequirementClarificationSource_sourceId_idx`(`sourceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RequirementClarificationConflict` (
    `id` VARCHAR(191) NOT NULL,
    `sessionId` VARCHAR(191) NOT NULL,
    `sourceType` VARCHAR(191) NOT NULL,
    `sourceId` VARCHAR(191) NULL,
    `conflictLevel` ENUM('BLOCKING', 'NON_BLOCKING') NOT NULL DEFAULT 'NON_BLOCKING',
    `description` TEXT NOT NULL,
    `action` VARCHAR(191) NULL,
    `reason` TEXT NULL,
    `resolvedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `RequirementClarificationConflict_sessionId_conflictLevel_res_idx`(`sessionId`, `conflictLevel`, `resolvedAt`),
    INDEX `RequirementClarificationConflict_sourceId_idx`(`sourceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RequirementDecisionPackage` (
    `id` VARCHAR(191) NOT NULL,
    `sessionId` VARCHAR(191) NOT NULL,
    `analysisId` VARCHAR(191) NULL,
    `decision` ENUM('DO', 'PAUSE', 'EVIDENCE_NEEDED', 'EXPERIMENT_FIRST', 'REJECT') NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `content` LONGTEXT NOT NULL,
    `structured` JSON NULL,
    `status` ENUM('DRAFT', 'CONFIRMED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `confirmedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `RequirementDecisionPackage_sessionId_status_createdAt_idx`(`sessionId`, `status`, `createdAt`),
    INDEX `RequirementDecisionPackage_analysisId_idx`(`analysisId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `RequirementClarificationSession` ADD CONSTRAINT `RequirementClarificationSession_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RequirementClarificationSession` ADD CONSTRAINT `RequirementClarificationSession_requirementId_fkey` FOREIGN KEY (`requirementId`) REFERENCES `Requirement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RequirementClarificationSession` ADD CONSTRAINT `RequirementClarificationSession_analysisId_fkey` FOREIGN KEY (`analysisId`) REFERENCES `RequirementAnalysis`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RequirementClarificationTurn` ADD CONSTRAINT `RequirementClarificationTurn_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `RequirementClarificationSession`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RequirementClarificationTurn` ADD CONSTRAINT `RequirementClarificationTurn_aiExecutionLogId_fkey` FOREIGN KEY (`aiExecutionLogId`) REFERENCES `AiExecutionLog`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RequirementClarificationSlot` ADD CONSTRAINT `RequirementClarificationSlot_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `RequirementClarificationSession`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RequirementClarificationSource` ADD CONSTRAINT `RequirementClarificationSource_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `RequirementClarificationSession`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RequirementClarificationConflict` ADD CONSTRAINT `RequirementClarificationConflict_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `RequirementClarificationSession`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RequirementDecisionPackage` ADD CONSTRAINT `RequirementDecisionPackage_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `RequirementClarificationSession`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RequirementDecisionPackage` ADD CONSTRAINT `RequirementDecisionPackage_analysisId_fkey` FOREIGN KEY (`analysisId`) REFERENCES `RequirementAnalysis`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
