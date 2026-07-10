-- Persist Lookup UI language on the user row.

ALTER TABLE "User" ADD COLUMN "preferredLocale" TEXT;
