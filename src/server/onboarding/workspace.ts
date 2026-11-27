import "server-only";
import { currentLocale } from "@/i18n/server";
import { z } from "zod";
import { db } from "@/server/lib/db";
import { DEFAULT_CATEGORIES } from "@/server/lib/constants";
import { slugify, uniqueSlug } from "./slug";

export const signUpInput = z.object({
  name: z.string().trim().min(1, "Tell us your name").max(80),
  email: z.email("That doesn't look like an email").max(200).transform((e) => e.toLowerCase()),
  company: z.string().trim().min(1, "Your company's name").max(80),
});

export const companyInput = z.object({ company: signUpInput.shape.company });

/**
 * New organization with no plan yet (it chooses one right after), with the sign-up as its owner and the
 * default categories. `clerkUserId` links the owner to their Clerk account;
 * demo sign-ups get a placeholder.
 */
export async function createWorkspace(input: z.infer<typeof signUpInput>, clerkUserId?: string) {
  const base = slugify(input.company);
  const taken = await db.organization.findMany({
    where: { slug: { startsWith: base } },
    select: { slug: true },
  });
  const slug = uniqueSlug(base, new Set(taken.map((t) => t.slug)));

  const locale = await currentLocale();
  return db.$transaction(async (tx) => {
    const org = await tx.organization.create({ data: { name: input.company, slug, plan: "FREE" } });
    const owner = await tx.member.create({
      data: {
        organizationId: org.id,
        name: input.name,
        email: input.email,
        role: "OWNER",
        locale,
        clerkUserId: clerkUserId ?? `signup_${org.id}`,
      },
    });
    await tx.category.createMany({
      data: DEFAULT_CATEGORIES.map((c, i) => ({ ...c, sortOrder: i, organizationId: org.id })),
    });
    await tx.auditLog.create({
      data: {
        organizationId: org.id,
        memberId: owner.id,
        actorName: owner.name ?? owner.email,
        action: "organization.created",
        entityType: "organization",
        entityId: org.id,
      },
    });
    return { orgId: org.id, memberId: owner.id };
  });
}
