import assert from "node:assert/strict";
import test from "node:test";
import { createRenderer, nextTick, ref } from "vue";
import { useExpenseDashboard } from "../app/composables/useExpenseDashboard.ts";

const entry = {
  id: "00000000-0000-4000-8000-000000000001",
  updatedAt: "2026-10-01T00:00:00.000Z",
  type: "expense" as const,
  date: "2026-10-01",
  category: "Food",
  amount: "5",
  note: "",
  showNote: false,
};
const totals = {
  itemsCount: 1,
  totalIncome: 0,
  totalSpent: 5,
  categoryBreakdown: [{ category: "Food", total: 5, percent: 100 }],
};

function mountDashboard(
  fetcher: (path: string, options?: any) => Promise<unknown>,
) {
  (globalThis as any).$fetch = fetcher;
  // A minimal Vue host exercises real reactivity and lifecycle without a browser or Nuxt server.
  const renderer = createRenderer<any, any>({
    createElement: () => ({}),
    createText: () => ({}),
    createComment: () => ({}),
    insert() {},
    remove() {},
    setText() {},
    setElementText() {},
    patchProp() {},
    parentNode: () => null,
    nextSibling: () => null,
  });
  let dashboard!: ReturnType<typeof useExpenseDashboard>;
  const app = renderer.createApp({
    setup() {
      dashboard = useExpenseDashboard(ref(true));
      return () => null;
    },
  });
  app.mount({});
  return { dashboard, unmount: () => app.unmount() };
}

test("opening the dashboard displays the selected day without fetching full history or writing", async () => {
  const calls: string[] = [];
  const { dashboard, unmount } = mountDashboard(async (path, options) => {
    calls.push(path);
    assert.equal(options?.method, undefined);
    if (path.endsWith("entries")) {
      assert.deepEqual(options.query, { from: "2026-10-01", to: "2026-10-01" });
      return [{ ...entry }];
    }
    if (path.endsWith("profile"))
      return {
        currency: "USD",
        budget: { period: "monthly", amount: "100" },
        rows: [],
      };
    if (path.endsWith("summary")) return totals;
    throw new Error("Unexpected history request or write");
  });
  try {
    dashboard.entryDate.value = "2026-10-01";
    await dashboard.initialize();
    assert.deepEqual(calls, [
      "/api/expenses/profile",
      "/api/expenses/summary",
      "/api/expenses/entries",
    ]);
    assert.equal(dashboard.hasAppliedFilter.value, false);
    assert.equal(dashboard.rows.value[0].id, entry.id);
    assert.deepEqual(dashboard.searchedRange.value, { from: "2026-10-01", to: "2026-10-01" });
    assert.equal(dashboard.summary.value?.totalSpent, 5);
  } finally {
    unmount();
  }
});

test("dashboard range filters update totals without loading entry history", async () => {
  const writes: unknown[] = [];
  const ranges: unknown[] = [];
  const { dashboard, unmount } = mountDashboard(async (path, options) => {
    if (options?.method) writes.push(options);
    if (path.endsWith("entries")) {
      ranges.push(options.query);
      return [{ ...entry }];
    }
    if (path.endsWith("summary")) return totals;
    return { currency: "USD", rows: [] };
  });
  try {
    await dashboard.initialize();
    ranges.length = 0;
    dashboard.dateFrom.value = "2026-10-01";
    dashboard.dateTo.value = "2026-10-21";
    await dashboard.applyFilter();
    assert.equal(dashboard.hasAppliedFilter.value, true);
    assert.equal(dashboard.rows.value[0].id, entry.id);
    assert.deepEqual(ranges, []);
    dashboard.dateTo.value = "2026-10-31";
    await dashboard.applyFilter();
    assert.deepEqual(writes, []);
  } finally {
    unmount();
  }
});

test("new expense saves only itself without revealing history", async () => {
  const writes: any[] = [];
  const { dashboard, unmount } = mountDashboard(async (path, options) => {
    if (options?.method) {
      writes.push({ path, ...options });
      return { rows: [entry] };
    }
    if (path.endsWith("entries")) return [];
    if (path.endsWith("summary")) return totals;
    return { currency: "USD", rows: [] };
  });
  try {
    await dashboard.initialize();
    assert.equal(
      await dashboard.appendRows([{ ...entry, updatedAt: undefined }]),
      true,
    );
    assert.equal(writes.length, 1);
    assert.equal(writes[0].path, "/api/expenses/entries");
    assert.equal(writes[0].body.upserts.length, 1);
    assert.deepEqual(writes[0].body.deleted, []);
    assert.equal(dashboard.hasAppliedFilter.value, false);
    dashboard.acceptSavedEntry({
      ...entry,
      id: "00000000-0000-4000-8000-000000000002",
    });
    await nextTick();
    assert.equal(writes.length, 1);
  } finally {
    unmount();
  }
});

