-- Invoice files (26 Nov 2026). With Vercel Blob the bytes live in the blob
-- store and fileUrl is "blob:<pathname>". Without it (local development,
-- self-hosting) the bytes live here and fileUrl is "db:", so there are no
-- files on disk to look after.

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN "fileData" BYTEA;
