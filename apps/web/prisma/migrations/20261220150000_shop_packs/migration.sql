-- AlterTable
ALTER TABLE `CreditLedger` ADD COLUMN `purchaseId` VARCHAR(191) NULL,
    MODIFY `reason` ENUM('TOPUP', 'ADJUST', 'PURCHASE_HOLD', 'REFUND', 'SALE', 'SHOP_PURCHASE', 'SHOP_REFUND') NOT NULL;

-- CreateTable
CREATE TABLE `ShopPack` (
    `id` VARCHAR(191) NOT NULL,
    `key` VARCHAR(30) NOT NULL,
    `title` JSON NOT NULL,
    `description` JSON NULL,
    `image` VARCHAR(191) NULL,
    `period` ENUM('WEEKLY', 'MONTHLY', 'ONCE') NOT NULL DEFAULT 'WEEKLY',
    `stepUp` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT false,
    `startsAt` DATETIME(3) NULL,
    `endsAt` DATETIME(3) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ShopPack_key_key`(`key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ShopPackTier` (
    `id` VARCHAR(191) NOT NULL,
    `packId` VARCHAR(191) NOT NULL,
    `level` INTEGER NOT NULL,
    `title` JSON NOT NULL,
    `price` INTEGER NOT NULL,
    `image` VARCHAR(191) NULL,
    `items` JSON NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ShopPackTier_packId_level_key`(`packId`, `level`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ShopPurchase` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `packId` VARCHAR(191) NOT NULL,
    `tierId` VARCHAR(191) NOT NULL,
    `level` INTEGER NOT NULL,
    `periodKey` VARCHAR(16) NOT NULL,
    `linkId` VARCHAR(191) NOT NULL,
    `rathenaAccountId` INTEGER NOT NULL,
    `charId` INTEGER NOT NULL,
    `charName` VARCHAR(30) NOT NULL,
    `gameUsername` VARCHAR(23) NOT NULL,
    `price` INTEGER NOT NULL,
    `title` JSON NOT NULL,
    `items` JSON NOT NULL,
    `status` ENUM('DELIVERING', 'DELIVERED', 'FAILED', 'REFUNDED') NOT NULL DEFAULT 'DELIVERING',
    `slotKey` VARCHAR(120) NULL,
    `jobKey` VARCHAR(128) NOT NULL,
    `error` VARCHAR(255) NULL,
    `deliveredAt` DATETIME(3) NULL,
    `refundedAt` DATETIME(3) NULL,
    `adminId` VARCHAR(191) NULL,
    `adminNote` VARCHAR(255) NULL,
    `ip` VARCHAR(45) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ShopPurchase_slotKey_key`(`slotKey`),
    UNIQUE INDEX `ShopPurchase_jobKey_key`(`jobKey`),
    INDEX `ShopPurchase_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `ShopPurchase_rathenaAccountId_periodKey_idx`(`rathenaAccountId`, `periodKey`),
    INDEX `ShopPurchase_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `ShopPurchase_packId_periodKey_idx`(`packId`, `periodKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ShopPackTier` ADD CONSTRAINT `ShopPackTier_packId_fkey` FOREIGN KEY (`packId`) REFERENCES `ShopPack`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ShopPurchase` ADD CONSTRAINT `ShopPurchase_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ShopPurchase` ADD CONSTRAINT `ShopPurchase_packId_fkey` FOREIGN KEY (`packId`) REFERENCES `ShopPack`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ShopPurchase` ADD CONSTRAINT `ShopPurchase_tierId_fkey` FOREIGN KEY (`tierId`) REFERENCES `ShopPackTier`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

