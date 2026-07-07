ALTER TABLE `PrdDocument`
  ADD COLUMN `status` ENUM('DRAFT', 'REVIEWING', 'CONFIRMED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT';

ALTER TABLE `PrdVersion`
  ADD COLUMN `blocksSnapshot` JSON NULL,
  ADD COLUMN `summary` VARCHAR(191) NULL;

CREATE TABLE `PrdBlock` (
  `id` VARCHAR(191) NOT NULL,
  `prdId` VARCHAR(191) NOT NULL,
  `parentId` VARCHAR(191) NULL,
  `type` VARCHAR(191) NOT NULL,
  `content` JSON NOT NULL,
  `attrs` JSON NULL,
  `sortOrder` INTEGER NOT NULL,
  `createdBy` VARCHAR(191) NOT NULL DEFAULT 'local-user',
  `updatedBy` VARCHAR(191) NOT NULL DEFAULT 'local-user',
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `PrdComment` (
  `id` VARCHAR(191) NOT NULL,
  `prdId` VARCHAR(191) NOT NULL,
  `blockId` VARCHAR(191) NULL,
  `range` JSON NULL,
  `content` TEXT NOT NULL,
  `status` VARCHAR(191) NOT NULL DEFAULT 'OPEN',
  `createdBy` VARCHAR(191) NOT NULL DEFAULT 'local-user',
  `resolvedBy` VARCHAR(191) NULL,
  `resolvedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE INDEX `PrdDocument_projectId_status_idx` ON `PrdDocument`(`projectId`, `status`);
CREATE INDEX `PrdBlock_prdId_parentId_sortOrder_idx` ON `PrdBlock`(`prdId`, `parentId`, `sortOrder`);
CREATE INDEX `PrdComment_prdId_status_idx` ON `PrdComment`(`prdId`, `status`);
CREATE INDEX `PrdComment_blockId_idx` ON `PrdComment`(`blockId`);

ALTER TABLE `PrdBlock`
  ADD CONSTRAINT `PrdBlock_prdId_fkey`
  FOREIGN KEY (`prdId`) REFERENCES `PrdDocument`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `PrdComment`
  ADD CONSTRAINT `PrdComment_prdId_fkey`
  FOREIGN KEY (`prdId`) REFERENCES `PrdDocument`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
