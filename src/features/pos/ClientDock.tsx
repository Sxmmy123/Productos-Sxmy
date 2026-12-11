import { Menu, Tooltip } from "@mantine/core";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  ShoppingCart,
  UserRound,
} from "lucide-react";
import { money } from "../../types";
import { orderTotals } from "./orders.mjs";

type ClientOrder = {
  id: string;
  cliente: string;
  items: { cantidad: number; precio: number }[];
  descuento: number;
};

export default function ClientDock({
  orders,
  active,
  busy,
  select,
  open,
  add,
}: {
  orders: ClientOrder[];
  active: string;
  busy: boolean;
  select: (id: string) => void;
  open: () => void;
  add: () => void;
}) {
  const index = orders.findIndex((order) => order.id === active);
  const order = orders[index];
  const name = order.cliente.trim() || "Sin nombre";
  const count = order.items.reduce((sum, item) => sum + item.cantidad, 0);
  let total = "";
  try {
    total = `, ${money(orderTotals(order).total)} Bs`;
  } catch {
    /* Invalid discounts are validated in the cart. */
  }
  const label = `Abrir carrito de ${name}: ${count} unidades${total}`;
  return (
    <section className="client-dock" aria-label="Carritos de clientes">
      <Tooltip label="Cliente anterior" withArrow position="top">
        <button
          className="client-step"
          type="button"
          aria-label="Cliente anterior"
          disabled={busy || index <= 0}
          onClick={() => select(orders[index - 1].id)}
        >
          <ChevronLeft size={19} />
        </button>
      </Tooltip>
      <Menu width={220} position="top" withArrow withinPortal zIndex={310}>
        <Menu.Target>
          <button
            type="button"
            className="client-selector"
            aria-label={`Seleccionar cliente: ${name}`}
            disabled={busy}
          >
            <span className="client-avatar">
              <UserRound size={21} strokeWidth={1.6} />
            </span>
            <span className="client-shortcut-name" aria-live="polite">
              {name}
            </span>
            <small className="client-position">
              {index + 1} / {orders.length}
            </small>
          </button>
        </Menu.Target>
        <Menu.Dropdown className="client-menu">
          {orders.map((client) => (
            <Menu.Item
              key={client.id}
              aria-label={`Atender a ${client.cliente.trim() || "Sin nombre"}`}
              leftSection={<UserRound size={15} />}
              rightSection={client.id === active ? <Check size={15} /> : null}
              onClick={() => select(client.id)}
            >
              {client.cliente.trim() || "Sin nombre"}
            </Menu.Item>
          ))}
        </Menu.Dropdown>
      </Menu>
      <Tooltip label="Cliente siguiente" withArrow position="top">
        <button
          className="client-step"
          type="button"
          aria-label="Cliente siguiente"
          disabled={busy || index >= orders.length - 1}
          onClick={() => select(orders[index + 1].id)}
        >
          <ChevronRight size={19} />
        </button>
      </Tooltip>
      <Tooltip
        label={label}
        withArrow
        position="top"
        multiline
        w={240}
        style={{ maxWidth: "calc(100vw - 24px)", overflowWrap: "anywhere" }}
      >
        <button
          type="button"
          className="client-cart-fab"
          aria-label={label}
          data-cart-target
          disabled={busy}
          onClick={open}
        >
          <ShoppingCart size={22} strokeWidth={1.8} />
          {count > 0 && (
            <span className="client-count">{count > 99 ? "99+" : count}</span>
          )}
        </button>
      </Tooltip>
      <Tooltip
        label={
          orders.length >= 20
            ? "Limite de 20 pedidos pendientes"
            : "Agregar otro cliente"
        }
        withArrow
        position="top"
      >
        <button
          type="button"
          className="client-add-fab"
          aria-label="Agregar cliente"
          disabled={busy || orders.length >= 20}
          onClick={add}
        >
          <Plus size={26} strokeWidth={1.8} />
        </button>
      </Tooltip>
    </section>
  );
}
