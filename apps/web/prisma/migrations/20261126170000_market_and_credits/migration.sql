-- AlterTable
ALTER TABLE `GameAccountLink` ADD COLUMN `activeTradeId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `SyncJob` MODIFY `type` ENUM('CREATE_GAME_ACCOUNT', 'CHANGE_PASSWORD', 'DELIVER_REWARD', 'BAN', 'UNBAN', 'LOCK_ACCOUNT', 'UNLOCK_ACCOUNT', 'TRANSFER_ACCOUNT') NOT NULL;

-- CreateTable
CREATE TABLE `CreditWallet` (
    `userId` VARCHAR(191) NOT NULL,
    `balance` INTEGER NOT NULL DEFAULT 0,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CreditLedger` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `amount` INTEGER NOT NULL,
    `balanceAfter` INTEGER NOT NULL,
    `reason` ENUM('TOPUP', 'ADJUST', 'PURCHASE_HOLD', 'REFUND', 'SALE') NOT NULL,
    `tradeId` VARCHAR(191) NULL,
    `topupId` VARCHAR(191) NULL,
    `adminId` VARCHAR(191) NULL,
    `note` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `CreditLedger_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `CreditLedger_tradeId_idx`(`tradeId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CreditTopup` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `amount` INTEGER NOT NULL,
    `slipKey` VARCHAR(120) NOT NULL,
    `reference` VARCHAR(200) NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `adminId` VARCHAR(191) NULL,
    `adminNote` VARCHAR(255) NULL,
    `decidedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `CreditTopup_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `CreditTopup_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GameAccountTrade` (
    `id` VARCHAR(191) NOT NULL,
    `linkId` VARCHAR(191) NOT NULL,
    `sellerId` VARCHAR(191) NOT NULL,
    `buyerId` VARCHAR(191) NULL,
    `mode` ENUM('MARKET', 'DIRECT') NOT NULL,
    `payment` ENUM('CREDIT', 'OFFSITE') NOT NULL,
    `price` INTEGER NOT NULL,
    `feePercent` INTEGER NOT NULL DEFAULT 0,
    `title` VARCHAR(80) NULL,
    `description` TEXT NULL,
    `sellerContact` VARCHAR(100) NULL,
    `buyerContact` VARCHAR(100) NULL,
    `status` ENUM('LISTED', 'RESERVED', 'LOCKED', 'AWAITING_ADMIN', 'TRANSFERRING', 'COMPLETED', 'CANCELLED', 'REJECTED', 'FAILED') NOT NULL DEFAULT 'LISTED',
    `sealedProof` TEXT NULL,
    `snapshot` JSON NULL,
    `reservedAt` DATETIME(3) NULL,
    `lockedAt` DATETIME(3) NULL,
    `buyerConfirmedAt` DATETIME(3) NULL,
    `sellerConfirmedAt` DATETIME(3) NULL,
    `adminId` VARCHAR(191) NULL,
    `adminNote` VARCHAR(255) NULL,
    `decidedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `payoutAt` DATETIME(3) NULL,
    `paidOutAt` DATETIME(3) NULL,
    `refundedAt` DATETIME(3) NULL,
    `cancelledBy` VARCHAR(10) NULL,
    `cancelReason` VARCHAR(255) NULL,
    `disputedAt` DATETIME(3) NULL,
    `disputeNote` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `GameAccountTrade_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `GameAccountTrade_mode_status_createdAt_idx`(`mode`, `status`, `createdAt`),
    INDEX `GameAccountTrade_sellerId_createdAt_idx`(`sellerId`, `createdAt`),
    INDEX `GameAccountTrade_buyerId_createdAt_idx`(`buyerId`, `createdAt`),
    INDEX `GameAccountTrade_linkId_idx`(`linkId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `GameAccountLink_activeTradeId_key` ON `GameAccountLink`(`activeTradeId`);

-- AddForeignKey
ALTER TABLE `CreditWallet` ADD CONSTRAINT `CreditWallet_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CreditLedger` ADD CONSTRAINT `CreditLedger_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CreditTopup` ADD CONSTRAINT `CreditTopup_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GameAccountTrade` ADD CONSTRAINT `GameAccountTrade_linkId_fkey` FOREIGN KEY (`linkId`) REFERENCES `GameAccountLink`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GameAccountTrade` ADD CONSTRAINT `GameAccountTrade_sellerId_fkey` FOREIGN KEY (`sellerId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GameAccountTrade` ADD CONSTRAINT `GameAccountTrade_buyerId_fkey` FOREIGN KEY (`buyerId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

