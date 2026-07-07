ALTER TABLE `Requirement`
  ADD COLUMN `targetVersion` VARCHAR(191) NULL,
  ADD COLUMN `completedAt` DATETIME(3) NULL;
