import { eq } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import type { InsertUser } from "../../db/schema.js";
import { getDb } from "./connection.js";
import { env } from "../lib/env.js";

export async function findUserByUnionId(unionId: string) {
  const rows = await getDb()
    .select()
    .from(schema.users)
    .where(eq(schema.users.unionId, unionId))
    .limit(1);
  return rows.at(0);
}

export async function upsertUser(data: InsertUser) {
  const values = { ...data };
  const updateSet: Partial<InsertUser> = {
    lastSignInAt: new Date(),
    ...data,
  };

  if (
    values.role === undefined &&
    values.unionId &&
    values.unionId === env.ownerUnionId
  ) {
    values.role = "admin";
    updateSet.role = "admin";
  }

  await getDb()
    .insert(schema.users)
    .values(values)
    .onConflictDoUpdate({
      target: schema.users.unionId,
      set: updateSet,
    });
}

export async function findSubAdminByEmail(email: string) {
  const rows = await getDb()
    .select()
    .from(schema.subAdmins)
    .where(eq(schema.subAdmins.email, email.toLowerCase().trim()))
    .limit(1);
  return rows.at(0);
}

export async function listSubAdmins() {
  return await getDb()
    .select()
    .from(schema.subAdmins)
    .orderBy(schema.subAdmins.createdAt);
}

export async function addSubAdmin(email: string, permissions: { managePackages?: boolean; manageBookings?: boolean; manageLeads?: boolean }) {
  await getDb()
    .insert(schema.subAdmins)
    .values({
      email: email.toLowerCase().trim(),
      permissions,
    })
    .onConflictDoUpdate({
      target: schema.subAdmins.email,
      set: { permissions },
    });
}

export async function removeSubAdmin(email: string) {
  await getDb()
    .delete(schema.subAdmins)
    .where(eq(schema.subAdmins.email, email.toLowerCase().trim()));
}
