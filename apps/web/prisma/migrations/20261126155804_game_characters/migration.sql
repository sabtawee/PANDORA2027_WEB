-- AlterTable
ALTER TABLE `GameAccountLink` ADD COLUMN `gameLoginCount` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `gameState` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `gameSyncedAt` DATETIME(3) NULL,
    ADD COLUMN `gameUnbanTime` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `lastGameLoginAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `GameCharacter` (
    `charId` INTEGER NOT NULL,
    `rathenaAccountId` INTEGER NOT NULL,
    `slot` INTEGER NOT NULL,
    `name` VARCHAR(30) NOT NULL,
    `jobId` INTEGER NOT NULL,
    `baseLevel` INTEGER NOT NULL,
    `jobLevel` INTEGER NOT NULL,
    `zeny` INTEGER NOT NULL,
    `hp` INTEGER NOT NULL,
    `maxHp` INTEGER NOT NULL,
    `sp` INTEGER NOT NULL,
    `maxSp` INTEGER NOT NULL,
    `str` INTEGER NOT NULL,
    `agi` INTEGER NOT NULL,
    `vit` INTEGER NOT NULL,
    `int` INTEGER NOT NULL,
    `dex` INTEGER NOT NULL,
    `luk` INTEGER NOT NULL,
    `lastMap` VARCHAR(16) NOT NULL,
    `online` BOOLEAN NOT NULL DEFAULT false,
    `guildName` VARCHAR(30) NULL,
    `partyName` VARCHAR(30) NULL,
    `lastLogin` DATETIME(3) NULL,
    `deleteDate` INTEGER NOT NULL DEFAULT 0,
    `syncedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `GameCharacter_rathenaAccountId_idx`(`rathenaAccountId`),
    PRIMARY KEY (`charId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `GameCharacter` ADD CONSTRAINT `GameCharacter_rathenaAccountId_fkey` FOREIGN KEY (`rathenaAccountId`) REFERENCES `GameAccountLink`(`rathenaAccountId`) ON DELETE CASCADE ON UPDATE CASCADE;
