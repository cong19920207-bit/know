CREATE TABLE `ProjectModule` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `description` TEXT NULL,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `archivedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  UNIQUE INDEX `ProjectModule_projectId_name_key`(`projectId`, `name`),
  INDEX `ProjectModule_projectId_sortOrder_idx`(`projectId`, `sortOrder`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `Requirement`
  ADD COLUMN `moduleId` VARCHAR(191) NULL;

ALTER TABLE `RequirementAnalysis`
  ADD COLUMN `moduleId` VARCHAR(191) NULL;

INSERT INTO `ProjectModule` (`id`, `projectId`, `name`, `sortOrder`, `createdAt`, `updatedAt`)
SELECT UUID(), source.`projectId`, source.`moduleName`, source.`sortOrder`, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM (
  SELECT `projectId`, `moduleName`, ROW_NUMBER() OVER (PARTITION BY `projectId` ORDER BY MIN(`createdAt`), `moduleName`) - 1 AS `sortOrder`
  FROM `RequirementAnalysis`
  WHERE `moduleName` IS NOT NULL AND TRIM(`moduleName`) <> ''
  GROUP BY `projectId`, `moduleName`
) AS source;

UPDATE `RequirementAnalysis` AS analysis
INNER JOIN `ProjectModule` AS module
  ON module.`projectId` = analysis.`projectId`
  AND module.`name` = analysis.`moduleName`
SET analysis.`moduleId` = module.`id`
WHERE analysis.`moduleId` IS NULL;

CREATE INDEX `Requirement_moduleId_idx` ON `Requirement`(`moduleId`);
CREATE INDEX `ReqAnalysis_module_idx` ON `RequirementAnalysis`(`moduleId`);

ALTER TABLE `ProjectModule`
  ADD CONSTRAINT `ProjectModule_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `Requirement`
  ADD CONSTRAINT `Requirement_moduleId_fkey` FOREIGN KEY (`moduleId`) REFERENCES `ProjectModule`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `RequirementAnalysis`
  ADD CONSTRAINT `RequirementAnalysis_moduleId_fkey` FOREIGN KEY (`moduleId`) REFERENCES `ProjectModule`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
