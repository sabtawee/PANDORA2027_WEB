-- The numbers go into the game as a script that the staff pastes, no longer through the sync agent
DELETE FROM `SyncJob` WHERE `type` = 'APPLY_MOB_SPAWN';

-- AlterTable
ALTER TABLE `SyncJob`
    MODIFY `type` ENUM('CREATE_GAME_ACCOUNT', 'CHANGE_PASSWORD', 'DELIVER_REWARD', 'BAN', 'UNBAN', 'LOCK_ACCOUNT', 'UNLOCK_ACCOUNT', 'TRANSFER_ACCOUNT', 'PULL_ITEM_DB', 'APPLY_ITEM_DB', 'DELIVER_CASH', 'CANCEL_CASH', 'APPLY_ITEM_COLLECTION') NOT NULL;

-- DropIndex
DROP INDEX `MobSpawnRelease_jobKey_key` ON `MobSpawnRelease`;

-- AlterTable
ALTER TABLE `MobSpawnRelease` DROP COLUMN `jobKey`;
