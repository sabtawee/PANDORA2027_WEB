-- AlterTable
ALTER TABLE `SyncJob`
    MODIFY `type` ENUM('CREATE_GAME_ACCOUNT', 'CHANGE_PASSWORD', 'DELIVER_REWARD', 'BAN', 'UNBAN', 'LOCK_ACCOUNT', 'UNLOCK_ACCOUNT', 'TRANSFER_ACCOUNT', 'PULL_ITEM_DB', 'APPLY_ITEM_DB', 'DELIVER_CASH', 'CANCEL_CASH', 'APPLY_ITEM_COLLECTION') NOT NULL;

-- CreateTable
CREATE TABLE `ItemColSet` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `sort` INTEGER NOT NULL DEFAULT 0,
    `enabled` BOOLEAN NOT NULL DEFAULT false,
    `title` VARCHAR(100) NOT NULL,
    `description` VARCHAR(255) NOT NULL DEFAULT '',
    `items` JSON NOT NULL,
    `rewards` JSON NOT NULL,
    `updatedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ItemColRelease` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `sets` JSON NOT NULL,
    `jobKey` VARCHAR(128) NOT NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ItemColRelease_jobKey_key`(`jobKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Three samples, switched off
INSERT INTO `ItemColSet` (`sort`, `enabled`, `title`, `description`, `items`, `rewards`, `updatedAt`) VALUES
(10, false, 'ของเก็บจากทุ่งหญ้า', 'ของที่มอนสเตอร์รอบเมือง Prontera ทำหล่นไว้', '[{"itemId":909,"amount":100},{"itemId":914,"amount":50},{"itemId":705,"amount":50},{"itemId":949,"amount":50}]', '[{"bonus":"bMaxHP","param":"","value":30}]', CURRENT_TIMESTAMP(3)),
(20, false, 'กระเป๋านักล่า', 'หนังและเขี้ยวจากสัตว์ป่า', '[{"itemId":919,"amount":50},{"itemId":948,"amount":30},{"itemId":920,"amount":30},{"itemId":913,"amount":50}]', '[{"bonus":"bAddMaxWeight","param":"","value":20}]', CURRENT_TIMESTAMP(3)),
(30, false, 'ความลับของสุสาน', 'เศษซากจากผู้ที่ไม่ยอมหลับใหล', '[{"itemId":932,"amount":50},{"itemId":957,"amount":50},{"itemId":938,"amount":50}]', '[{"bonus":"bSubRace","param":"RC_Undead","value":1}]', CURRENT_TIMESTAMP(3));