test("edits made during a save use the returned version and are not lost", async () => {
  let completeFirst!: (value: unknown) => void;
  const writes: any[] = [];
  const { dashboard, unmount } = mountDashboard(async (path, options) => {
    if (options?.method) {
      writes.push(options.body);
      if (writes.length === 1)
        return await new Promise((resolve) => {
          completeFirst = resolve;
        });
      return {
        rows: [
          { ...entry, amount: "7", updatedAt: "2026-10-21T00:00:02.000Z" },
        ],
      };
    }
    if (path.endsWith("entries")) return [{ ...entry }];
    if (path.endsWith("summary")) return totals;
    return { currency: "USD", rows: [] };
  });
  try {
    await dashboard.initialize();
    await dashboard.searchEntries("2026-10-01");
    dashboard.rows.value[0].amount = "6";
    const saving = dashboard.persist();
    dashboard.rows.value[0].amount = "7";
    completeFirst({
      rows: [{ ...entry, amount: "6", updatedAt: "2026-10-21T00:00:01.000Z" }],
    });
    assert.equal(await saving, true);
    assert.equal(writes.length, 2);
    assert.equal(writes[1].upserts[0].amount, "7");
    assert.equal(writes[1].upserts[0].updatedAt, "2026-10-21T00:00:01.000Z");
    assert.equal(dashboard.rows.value[0].amount, "7");
  } finally {
    unmount();
  }
});

test("a failed save keeps edits and blocks changing the active filter", async () => {
  const { dashboard, unmount } = mountDashboard(async (path, options) => {
    if (options?.method) throw { statusCode: 409 };
    if (path.endsWith("entries")) return [{ ...entry }];
    if (path.endsWith("summary")) return totals;
    return { currency: "USD", rows: [] };
  });
  try {
    await dashboard.initialize();
    await dashboard.searchEntries("2026-10-01");
    const previous = { ...dashboard.activeRange.value };
    dashboard.rows.value[0].amount = "6";
    dashboard.dateFrom.value = "2026-09-01";
    await dashboard.applyFilter();
    assert.deepEqual(dashboard.activeRange.value, previous);
    assert.equal(dashboard.rows.value[0].amount, "6");
    assert.match(dashboard.saveError.value, /changed elsewhere/);
  } finally {
    unmount();
  }
});

test("searching a specific day requests only that day and keeps the dashboard range", async () => {
  const reads: unknown[] = [];
  const { dashboard, unmount } = mountDashboard(async (path, options) => {
    if (path.endsWith("entries")) {
      reads.push(options.query);
      return [{ ...entry }];
    }
    if (path.endsWith("summary")) return totals;
    return { currency: "USD", rows: [] };
  });
  try {
    await dashboard.initialize();
    const range = { ...dashboard.activeRange.value };
    reads.length = 0;
    await dashboard.searchEntries("2026-10-01");
    assert.deepEqual(reads, [{ from: "2026-10-01", to: "2026-10-01" }]);
    assert.deepEqual(dashboard.searchedRange.value, { from: "2026-10-01", to: "2026-10-01" });
    assert.deepEqual(dashboard.activeRange.value, range);
    assert.equal(dashboard.rows.value[0].id, entry.id);
  } finally {
    unmount();
  }
});

test("editing a detached modal draft does not save or change the read-only list before Save", async () => {
  const writes: any[] = [];
  const { dashboard, unmount } = mountDashboard(async (path, options) => {
    if (options?.method) {
      writes.push(options.body);
      return {
        rows: [
          { ...entry, amount: "9", updatedAt: "2026-10-21T00:00:00.000Z" },
        ],
      };
    }
    if (path.endsWith("entries")) return [{ ...entry }];
    if (path.endsWith("summary")) return totals;
    return { currency: "USD", rows: [] };
  });
  try {
    await dashboard.initialize();
    await dashboard.searchEntries("2026-10-01");
    const draft = { ...dashboard.rows.value[0], amount: "9" };
    await nextTick();
    assert.equal(dashboard.rows.value[0].amount, "5");
    assert.equal(writes.length, 0);
    assert.equal(await dashboard.updateEntry(draft), true);
    assert.equal(writes.length, 1);
    assert.equal(writes[0].upserts[0].id, entry.id);
    assert.equal(writes[0].upserts[0].updatedAt, entry.updatedAt);
    assert.equal(writes[0].upserts[0].amount, "9");
    assert.equal(dashboard.rows.value[0].amount, "9");
  } finally {
    unmount();
  }
});

test("a failed modal save leaves the read-only entry unchanged", async () => {
  const { dashboard, unmount } = mountDashboard(async (path, options) => {
    if (options?.method) throw { statusCode: 409 };
    if (path.endsWith("entries")) return [{ ...entry }];
    if (path.endsWith("summary")) return totals;
    return { currency: "USD", rows: [] };
  });
  try {
    await dashboard.initialize();
    await dashboard.searchEntries("2026-10-01");
    assert.equal(
      await dashboard.updateEntry({ ...dashboard.rows.value[0], amount: "9" }),
      false,
    );
    assert.equal(dashboard.rows.value[0].amount, "5");
    assert.match(dashboard.editError.value, /changed elsewhere/);
  } finally {
    unmount();
  }
});

