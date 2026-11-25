-- Paid plans only (26 Nov 2026): Solo ($9, one person) replaces the free tier,
-- and Ultra (150+ people) is sold by contact. FREE stays as the state of a
-- workspace with no paid plan yet: the app asks it to choose one first.

-- AlterEnum
ALTER TYPE "Plan" ADD VALUE IF NOT EXISTS 'SOLO' BEFORE 'STARTER';

-- AlterEnum
ALTER TYPE "Plan" ADD VALUE IF NOT EXISTS 'ULTRA';
