import { auth } from "./auth";
export { auth };
const names = [
  "Motorreductor 9V amarillo",
  "Arduino Uno con cable",
  "Protoboard 830 puntos",
  "Interruptor doble pulsador",
  "Jumper de 10cm",
  "Portapila 18650 para dos celdas",
  "Modulo puente H L298N",
  "Resistencia 1k",
  "Cable rojo y negro por metro",
  "Sensor infrarrojo TCRT5000",
  "Pistola de silicona Ustuls",
  "Cautin economico de madera",
];
let products = Array.from({ length: 42 }, (_, i) => ({
  id: `p${i}`,
  codigo: String(i + 1).padStart(3, "0"),
  nombre: names[i % names.length] + (i > 11 ? ` ${i}` : ""),
  descripcion: "Componente para proyectos de electronica y robotica.",
  precioCompra: i ? 8 : 9.5,
  precioVenta: i ? 18 : 15,
  precioAnterior: "",
  historialPrecios: [],
  imagenUrl: i === 3 ? "/missing-image.png" : "/assets/icons/icon-192.png",
  activo: i !== 41,
  stock: i === 2 ? 2 : 50,
  stockMinimo: 4,
}));
let sales: any[] = Array.from({ length: 7 }, (_, i) => ({
  id: `sale${i}`,
  numero: String(i + 1).padStart(6, "0"),
  cliente: i ? "Cliente registrado" : "Samuel",
  telefono: "",
  direccion: "",
  vendedorUid: "admin",
  vendedorNombre: "Administrador",
  items: products.slice(0, 4).map((p, j) => ({
    productId: p.id,
    nombre: p.nombre,
    codigo: p.codigo,
    precio: p.precioVenta,
    cantidad: j + 1,
    subtotal: p.precioVenta * (j + 1),
  })),
  subtotal: 180,
  total: 180,
  descuento: 0,
  fechaIso: new Date().toISOString(),
  fechaTexto: "04/12/2026, 09:20",
  fechaOrden: Date.now(),
}));
let purchases: any[] = [];
export const api: any = {
  adjustProductStock: async (id: string, delta: number) => {
    products = products.map((p) =>
      p.id === id ? { ...p, stock: Number(p.stock) + delta } : p,
    );
    return true;
  },
  dateTimeText: () => "04/12/2026, 10:00",
  getUserProfile: async (uid: string) => ({
    uid,
    nombre: uid === "admin" ? "Samuel Sxmy" : "Ana Cajera",
    email: `${uid}@qa.test`,
    rol: uid,
    activo: true,
  }),
  getProducts: async () => [...products],
  nextProductCode: (p: any[]) => String(p.length + 1).padStart(3, "0"),
  formatCode: (v: any) => String(v).padStart(3, "0"),
  saveProduct: async (p: any, id?: string) => {
    if (id) products = products.map((x) => (x.id === id ? { ...x, ...p } : x));
    else products.push({ ...p, id: `p${products.length}` });
  },
  updateProduct: async (id: string, p: any) => {
    products = products.map((x) => (x.id === id ? { ...x, ...p } : x));
  },
  deleteProduct: async (id: string) => {
    products = products.filter((p) => p.id !== id);
  },
  uploadProductImage: async () => "/assets/icons/icon-192.png",
  getSalesPage: async (f: any = {}) => ({
    sales: f.number
      ? sales.filter((s) => Number(s.numero) === Number(f.number))
      : sales,
    hasMore: false,
    cursor: null,
  }),
  getSales: async (filters: any = {}) =>
    sales.filter(
      (s) =>
        (!filters.start || s.fechaOrden >= filters.start.getTime()) &&
        (!filters.end || s.fechaOrden < filters.end.getTime()),
    ),
  updateSaleCustomer: async (id: string, input: any) => {
    if (localStorage.getItem("qa-customer-error"))
      throw Object.assign(new Error("Conexion interrumpida"), {
        code: "unavailable",
      });
    const current = sales.find((s) => s.id === id);
    if (!current || current.cliente !== input.expectedCliente)
      throw new Error("El cliente cambio.");
    const updated = { ...current, cliente: input.cliente.trim() };
    sales = sales.map((s) => (s.id === id ? updated : s));
    return updated;
  },
  saveSale: async (p: any) => {
    const existing = sales.find((s) => s.id === p.requestId);
    if (existing) return existing;
    if (localStorage.getItem("qa-sale-error"))
      throw Object.assign(new Error("Conexion interrumpida"), {
        code: "unavailable",
      });
    const items = p.items.map((i: any) => {
      const product = products.find((x) => x.id === i.productId)!;
      return {
        ...i,
        codigo: product.codigo,
        nombre: product.nombre,
        subtotal: i.cantidad * i.precio,
      };
    });
    const subtotal = items.reduce((n: number, i: any) => n + i.subtotal, 0);
    const sale = {
      ...p,
      id: p.requestId,
      numero: String(sales.length + 1).padStart(6, "0"),
      items,
      subtotal,
      total: subtotal - p.descuento,
      fechaTexto: "04/12/2026, 10:00",
      fechaIso: new Date().toISOString(),
    };
    sales.push(sale);
    return sale;
  },
  getUsers: async () => [
    {
      uid: "admin",
      nombre: "Samuel",
      email: "admin@qa.test",
      activo: true,
      rol: "admin",
    },
    {
      uid: "cajero",
      nombre: "Ana",
      email: "cajero@qa.test",
      activo: true,
      rol: "cajero",
    },
  ],
  updateUserStatus: async () => {},
  updateCashierProfile: async () => {},
  createCashier: async () => {},
  interpretPurchaseList: async () => ({
    filas: [
      {
        id: "row1",
        nombre: names[0],
        nombreOriginal: "motor reductor",
        productId: "p0",
        confirmado: true,
        cantidad: 30,
        importe: 300,
        unidad: "unid.",
        tipoPrecio: "total",
        incluir: true,
        actualizar: false,
        precioVentaLista: 99,
      },
      {
        id: "row2",
        nombre: "Cautin de madera",
        cantidad: 12,
        importe: 240,
        unidad: "unid.",
        tipoPrecio: "total",
        incluir: true,
        actualizar: false,
        precioVentaLista: 32.5,
      },
      {
        id: "row3",
        nombre: "Cautin de plastico",
        cantidad: 12,
        importe: 300,
        unidad: "unid.",
        tipoPrecio: "total",
        incluir: true,
        actualizar: false,
      },
    ],
    avisos: [],
    totalDeclarado: null,
  }),
  getPurchasePackageMemory: async () => [],
  getPurchasesPage: async () => ({ purchases, cursor: null, hasMore: false }),
  registerPurchase: async (p: any) => {
    if (!purchases.some((x) => x.id === p.requestId))
      purchases.push({
        ...p,
        id: p.requestId,
        total: p.items.reduce((s: number, r: any) => s + r.importe, 0),
      });
  },
  applyPurchaseInventory: async (p: any) => {
    for (const i of p.items)
      products = products.map((x) =>
        x.id === i.productId
          ? {
              ...x,
              precioCompra: i.importe / i.cantidad,
              precioVenta: i.cambiarVenta ? i.precioVenta : x.precioVenta,
            }
          : x,
      );
  },
  generatePurchaseProduct: async (nombre: string) => ({
    nombre,
    descripcion: "Producto de electronica.",
  }),
  createPurchaseProduct: async (p: any) => {
    const id = "newproduct";
    if (!products.some((x) => x.id === id))
      products.push({
        ...products[0],
        ...p,
        id,
        codigo: "099",
        precioCompra: p.row.importe / p.row.cantidad,
        imagenUrl: "",
      });
    return { id, codigo: "099" };
  },
};
export const getUserProfile = api.getUserProfile;
