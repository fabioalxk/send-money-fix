// Run from the repository folder: node --test
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { paymentsReducer, totalBalance, asyncHandler, formatCents } = require("../sendMoney.js");

const ana = { id: 2, to: "Ana", cents: 2000 };
const omar = { id: 1, to: "Omar", cents: 1500 };
const mia = { id: 3, to: "Mia", cents: 500 };

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe("paymentsReducer", () => {
  const added = { type: "payments/added", payment: mia };

  test("starts empty and idle", () => {
    assert.deepEqual(paymentsReducer(undefined, { type: "@@INIT" }), { items: [], status: "idle" });
  });

  test("payments/loaded stores the payments and marks the list ready", () => {
    const state = paymentsReducer(undefined, { type: "payments/loaded", payments: [ana, omar] });
    assert.deepEqual(state, { items: [ana, omar], status: "ready" });
  });

  test("payments/added puts the new payment first and keeps the rest of the state", () => {
    const state = paymentsReducer({ items: [ana, omar], status: "ready" }, added);
    assert.deepEqual(state, { items: [mia, ana, omar], status: "ready" });
  });

  test("payments/added returns new references and does not mutate the previous state", () => {
    const before = { items: [ana, omar], status: "ready" };
    const after = paymentsReducer(before, added);
    assert.notEqual(after, before);
    assert.notEqual(after.items, before.items);
    assert.deepEqual(before, { items: [ana, omar], status: "ready" });
  });

  test("payments/added does not leak into the initial state", () => {
    paymentsReducer(undefined, added);
    assert.deepEqual(paymentsReducer(undefined, { type: "@@INIT" }).items, []);
  });

  test("an unknown action returns the same state, so nothing re-renders", () => {
    const state = { items: [ana], status: "ready" };
    assert.equal(paymentsReducer(state, { type: "other" }), state);
  });
});

describe("totalBalance", () => {
  test("sums every account, whatever order the balances arrive in", async () => {
    const accounts = { checking: { cents: 12000, ms: 20 }, savings: { cents: 8000, ms: 1 } };
    const fetchBalance = (id) => wait(accounts[id].ms).then(() => accounts[id].cents);
    assert.equal(await totalBalance(Object.keys(accounts), fetchBalance), 20000);
  });

  test("is 0 without accounts", async () => {
    assert.equal(await totalBalance([], async () => 100), 0);
  });

  test("rejects when one balance fails, instead of showing a partial total", async () => {
    const down = new Error("accounts service down");
    const fetchBalance = async (id) => {
      if (id === "savings") throw down;
      return 12000;
    };
    await assert.rejects(totalBalance(["checking", "savings"], fetchBalance), down);
  });
});

describe("asyncHandler", () => {
  // Runs the wrapped handler like Express does and returns the arguments of every next() call.
  async function nextCallsOf(handler, req = {}, res = {}) {
    const calls = [];
    asyncHandler(handler)(req, res, (...args) => calls.push(args));
    await wait(10);
    return calls;
  }

  const error = new Error("Payment service unavailable");

  test("sends a rejected promise to next, once", async () => {
    const calls = await nextCallsOf(async () => {
      await wait(1);
      throw error;
    });
    assert.deepEqual(calls, [[error]]);
  });

  test("sends a synchronous error to next, once", async () => {
    const calls = await nextCallsOf(() => {
      throw error;
    });
    assert.deepEqual(calls, [[error]]);
  });

  test("does not call next when the handler succeeds", async () => {
    const req = {};
    const res = {};
    let received;
    const calls = await nextCallsOf(async (...args) => { received = args; }, req, res);
    assert.deepEqual(calls, []);
    assert.equal(received[0], req);
    assert.equal(received[1], res);
  });

  test("lets the handler call next itself", async () => {
    assert.deepEqual(await nextCallsOf(async (req, res, next) => next()), [[]]);
  });
});

describe("formatCents", () => {
  test("shows cents as dollars with two decimals", () => {
    assert.equal(formatCents(0), "$0.00");
    assert.equal(formatCents(5), "$0.05");
    assert.equal(formatCents(20000), "$200.00");
  });
});
