-- CreateTable
CREATE TABLE `GameItem` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `rathenaAccountId` INTEGER NOT NULL,
    `charId` INTEGER NULL,
    `location` ENUM('INVENTORY', 'CART', 'STORAGE') NOT NULL,
    `itemId` INTEGER NOT NULL,
    `amount` INTEGER NOT NULL,
    `equip` INTEGER NOT NULL DEFAULT 0,
    `identify` BOOLEAN NOT NULL DEFAULT true,
    `refine` INTEGER NOT NULL DEFAULT 0,
    `attribute` INTEGER NOT NULL DEFAULT 0,
    `card0` INTEGER NOT NULL DEFAULT 0,
    `card1` INTEGER NOT NULL DEFAULT 0,
    `card2` INTEGER NOT NULL DEFAULT 0,
    `card3` INTEGER NOT NULL DEFAULT 0,
    `options` JSON NULL,
    `enchantGrade` INTEGER NOT NULL DEFAULT 0,
    `bound` INTEGER NOT NULL DEFAULT 0,
    `expireTime` INTEGER NOT NULL DEFAULT 0,

    INDEX `GameItem_rathenaAccountId_location_idx`(`rathenaAccountId`, `location`),
    INDEX `GameItem_charId_location_idx`(`charId`, `location`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `GameItem` ADD CONSTRAINT `GameItem_rathenaAccountId_fkey` FOREIGN KEY (`rathenaAccountId`) REFERENCES `GameAccountLink`(`rathenaAccountId`) ON DELETE CASCADE ON UPDATE CASCADE;
