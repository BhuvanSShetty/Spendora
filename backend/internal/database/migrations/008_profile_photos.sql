ALTER TABLE users
    ADD COLUMN profile_photo_key text,
    ADD COLUMN profile_photo_version bigint NOT NULL DEFAULT 0;
