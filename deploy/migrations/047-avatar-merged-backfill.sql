UPDATE `avatar` SET `merged`=1
    WHERE `id` IN (SELECT `avatar_id` FROM `journal` WHERE `type`='merge');
