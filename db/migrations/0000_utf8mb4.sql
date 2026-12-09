-- Servers often default to latin1, which can't store Arabic. Tables created after this inherit utf8mb4.
ALTER DATABASE CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
