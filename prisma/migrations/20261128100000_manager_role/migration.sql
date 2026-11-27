-- Manager role (28 Nov 2026): between admin and editor. Runs the spending
-- (every expense, suppliers, budgets) without managing people or billing.

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'MANAGER' BEFORE 'EDITOR';
