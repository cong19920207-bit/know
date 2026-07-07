CREATE TABLE `RequirementAnalysis` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `requirementId` VARCHAR(191) NULL,
  `title` VARCHAR(191) NOT NULL,
  `moduleName` VARCHAR(191) NOT NULL,
  `sourceOptions` JSON NOT NULL,
  `typeOptions` JSON NOT NULL,
  `targetVersion` VARCHAR(191) NULL,
  `urgency` VARCHAR(191) NOT NULL,
  `linkHistory` BOOLEAN NOT NULL DEFAULT false,
  `supplemental` TEXT NULL,
  `answers` JSON NULL,
  `status` ENUM('DRAFT', 'NEEDS_INPUT', 'INFO_CONFIRMED', 'FRAMEWORK_GENERATED', 'FRAMEWORK_CONFIRMED', 'BUSINESS_LOGIC_GENERATED', 'MINDMAP_GENERATED', 'PROTOTYPE_PROMPT_GENERATED', 'READY_FOR_ARCHIVE') NOT NULL DEFAULT 'DRAFT',
  `analysisPriority` VARCHAR(191) NULL,
  `riskTags` JSON NULL,
  `extractKnowledge` BOOLEAN NOT NULL DEFAULT false,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `RequirementAnalysisArtifact` (
  `id` VARCHAR(191) NOT NULL,
  `analysisId` VARCHAR(191) NOT NULL,
  `artifactType` ENUM('FRAMEWORK', 'MINDMAP', 'BUSINESS_LOGIC', 'PROTOTYPE_PROMPT') NOT NULL,
  `tool` ENUM('CURSOR', 'FIGMA', 'MODAO') NULL,
  `title` VARCHAR(191) NOT NULL,
  `content` LONGTEXT NOT NULL,
  `structured` JSON NULL,
  `version` INTEGER NOT NULL DEFAULT 1,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE INDEX `ReqAnalysis_project_status_updated_idx` ON `RequirementAnalysis`(`projectId`, `status`, `updatedAt`);
CREATE INDEX `ReqAnalysis_requirement_idx` ON `RequirementAnalysis`(`requirementId`);
CREATE INDEX `ReqAnalysisArtifact_analysis_type_created_idx` ON `RequirementAnalysisArtifact`(`analysisId`, `artifactType`, `createdAt`);

ALTER TABLE `RequirementAnalysis`
  ADD CONSTRAINT `RequirementAnalysis_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `RequirementAnalysis`
  ADD CONSTRAINT `RequirementAnalysis_requirementId_fkey` FOREIGN KEY (`requirementId`) REFERENCES `Requirement`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `RequirementAnalysisArtifact`
  ADD CONSTRAINT `RequirementAnalysisArtifact_analysisId_fkey` FOREIGN KEY (`analysisId`) REFERENCES `RequirementAnalysis`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
