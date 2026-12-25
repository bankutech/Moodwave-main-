USE mood;
CREATE OR REPLACE VIEW vw_mood_analytics AS
SELECT
    s.mood,
    COUNT(DISTINCT s.id)       AS total_songs,
    COUNT(DISTINCT ph.id)      AS total_plays,
    COUNT(DISTINCT ph.user_id) AS unique_listeners,
    COUNT(DISTINCT f.user_id)  AS total_favorites
FROM songs s
LEFT JOIN play_history ph ON s.id = ph.song_id
LEFT JOIN favorites    f  ON s.id = f.song_id
GROUP BY s.mood
ORDER BY total_plays DESC;
CREATE OR REPLACE VIEW vw_user_activity AS
SELECT
    u.id,
    u.username,
    u.email,
    u.favorite_mood,
    COUNT(DISTINCT ph.id)     AS total_plays,
    COUNT(DISTINCT f.song_id) AS favorite_count,
    COUNT(DISTINCT ph.song_id) AS songs_played,
    MAX(ph.played_at)         AS last_played
FROM users u
LEFT JOIN favorites    f  ON u.id = f.user_id
LEFT JOIN play_history ph ON u.id = ph.user_id
GROUP BY u.id, u.username, u.email, u.favorite_mood;

CREATE TABLE IF NOT EXISTS sessions (
    token_hash CHAR(64) PRIMARY KEY,
    user_id    INT NOT NULL,
    expires_at DATETIME NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS user_library (
    user_id INT PRIMARY KEY,
    data    JSON NOT NULL,
    version INT NOT NULL DEFAULT 1,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

USE mood;
INSERT INTO songs (title, artist, mood, audio_url) SELECT 'iglite incoming call new', 'Various Artists', 'Chill', 'music/iglite_incoming_call_new.ogg' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM songs WHERE title = 'iglite incoming call new');
INSERT INTO songs (title, artist, mood, audio_url) SELECT 'Vo Williams X UNSECRET-qLCdzNbP2Rw--1650211845299', 'HIGHER', 'Chill', 'music/OnlyMP3.to - HIGHER - Vo Williams X UNSECRET-qLCdzNbP2Rw-192k-1650211845299.mp3' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM songs WHERE title = 'Vo Williams X UNSECRET-qLCdzNbP2Rw--1650211845299');
INSERT INTO songs (title, artist, mood, audio_url) SELECT 'Next Level Hobbs & Shaw OST-f156UZYmKPk--1646365603228', 'A$ton Wyld', 'Chill', 'music/Y2Mate.is - A$ton Wyld - Next Level  Hobbs & Shaw OST-f156UZYmKPk-160k-1646365603228.mp3' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM songs WHERE title = 'Next Level Hobbs & Shaw OST-f156UZYmKPk--1646365603228');
INSERT INTO songs (title, artist, mood, audio_url) SELECT 'Sound Effect-2D-ZO2rGcSA--1641704260608', 'And His Name is JOHN CENA', 'Chill', 'music/Y2Mate.is - And His Name is JOHN CENA - Sound Effect (HD)-2D-ZO2rGcSA-160k-1641704260608.mp3' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM songs WHERE title = 'Sound Effect-2D-ZO2rGcSA--1641704260608');
INSERT INTO songs (title, artist, mood, audio_url) SELECT 'I Like You so Much, You’ll Know It-iO 1ArVDUtg--1644731219905', 'Aviwkila', 'Chill', 'music/Y2Mate.is - Aviwkila - I Like You so Much, You’ll Know It (Lyrics)-iO_1ArVDUtg-1080p-1644731219905.mp3' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM songs WHERE title = 'I Like You so Much, You’ll Know It-iO 1ArVDUtg--1644731219905');
INSERT INTO songs (title, artist, mood, audio_url) SELECT 'Bruno Mars -Msl2fl3h59I--1643192324070', 'Count On Me', 'Happy', 'music/Y2Mate.is - Count On Me - Bruno Mars (Lyrics) -Msl2fl3h59I-160k-1643192324070.mp3' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM songs WHERE title = 'Bruno Mars -Msl2fl3h59I--1643192324070');
INSERT INTO songs (title, artist, mood, audio_url) SELECT 'Invincible Part II-SA1ESPFd3LQ--1644232148270', 'Deaf Kev', 'Energetic', 'music/Y2Mate.is - Deaf Kev - Invincible Part II (feat. Sendi Hoxha) [NCS10 Release]-SA1ESPFd3LQ-160k-1644232148270.mp3' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM songs WHERE title = 'Invincible Part II-SA1ESPFd3LQ--1644232148270');
INSERT INTO songs (title, artist, mood, audio_url) SELECT 'Loving You Is A Losing Game--fTqG6hEGm4--1647096122166 3', 'Duncan Laurence', 'Sad', 'music/Y2Mate.is - Duncan Laurence - Loving You Is A Losing Game (Arcade) (Lyrics)--fTqG6hEGm4-1080p-1647096122166_3.mp3' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM songs WHERE title = 'Loving You Is A Losing Game--fTqG6hEGm4--1647096122166 3');
INSERT INTO songs (title, artist, mood, audio_url) SELECT 'Torn Apart-0ui9OSXCDrE--1644322783569', 'Eredaze', 'Chill', 'music/Y2Mate.is - Eredaze - Torn Apart  (Lyrics)-0ui9OSXCDrE-160k-1644322783569.mp3' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM songs WHERE title = 'Torn Apart-0ui9OSXCDrE--1644322783569');
INSERT INTO songs (title, artist, mood, audio_url) SELECT 'Him & I-SlnrCLivyjM--1643109157666', 'G-Eazy & Halsey', 'Chill', 'music/Y2Mate.is - G-Eazy & Halsey - Him & I (Lyrics)-SlnrCLivyjM-1080p-1643109157666.mp3' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM songs WHERE title = 'Him & I-SlnrCLivyjM--1643109157666');
INSERT INTO songs (title, artist, mood, audio_url) SELECT 'POPSTARS-9Qt8mFqN8--1655625055550', 'KDA', 'Chill', 'music/Y2Mate.is - KDA - POPSTARS (BEAUZ & Medii Remix)-5p9Qt8mFqN8-160k-1655625055550.mp3' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM songs WHERE title = 'POPSTARS-9Qt8mFqN8--1655625055550');
INSERT INTO songs (title, artist, mood, audio_url) SELECT 'Industry Baby Jack Harlow-HCq1OcAEAm0--1645974639086', 'Lil Nas X', 'Energetic', 'music/Y2Mate.is - Lil Nas X - Industry Baby (Lyrics) ft. Jack Harlow-HCq1OcAEAm0-1080p-1645974639086.mp3' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM songs WHERE title = 'Industry Baby Jack Harlow-HCq1OcAEAm0--1645974639086');
INSERT INTO songs (title, artist, mood, audio_url) SELECT 'Carol of the Bells-EKkzbbLYPuI--1645986741766 1', 'Lindsey Stirling', 'Chill', 'music/Y2Mate.is - Lindsey Stirling - Carol of the Bells (Official Video)-EKkzbbLYPuI-1080p-1645986741766_1.mp3' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM songs WHERE title = 'Carol of the Bells-EKkzbbLYPuI--1645986741766 1');
INSERT INTO songs (title, artist, mood, audio_url) SELECT 'Dancing With Your Ghost-emm0uGDGg2o--1643423049976', 'Sasha Sloan', 'Sad', 'music/Y2Mate.is - Sasha Sloan - Dancing With Your Ghost (Lyrics)-emm0uGDGg2o-1080p-1643423049976.mp3' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM songs WHERE title = 'Dancing With Your Ghost-emm0uGDGg2o--1643423049976');
INSERT INTO songs (title, artist, mood, audio_url) SELECT 'Stay Oh, ooh-woah oh, ooh-woah Oh, I''ll be fucked up-gsNyjwyBiws--1645374052737', 'The Kid LAROI, Justin Bieber', 'Sad', 'music/Y2Mate.is - The Kid LAROI, Justin Bieber - Stay (Lyrics)  Oh, ooh-woah oh, ooh-woah Oh, I''ll be fucked up-gsNyjwyBiws-1080p-1645374052737.mp3' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM songs WHERE title = 'Stay Oh, ooh-woah oh, ooh-woah Oh, I''ll be fucked up-gsNyjwyBiws--1645374052737');
INSERT INTO songs (title, artist, mood, audio_url) SELECT 'Bad Boys -q8 G23Gik--1641234011909', 'Tungevaag, raaban', 'Chill', 'music/Y2Mate.is - Tungevaag, raaban - Bad Boys Lyrics - YouTube (Mixed Song World)-q8_G23G7Pik-160k-1641234011909.mp3' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM songs WHERE title = 'Bad Boys -q8 G23Gik--1641234011909');
