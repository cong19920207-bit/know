-- CreateTable
CREATE TABLE `Project` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `type` VARCHAR(191) NULL,
    `description` TEXT NULL,
    `targetUsers` TEXT NULL,
    `stage` ENUM('PLANNING', 'DEVELOPING', 'LIVE', 'ITERATING', 'ARCHIVED') NOT NULL DEFAULT 'PLANNING',
    `archivedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Document` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `logicalName` VARCHAR(191) NOT NULL,
    `fileType` VARCHAR(191) NOT NULL,
    `currentVersion` INTEGER NOT NULL DEFAULT 1,
    `status` ENUM('UPLOADED', 'PARSING', 'PARSED', 'CLEANING', 'REVIEW_REQUIRED', 'CLEANED', 'INDEXING', 'READY', 'FAILED') NOT NULL DEFAULT 'UPLOADED',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Document_projectId_status_idx`(`projectId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DocumentVersion` (
    `id` VARCHAR(191) NOT NULL,
    `documentId` VARCHAR(191) NOT NULL,
    `version` INTEGER NOT NULL,
    `fileName` VARCHAR(191) NOT NULL,
    `filePath` VARCHAR(191) NOT NULL,
    `fileHash` VARCHAR(191) NOT NULL,
    `status` ENUM('UPLOADED', 'PARSING', 'PARSED', 'CLEANING', 'REVIEW_REQUIRED', 'CLEANED', 'INDEXING', 'READY', 'FAILED') NOT NULL DEFAULT 'UPLOADED',
    `rawText` LONGTEXT NULL,
    `cleanedText` LONGTEXT NULL,
    `cleaningReport` JSON NULL,
    `parseError` TEXT NULL,
    `sourceVersionId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `DocumentVersion_fileHash_idx`(`fileHash`),
    UNIQUE INDEX `DocumentVersion_documentId_version_key`(`documentId`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DocumentChunk` (
    `id` VARCHAR(191) NOT NULL,
    `documentVersionId` VARCHAR(191) NOT NULL,
    `chunkIndex` INTEGER NOT NULL,
    `sectionPath` JSON NULL,
    `pageNumber` INTEGER NULL,
    `sourceType` VARCHAR(191) NOT NULL,
    `content` LONGTEXT NOT NULL,
    `contentHash` VARCHAR(191) NOT NULL,
    `tokenCount` INTEGER NOT NULL,
    `qdrantPointId` VARCHAR(191) NULL,
    `previousChunkId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `DocumentChunk_contentHash_idx`(`contentHash`),
    UNIQUE INDEX `DocumentChunk_documentVersionId_chunkIndex_key`(`documentVersionId`, `chunkIndex`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Knowledge` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `stableKey` VARCHAR(191) NOT NULL,
    `knowledgeType` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING_CONFIRM', 'CONFIRMED', 'HISTORICAL_REFERENCE', 'DEPRECATED') NOT NULL DEFAULT 'PENDING_CONFIRM',
    `title` VARCHAR(191) NOT NULL,
    `currentVersion` INTEGER NOT NULL DEFAULT 1,
    `supersedesId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Knowledge_projectId_status_knowledgeType_idx`(`projectId`, `status`, `knowledgeType`),
    UNIQUE INDEX `Knowledge_projectId_stableKey_key`(`projectId`, `stableKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `KnowledgeVersion` (
    `id` VARCHAR(191) NOT NULL,
    `knowledgeId` VARCHAR(191) NOT NULL,
    `version` INTEGER NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `content` LONGTEXT NOT NULL,
    `status` ENUM('PENDING_CONFIRM', 'CONFIRMED', 'HISTORICAL_REFERENCE', 'DEPRECATED') NOT NULL,
    `relatedModules` JSON NULL,
    `relatedPages` JSON NULL,
    `metadata` JSON NULL,
    `qdrantPointId` VARCHAR(191) NULL,
    `changeItemId` VARCHAR(191) NULL,
    `createdBy` VARCHAR(191) NOT NULL DEFAULT 'system',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `KnowledgeVersion_knowledgeId_version_key`(`knowledgeId`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `KnowledgeSource` (
    `id` VARCHAR(191) NOT NULL,
    `knowledgeVersionId` VARCHAR(191) NOT NULL,
    `chunkId` VARCHAR(191) NOT NULL,
    `quote` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `KnowledgeSource_knowledgeVersionId_chunkId_key`(`knowledgeVersionId`, `chunkId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `KnowledgeRelation` (
    `id` VARCHAR(191) NOT NULL,
    `fromId` VARCHAR(191) NOT NULL,
    `toId` VARCHAR(191) NOT NULL,
    `relationType` VARCHAR(191) NOT NULL,
    `confidence` DOUBLE NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `KnowledgeRelation_fromId_toId_relationType_key`(`fromId`, `toId`, `relationType`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `KnowledgeChangeSet` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `documentVersionId` VARCHAR(191) NULL,
    `title` VARCHAR(191) NOT NULL,
    `summary` TEXT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `baseSnapshot` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reviewedAt` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `KnowledgeChangeItem` (
    `id` VARCHAR(191) NOT NULL,
    `changeSetId` VARCHAR(191) NOT NULL,
    `knowledgeId` VARCHAR(191) NULL,
    `changeType` ENUM('ADD', 'MODIFY', 'REPLACE', 'DEPRECATE', 'RESTORE') NOT NULL,
    `knowledgeType` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `contentBefore` LONGTEXT NULL,
    `contentAfter` LONGTEXT NULL,
    `confidence` DOUBLE NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `KnowledgeChangeItem_changeSetId_status_idx`(`changeSetId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `KnowledgeConflict` (
    `id` VARCHAR(191) NOT NULL,
    `changeSetId` VARCHAR(191) NOT NULL,
    `changeItemId` VARCHAR(191) NULL,
    `currentKnowledgeId` VARCHAR(191) NULL,
    `proposedKnowledgeId` VARCHAR(191) NULL,
    `conflictType` VARCHAR(191) NOT NULL,
    `description` TEXT NOT NULL,
    `severity` VARCHAR(191) NOT NULL,
    `status` ENUM('OPEN', 'RESOLVED_KEEP_CURRENT', 'RESOLVED_ACCEPT_NEW', 'RESOLVED_MANUAL') NOT NULL DEFAULT 'OPEN',
    `resolution` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `resolvedAt` DATETIME(3) NULL,

    INDEX `KnowledgeConflict_changeSetId_status_severity_idx`(`changeSetId`, `status`, `severity`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReviewAction` (
    `id` VARCHAR(191) NOT NULL,
    `changeSetId` VARCHAR(191) NOT NULL,
    `action` VARCHAR(191) NOT NULL,
    `actor` VARCHAR(191) NOT NULL DEFAULT 'owner',
    `payload` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RetrievalTestCase` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `query` TEXT NOT NULL,
    `expectedIds` JSON NOT NULL,
    `notes` TEXT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RetrievalTestRun` (
    `id` VARCHAR(191) NOT NULL,
    `testCaseId` VARCHAR(191) NOT NULL,
    `resultIds` JSON NOT NULL,
    `metrics` JSON NOT NULL,
    `config` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AiExecutionLog` (
    `id` VARCHAR(191) NOT NULL,
    `taskType` VARCHAR(191) NOT NULL,
    `provider` VARCHAR(191) NOT NULL,
    `model` VARCHAR(191) NOT NULL,
    `promptVersion` VARCHAR(191) NOT NULL,
    `inputRef` VARCHAR(191) NULL,
    `output` JSON NULL,
    `error` TEXT NULL,
    `durationMs` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AiExecutionLog_taskType_createdAt_idx`(`taskType`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Document` ADD CONSTRAINT `Document_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DocumentVersion` ADD CONSTRAINT `DocumentVersion_documentId_fkey` FOREIGN KEY (`documentId`) REFERENCES `Document`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DocumentVersion` ADD CONSTRAINT `DocumentVersion_sourceVersionId_fkey` FOREIGN KEY (`sourceVersionId`) REFERENCES `DocumentVersion`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DocumentChunk` ADD CONSTRAINT `DocumentChunk_documentVersionId_fkey` FOREIGN KEY (`documentVersionId`) REFERENCES `DocumentVersion`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DocumentChunk` ADD CONSTRAINT `DocumentChunk_previousChunkId_fkey` FOREIGN KEY (`previousChunkId`) REFERENCES `DocumentChunk`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Knowledge` ADD CONSTRAINT `Knowledge_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Knowledge` ADD CONSTRAINT `Knowledge_supersedesId_fkey` FOREIGN KEY (`supersedesId`) REFERENCES `Knowledge`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `KnowledgeVersion` ADD CONSTRAINT `KnowledgeVersion_knowledgeId_fkey` FOREIGN KEY (`knowledgeId`) REFERENCES `Knowledge`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `KnowledgeVersion` ADD CONSTRAINT `KnowledgeVersion_changeItemId_fkey` FOREIGN KEY (`changeItemId`) REFERENCES `KnowledgeChangeItem`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `KnowledgeSource` ADD CONSTRAINT `KnowledgeSource_knowledgeVersionId_fkey` FOREIGN KEY (`knowledgeVersionId`) REFERENCES `KnowledgeVersion`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `KnowledgeSource` ADD CONSTRAINT `KnowledgeSource_chunkId_fkey` FOREIGN KEY (`chunkId`) REFERENCES `DocumentChunk`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `KnowledgeRelation` ADD CONSTRAINT `KnowledgeRelation_fromId_fkey` FOREIGN KEY (`fromId`) REFERENCES `Knowledge`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `KnowledgeRelation` ADD CONSTRAINT `KnowledgeRelation_toId_fkey` FOREIGN KEY (`toId`) REFERENCES `Knowledge`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `KnowledgeChangeSet` ADD CONSTRAINT `KnowledgeChangeSet_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `KnowledgeChangeSet` ADD CONSTRAINT `KnowledgeChangeSet_documentVersionId_fkey` FOREIGN KEY (`documentVersionId`) REFERENCES `DocumentVersion`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `KnowledgeChangeItem` ADD CONSTRAINT `KnowledgeChangeItem_changeSetId_fkey` FOREIGN KEY (`changeSetId`) REFERENCES `KnowledgeChangeSet`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `KnowledgeConflict` ADD CONSTRAINT `KnowledgeConflict_changeSetId_fkey` FOREIGN KEY (`changeSetId`) REFERENCES `KnowledgeChangeSet`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `KnowledgeConflict` ADD CONSTRAINT `KnowledgeConflict_changeItemId_fkey` FOREIGN KEY (`changeItemId`) REFERENCES `KnowledgeChangeItem`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `KnowledgeConflict` ADD CONSTRAINT `KnowledgeConflict_currentKnowledgeId_fkey` FOREIGN KEY (`currentKnowledgeId`) REFERENCES `Knowledge`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `KnowledgeConflict` ADD CONSTRAINT `KnowledgeConflict_proposedKnowledgeId_fkey` FOREIGN KEY (`proposedKnowledgeId`) REFERENCES `Knowledge`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReviewAction` ADD CONSTRAINT `ReviewAction_changeSetId_fkey` FOREIGN KEY (`changeSetId`) REFERENCES `KnowledgeChangeSet`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RetrievalTestCase` ADD CONSTRAINT `RetrievalTestCase_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RetrievalTestRun` ADD CONSTRAINT `RetrievalTestRun_testCaseId_fkey` FOREIGN KEY (`testCaseId`) REFERENCES `RetrievalTestCase`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
