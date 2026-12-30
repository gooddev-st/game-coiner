-- Свой ответ владельца бывает длиннее варианта
ALTER TABLE `tracker_question` MODIFY `answer_text` TEXT NOT NULL DEFAULT '';
