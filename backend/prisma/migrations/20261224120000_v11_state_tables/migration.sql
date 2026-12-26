-- CreateTable
CREATE TABLE `revoked_tokens` (
    `jti` VARCHAR(64) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_revoked_tokens_expires`(`expires_at`),
    PRIMARY KEY (`jti`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `login_rate_limits` (
    `rate_key` VARCHAR(100) NOT NULL,
    `fail_count` INTEGER UNSIGNED NOT NULL DEFAULT 1,
    `window_expires_at` DATETIME(3) NOT NULL,
    `locked_until` DATETIME(3) NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `idx_login_rate_limits_expires`(`expires_at`),
    PRIMARY KEY (`rate_key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `post_view_dedups` (
    `dedup_key` VARCHAR(96) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_post_view_dedups_expires`(`expires_at`),
    PRIMARY KEY (`dedup_key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
