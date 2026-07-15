-- Persist UI appearance (light | dark) on the user row.

ALTER TABLE "User" ADD COLUMN "preferredTheme" TEXT;
