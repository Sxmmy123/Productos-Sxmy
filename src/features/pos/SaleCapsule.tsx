import { useRef, useState, type PointerEvent } from "react";
import { Menu, ScrollArea, Tooltip } from "@mantine/core";
import { Check, ChevronDown, Plus, ShoppingCart } from "lucide-react";
import { money } from "../../types";
import { orderTotals } from "./orders.mjs";

type Order = {
  id: string;
  cliente: string;
  items: { cantidad: number; precio: number }[];
  descuento: number;
};
type Gesture = {
  id: number;
  x: number;
  y: number;
  dx: number;
  dragged: boolean;
};

function totalLabel(order: Order) {
  try {
    return `${money(orderTotals(order).total)} Bs`;
  } catch {
    return "Revisar descuento";
  }
}

export default function SaleCapsule({
  orders,
  active,
  busy,
  select,
  open,
  add,
}: {
  orders: Order[];
  active: string;
  busy: boolean;
  select: (id: string) => void;
  open: () => void;
  add: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const [direction, setDirection] = useState("next");
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);
  const index = orders.findIndex((order) => order.id === active);
  const order = orders[index];
  const name = order.cliente.trim() || "Sin nombre";
  const count = order.items.reduce((sum, item) => sum + item.cantidad, 0);
  const total = totalLabel(order);
  const label = `Abrir carrito de ${name}: ${count} unidades, ${total}`;

  function choose(next: number) {
    if (busy || !orders[next]) return;
    setDirection(next < index ? "previous" : "next");
    select(orders[next].id);
    setMenu(false);
  }
  function resetGesture(button: HTMLButtonElement, id: number) {
    gesture.current = null;
    button.style.removeProperty("--drag-offset");
    delete button.dataset.dragging;
    if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
  }
  function finish(event: PointerEvent<HTMLButtonElement>) {
    const drag = gesture.current;
    if (!drag || drag.id !== event.pointerId) return;
    resetGesture(event.currentTarget, event.pointerId);
    if (drag.dragged) {
      suppressClick.current = true;
      if (Math.abs(drag.dx) >= 40) choose(index + (drag.dx < 0 ? 1 : -1));
    }
  }

  return (
    <section className="sale-capsule" aria-label="Pedidos pendientes">
      <Tooltip label={label} withArrow multiline w={220}>
        <button
          className="capsule-cart"
          aria-label={label}
          data-cart-target
          disabled={busy}
          onClick={() => {
            setMenu(false);
            open();
          }}
        >
          <ShoppingCart size={23} strokeWidth={1.7} />
          {count > 0 && (
            <span className="capsule-count">{count > 99 ? "99+" : count}</span>
          )}
        </button>
      </Tooltip>
      <Menu
        opened={menu && !busy}
        onChange={setMenu}
        position="top-end"
        offset={12}
        width={280}
        withinPortal
        zIndex={310}
        shadow="md"
        returnFocus
      >
        <Menu.Target>
          <button
            className="capsule-client"
            aria-label="Cambiar cliente"
            title="Toca para elegir un cliente o desliza para cambiar"
            disabled={busy}
            onPointerDown={(event) => {
              suppressClick.current = false;
              if (busy || event.button !== 0 || !event.isPrimary) return;
              gesture.current = {
                id: event.pointerId,
                x: event.clientX,
                y: event.clientY,
                dx: 0,
                dragged: false,
              };
            }}
            onPointerMove={(event) => {
              const drag = gesture.current;
              if (!drag || drag.id !== event.pointerId) return;
              const dx = event.clientX - drag.x;
              const dy = event.clientY - drag.y;
              if (!drag.dragged) {
                if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) {
                  resetGesture(event.currentTarget, event.pointerId);
                  return;
                }
                if (Math.abs(dx) < 8) return;
                drag.dragged = true;
                setMenu(false);
                event.currentTarget.setPointerCapture(event.pointerId);
                event.currentTarget.dataset.dragging = "";
              }
              drag.dx = dx;
              event.preventDefault();
              event.currentTarget.style.setProperty(
                "--drag-offset",
                `${Math.max(-16, Math.min(16, dx / 4))}px`,
              );
            }}
            onPointerUp={finish}
            onPointerCancel={(event) => {
              suppressClick.current = !!gesture.current?.dragged;
              resetGesture(event.currentTarget, event.pointerId);
            }}
            onLostPointerCapture={(event) => {
              // Touch can first capture a child; its bubbled release is not ours.
              if (
                event.target === event.currentTarget &&
                gesture.current?.id === event.pointerId
              )
                resetGesture(event.currentTarget, event.pointerId);
            }}
            onClickCapture={(event) => {
              if (suppressClick.current) {
                event.preventDefault();
                event.stopPropagation();
                suppressClick.current = false;
              }
            }}
            onKeyDown={(event) => {
              suppressClick.current = false;
              let next = index;
              if (event.key === "ArrowLeft") next--;
              else if (event.key === "ArrowRight") next++;
              else if (event.key === "Home") next = 0;
              else if (event.key === "End") next = orders.length - 1;
              else return;
              event.preventDefault();
              event.stopPropagation();
              choose(next);
            }}
          >
            <span
              className="capsule-content"
              key={active}
              data-direction={direction}
              aria-live="polite"
              aria-atomic="true"
            >
              <span className="capsule-client-name">{name}</span>
              <span className="capsule-total">{total}</span>
            </span>
            <span className="capsule-position" aria-hidden="true">
              {index + 1}/{orders.length}
              <ChevronDown size={12} />
            </span>
          </button>
        </Menu.Target>
        <Menu.Dropdown className="capsule-menu">
          <Menu.Label>Clientes pendientes · {orders.length}</Menu.Label>
          <ScrollArea.Autosize mah={280} type="auto">
            {orders.map((client, position) => (
              <Menu.Item
                key={client.id}
                aria-label={`Atender a ${client.cliente.trim() || "Sin nombre"}`}
                disabled={busy}
                onClick={() => choose(position)}
                leftSection={
                  client.id === active ? (
                    <Check size={16} />
                  ) : (
                    <ShoppingCart size={16} />
                  )
                }
              >
                <span className="capsule-option">
                  <span>{client.cliente.trim() || "Sin nombre"}</span>
                  <span>{totalLabel(client)}</span>
                </span>
              </Menu.Item>
            ))}
          </ScrollArea.Autosize>
        </Menu.Dropdown>
      </Menu>
      <Tooltip
        label={
          orders.length >= 20
            ? "Limite de 20 pedidos pendientes"
            : "Agregar cliente"
        }
        withArrow
      >
        <button
          className="capsule-add"
          aria-label="Agregar cliente"
          disabled={busy || orders.length >= 20}
          onClick={() => {
            setMenu(false);
            add();
          }}
        >
          <Plus size={23} />
        </button>
      </Tooltip>
    </section>
  );
}
