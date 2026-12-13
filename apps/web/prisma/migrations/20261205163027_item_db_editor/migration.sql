-- AlterTable
ALTER TABLE `syncjob` MODIFY `type` ENUM('CREATE_GAME_ACCOUNT', 'CHANGE_PASSWORD', 'DELIVER_REWARD', 'BAN', 'UNBAN', 'LOCK_ACCOUNT', 'UNLOCK_ACCOUNT', 'TRANSFER_ACCOUNT', 'PULL_ITEM_DB', 'APPLY_ITEM_DB') NOT NULL;

-- CreateTable
CREATE TABLE `ItemDbBase` (
    `id` INTEGER NOT NULL,
    `aegis` VARCHAR(64) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `type` VARCHAR(20) NOT NULL,
    `data` JSON NOT NULL,
    `revision` VARCHAR(64) NOT NULL,

    INDEX `ItemDbBase_aegis_idx`(`aegis`),
    INDEX `ItemDbBase_name_idx`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ItemDbOverride` (
    `itemId` INTEGER NOT NULL,
    `published` JSON NULL,
    `draft` JSON NULL,
    `hasDraft` BOOLEAN NOT NULL DEFAULT false,
    `isNew` BOOLEAN NOT NULL DEFAULT false,
    `note` VARCHAR(255) NULL,
    `updatedById` VARCHAR(191) NULL,
    `updatedAt` DATETIME(3) NOT NULL,
    `publishedAt` DATETIME(3) NULL,

    INDEX `ItemDbOverride_hasDraft_idx`(`hasDraft`),
    PRIMARY KEY (`itemId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ItemDbRelease` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `entries` JSON NOT NULL,
    `changes` JSON NOT NULL,
    `reload` VARCHAR(10) NOT NULL,
    `note` VARCHAR(255) NULL,
    `jobKey` VARCHAR(128) NOT NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ItemDbRelease_jobKey_key`(`jobKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
