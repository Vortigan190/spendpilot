-- AlterEnum: alerts for seats paid and not used, and for charges with no invoice on file.
ALTER TYPE "AlertType" ADD VALUE 'UNUSED_SEATS';
ALTER TYPE "AlertType" ADD VALUE 'MISSING_INVOICE';
