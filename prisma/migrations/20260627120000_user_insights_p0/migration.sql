CREATE TABLE `UserSample` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `sampleCode` VARCHAR(191) NOT NULL,
  `displayName` VARCHAR(191) NOT NULL,
  `sampleType` ENUM('END_USER', 'CUSTOMER', 'DECISION_MAKER', 'OPERATOR', 'OPERATION_TARGET', 'AFFECTED_USER') NOT NULL,
  `attributes` JSON NULL,
  `behaviorSummary` TEXT NULL,
  `jobs` TEXT NULL,
  `goals` TEXT NULL,
  `pains` TEXT NULL,
  `quotes` TEXT NULL,
  `sourceType` ENUM('INTERVIEW', 'SURVEY', 'SUPPORT_TICKET', 'OPERATION_NOTE', 'SALES_FEEDBACK', 'BEHAVIOR_EXPORT', 'OTHER') NULL,
  `sourceDescription` TEXT NULL,
  `allowLlmContext` BOOLEAN NOT NULL DEFAULT true,
  `status` ENUM('DRAFT', 'NEEDS_REVIEW', 'CONFIRMED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `RawMaterial` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `sampleId` VARCHAR(191) NOT NULL,
  `title` VARCHAR(191) NOT NULL,
  `materialType` ENUM('INTERVIEW', 'SURVEY', 'SUPPORT_TICKET', 'OPERATION_NOTE', 'SALES_FEEDBACK', 'BEHAVIOR_EXPORT', 'OTHER') NOT NULL DEFAULT 'OTHER',
  `content` LONGTEXT NULL,
  `fileName` VARCHAR(191) NULL,
  `filePath` VARCHAR(191) NULL,
  `fileType` VARCHAR(191) NULL,
  `fileSize` INTEGER NULL,
  `fileHash` VARCHAR(191) NULL,
  `sourceDescription` TEXT NULL,
  `allowLlmContext` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `SampleEvidence` (
  `id` VARCHAR(191) NOT NULL,
  `sampleId` VARCHAR(191) NOT NULL,
  `rawMaterialId` VARCHAR(191) NULL,
  `sourceType` ENUM('INTERVIEW', 'SURVEY', 'SUPPORT_TICKET', 'OPERATION_NOTE', 'SALES_FEEDBACK', 'BEHAVIOR_EXPORT', 'OTHER') NULL,
  `sourceDescription` TEXT NULL,
  `quoteOrSummary` LONGTEXT NOT NULL,
  `evidenceKind` ENUM('FACT', 'QUOTE', 'DATA', 'OPINION', 'ASSUMPTION', 'UNKNOWN') NOT NULL DEFAULT 'FACT',
  `timeRange` VARCHAR(191) NULL,
  `confidence` DOUBLE NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `SegmentationModel` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `purpose` TEXT NOT NULL,
  `method` TEXT NOT NULL,
  `scope` TEXT NOT NULL,
  `relationType` ENUM('EXCLUSIVE', 'OVERLAPPING', 'MATRIX') NOT NULL DEFAULT 'OVERLAPPING',
  `updateCycle` TEXT NULL,
  `evidenceRequirements` TEXT NULL,
  `qualityCriteria` TEXT NOT NULL,
  `confidence` DOUBLE NULL,
  `status` ENUM('DRAFT', 'NEEDS_REVIEW', 'CONFIRMED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
  `version` INTEGER NOT NULL DEFAULT 1,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `UserSegment` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `modelId` VARCHAR(191) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `sourceType` ENUM('MANUAL', 'RULE', 'STATIC_SAMPLE', 'LLM_CLUSTER', 'ALGORITHM_CANDIDATE') NOT NULL DEFAULT 'MANUAL',
  `definitionRules` TEXT NOT NULL,
  `representativeTraits` TEXT NULL,
  `evidenceSummary` TEXT NULL,
  `jobs` TEXT NULL,
  `pains` TEXT NULL,
  `opportunities` TEXT NULL,
  `operationStrategy` TEXT NULL,
  `requirementStrategy` TEXT NULL,
  `risks` TEXT NULL,
  `sizeEstimate` TEXT NULL,
  `confidence` DOUBLE NULL,
  `status` ENUM('DRAFT', 'NEEDS_REVIEW', 'CONFIRMED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
  `llmRunId` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `SegmentSample` (
  `segmentId` VARCHAR(191) NOT NULL,
  `sampleId` VARCHAR(191) NOT NULL,
  `matchReason` TEXT NULL,
  `confidence` DOUBLE NULL,
  `assignedBy` ENUM('MANUAL', 'RULE', 'LLM', 'IMPORT') NOT NULL DEFAULT 'MANUAL',
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (`segmentId`, `sampleId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `UserProfile` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `sourceSegmentId` VARCHAR(191) NULL,
  `sourceModelId` VARCHAR(191) NULL,
  `name` VARCHAR(191) NOT NULL,
  `type` ENUM('RESEARCH', 'OPERATION', 'DECISION_MAKER', 'OPERATOR', 'AFFECTED_USER') NOT NULL DEFAULT 'RESEARCH',
  `summary` TEXT NULL,
  `groupTraits` TEXT NULL,
  `background` TEXT NULL,
  `jtbd` TEXT NULL,
  `goals` TEXT NULL,
  `pains` TEXT NULL,
  `behaviors` TEXT NULL,
  `triggers` TEXT NULL,
  `successCriteria` TEXT NULL,
  `objections` TEXT NULL,
  `productImplications` TEXT NULL,
  `operationImplications` TEXT NULL,
  `evidenceSummary` TEXT NULL,
  `assumptions` TEXT NULL,
  `boundaries` TEXT NULL,
  `confidence` DOUBLE NULL,
  `status` ENUM('DRAFT', 'NEEDS_REVIEW', 'CONFIRMED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
  `version` INTEGER NOT NULL DEFAULT 1,
  `llmRunId` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ProfileEvidence` (
  `id` VARCHAR(191) NOT NULL,
  `profileId` VARCHAR(191) NOT NULL,
  `sourceType` ENUM('INTERVIEW', 'SURVEY', 'SUPPORT_TICKET', 'OPERATION_NOTE', 'SALES_FEEDBACK', 'BEHAVIOR_EXPORT', 'OTHER') NULL,
  `sourceDescription` TEXT NULL,
  `sampleSize` INTEGER NULL,
  `timeRange` VARCHAR(191) NULL,
  `quoteOrSummary` LONGTEXT NOT NULL,
  `supportedClaim` TEXT NULL,
  `confidence` DOUBLE NULL,
  `evidenceKind` ENUM('FACT', 'QUOTE', 'DATA', 'OPINION', 'ASSUMPTION', 'UNKNOWN') NOT NULL DEFAULT 'FACT',
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `SimulatedRole` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `sourceProfileId` VARCHAR(191) NOT NULL,
  `sourceSegmentId` VARCHAR(191) NULL,
  `roleType` ENUM('TYPICAL_ROLE', 'EDGE_ROLE', 'NEGATIVE_ROLE', 'DECISION_ROLE') NOT NULL DEFAULT 'TYPICAL_ROLE',
  `description` TEXT NULL,
  `goals` TEXT NULL,
  `pains` TEXT NULL,
  `likelyQuestions` TEXT NULL,
  `likelyObjections` TEXT NULL,
  `acceptanceConditions` TEXT NULL,
  `validationQuestions` TEXT NULL,
  `confidence` DOUBLE NULL,
  `status` ENUM('DRAFT', 'NEEDS_REVIEW', 'CONFIRMED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
  `llmRunId` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `RoleSimulation` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `profileId` VARCHAR(191) NOT NULL,
  `segmentId` VARCHAR(191) NOT NULL,
  `simulatedRoleId` VARCHAR(191) NULL,
  `segmentationModelIds` JSON NULL,
  `scenarioType` VARCHAR(191) NOT NULL,
  `scenarioDescription` TEXT NULL,
  `goal` TEXT NULL,
  `constraints` TEXT NULL,
  `purpose` TEXT NULL,
  `output` JSON NULL,
  `evidenceNotes` TEXT NULL,
  `assumptionNotes` TEXT NULL,
  `llmRunId` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `LlmAnalysisRun` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `taskType` ENUM('SEGMENT_SUGGESTION', 'CLUSTERING', 'PROFILE_GENERATION', 'ROLE_GENERATION', 'ROLE_SIMULATION') NOT NULL,
  `provider` VARCHAR(191) NOT NULL,
  `model` VARCHAR(191) NOT NULL,
  `promptVersion` VARCHAR(191) NOT NULL,
  `inputSampleIds` JSON NULL,
  `inputRawMaterialIds` JSON NULL,
  `inputSegmentIds` JSON NULL,
  `inputProfileIds` JSON NULL,
  `inputSummary` LONGTEXT NULL,
  `confirmedBeforeSend` BOOLEAN NOT NULL DEFAULT false,
  `confirmationSnapshot` JSON NULL,
  `output` JSON NULL,
  `status` ENUM('DRAFT', 'NEEDS_REVIEW', 'CONFIRMED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
  `humanEdited` BOOLEAN NOT NULL DEFAULT false,
  `confirmedBy` VARCHAR(191) NULL,
  `confirmedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE UNIQUE INDEX `UserSample_projectId_sampleCode_key` ON `UserSample`(`projectId`, `sampleCode`);
CREATE INDEX `UserSample_projectId_status_updatedAt_idx` ON `UserSample`(`projectId`, `status`, `updatedAt`);
CREATE INDEX `UserSample_sampleType_idx` ON `UserSample`(`sampleType`);
CREATE INDEX `RawMaterial_projectId_materialType_idx` ON `RawMaterial`(`projectId`, `materialType`);
CREATE INDEX `RawMaterial_sampleId_createdAt_idx` ON `RawMaterial`(`sampleId`, `createdAt`);
CREATE INDEX `RawMaterial_fileHash_idx` ON `RawMaterial`(`fileHash`);
CREATE INDEX `SampleEvidence_sampleId_evidenceKind_idx` ON `SampleEvidence`(`sampleId`, `evidenceKind`);
CREATE INDEX `SampleEvidence_rawMaterialId_idx` ON `SampleEvidence`(`rawMaterialId`);
CREATE INDEX `SegmentationModel_projectId_status_updatedAt_idx` ON `SegmentationModel`(`projectId`, `status`, `updatedAt`);
CREATE INDEX `UserSegment_projectId_status_updatedAt_idx` ON `UserSegment`(`projectId`, `status`, `updatedAt`);
CREATE INDEX `UserSegment_modelId_status_idx` ON `UserSegment`(`modelId`, `status`);
CREATE INDEX `UserSegment_llmRunId_idx` ON `UserSegment`(`llmRunId`);
CREATE INDEX `SegmentSample_sampleId_idx` ON `SegmentSample`(`sampleId`);
CREATE INDEX `UserProfile_projectId_status_updatedAt_idx` ON `UserProfile`(`projectId`, `status`, `updatedAt`);
CREATE INDEX `UserProfile_sourceSegmentId_idx` ON `UserProfile`(`sourceSegmentId`);
CREATE INDEX `UserProfile_sourceModelId_idx` ON `UserProfile`(`sourceModelId`);
CREATE INDEX `UserProfile_llmRunId_idx` ON `UserProfile`(`llmRunId`);
CREATE INDEX `ProfileEvidence_profileId_evidenceKind_idx` ON `ProfileEvidence`(`profileId`, `evidenceKind`);
CREATE INDEX `SimulatedRole_projectId_status_updatedAt_idx` ON `SimulatedRole`(`projectId`, `status`, `updatedAt`);
CREATE INDEX `SimulatedRole_sourceProfileId_idx` ON `SimulatedRole`(`sourceProfileId`);
CREATE INDEX `SimulatedRole_sourceSegmentId_idx` ON `SimulatedRole`(`sourceSegmentId`);
CREATE INDEX `SimulatedRole_llmRunId_idx` ON `SimulatedRole`(`llmRunId`);
CREATE INDEX `RoleSimulation_projectId_createdAt_idx` ON `RoleSimulation`(`projectId`, `createdAt`);
CREATE INDEX `RoleSimulation_profileId_idx` ON `RoleSimulation`(`profileId`);
CREATE INDEX `RoleSimulation_segmentId_idx` ON `RoleSimulation`(`segmentId`);
CREATE INDEX `RoleSimulation_simulatedRoleId_idx` ON `RoleSimulation`(`simulatedRoleId`);
CREATE INDEX `RoleSimulation_llmRunId_idx` ON `RoleSimulation`(`llmRunId`);
CREATE INDEX `LlmAnalysisRun_projectId_taskType_createdAt_idx` ON `LlmAnalysisRun`(`projectId`, `taskType`, `createdAt`);
CREATE INDEX `LlmAnalysisRun_status_idx` ON `LlmAnalysisRun`(`status`);

ALTER TABLE `UserSample`
  ADD CONSTRAINT `UserSample_projectId_fkey`
  FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `RawMaterial`
  ADD CONSTRAINT `RawMaterial_projectId_fkey`
  FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `RawMaterial_sampleId_fkey`
  FOREIGN KEY (`sampleId`) REFERENCES `UserSample`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `SampleEvidence`
  ADD CONSTRAINT `SampleEvidence_sampleId_fkey`
  FOREIGN KEY (`sampleId`) REFERENCES `UserSample`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `SampleEvidence_rawMaterialId_fkey`
  FOREIGN KEY (`rawMaterialId`) REFERENCES `RawMaterial`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `SegmentationModel`
  ADD CONSTRAINT `SegmentationModel_projectId_fkey`
  FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `UserSegment`
  ADD CONSTRAINT `UserSegment_projectId_fkey`
  FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `UserSegment_modelId_fkey`
  FOREIGN KEY (`modelId`) REFERENCES `SegmentationModel`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `SegmentSample`
  ADD CONSTRAINT `SegmentSample_segmentId_fkey`
  FOREIGN KEY (`segmentId`) REFERENCES `UserSegment`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `SegmentSample_sampleId_fkey`
  FOREIGN KEY (`sampleId`) REFERENCES `UserSample`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `UserProfile`
  ADD CONSTRAINT `UserProfile_projectId_fkey`
  FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `UserProfile_sourceSegmentId_fkey`
  FOREIGN KEY (`sourceSegmentId`) REFERENCES `UserSegment`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `UserProfile_sourceModelId_fkey`
  FOREIGN KEY (`sourceModelId`) REFERENCES `SegmentationModel`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `ProfileEvidence`
  ADD CONSTRAINT `ProfileEvidence_profileId_fkey`
  FOREIGN KEY (`profileId`) REFERENCES `UserProfile`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `SimulatedRole`
  ADD CONSTRAINT `SimulatedRole_projectId_fkey`
  FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `SimulatedRole_sourceProfileId_fkey`
  FOREIGN KEY (`sourceProfileId`) REFERENCES `UserProfile`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `SimulatedRole_sourceSegmentId_fkey`
  FOREIGN KEY (`sourceSegmentId`) REFERENCES `UserSegment`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `RoleSimulation`
  ADD CONSTRAINT `RoleSimulation_projectId_fkey`
  FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `RoleSimulation_profileId_fkey`
  FOREIGN KEY (`profileId`) REFERENCES `UserProfile`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `RoleSimulation_segmentId_fkey`
  FOREIGN KEY (`segmentId`) REFERENCES `UserSegment`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `RoleSimulation_simulatedRoleId_fkey`
  FOREIGN KEY (`simulatedRoleId`) REFERENCES `SimulatedRole`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `LlmAnalysisRun`
  ADD CONSTRAINT `LlmAnalysisRun_projectId_fkey`
  FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