test("period history loads only the requested dates and accepts quick entries in that range", async () => {
  const reads: unknown[] = [];
  const { dashboard, unmount } = mountDashboard(async (path, options) => {
    assert.equal(options?.method, undefined);
    if (path.endsWith("entries")) {
      reads.push(options.query);
      return [{ ...entry }];
    }
    if (path.endsWith("summary")) return totals;
    return { currency: "USD", rows: [] };
  });
  try {
    await dashboard.initialize();
    const activeRange = { ...dashboard.activeRange.value };
    const entryDate = dashboard.entryDate.value;
    const range = { from: "2026-10-01", to: "2026-10-07" };
    reads.length = 0;
    assert.equal(await dashboard.searchEntries(range.from, range.to), true);
    assert.deepEqual(reads, [range]);
    assert.deepEqual(dashboard.searchedRange.value, range);
    assert.deepEqual(dashboard.activeRange.value, activeRange);
    assert.equal(dashboard.entryDate.value, entryDate);

    dashboard.acceptSavedEntry({ ...entry, id: "inside", date: "2026-10-07" });
    dashboard.acceptSavedEntry({ ...entry, id: "outside", date: "2026-10-08" });
    assert.deepEqual(dashboard.rows.value.map((row) => row.id), [entry.id, "inside"]);
    assert.equal(await dashboard.searchEntries(range.to, range.from), false);
    assert.deepEqual(reads, [range]);
  } finally {
    unmount();
  }
});

test("editing a date keeps the row in history until it moves outside the selected period", async () => {
  const { dashboard, unmount } = mountDashboard(async (path, options) => {
    if (options?.method) {
      return { rows: [{ ...options.body.upserts[0], updatedAt: "2026-10-21T00:00:00.000Z" }] };
    }
    if (path.endsWith("entries")) return [{ ...entry }];
    if (path.endsWith("summary")) return totals;
    return { currency: "USD", rows: [] };
  });
  try {
    await dashboard.initialize();
    await dashboard.searchEntries("2026-10-01", "2026-10-31");
    assert.equal(await dashboard.updateEntry({ ...entry, date: "2026-10-31" }), true);
    assert.equal(dashboard.rows.value[0].date, "2026-10-31");
    assert.equal(await dashboard.updateEntry({ ...dashboard.rows.value[0], date: "2026-11-01" }), true);
    assert.deepEqual(dashboard.rows.value, []);
  } finally {
    unmount();
  }
});

test("deletion sends the saved version and refreshes totals only after success", async () => {
  const writes: unknown[] = [];
  let summaryReads = 0;
  let completeDelete!: () => void;
  const pendingDelete = new Promise<void>((resolve) => { completeDelete = resolve; });
  const { dashboard, unmount } = mountDashboard(async (path, options) => {
    if (options?.method === "PATCH") {
      writes.push(options.body);
      await pendingDelete;
      return { rows: [] };
    }
    if (path.endsWith("entries")) return [{ ...entry }];
    if (path.endsWith("summary")) {
      summaryReads++;
      return writes.length ? { ...totals, totalSpent: 0 } : totals;
    }
    return { currency: "USD", rows: [] };
  });
  try {
    await dashboard.initialize();
    await dashboard.searchEntries(entry.date);
    const previousReads = summaryReads;
    const deleting = dashboard.deleteEntry(dashboard.rows.value[0]);
    await nextTick();
    assert.equal(dashboard.rows.value.length, 1);
    assert.equal(await dashboard.searchEntries("2026-10-02"), false);
    assert.equal(await dashboard.deleteEntry(dashboard.rows.value[0]), false);
    assert.equal(summaryReads, previousReads);
    completeDelete();
    assert.equal(await deleting, true);
    assert.deepEqual(writes, [
      { upserts: [], deleted: [{ id: entry.id, updatedAt: entry.updatedAt }] },
    ]);
    assert.deepEqual(dashboard.rows.value, []);
    assert.equal(dashboard.summary.value?.totalSpent, 0);
    await dashboard.persist();
    assert.equal(writes.length, 1);
  } finally {
    completeDelete();
    unmount();
  }
});

test("a stale delete keeps the row and prompts the user to refresh the list", async () => {
  const { dashboard, unmount } = mountDashboard(async (path, options) => {
    if (options?.method === "PATCH") throw { statusCode: 409 };
    if (path.endsWith("entries")) return [{ ...entry }];
    if (path.endsWith("summary")) return totals;
    return { currency: "USD", rows: [] };
  });
  try {
    await dashboard.initialize();
    await dashboard.searchEntries(entry.date);
    assert.equal(await dashboard.deleteEntry(dashboard.rows.value[0]), false);
    assert.deepEqual(dashboard.rows.value, [entry]);
    assert.equal(dashboard.entryDeleteError.value, "products.expenses.delete_entry_conflict");
  } finally {
    unmount();
  }
});
