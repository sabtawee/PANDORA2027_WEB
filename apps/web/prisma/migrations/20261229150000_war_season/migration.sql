-- CreateTable
CREATE TABLE `WarSeason` (
    `id` INTEGER NOT NULL,
    `startsOn` VARCHAR(10) NOT NULL,
    `endsOn` VARCHAR(10) NOT NULL,
    `finished` BOOLEAN NOT NULL,
    `rounds` INTEGER NOT NULL,
    `rows` JSON NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
