/*
  Warnings:

  - You are about to alter the column `knowledgeType` on the `Knowledge` table. The data in that column could be lost. The data in that column will be cast from `VarChar(191)` to `Enum(EnumId(7))`.
  - Added the required column `documentId` to the `DocumentChunk` table without a default value. This is not possible if the table is not empty.
  - Added the required column `projectId` to the `DocumentChunk` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `DocumentChunk` ADD COLUMN `documentId` VARCHAR(191) NOT NULL,
    ADD COLUMN `indexError` TEXT NULL,
    ADD COLUMN `indexStatus` ENUM('PENDING', 'INDEXING', 'INDEXED', 'FAILED') NOT NULL DEFAULT 'PENDING',
    ADD COLUMN `projectId` VARCHAR(191) NOT NULL;

-- AlterTable
ALTER TABLE `Knowledge` MODIFY `knowledgeType` ENUM('BUSINESS_RULE', 'PRODUCT_FEATURE', 'PROCESS', 'TERM', 'CONSTRAINT', 'DECISION', 'OTHER') NOT NULL,
    MODIFY `status` ENUM('PENDING_CONFIRM', 'CONFIRMED', 'HISTORICAL_REFERENCE', 'DEPRECATED') NOT NULL DEFAULT 'CONFIRMED';

-- AlterTable
ALTER TABLE `KnowledgeVersion` ADD COLUMN `indexError` TEXT NULL,
    ADD COLUMN `indexStatus` ENUM('PENDING', 'INDEXING', 'INDEXED', 'FAILED') NOT NULL DEFAULT 'PENDING';

-- CreateTable
CREATE TABLE `Requirement` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `status` ENUM('BACKLOG', 'PLANNED', 'IN_PROGRESS', 'DONE', 'ARCHIVED') NOT NULL DEFAULT 'BACKLOG',
    `priority` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Requirement_projectId_status_idx`(`projectId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PrdDocument` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `currentVersion` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `PrdDocument_projectId_updatedAt_idx`(`projectId`, `updatedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PrdVersion` (
    `id` VARCHAR(191) NOT NULL,
    `prdId` VARCHAR(191) NOT NULL,
    `version` INTEGER NOT NULL,
    `content` LONGTEXT NOT NULL,
    `createdBy` VARCHAR(191) NOT NULL DEFAULT 'local-user',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `PrdVersion_prdId_version_key`(`prdId`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PrdRequirement` (
    `prdId` VARCHAR(191) NOT NULL,
    `requirementId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PrdRequirement_requirementId_idx`(`requirementId`),
    PRIMARY KEY (`prdId`, `requirementId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CandidateKnowledge` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `documentVersionId` VARCHAR(191) NULL,
    `knowledgeType` ENUM('BUSINESS_RULE', 'PRODUCT_FEATURE', 'PROCESS', 'TERM', 'CONSTRAINT', 'DECISION', 'OTHER') NOT NULL,
    `status` ENUM('PENDING_CONFIRM', 'CONFIRMED', 'HISTORICAL_REFERENCE', 'DEPRECATED') NOT NULL DEFAULT 'PENDING_CONFIRM',
    `title` VARCHAR(191) NOT NULL,
    `content` LONGTEXT NOT NULL,
    `confidence` DOUBLE NULL,
    `aiOutput` JSON NULL,
    `confirmedKnowledgeId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `CandidateKnowledge_confirmedKnowledgeId_key`(`confirmedKnowledgeId`),
    INDEX `CandidateKnowledge_projectId_status_knowledgeType_idx`(`projectId`, `status`, `knowledgeType`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CandidateKnowledgeSource` (
    `candidateId` VARCHAR(191) NOT NULL,
    `chunkId` VARCHAR(191) NOT NULL,
    `quote` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `CandidateKnowledgeSource_chunkId_idx`(`chunkId`),
    PRIMARY KEY (`candidateId`, `chunkId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `DocumentChunk_projectId_indexStatus_idx` ON `DocumentChunk`(`projectId`, `indexStatus`);

-- CreateIndex
CREATE INDEX `DocumentChunk_documentId_idx` ON `DocumentChunk`(`documentId`);

-- AddForeignKey
ALTER TABLE `Requirement` ADD CONSTRAINT `Requirement_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrdDocument` ADD CONSTRAINT `PrdDocument_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrdVersion` ADD CONSTRAINT `PrdVersion_prdId_fkey` FOREIGN KEY (`prdId`) REFERENCES `PrdDocument`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrdRequirement` ADD CONSTRAINT `PrdRequirement_prdId_fkey` FOREIGN KEY (`prdId`) REFERENCES `PrdDocument`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrdRequirement` ADD CONSTRAINT `PrdRequirement_requirementId_fkey` FOREIGN KEY (`requirementId`) REFERENCES `Requirement`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DocumentChunk` ADD CONSTRAINT `DocumentChunk_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DocumentChunk` ADD CONSTRAINT `DocumentChunk_documentId_fkey` FOREIGN KEY (`documentId`) REFERENCES `Document`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CandidateKnowledge` ADD CONSTRAINT `CandidateKnowledge_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CandidateKnowledge` ADD CONSTRAINT `CandidateKnowledge_documentVersionId_fkey` FOREIGN KEY (`documentVersionId`) REFERENCES `DocumentVersion`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CandidateKnowledge` ADD CONSTRAINT `CandidateKnowledge_confirmedKnowledgeId_fkey` FOREIGN KEY (`confirmedKnowledgeId`) REFERENCES `Knowledge`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CandidateKnowledgeSource` ADD CONSTRAINT `CandidateKnowledgeSource_candidateId_fkey` FOREIGN KEY (`candidateId`) REFERENCES `CandidateKnowledge`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CandidateKnowledgeSource` ADD CONSTRAINT `CandidateKnowledgeSource_chunkId_fkey` FOREIGN KEY (`chunkId`) REFERENCES `DocumentChunk`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
