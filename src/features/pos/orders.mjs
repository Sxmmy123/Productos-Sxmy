export const orderKey = (uid) => `sxmy-orders:v1:${uid}`;
export const round = (value) =>
  Math.round((Number(value) + Number.EPSILON) * 100) / 100;
export function newOrder(id = crypto.randomUUID()) {
  return {
    id,
    cliente: "",
    telefono: "",
    direccion: "",
    descuento: 0,
    items: [],
    pending: null,
  };
}
export function emptyOrders() {
  const order = newOrder();
  return { version: 1, active: order.id, orders: [order] };
}
export function startOrder(state, cliente = "", id = crypto.randomUUID()) {
  const current = state.orders.find((order) => order.id === state.active);
  const reuse =
    current &&
    !current.items.length &&
    !current.pending &&
    !current.cliente.trim() &&
    !current.telefono.trim() &&
    !current.direccion.trim() &&
    !Number(current.descuento);
  const order = {
    ...newOrder(reuse ? current.id : id),
    cliente: cliente.trim().slice(0, 200),
  };
  if (reuse)
    return {
      ...state,
      orders: state.orders.map((item) =>
        item.id === current.id ? order : item,
      ),
    };
  if (state.orders.length >= 20)
    throw new Error("Maximo 20 pedidos pendientes.");
  return { ...state, active: order.id, orders: [...state.orders, order] };
}
export function restoreOrders(raw) {
  try {
    const value = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (
      value?.version !== 1 ||
      !Array.isArray(value.orders) ||
      !value.orders.length ||
      value.orders.length > 20
    )
      return emptyOrders();
    const ids = new Set();
    const orders = value.orders.map((order) => {
      if (
        !order ||
        typeof order.id !== "string" ||
        !/^[\w-]{16,80}$/.test(order.id) ||
        ids.has(order.id) ||
        !Array.isArray(order.items) ||
        order.items.length > 150
      )
        throw new Error("Invalid draft");
      ids.add(order.id);
      const products = new Set();
      for (const item of order.items) {
        if (
          !item.productId ||
          products.has(item.productId) ||
          !Number.isSafeInteger(item.cantidad) ||
          item.cantidad < 1 ||
          !Number.isFinite(item.precio) ||
          item.precio < 0
        )
          throw new Error("Invalid line");
        products.add(item.productId);
      }
      return {
        ...newOrder(order.id),
        ...order,
        cliente: String(order.cliente || "").slice(0, 200),
        telefono: String(order.telefono || "").slice(0, 80),
        direccion: String(order.direccion || "").slice(0, 500),
      };
    });
    return {
      version: 1,
      active: ids.has(value.active) ? value.active : orders[0].id,
      orders,
    };
  } catch {
    return emptyOrders();
  }
}
export function changeQuantity(order, product, delta) {
  if (order.pending)
    throw new Error("Confirma primero la operacion pendiente.");
  const current = order.items.find((item) => item.productId === product.id);
  const cantidad = (current?.cantidad || 0) + delta;
  if (
    delta > 0 &&
    (!product.activo ||
      (product.stock !== "" &&
        product.stock != null &&
        cantidad > Number(product.stock)))
  )
    throw new Error("Stock insuficiente.");
  if (!current && delta < 1) return order;
  if (!current && order.items.length >= 150)
    throw new Error("Maximo 150 productos por venta.");
  const items = order.items.filter((item) => item.productId !== product.id);
  if (cantidad > 0)
    items.splice(current ? order.items.indexOf(current) : items.length, 0, {
      productId: product.id,
      codigo: product.codigo,
      nombre: product.nombre,
      precio: current?.precio ?? round(product.precioVenta),
      cantidad,
    });
  return { ...order, items };
}
export function orderTotals(order) {
  const subtotal = round(
    order.items.reduce(
      (sum, item) => sum + round(item.precio * item.cantidad),
      0,
    ),
  );
  const descuento = round(order.descuento || 0);
  if (!Number.isFinite(descuento) || descuento < 0 || descuento > subtotal)
    throw new Error("Revisa el descuento.");
  return { subtotal, descuento, total: round(subtotal - descuento) };
}
export function checkoutPayload(order, profile) {
  if (order.pending) return order.pending;
  if (!order.items.length) throw new Error("Agrega productos a la venta.");
  orderTotals(order);
  return {
    requestId: order.id,
    vendedorUid: profile.uid,
    vendedorNombre: profile.nombre,
    cliente: order.cliente.trim(),
    telefono: order.telefono.trim(),
    direccion: order.direccion.trim(),
    descuento: Number(order.descuento || 0),
    items: order.items.map(({ productId, cantidad, precio }) => ({
      productId,
      cantidad,
      precio,
    })),
  };
}
export function completeOrder(state, id) {
  const orders = state.orders.filter((order) => order.id !== id);
  if (!orders.length) return emptyOrders();
  return {
    ...state,
    orders,
    active: state.active === id ? orders[0].id : state.active,
  };
}
