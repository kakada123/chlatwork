-- Removes Audio Studio storage. Every generated asset is deleted with it. Deploy the previous API first.
BEGIN;
DROP TABLE IF EXISTS audio_jobs;
DROP TABLE IF EXISTS audio_provider_calls;
DROP TABLE IF EXISTS audio_assets;
COMMIT;
