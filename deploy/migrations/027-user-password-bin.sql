-- Пароль сравнивается точно: с учетом регистра и пробелов в конце
ALTER TABLE `user` MODIFY `password` VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_nopad_bin NOT NULL;
