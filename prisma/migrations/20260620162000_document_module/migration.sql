ALTER TABLE `Document` ADD COLUMN `moduleId` VARCHAR(191) NULL;

CREATE INDEX `Document_moduleId_idx` ON `Document`(`moduleId`);

ALTER TABLE `Document` ADD CONSTRAINT `Document_moduleId_fkey` FOREIGN KEY (`moduleId`) REFERENCES `ProjectModule`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
