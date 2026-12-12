import { eq } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import type { InsertUser, SubAdminPermissions } from "../../db/schema.js";
import { getDb } from "./connection.js";
import { env } from "../lib/env.js";

export async function findUserByUnionId(unionId: string) {
  const rows = await getDb()
    .select()
    .from(schema.users)
    .where(eq(schema.users.unionId, unionId))
    .limit(1);
  return rows[0];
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
  return rows[0];
}

function normalizePermissions(
  permissions?: SubAdminPermissions | null,
): SubAdminPermissions {
  return {
    managePackages: Boolean(permissions?.managePackages),
    manageBookings: Boolean(permissions?.manageBookings),
    manageLeads: Boolean(permissions?.manageLeads),
    manageLocalTours: Boolean(permissions?.manageLocalTours),
  };
}

export async function listSubAdmins() {
  const rows = await getDb()
    .select()
    .from(schema.subAdmins)
    .orderBy(schema.subAdmins.createdAt);

  return rows.map((row) => ({
    ...row,
    permissions: normalizePermissions(row.permissions),
  }));
}

export async function addSubAdmin(email: string, permissions: SubAdminPermissions) {
  const normalizedPermissions = normalizePermissions(permissions);

  await getDb()
    .insert(schema.subAdmins)
    .values({
      email: email.toLowerCase().trim(),
      permissions: normalizedPermissions,
    })
    .onConflictDoUpdate({
      target: schema.subAdmins.email,
      set: { permissions: normalizedPermissions },
    });
}

export async function updateSubAdminPermissions(
  email: string,
  permissions: SubAdminPermissions,
) {
  const normalizedEmail = email.toLowerCase().trim();
  const existing = await findSubAdminByEmail(normalizedEmail);
  if (!existing) {
    return null;
  }

  const current = normalizePermissions(existing.permissions);
  const merged: SubAdminPermissions = {
    managePackages: permissions.managePackages ?? current.managePackages,
    manageBookings: permissions.manageBookings ?? current.manageBookings,
    manageLeads: permissions.manageLeads ?? current.manageLeads,
    manageLocalTours: permissions.manageLocalTours ?? current.manageLocalTours,
  };

  const updated = await getDb()
    .update(schema.subAdmins)
    .set({ permissions: merged })
    .where(eq(schema.subAdmins.email, normalizedEmail))
    .returning();

  const row = updated[0];
  return row ? { ...row, permissions: normalizePermissions(row.permissions) } : null;
}

export async function removeSubAdmin(email: string) {
  await getDb()
    .delete(schema.subAdmins)
    .where(eq(schema.subAdmins.email, email.toLowerCase().trim()));
}
