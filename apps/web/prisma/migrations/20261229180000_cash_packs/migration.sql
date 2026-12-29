-- AlterTable
ALTER TABLE `CreditLedger`
    MODIFY `reason` ENUM('TOPUP', 'ADJUST', 'PURCHASE_HOLD', 'REFUND', 'SALE', 'SHOP_PURCHASE', 'SHOP_REFUND', 'CASH_PURCHASE', 'CASH_REFUND') NOT NULL;

-- AlterTable
ALTER TABLE `SyncJob`
    MODIFY `type` ENUM('CREATE_GAME_ACCOUNT', 'CHANGE_PASSWORD', 'DELIVER_REWARD', 'BAN', 'UNBAN', 'LOCK_ACCOUNT', 'UNLOCK_ACCOUNT', 'TRANSFER_ACCOUNT', 'PULL_ITEM_DB', 'APPLY_ITEM_DB', 'DELIVER_CASH', 'CANCEL_CASH') NOT NULL;

-- CreateTable
CREATE TABLE `CashPurchase` (
    `id` VARCHAR(36) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `linkId` VARCHAR(191) NOT NULL,
    `rathenaAccountId` INTEGER NOT NULL,
    `gameUsername` VARCHAR(23) NOT NULL,
    `price` INTEGER NOT NULL,
    `cash` INTEGER NOT NULL,
    `status` ENUM('SENDING', 'WAITING', 'DELIVERED', 'FAILED', 'CANCELLING', 'REFUNDED') NOT NULL DEFAULT 'SENDING',
    `formKey` VARCHAR(120) NOT NULL,
    `error` VARCHAR(255) NULL,
    `deliveredAt` DATETIME(3) NULL,
    `refundedAt` DATETIME(3) NULL,
    `adminId` VARCHAR(191) NULL,
    `adminNote` VARCHAR(255) NULL,
    `ip` VARCHAR(45) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `CashPurchase_formKey_key`(`formKey`),
    INDEX `CashPurchase_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `CashPurchase_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `CashPurchase_rathenaAccountId_idx`(`rathenaAccountId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `CashPurchase` ADD CONSTRAINT `CashPurchase_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
