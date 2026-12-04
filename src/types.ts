export interface Product {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string;
  imagenUrl: string;
  precioCompra: number;
  precioVenta: number;
  precioAnterior: string | number;
  stock: string | number;
  stockMinimo: string | number;
  activo: boolean;
  historialPrecios: any[];
  createdAtMillis?: number;
  updatedAtMillis?: number;
}
export interface Profile {
  uid: string;
  nombre: string;
  email: string;
  rol: "admin" | "cajero";
  activo: boolean;
}
export interface SaleItem {
  productId: string;
  codigo: string;
  nombre: string;
  precio: number;
  cantidad: number;
  subtotal: number;
}
export interface Sale {
  id: string;
  numero: string;
  cliente: string;
  telefono: string;
  direccion: string;
  vendedorUid: string;
  vendedorNombre: string;
  items: SaleItem[];
  subtotal: number;
  descuento: number;
  total: number;
  fechaIso: string;
  fechaTexto: string;
  fechaOrden: number;
}
export const money = (value: unknown) =>
  Number(value || 0).toLocaleString("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export const clean = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export const today = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "No se pudo completar la operacion.";
