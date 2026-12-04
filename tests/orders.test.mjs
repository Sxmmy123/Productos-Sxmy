import test from "node:test";
import assert from "node:assert/strict";
import {
  newOrder,
  changeQuantity,
  checkoutPayload,
  completeOrder,
  restoreOrders,
  orderTotals,
  orderKey,
} from "../src/features/pos/orders.mjs";
const p = {
  id: "motor",
  codigo: "010",
  nombre: "Motor",
  precioVenta: 15,
  stock: 3,
  activo: true,
};
test("orders merge repeated products and remove zero quantity", () => {
  let o = changeQuantity(newOrder(), p, 1);
  o = changeQuantity(o, p, 1);
  assert.equal(o.items.length, 1);
  assert.equal(o.items[0].cantidad, 2);
  assert.equal(orderTotals(o).total, 30);
  o = changeQuantity(o, p, -2);
  assert.equal(o.items.length, 0);
});
test("stock, inactive products and invalid discounts cannot be sold", () => {
  assert.throws(() => changeQuantity(newOrder(), p, 4), /Stock/);
  assert.throws(
    () => changeQuantity(newOrder(), { ...p, activo: false }, 1),
    /Stock/,
  );
  assert.throws(
    () => orderTotals({ ...newOrder(), descuento: 10 }),
    /descuento/,
  );
});
test("pending checkout returns its exact snapshot and blocks line editing", () => {
  let o = changeQuantity(newOrder(), p, 1);
  const payload = checkoutPayload(o, { uid: "cashier", nombre: "Ana" });
  o = { ...o, pending: payload, cliente: "Changed" };
  assert.equal(checkoutPayload(o, { uid: "other" }), payload);
  assert.throws(() => changeQuantity(o, p, 1), /pendiente/);
});
test("completing one pending sale preserves the others and changes the request id", () => {
  const a = newOrder(),
    b = newOrder();
  const s = completeOrder({ version: 1, active: a.id, orders: [a, b] }, a.id);
  assert.equal(s.active, b.id);
  assert.deepEqual(s.orders, [b]);
  assert.notEqual(completeOrder(s, b.id).orders[0].id, b.id);
});
test("restoration validates drafts, keeps their request ids and isolates users", () => {
  const o = changeQuantity(newOrder(), p, 1),
    state = { version: 1, active: o.id, orders: [o] };
  assert.deepEqual(restoreOrders(JSON.stringify(state)), state);
  assert.notEqual(restoreOrders("{broken").orders[0].id, o.id);
  assert.notEqual(
    restoreOrders({ ...state, orders: [o, o] }).orders[0].id,
    o.id,
  );
  assert.notEqual(orderKey("one"), orderKey("two"));
});
test("currency totals use cents and do not silently change a cached sale price", () => {
  let o = changeQuantity(newOrder(), { ...p, precioVenta: 0.1 }, 1);
  o = changeQuantity(o, { ...p, precioVenta: 0.2 }, 1);
  assert.equal(o.items[0].precio, 0.1);
  assert.equal(orderTotals(o).total, 0.2);
});
