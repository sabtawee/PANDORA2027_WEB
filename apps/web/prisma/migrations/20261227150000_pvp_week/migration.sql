-- CreateTable
CREATE TABLE `PvpWeek` (
    `week` VARCHAR(10) NOT NULL,
    `matches` INTEGER NOT NULL,
    `rows` JSON NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`week`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
