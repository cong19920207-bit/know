CREATE TABLE `KnowledgeChatSession` (
  `id` VARCHAR(191) NOT NULL,
  `projectId` VARCHAR(191) NOT NULL,
  `title` VARCHAR(191) NOT NULL DEFAULT '知识对话',
  `position` INTEGER NOT NULL DEFAULT 0,
  `archivedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `KnowledgeChatMessage` (
  `id` VARCHAR(191) NOT NULL,
  `sessionId` VARCHAR(191) NOT NULL,
  `role` VARCHAR(191) NOT NULL,
  `content` LONGTEXT NOT NULL,
  `sources` JSON NULL,
  `sourceNotes` JSON NULL,
  `followups` JSON NULL,
  `generated` BOOLEAN NOT NULL DEFAULT false,
  `tokenEstimate` INTEGER NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE INDEX `KnowledgeChatSession_projectId_archivedAt_updatedAt_idx` ON `KnowledgeChatSession`(`projectId`, `archivedAt`, `updatedAt`);
CREATE INDEX `KnowledgeChatMessage_sessionId_createdAt_idx` ON `KnowledgeChatMessage`(`sessionId`, `createdAt`);

ALTER TABLE `KnowledgeChatSession`
  ADD CONSTRAINT `KnowledgeChatSession_projectId_fkey`
  FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `KnowledgeChatMessage`
  ADD CONSTRAINT `KnowledgeChatMessage_sessionId_fkey`
  FOREIGN KEY (`sessionId`) REFERENCES `KnowledgeChatSession`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
