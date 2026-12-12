import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTableName, SQL, StringChunk, Param, Column } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import type { TrpcContext } from "../context.js";

type Row = Record<string, unknown>;

interface TableStore {
  nextId: number;
  rows: Row[];
}

function createInMemoryDb() {
  const stores = new Map<string, TableStore>();

  function getStore(tableName: string): TableStore {
    let store = stores.get(tableName);
    if (!store) {
      store = { nextId: 1, rows: [] };
      stores.set(tableName, store);
    }
    return store;
  }

  function getColumnPropMap(table: Record<string, unknown>) {
    const sqlToProp = new Map<string, string>();
    const propToSql = new Map<string, string>();
    for (const [prop, val] of Object.entries(table)) {
      if (val instanceof Column) {
        sqlToProp.set(val.name, prop);
        propToSql.set(prop, val.name);
      }
    }
    return { sqlToProp, propToSql };
  }

  function findPropForColumn(col: Column): string {
    for (const table of Object.values(schema)) {
      if (table && typeof table === "object" && Symbol.for("drizzle:Name") in table) {
        const tblName = getTableName(table as unknown as Parameters<typeof getTableName>[0]);
        if (tblName === getTableName(col.table)) {
          const { sqlToProp } = getColumnPropMap(table as unknown as Record<string, unknown>);
          return sqlToProp.get(col.name) ?? col.name;
        }
      }
    }
    return col.name;
  }

  function extractColumnValue(
    col: Column,
    rowByTable: Map<string, Row>,
  ): unknown {
    const tblName = getTableName(col.table);
    const row = rowByTable.get(tblName);
    if (!row) return undefined;
    const prop = findPropForColumn(col);
    return row[prop];
  }

  function evalSql(expr: unknown, rowByTable: Map<string, Row>): boolean {
    if (!expr) return true;
    if (!(expr instanceof SQL)) return Boolean(expr);

    const rawChunks = expr.queryChunks;
    const chunks = rawChunks.filter(
      (c) => !(c instanceof StringChunk && c.value.every((v) => v === "")),
    );
    // Unwrap outer parentheses e.g. ['(', inner, ')']
    if (
      chunks.length === 3 &&
      chunks[0] instanceof StringChunk &&
      chunks[0].value.join("") === "(" &&
      chunks[2] instanceof StringChunk &&
      chunks[2].value.join("") === ")"
    ) {
      return evalSql(chunks[1], rowByTable);
    }

    // Check for AND / OR compound expressions
    const ops: string[] = [];
    const subExprs: unknown[] = [];
    let isCompound = false;
    for (const chunk of chunks) {
      if (chunk instanceof StringChunk) {
        const txt = chunk.value.join("").trim().toLowerCase();
        if (txt === "and" || txt === "or") {
          isCompound = true;
          ops.push(txt);
        }
      } else if (chunk instanceof SQL) {
        subExprs.push(chunk);
      }
    }
    if (isCompound && subExprs.length > 0 && ops.length === subExprs.length - 1) {
      let acc = evalSql(subExprs[0], rowByTable);
      for (let i = 0; i < ops.length; i += 1) {
        const rhs = evalSql(subExprs[i + 1], rowByTable);
        acc = ops[i] === "and" ? acc && rhs : acc || rhs;
      }
      return acc;
    }

    // Binary / IN predicates: [Column, StringChunk(op), Param / list]
    if (chunks[0] instanceof Column && chunks[1] instanceof StringChunk) {
      const lhs = extractColumnValue(chunks[0], rowByTable);
      const opText = chunks[1].value.join("").trim().toLowerCase();

      if (opText === "=") {
        const rhs =
          chunks[2] instanceof Column
            ? extractColumnValue(chunks[2], rowByTable)
            : chunks[2] instanceof Param
              ? chunks[2].value
              : chunks[2];
        return lhs === rhs;
      }
      if (opText === "<>") {
        const rhs =
          chunks[2] instanceof Column
            ? extractColumnValue(chunks[2], rowByTable)
            : chunks[2] instanceof Param
              ? chunks[2].value
              : chunks[2];
        return lhs !== rhs;
      }
      if (opText === "ilike") {
        const pattern = String(
          chunks[2] instanceof Param ? chunks[2].value : chunks[2],
        );
        if (lhs === null || lhs === undefined) return false;
        const regexStr = pattern
          .replace(/\\([%_\\])/g, "\0$1")
          .replace(/[.*+?^${}()|[\]]/g, "\\$&")
          .replace(/%/g, ".*")
          .replace(/_/g, ".")
          .replace(/\0([%_\\])/g, (_, ch) =>
            ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
          );
        return new RegExp(`^${regexStr}$`, "i").test(String(lhs));
      }
      if (opText.startsWith("in")) {
        const vals: unknown[] = [];
        const collectParams = (node: unknown) => {
          if (node instanceof Param) {
            if (Array.isArray(node.value)) vals.push(...node.value);
            else vals.push(node.value);
          } else if (Array.isArray(node)) {
            node.forEach(collectParams);
          } else if (node instanceof SQL) {
            node.queryChunks.forEach(collectParams);
          }
        };
        for (let i = 2; i < chunks.length; i += 1) {
          collectParams(chunks[i]);
        }
        return vals.includes(lhs);
      }
    }

    // Fallback: flatten nested single SQL chunk
    if (chunks.length === 1 && chunks[0] instanceof SQL) {
      return evalSql(chunks[0], rowByTable);
    }

    throw new Error(`Unsupported SQL predicate in test mock: ${JSON.stringify(chunks.map((c) => (c instanceof StringChunk ? c.value : c?.constructor?.name)))}`);
  }

  function projectSelection(
    selection: Record<string, unknown> | undefined,
    rowByTable: Map<string, Row>,
    primaryTableName: string,
  ): Row {
    if (!selection) {
      return { ...(rowByTable.get(primaryTableName) ?? {}) };
    }
    const out: Row = {};
    for (const [key, val] of Object.entries(selection)) {
      if (val instanceof Column) {
        out[key] = extractColumnValue(val, rowByTable);
      } else if (val && typeof val === "object" && Symbol.for("drizzle:Name") in val) {
        const nestedTbl = getTableName(val as Parameters<typeof getTableName>[0]);
        out[key] = { ...(rowByTable.get(nestedTbl) ?? {}) };
      } else if (val instanceof SQL) {
        out[key] = undefined;
      }
    }
    return out;
  }

  function makeSelectBuilder(
    selection: Record<string, unknown> | undefined,
    distinct = false,
  ) {
    let primaryTable = "";
    const joins: Array<{ table: string; on: unknown }> = [];
    let whereExpr: unknown;
    let orderCols: Array<{ col: Column; dir: "asc" | "desc" }> = [];
    let limitCount: number | undefined;
    let offsetCount = 0;

    const execute = (): Row[] => {
      const baseRows = getStore(primaryTable).rows;
      let joined: Array<Map<string, Row>> = baseRows.map((r) => {
        const m = new Map<string, Row>();
        m.set(primaryTable, r);
        return m;
      });

      for (const join of joins) {
        const joinRows = getStore(join.table).rows;
        const next: Array<Map<string, Row>> = [];
        for (const rowMap of joined) {
          for (const jr of joinRows) {
            const candidate = new Map(rowMap);
            candidate.set(join.table, jr);
            if (evalSql(join.on, candidate)) {
              next.push(candidate);
            }
          }
        }
        joined = next;
      }

      if (whereExpr) {
        joined = joined.filter((rowMap) => evalSql(whereExpr, rowMap));
      }

      // Check aggregate projections like count(*)::int or max(...)
      if (selection) {
        const entries = Object.entries(selection);
        const aggEntry = entries.find(([, v]) => v instanceof SQL);
        if (aggEntry) {
          const [aggKey, aggSql] = aggEntry as [string, SQL];
          const sqlText = aggSql.queryChunks
            .map((c) => (c instanceof StringChunk ? c.value.join("") : ""))
            .join("")
            .toLowerCase();
          if (sqlText.includes("count(")) {
            return [{ [aggKey]: joined.length }];
          }
          if (sqlText.includes("max(")) {
            const colChunk = aggSql.queryChunks.find((c) => c instanceof Column) as
              | Column
              | undefined;
            if (!colChunk || joined.length === 0) {
              return [{ [aggKey]: null }];
            }
            const vals = joined
              .map((m) => extractColumnValue(colChunk, m))
              .filter((v): v is number => typeof v === "number");
            return [{ [aggKey]: vals.length > 0 ? Math.max(...vals) : null }];
          }
        }
      }

      if (orderCols.length > 0) {
        joined.sort((a, b) => {
          for (const { col, dir } of orderCols) {
            const va = extractColumnValue(col, a);
            const vb = extractColumnValue(col, b);
            if (va === vb) continue;
            if (va === null || va === undefined) return dir === "asc" ? -1 : 1;
            if (vb === null || vb === undefined) return dir === "asc" ? 1 : -1;
            const cmp = va < vb ? -1 : 1;
            return dir === "asc" ? cmp : -cmp;
          }
          return 0;
        });
      }

      let projected = joined.map((m) =>
        projectSelection(selection, m, primaryTable),
      );

      if (distinct) {
        const seen = new Set<string>();
        projected = projected.filter((row) => {
          const key = JSON.stringify(row);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      }

      if (offsetCount > 0) {
        projected = projected.slice(offsetCount);
      }
      if (limitCount !== undefined) {
        projected = projected.slice(0, limitCount);
      }

      return projected;
    };

    const builder = {
      from(table: Parameters<typeof getTableName>[0]) {
        primaryTable = getTableName(table);
        return builder;
      },
      innerJoin(table: Parameters<typeof getTableName>[0], on: unknown) {
        joins.push({ table: getTableName(table), on });
        return builder;
      },
      where(expr: unknown) {
        whereExpr = expr;
        return builder;
      },
      orderBy(...exprs: unknown[]) {
        orderCols = exprs
          .map((e) => {
            if (e instanceof Column) return { col: e, dir: "asc" as const };
            if (e instanceof SQL) {
              const col = e.queryChunks.find((c) => c instanceof Column) as
                | Column
                | undefined;
              const isDesc = e.queryChunks.some(
                (c) =>
                  c instanceof StringChunk &&
                  c.value.join("").toLowerCase().includes("desc"),
              );
              if (col) return { col, dir: isDesc ? ("desc" as const) : ("asc" as const) };
            }
            return null;
          })
          .filter((x): x is { col: Column; dir: "asc" | "desc" } => x !== null);
        return builder;
      },
      limit(n: number) {
        limitCount = n;
        return builder;
      },
      offset(n: number) {
        offsetCount = n;
        return builder;
      },
      then<TResult1 = Row[], TResult2 = never>(
        onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
        onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
      ) {
        return Promise.resolve(execute()).then(onfulfilled, onrejected);
      },
    };
    return builder;
  }

  const baseDb = {
    select(selection?: Record<string, unknown>) {
      return makeSelectBuilder(selection, false);
    },
    selectDistinct(selection?: Record<string, unknown>) {
      return makeSelectBuilder(selection, true);
    },
    insert(table: Parameters<typeof getTableName>[0]) {
      const tableName = getTableName(table);
      let rowsToInsert: Row[] = [];
      let conflictTarget: Column | undefined;
      let conflictSet: Row | undefined;

      const runInsert = () => {
        const store = getStore(tableName);
        const inserted: Row[] = [];
        for (const raw of rowsToInsert) {
          if (conflictTarget && conflictSet) {
            const targetProp = findPropForColumn(conflictTarget);
            const existing = store.rows.find(
              (r) => r[targetProp] === raw[targetProp],
            );
            if (existing) {
              Object.assign(existing, conflictSet, { updatedAt: new Date() });
              inserted.push({ ...existing });
              continue;
            }
          }
          const now = new Date();
          const newRow: Row = {
            id: store.nextId++,
            createdAt: now,
            updatedAt: now,
            ...raw,
          };
          store.rows.push(newRow);
          inserted.push({ ...newRow });
        }
        return inserted;
      };

      const builder = {
        values(vals: Row | Row[]) {
          rowsToInsert = Array.isArray(vals) ? vals : [vals];
          return builder;
        },
        onConflictDoUpdate(opts: { target: Column; set: Row }) {
          conflictTarget = opts.target;
          conflictSet = opts.set;
          return builder;
        },
        returning() {
          return Promise.resolve(runInsert());
        },
        then<TResult1 = Row[], TResult2 = never>(
          onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
        ) {
          return Promise.resolve(runInsert()).then(onfulfilled, onrejected);
        },
      };
      return builder;
    },
    update(table: Parameters<typeof getTableName>[0]) {
      const tableName = getTableName(table);
      let updates: Row = {};
      let whereExpr: unknown;

      const runUpdate = () => {
        const store = getStore(tableName);
        const updatedRows: Row[] = [];
        for (const row of store.rows) {
          const m = new Map<string, Row>([[tableName, row]]);
          if (evalSql(whereExpr, m)) {
            Object.assign(row, updates, { updatedAt: new Date() });
            updatedRows.push({ ...row });
          }
        }
        return updatedRows;
      };

      const builder = {
        set(vals: Row) {
          updates = vals;
          return builder;
        },
        where(expr: unknown) {
          whereExpr = expr;
          return builder;
        },
        returning() {
          return Promise.resolve(runUpdate());
        },
        then<TResult1 = Row[], TResult2 = never>(
          onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
        ) {
          return Promise.resolve(runUpdate()).then(onfulfilled, onrejected);
        },
      };
      return builder;
    },
    delete(table: Parameters<typeof getTableName>[0]) {
      const tableName = getTableName(table);
      let whereExpr: unknown;

      const runDelete = () => {
        const store = getStore(tableName);
        store.rows = store.rows.filter((row) => {
          const m = new Map<string, Row>([[tableName, row]]);
          return !evalSql(whereExpr, m);
        });
        return [];
      };

      const builder = {
        where(expr: unknown) {
          whereExpr = expr;
          return builder;
        },
        then<TResult1 = Row[], TResult2 = never>(
          onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
        ) {
          return Promise.resolve(runDelete()).then(onfulfilled, onrejected);
        },
      };
      return builder;
    },
    _stores: stores,
  };

  const db = {
    ...baseDb,
    async transaction<T>(fn: (tx: typeof baseDb) => Promise<T>): Promise<T> {
      const snapshot = new Map<string, TableStore>();
      for (const [name, store] of stores.entries()) {
        snapshot.set(name, {
          nextId: store.nextId,
          rows: store.rows.map((r) => structuredClone(r)),
        });
      }
      try {
        return await fn(baseDb);
      } catch (err) {
        stores.clear();
        for (const [name, store] of snapshot.entries()) {
          stores.set(name, store);
        }
        throw err;
      }
    },
  };

  return db;
}

let activeDb = createInMemoryDb();

vi.mock("../queries/connection.js", () => ({
  getDb: () => activeDb,
}));

const { appRouter } = await import("../router.js");
const { addSubAdmin, findSubAdminByEmail } = await import("../queries/users.js");
const { createContext } = await import("../context.js");

function makeCtx(user?: TrpcContext["user"]): TrpcContext {
  return {
    req: new Request("http://localhost:3000/api/trpc"),
    resHeaders: new Headers(),
    user,
  };
}

function makeMasterAdminCtx(): TrpcContext {
  return makeCtx({
    id: 1,
    unionId: "master-1",
    name: "Master Admin",
    email: "singhahasas94@gmail.com",
    avatar: null,
    role: "admin",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignInAt: new Date(),
    isMasterAdmin: true,
  });
}

function makeSubAdminCtx(
  permissions: schema.SubAdminPermissions,
): TrpcContext {
  return makeCtx({
    id: 2,
    unionId: "sub-1",
    name: "Sub Admin",
    email: "subadmin@royalpravas.in",
    avatar: null,
    role: "admin",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignInAt: new Date(),
    isMasterAdmin: false,
    permissions,
  });
}

describe("Local Tours Phase 2 Backend API & Authorization", () => {
  beforeEach(() => {
    activeDb = createInMemoryDb();
  });

  describe("Authorization & manageLocalTours permissions", () => {
    it("blocks unauthenticated and non-admin callers from admin procedures", async () => {
      const publicCaller = appRouter.createCaller(makeCtx());
      await expect(
        publicCaller.localTour.admin.listPackages(),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });

      await expect(
        publicCaller.localTour.admin.createPackage({
          title: "Pune Darshan",
          slug: "pune-darshan",
          departureCity: "Pune",
          destination: "Pune",
          durationDays: 1,
          durationNights: 0,
          isActive: true,
        }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });

      const userCaller = appRouter.createCaller(
        makeCtx({
          id: 99,
          unionId: "user-1",
          name: "Customer",
          email: "customer@example.com",
          avatar: null,
          role: "user",
          createdAt: new Date(),
          updatedAt: new Date(),
          lastSignInAt: new Date(),
        }),
      );
      await expect(
        userCaller.localTour.admin.listVehicles(),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    });

    it("blocks sub-admins without manageLocalTours (including legacy sub-admin permissions)", async () => {
      const legacySubCaller = appRouter.createCaller(
        makeSubAdminCtx({
          managePackages: true,
          manageBookings: true,
          manageLeads: true,
        }),
      );

      await expect(
        legacySubCaller.localTour.admin.listPackages(),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });

      await expect(
        legacySubCaller.localTour.admin.createVehicle({
          name: "Innova Crysta",
          category: "SUV",
          passengerCapacity: 6,
          luggageCapacity: 4,
          vehicleFeatures: ["AC"],
          isActive: true,
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });

      // Legacy fixed-departure package permissions remain unaffected
      await expect(legacySubCaller.package.list()).resolves.toEqual([]);
    });

    it("allows sub-admins with explicit manageLocalTours and master admins", async () => {
      const localTourSubCaller = appRouter.createCaller(
        makeSubAdminCtx({ manageLocalTours: true }),
      );

      const createdPkg = await localTourSubCaller.localTour.admin.createPackage({
        title: "Pune to Mahabaleshwar",
        slug: "pune-to-mahabaleshwar",
        departureCity: "Pune",
        destination: "Mahabaleshwar",
        durationDays: 2,
        durationNights: 1,
        isActive: false,
      });
      expect(createdPkg.slug).toBe("pune-to-mahabaleshwar");

      // Sub-admin with only manageLocalTours still cannot manage fixed-departure packages
      await expect(
        localTourSubCaller.package.delete({ id: 1 }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });

      const masterCaller = appRouter.createCaller(makeMasterAdminCtx());
      const listed = await masterCaller.localTour.admin.listPackages();
      expect(listed).toHaveLength(1);
    });

    it("defaults manageLocalTours to false when persisting legacy sub-admin permissions", async () => {
      await addSubAdmin("legacy@royalpravas.in", {
        managePackages: true,
        manageLeads: true,
      });
      const legacyRecord = await findSubAdminByEmail("legacy@royalpravas.in");
      expect(legacyRecord?.permissions).toEqual({
        managePackages: true,
        manageBookings: false,
        manageLeads: true,
        manageLocalTours: false,
      });

      await addSubAdmin("tours@royalpravas.in", {
        manageLocalTours: true,
      });
      const toursRecord = await findSubAdminByEmail("tours@royalpravas.in");
      expect(toursRecord?.permissions.manageLocalTours).toBe(true);
    });

    it("normalizes listSubAdmins and updates existing sub-admin manageLocalTours without overwriting other permissions", async () => {
      const master = appRouter.createCaller(makeMasterAdminCtx());
      const subCaller = appRouter.createCaller(
        makeSubAdminCtx({ manageLocalTours: true }),
      );

      // Simulate a legacy sub_admins row missing manageLocalTours key
      await activeDb.insert(schema.subAdmins).values({
        email: "existing@royalpravas.in",
        permissions: { managePackages: true, manageLeads: true },
      });

      const listed = await master.admin.listSubAdmins();
      expect(listed[0]?.permissions).toEqual({
        managePackages: true,
        manageBookings: false,
        manageLeads: true,
        manageLocalTours: false,
      });

      // Grant manageLocalTours while preserving managePackages & manageLeads
      const granted = await master.admin.updateSubAdminPermissions({
        email: "existing@royalpravas.in",
        permissions: { manageLocalTours: true },
      });
      expect(granted.permissions).toEqual({
        managePackages: true,
        manageBookings: false,
        manageLeads: true,
        manageLocalTours: true,
      });

      // Revoke manageLocalTours while preserving managePackages & manageLeads
      const revoked = await master.admin.updateSubAdminPermissions({
        email: "existing@royalpravas.in",
        permissions: { manageLocalTours: false },
      });
      expect(revoked.permissions).toEqual({
        managePackages: true,
        manageBookings: false,
        manageLeads: true,
        manageLocalTours: false,
      });

      // Non-master sub-admin cannot update permissions; missing email returns NOT_FOUND
      await expect(
        subCaller.admin.updateSubAdminPermissions({
          email: "existing@royalpravas.in",
          permissions: { manageLocalTours: true },
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });

      await expect(
        master.admin.updateSubAdminPermissions({
          email: "missing@royalpravas.in",
          permissions: { manageLocalTours: true },
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("blocks mock authentication in production / Vercel environments", async () => {
      const prevNodeEnv = process.env.NODE_ENV;
      const prevVercel = process.env.VERCEL;
      try {
        process.env.NODE_ENV = "production";
        process.env.VERCEL = "1";

        const unauthCaller = appRouter.createCaller(makeCtx());
        await expect(unauthCaller.auth.loginMock()).rejects.toMatchObject({
          code: "FORBIDDEN",
        });

        const ctx = await createContext({
          req: new Request("http://localhost:3000/api/trpc/auth.me", {
            headers: { Authorization: "Bearer mock_admin_token" },
          }),
          resHeaders: new Headers(),
          info: {} as never,
        });
        expect(ctx.user).toBeUndefined();
      } finally {
        process.env.NODE_ENV = prevNodeEnv;
        if (prevVercel === undefined) {
          delete process.env.VERCEL;
        } else {
          process.env.VERCEL = prevVercel;
        }
      }
    });
  });

  describe("Public read filtering & package/vehicle/add-on visibility", () => {
    it("filters out unpublished packages, inactive vehicles, inactive pricing, inactive hotels, and inactive add-ons", async () => {
      const admin = appRouter.createCaller(makeMasterAdminCtx());
      const pub = appRouter.createCaller(makeCtx());

      const activePkg = await admin.localTour.admin.createPackage({
        title: "Pune to Shirdi and Shani Shingnapur",
        slug: "pune-to-shirdi",
        departureCity: "Pune",
        destination: "Shirdi",
        durationDays: 1,
        durationNights: 0,
        totalDistanceKm: 420,
        isActive: true,
      });

      const draftPkg = await admin.localTour.admin.createPackage({
        title: "Hidden Nashik Draft",
        slug: "hidden-nashik-draft",
        departureCity: "Mumbai",
        destination: "Nashik",
        durationDays: 2,
        durationNights: 1,
        isActive: false,
      });

      const activeVehicle = await admin.localTour.admin.createVehicle({
        name: "Ertiga",
        category: "MPV",
        passengerCapacity: 6,
        luggageCapacity: 3,
        vehicleFeatures: ["AC", "Music System"],
        isActive: true,
      });

      const inactiveVehicle = await admin.localTour.admin.createVehicle({
        name: "Retired Sedan",
        category: "Sedan",
        passengerCapacity: 4,
        luggageCapacity: 2,
        vehicleFeatures: ["AC"],
        isActive: false,
      });

      const unpricedVehicle = await admin.localTour.admin.createVehicle({
        name: "Innova",
        category: "SUV",
        passengerCapacity: 7,
        luggageCapacity: 4,
        vehicleFeatures: ["AC"],
        isActive: true,
      });

      await admin.localTour.admin.createVehiclePricing({
        packageId: activePkg.id,
        vehicleId: activeVehicle.id,
        basePricePaise: 550000,
        includedKm: 420,
        extraKmRatePaise: 1500,
        driverAllowancePaise: 50000,
        additionalChargesPaise: 0,
        pricingNotes: "Internal margin note",
        isActive: true,
      });

      await admin.localTour.admin.createVehiclePricing({
        packageId: activePkg.id,
        vehicleId: inactiveVehicle.id,
        basePricePaise: 400000,
        includedKm: 420,
        extraKmRatePaise: 1200,
        driverAllowancePaise: 40000,
        additionalChargesPaise: 0,
        isActive: true,
      });

      // Active vehicle with inactive pricing row on active package
      const thirdPricing = await admin.localTour.admin.createVehiclePricing({
        packageId: activePkg.id,
        vehicleId: unpricedVehicle.id,
        basePricePaise: 700000,
        includedKm: 420,
        extraKmRatePaise: 1800,
        driverAllowancePaise: 60000,
        additionalChargesPaise: 0,
        isActive: false,
      });
      expect(thirdPricing.isActive).toBe(false);

      const activeHotel = await admin.localTour.admin.createHotel({
        name: "Sun-n-Sand Shirdi",
        location: "Shirdi",
        isActive: true,
      });
      const inactiveHotel = await admin.localTour.admin.createHotel({
        name: "Closed Hotel",
        location: "Shirdi",
        isActive: false,
      });

      await admin.localTour.admin.assignHotelToPackage({
        packageId: activePkg.id,
        hotelId: activeHotel.id,
        checkInTime: "12:00 PM",
        checkOutTime: "10:00 AM",
      });
      await admin.localTour.admin.assignHotelToPackage({
        packageId: activePkg.id,
        hotelId: inactiveHotel.id,
      });

      await admin.localTour.admin.createAddon({
        packageId: activePkg.id,
        name: "VIP Darshan Pass Assistance",
        pricePaise: 50000,
        pricingType: "per_person",
        isActive: true,
      });
      await admin.localTour.admin.createAddon({
        packageId: activePkg.id,
        name: "Archived Addon",
        pricePaise: 25000,
        pricingType: "fixed",
        isActive: false,
      });

      // Public list returns only active packages
      const listRes = await pub.localTour.list({ page: 1, limit: 10 });
      expect(listRes.total).toBe(1);
      expect(listRes.items[0].slug).toBe("pune-to-shirdi");

      // Distinct departure cities exclude unpublished Mumbai draft
      const cities = await pub.localTour.listDepartureCities();
      expect(cities).toEqual(["Pune"]);

      // Unpublished slug throws NOT_FOUND
      await expect(
        pub.localTour.getBySlug({ slug: draftPkg.slug }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });

      // Public package details filters out inactive vehicles, pricing, hotels, addons, and admin fields
      const details = await pub.localTour.getBySlug({ slug: "pune-to-shirdi" });
      expect(details.vehicles).toHaveLength(1);
      expect(details.vehicles[0].name).toBe("Ertiga");
      expect("pricingNotes" in details.vehicles[0]).toBe(false);
      expect(details.hotels).toHaveLength(1);
      expect(details.hotels[0].name).toBe("Sun-n-Sand Shirdi");
      expect(details.addons).toHaveLength(1);
      expect(details.addons[0].name).toBe("VIP Darshan Pass Assistance");

      // Public vehicle/addon endpoints enforce active package & active pricing
      const vehicles = await pub.localTour.getPackageVehicles({
        packageId: activePkg.id,
      });
      expect(vehicles.map((v) => v.name)).toEqual(["Ertiga"]);

      await expect(
        pub.localTour.getPackageVehicles({ packageId: draftPkg.id }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });

      const addons = await pub.localTour.getPackageAddons({
        packageId: activePkg.id,
      });
      expect(addons).toHaveLength(1);
    });
  });

  describe("Package duplication transaction", () => {
    it("duplicates package content, itinerary, hotels, add-ons, and pricing without copying historical records", async () => {
      const admin = appRouter.createCaller(makeMasterAdminCtx());

      const sourcePkg = await admin.localTour.admin.createPackage({
        title: "Pune to Ajanta, Ellora and Grishneshwar",
        slug: "pune-ajanta-ellora",
        departureCity: "Pune",
        destination: "Aurangabad",
        durationDays: 3,
        durationNights: 2,
        isActive: true,
      });

      const day1 = await admin.localTour.admin.createItineraryDay({
        packageId: sourcePkg.id,
        dayNumber: 1,
        title: "Arrival & Ellora Caves",
      });
      await admin.localTour.admin.createItineraryItem({
        itineraryDayId: day1.id,
        title: "Ellora Kailasa Temple",
        activityType: "sightseeing",
      });

      const vehicle = await admin.localTour.admin.createVehicle({
        name: "Innova Crysta",
        category: "SUV",
        passengerCapacity: 6,
        luggageCapacity: 4,
      });
      await admin.localTour.admin.createVehiclePricing({
        packageId: sourcePkg.id,
        vehicleId: vehicle.id,
        basePricePaise: 1450000,
        includedKm: 700,
        extraKmRatePaise: 1900,
      });

      const hotel = await admin.localTour.admin.createHotel({
        name: "Vivanta Aurangabad",
        location: "Aurangabad",
      });
      await admin.localTour.admin.assignHotelToPackage({
        packageId: sourcePkg.id,
        hotelId: hotel.id,
        itineraryDayId: day1.id,
        roomInformation: "Deluxe Twin",
      });

      await admin.localTour.admin.createAddon({
        packageId: sourcePkg.id,
        name: "ASI Approved Heritage Guide",
        pricePaise: 250000,
        pricingType: "fixed",
      });

      // Seed historical enquiry/booking on source package to ensure they are NOT copied
      await activeDb.insert(schema.localTourEnquiries).values({
        packageId: sourcePkg.id,
        customerName: "Historical Lead",
        phone: "9999999999",
        email: "lead@example.com",
      });
      await activeDb.insert(schema.localTourBookings).values({
        packageId: sourcePkg.id,
        selectedVehicleId: vehicle.id,
        customerName: "Historical Customer",
        phone: "8888888888",
        email: "booking@example.com",
        travelDate: "2026-12-20",
        pickupLocation: "Pune",
        quotedPricePaise: 1450000,
        itinerarySnapshot: { days: [], hotels: [] },
        pricingSnapshot: {
          packageId: sourcePkg.id,
          packageTitle: sourcePkg.title,
          vehicleId: vehicle.id,
          vehicleName: vehicle.name,
          basePricePaise: 1450000,
          includedKm: 700,
          extraKmRatePaise: 1900,
          driverAllowancePaise: 0,
          additionalChargesPaise: 0,
          totalQuotedPaise: 1450000,
          capturedAt: new Date().toISOString(),
        },
      });

      const duplicated = await admin.localTour.admin.duplicatePackage({
        id: sourcePkg.id,
      });

      expect(duplicated.id).not.toBe(sourcePkg.id);
      expect(duplicated.slug).toBe("pune-ajanta-ellora-copy");
      expect(duplicated.isActive).toBe(false);

      const dupDetails = await admin.localTour.admin.getPackage({
        id: duplicated.id,
      });
      expect(dupDetails.itineraryDays).toHaveLength(1);
      expect(dupDetails.itineraryDays[0].id).not.toBe(day1.id);
      expect(dupDetails.itineraryDays[0].items).toHaveLength(1);
      expect(dupDetails.itineraryDays[0].items[0].title).toBe(
        "Ellora Kailasa Temple",
      );
      expect(dupDetails.vehiclePricing).toHaveLength(1);
      expect(dupDetails.packageHotels).toHaveLength(1);
      expect(dupDetails.packageHotels[0].itineraryDayId).toBe(
        dupDetails.itineraryDays[0].id,
      );
      expect(dupDetails.addons).toHaveLength(1);

      // Historical enquiries & bookings remain strictly 1 each (only on sourcePkg)
      expect(activeDb._stores.get("local_tour_enquiries")?.rows).toHaveLength(1);
      expect(activeDb._stores.get("local_tour_bookings")?.rows).toHaveLength(1);
    });
  });

  describe("Integrity validations (pricing, cross-package itinerary/hotel, seasonal rules)", () => {
    it("enforces package-vehicle pricing uniqueness and non-negative monetary values", async () => {
      const admin = appRouter.createCaller(makeMasterAdminCtx());

      const pkg = await admin.localTour.admin.createPackage({
        title: "Pune to Bhimashankar",
        slug: "pune-bhimashankar",
        departureCity: "Pune",
        destination: "Bhimashankar",
        durationDays: 1,
        durationNights: 0,
      });
      const vehicle = await admin.localTour.admin.createVehicle({
        name: "WagonR",
        category: "Hatchback",
        passengerCapacity: 4,
        luggageCapacity: 2,
      });

      await admin.localTour.admin.createVehiclePricing({
        packageId: pkg.id,
        vehicleId: vehicle.id,
        basePricePaise: 320000,
        includedKm: 250,
      });

      await expect(
        admin.localTour.admin.createVehiclePricing({
          packageId: pkg.id,
          vehicleId: vehicle.id,
          basePricePaise: 350000,
          includedKm: 250,
        }),
      ).rejects.toMatchObject({ code: "CONFLICT" });

      await expect(
        admin.localTour.admin.createVehiclePricing({
          packageId: pkg.id,
          vehicleId: vehicle.id,
          basePricePaise: -100,
          includedKm: 250,
        }),
      ).rejects.toThrow();
    });

    it("rejects cross-package itinerary day, item, and hotel assignments", async () => {
      const admin = appRouter.createCaller(makeMasterAdminCtx());

      const pkgA = await admin.localTour.admin.createPackage({
        title: "Pune to Mumbai Darshan",
        slug: "pune-mumbai-darshan",
        departureCity: "Pune",
        destination: "Mumbai",
        durationDays: 1,
        durationNights: 0,
      });
      const pkgB = await admin.localTour.admin.createPackage({
        title: "Pune to Trimbakeshwar and Nashik",
        slug: "pune-trimbakeshwar-nashik",
        departureCity: "Pune",
        destination: "Nashik",
        durationDays: 2,
        durationNights: 1,
      });

      const dayA = await admin.localTour.admin.createItineraryDay({
        packageId: pkgA.id,
        dayNumber: 1,
        title: "Mumbai Sightseeing",
      });
      const dayB = await admin.localTour.admin.createItineraryDay({
        packageId: pkgB.id,
        dayNumber: 1,
        title: "Trimbakeshwar Temple",
      });

      const itemA = await admin.localTour.admin.createItineraryItem({
        itineraryDayId: dayA.id,
        title: "Gateway of India",
      });

      // Cannot move item from pkgA day to pkgB day
      await expect(
        admin.localTour.admin.updateItineraryItem({
          id: itemA.id,
          itineraryDayId: dayB.id,
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });

      // Cannot reorder items with mismatched day/item ownership
      const itemB = await admin.localTour.admin.createItineraryItem({
        itineraryDayId: dayB.id,
        title: "Panchavati",
      });
      await expect(
        admin.localTour.admin.reorderItineraryItems({
          itineraryDayId: dayA.id,
          itemIds: [itemB.id],
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });

      // Cannot assign hotel to pkgA using dayB (from pkgB)
      const hotel = await admin.localTour.admin.createHotel({
        name: "Taj Mahal Tower",
        location: "Mumbai",
      });
      await expect(
        admin.localTour.admin.assignHotelToPackage({
          packageId: pkgA.id,
          hotelId: hotel.id,
          itineraryDayId: dayB.id,
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });

      // Valid assignment on dayA blocks deleting dayA while hotel is attached
      const assigned = await admin.localTour.admin.assignHotelToPackage({
        packageId: pkgA.id,
        hotelId: hotel.id,
        itineraryDayId: dayA.id,
      });
      expect(assigned.itineraryDayId).toBe(dayA.id);

      await expect(
        admin.localTour.admin.deleteItineraryDay({ id: dayA.id }),
      ).rejects.toMatchObject({ code: "CONFLICT" });
    });

    it("rejects invalid seasonal pricing rules and unconfigured package-vehicle links", async () => {
      const admin = appRouter.createCaller(makeMasterAdminCtx());

      const pkg = await admin.localTour.admin.createPackage({
        title: "Pune Darshan",
        slug: "pune-darshan-tour",
        departureCity: "Pune",
        destination: "Pune",
        durationDays: 1,
        durationNights: 0,
      });
      const vehicle = await admin.localTour.admin.createVehicle({
        name: "Innova",
        category: "SUV",
        passengerCapacity: 7,
        luggageCapacity: 4,
      });

      // Invalid date range (endDate < startDate)
      await expect(
        admin.localTour.admin.createPricingRule({
          packageId: pkg.id,
          name: "Bad Date Window",
          ruleType: "discount",
          adjustmentMode: "percentage_bps",
          percentageBps: 1000,
          startDate: "2026-12-20",
          endDate: "2026-12-10",
        }),
      ).rejects.toThrow();

      // Invalid discount > 100% (10000 bps)
      await expect(
        admin.localTour.admin.createPricingRule({
          packageId: pkg.id,
          name: "Over 100% Discount",
          ruleType: "discount",
          adjustmentMode: "percentage_bps",
          percentageBps: 12000,
          startDate: "2026-12-10",
          endDate: "2026-12-20",
        }),
      ).rejects.toThrow();

      // Invalid seasonal_override using percentage_bps
      await expect(
        admin.localTour.admin.createPricingRule({
          packageId: pkg.id,
          name: "Bad Override",
          ruleType: "seasonal_override",
          adjustmentMode: "percentage_bps",
          percentageBps: 1500,
          startDate: "2026-12-10",
          endDate: "2026-12-20",
        }),
      ).rejects.toThrow();

      // Vehicle-specific rule rejected if vehicle has no pricing for this package
      await expect(
        admin.localTour.admin.createPricingRule({
          packageId: pkg.id,
          vehicleId: vehicle.id,
          name: "Diwali Surcharge",
          ruleType: "surcharge",
          adjustmentMode: "fixed_paise",
          amountPaise: 50000,
          startDate: "2026-11-01",
          endDate: "2026-11-10",
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });

      // Once vehicle pricing exists, vehicle-specific pricing rule succeeds
      await admin.localTour.admin.createVehiclePricing({
        packageId: pkg.id,
        vehicleId: vehicle.id,
        basePricePaise: 450000,
        includedKm: 120,
      });

      const validRule = await admin.localTour.admin.createPricingRule({
        packageId: pkg.id,
        vehicleId: vehicle.id,
        name: "Diwali Peak Surcharge",
        ruleType: "surcharge",
        adjustmentMode: "fixed_paise",
        amountPaise: 50000,
        startDate: "2026-11-01",
        endDate: "2026-11-10",
        priority: 10,
      });
      expect(validRule.name).toBe("Diwali Peak Surcharge");

      // Invalid update causing endDate < startDate is also rejected
      await expect(
        admin.localTour.admin.updatePricingRule({
          id: validRule.id,
          endDate: "2026-10-15",
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });
  });
});
