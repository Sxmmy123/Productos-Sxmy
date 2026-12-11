import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Drawer,
  Group,
  Modal,
  NumberInput,
  Stack,
  Text,
  TextInput,
  Textarea,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useMediaQuery } from "@mantine/hooks";
import {
  Barcode,
  Check,
  Minus,
  Info,
  Plus,
  ReceiptText,
  UserRound,
  X,
} from "lucide-react";
import { api } from "@/api";
import { definiteFailure } from "../../core/errors";
import { useProducts, useRefreshProducts } from "../../core/data";
import { usePreferences, useSession } from "../../core/session";
import {
  Busy,
  Confirm,
  Empty,
  Failure,
  NotePreview,
  ProductImage,
  Tool,
} from "../../components/common";
import { clean, errorText, money, type Product, type Sale } from "../../types";
import {
  changeQuantity,
  checkoutPayload,
  completeOrder,
  emptyOrders,
  newOrder,
  orderKey,
  orderTotals,
  restoreOrders,
  startOrder,
} from "./orders.mjs";
import SaleCapsule from "./SaleCapsule";
import { playCartSound } from "../../../app/modules/tienda/cart-audio.js";

function readOrders(uid: string) {
  try {
    const existing = localStorage.getItem(orderKey(uid));
    if (existing) return restoreOrders(existing);
    const legacy = JSON.parse(
      localStorage.getItem(`productos-sxmy-sale-draft:${uid}`) || "null",
    );
    if (legacy?.items?.length) {
      const order = {
        ...newOrder(),
        ...legacy,
        pending: legacy.pendingSale || null,
        id: legacy.requestId || crypto.randomUUID(),
        items: legacy.items.map((i: any) => ({
          ...i,
          productId: i.productId || i.id,
          cantidad: Number(i.cantidad ?? i.qty),
          precio: Number(i.precio ?? i.precioVenta),
        })),
      };
      return restoreOrders({ version: 1, active: order.id, orders: [order] });
    }
  } catch {
    /* The warning below also covers unavailable storage. */
  }
  return emptyOrders();
}
export default function Pos() {
  const { profile } = useSession();
  const { data: products = [], isPending, error, refetch } = useProducts();
  const refresh = useRefreshProducts();
  const { settings } = usePreferences();
  const mobile = useMediaQuery("(max-width: 1000px)");
  const [state, setState] = useState(() => readOrders(profile!.uid));
  const [stored, setStored] = useState(true),
    [busy, setBusy] = useState(false),
    [problem, setProblem] = useState("");
  const [query, setQuery] = useState(""),
    [letter, setLetter] = useState(""),
    [cart, setCart] = useState(false),
    [checkout, setCheckout] = useState(false),
    [cancel, setCancel] = useState(false);
  const [detailId, setDetailId] = useState("");
  const [addingClient, setAddingClient] = useState(false);
  const [clientName, setClientName] = useState("");
  const detail = products.find((p) => p.id === detailId);
  const [visibleCount, setVisibleCount] = useState(60);
  useEffect(() => setVisibleCount(60), [query, letter]);
  const [sale, setSale] = useState<Sale | null>(null);
  const input = useRef<HTMLInputElement>(null),
    saving = useRef(false),
    revision = useRef("");
  const order = state.orders.find((x: any) => x.id === state.active)!;
  const locked = busy || !!order.pending;
  let totals = { subtotal: 0, descuento: 0, total: 0 };
  try {
    totals = orderTotals(order);
  } catch {
    /* Validation is also enforced before submit. */
  }
  const count = order.items.reduce((n: number, i: any) => n + i.cantidad, 0);
  useEffect(() => {
    try {
      const raw = JSON.stringify(state);
      localStorage.setItem(orderKey(profile!.uid), raw);
      revision.current = raw;
      setStored(true);
    } catch {
      setStored(false);
    }
  }, [state, profile!.uid]);
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (
        e.key === orderKey(profile!.uid) &&
        e.newValue !== revision.current &&
        !saving.current
      ) {
        setState(restoreOrders(e.newValue));
        setProblem("Las ventas pendientes se actualizaron desde otra pestana.");
      }
    };
    const protect = (e: BeforeUnloadEvent) => {
      if (
        saving.current ||
        (!stored && state.orders.some((o: any) => o.items.length))
      )
        e.preventDefault();
    };
    window.addEventListener("storage", sync);
    window.addEventListener("beforeunload", protect);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("beforeunload", protect);
    };
  }, [profile!.uid, stored, state]);
  const available = products.filter((p) => p.activo);
  const letters = [
    ...new Set(available.map((p) => clean(p.nombre).charAt(0).toUpperCase())),
  ].sort();
  const filtered = useMemo(
    () =>
      available.filter(
        (p) =>
          (!letter || clean(p.nombre).startsWith(clean(letter))) &&
          clean(`${p.nombre} ${p.codigo}`).includes(clean(query)),
      ),
    [products, letter, query],
  );
  function patch(value: any) {
    setState((s: any) => ({
      ...s,
      orders: s.orders.map((o: any) =>
        o.id === s.active ? { ...o, ...value } : o,
      ),
    }));
  }
  function quantity(product: Product, delta: number, target?: HTMLElement) {
    if (locked) return;
    try {
      const next = changeQuantity(order, product, delta);
      patch({ items: next.items });
      playCartSound(delta > 0 ? "add" : "remove");
      if (
        delta > 0 &&
        target &&
        settings.general.pushbuy &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        const a = target.getBoundingClientRect(),
          b = document
            .querySelector("[data-cart-target]")
            ?.getBoundingClientRect();
        if (b) {
          const ghost = document.createElement("div");
          ghost.className = "flying-product";
          Object.assign(ghost.style, {
            left: `${a.x}px`,
            top: `${a.y}px`,
            width: `${a.width}px`,
            height: `${a.height}px`,
          });
          const img = document.createElement("img");
          img.src = product.imagenUrl;
          img.alt = "";
          ghost.append(img);
          document.body.append(ghost);
          ghost.animate(
            [
              { transform: "translate(0,0) scale(1)", opacity: 0.9 },
              {
                transform: `translate(${b.x - a.x}px,${b.y - a.y}px) scale(.08)`,
                opacity: 0.1,
              },
            ],
            { duration: 500, easing: "ease-in" },
          ).onfinish = () => ghost.remove();
        }
      }
    } catch (e) {
      notifications.show({ color: "orange", message: errorText(e) });
    }
  }
  function scan() {
    const product = available.find(
      (p) =>
        p.codigo === query.trim() ||
        (Number(p.codigo) === Number(query.trim()) &&
          /^\d+$/.test(query.trim())),
    );
    if (product) {
      quantity(product, 1);
      setQuery("");
    } else
      notifications.show({ color: "orange", message: "Codigo no encontrado." });
    input.current?.focus();
  }
  async function save() {
    if (saving.current) return;
    setProblem("");
    let payload;
    try {
      payload = checkoutPayload(order, profile);
    } catch (e) {
      setProblem(errorText(e));
      return;
    }
    patch({ pending: payload });
    saving.current = true;
    setBusy(true);
    try {
      const result = await api.saveSale(payload);
      setSale(result as Sale);
      setCheckout(false);
      setCart(false);
      setState((s: any) => completeOrder(s, order.id));
      void refresh();
      notifications.show({
        message: `Nota ${result.numero} registrada`,
        icon: <Check size={16} />,
      });
    } catch (e: any) {
      if (definiteFailure(e)) {
        patch({ pending: null });
        void refresh();
      }
      setProblem(errorText(e));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  const clientDock = (
    <SaleCapsule
      orders={state.orders}
      active={state.active}
      busy={busy}
      select={(id) => {
        setState((s: any) => ({ ...s, active: id }));
        setProblem("");
      }}
      open={() => setCart(true)}
      add={() => {
        setClientName("");
        setAddingClient(true);
      }}
    />
  );
  const cartContent = (
    <div className="cart-content">
      <div className="cart-client">
        <TextInput
          label="Cliente del pedido"
          placeholder="Nombre (opcional)"
          leftSection={<UserRound size={15} />}
          value={order.cliente}
          onChange={(e) => patch({ cliente: e.target.value })}
          disabled={locked}
          maxLength={200}
          size="xs"
        />
      </div>
      <div className="cart-lines">
        {!order.items.length && <Empty>La venta esta vacia.</Empty>}
        {order.items.map((item: any) => {
          const product = products.find((p) => p.id === item.productId);
          return (
            <div className="cart-line" key={item.productId}>
              <div className="cart-line-heading">
                <span>{item.nombre}</span>
                <Tool
                  label={`Quitar ${item.nombre}`}
                  color="red"
                  disabled={locked}
                  onClick={() =>
                    patch({
                      items: order.items.filter(
                        (i: any) => i.productId !== item.productId,
                      ),
                    })
                  }
                >
                  <X size={15} />
                </Tool>
              </div>
              <div className="cart-line-footer">
                <Text size="xs" c="dimmed">
                  {item.codigo} · {money(item.precio)} Bs
                </Text>
                <div className="quantity-control">
                  <Tool
                    label={`Reducir ${item.nombre}`}
                    disabled={locked || !product}
                    onClick={() => product && quantity(product, -1)}
                  >
                    <Minus size={15} />
                  </Tool>
                  <span>{item.cantidad}</span>
                  <Tool
                    label={`Aumentar ${item.nombre}`}
                    disabled={locked || !product}
                    onClick={() => product && quantity(product, 1)}
                  >
                    <Plus size={15} />
                  </Tool>
                </div>
                <span>{money(item.precio * item.cantidad)}</span>
              </div>
              {product && item.precio !== product.precioVenta && (
                <Button
                  size="compact-xs"
                  variant="light"
                  disabled={locked}
                  onClick={() =>
                    patch({
                      items: order.items.map((i: any) =>
                        i.productId === product.id
                          ? { ...i, precio: product.precioVenta }
                          : i,
                      ),
                    })
                  }
                >
                  Usar precio actual: {money(product.precioVenta)} Bs
                </Button>
              )}
            </div>
          );
        })}
      </div>
      <div className="cart-summary">
        <NumberInput
          label="Descuento Bs"
          value={order.descuento}
          min={0}
          max={totals.subtotal}
          decimalScale={2}
          disabled={locked}
          onChange={(v) => patch({ descuento: v })}
          size="xs"
        />
        <Group justify="space-between" mt="sm">
          <Text>Total · {count} unid.</Text>
          <Text size="xl" fw={500}>
            {money(totals.total)} Bs
          </Text>
        </Group>
        <Button
          fullWidth
          mt="sm"
          leftSection={<ReceiptText size={17} />}
          disabled={!order.items.length || busy}
          onClick={() => {
            setCheckout(true);
            setProblem("");
          }}
        >
          {order.pending ? "Confirmar operacion" : "Nota de venta"}
        </Button>
        <Button
          fullWidth
          variant="subtle"
          color="red"
          size="xs"
          mt={4}
          disabled={locked}
          onClick={() => setCancel(true)}
        >
          Cancelar venta
        </Button>
      </div>
    </div>
  );
  return (
    <div className="pos-page">
      <div className="pos-toolbar">
        <TextInput
          ref={input}
          className="pos-search"
          aria-label="Buscar producto o escanear codigo"
          placeholder="Buscar producto o codigo"
          leftSection={<Barcode size={17} />}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              scan();
            }
          }}
        />
      </div>
      {!stored && (
        <Alert color="orange">
          No se puede guardar el borrador en este dispositivo. No cierres esta
          ventana.
        </Alert>
      )}
      <div className="alphabet">
        <button
          className={!letter ? "active" : ""}
          onClick={() => setLetter("")}
        >
          Todos
        </button>
        {letters.map((l) => (
          <button
            className={l === letter ? "active" : ""}
            onClick={() => setLetter(l)}
            key={l}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="pos-workspace">
        <section className="pos-products">
          {isPending ? (
            <Busy />
          ) : error ? (
            <Failure error={error} retry={refetch} />
          ) : (
            <>
              <div className="pos-grid">
                {filtered.slice(0, visibleCount).map((product) => {
                  const selected =
                    order.items.find((i: any) => i.productId === product.id)
                      ?.cantidad || 0;
                  return (
                    <article
                      key={product.id}
                      className={`pos-product ${selected ? "selected" : ""}`}
                      onClick={(event) => {
                        if (
                          settings.general.pushbuy &&
                          !(event.target as Element).closest("button")
                        )
                          quantity(product, 1, event.currentTarget);
                      }}
                    >
                      <div className="pos-visual">
                        <button
                          className="pos-image"
                          disabled={!settings.general.pushbuy || locked}
                          aria-label={`Comprar ${product.nombre}`}
                          onClick={(e) => quantity(product, 1, e.currentTarget)}
                        >
                          <ProductImage
                            url={product.imagenUrl}
                            name={product.nombre}
                          />
                          <span className="image-code">{product.codigo}</span>
                          {selected > 0 && (
                            <span className="selected-count">{selected}</span>
                          )}
                        </button>
                        <div className="product-detail-trigger">
                          <Tool
                            label={`Detalles de ${product.nombre}`}
                            onClick={() => setDetailId(product.id)}
                          >
                            <Info size={20} />
                          </Tool>
                        </div>
                      </div>
                      <div className="pos-product-info">
                        <h3>{product.nombre}</h3>
                        <Group justify="space-between" gap={4}>
                          <span className="sale-price">
                            {money(product.precioVenta)} <small>Bs</small>
                          </span>
                          <Badge
                            color={product.stock === 0 ? "red" : "gray"}
                            variant="light"
                            size="xs"
                          >
                            {product.stock === ""
                              ? "Stock libre"
                              : `${product.stock} unid.`}
                          </Badge>
                        </Group>
                        {!settings.general.pushbuy && (
                          <div className="quantity-control product-quantity">
                            <Tool
                              label={`Reducir ${product.nombre}`}
                              disabled={!selected || locked}
                              onClick={() => quantity(product, -1)}
                            >
                              <Minus size={16} />
                            </Tool>
                            <span>{selected}</span>
                            <Tool
                              label={`Aumentar ${product.nombre}`}
                              disabled={
                                locked ||
                                (product.stock !== "" &&
                                  selected >= Number(product.stock))
                              }
                              onClick={() => quantity(product, 1)}
                            >
                              <Plus size={16} />
                            </Tool>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
              {filtered.length > visibleCount && (
                <Button
                  variant="light"
                  mt="md"
                  fullWidth
                  onClick={() => setVisibleCount((n) => n + 60)}
                >
                  Cargar mas productos
                </Button>
              )}
              {!filtered.length && (
                <Empty>No hay productos con este filtro.</Empty>
              )}
            </>
          )}
        </section>
      </div>
      {!cart && clientDock}
      <Drawer
        opened={cart}
        onClose={() => setCart(false)}
        title={
          order.cliente.trim() ? `Carrito · ${order.cliente.trim()}` : "Carrito"
        }
        position="right"
        size={mobile ? "100%" : 420}
        zIndex={120}
        classNames={{ body: "cart-drawer-body" }}
      >
        {cartContent}
        {cart && clientDock}
      </Drawer>
      <Modal
        opened={addingClient}
        onClose={() => setAddingClient(false)}
        title="Agregar cliente"
        centered
        size="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (busy || state.orders.length >= 20) return;
            setState((s: any) => startOrder(s, clientName));
            setAddingClient(false);
            setCart(false);
            setProblem("");
            input.current?.focus();
          }}
        >
          <Stack gap="md">
            <TextInput
              label="Nombre del cliente"
              placeholder="Opcional"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              maxLength={200}
              data-autofocus
            />
            <Button type="submit" leftSection={<Plus size={17} />}>
              Iniciar pedido
            </Button>
          </Stack>
        </form>
      </Modal>
      <Modal
        opened={!!detail}
        onClose={() => setDetailId("")}
        title={detail?.nombre}
        centered
      >
        {detail && (
          <Stack gap="sm">
            <Group justify="space-between">
              <Badge variant="light">{detail.codigo}</Badge>
              <Text>{money(detail.precioVenta)} Bs</Text>
            </Group>
            <Text
              size="sm"
              style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
            >
              {detail.descripcion || "Sin descripcion."}
            </Text>
            <Text size="xs" c="dimmed">
              {detail.stock === ""
                ? "Stock libre"
                : `${detail.stock} unidades disponibles`}
            </Text>
          </Stack>
        )}
      </Modal>
      <Modal
        opened={checkout}
        onClose={() => !busy && setCheckout(false)}
        title="Nota de venta"
        centered
        closeOnClickOutside={!busy}
      >
        <Stack gap="sm">
          <TextInput
            label="Cliente"
            value={order.cliente}
            onChange={(e) => patch({ cliente: e.target.value })}
            placeholder="Venta al publico"
            disabled={locked}
            maxLength={200}
          />
          <TextInput
            label="Telefono"
            value={order.telefono}
            onChange={(e) => patch({ telefono: e.target.value })}
            disabled={locked}
            maxLength={80}
          />
          <Textarea
            label="Direccion"
            value={order.direccion}
            onChange={(e) => patch({ direccion: e.target.value })}
            disabled={locked}
            maxLength={500}
            autosize
            minRows={2}
          />
          {problem && (
            <Alert color="orange">
              {problem} La orden sigue guardada. Reintenta la misma operacion.
            </Alert>
          )}
          <Group justify="space-between">
            <Text>{money(totals.total)} Bs</Text>
            <Button loading={busy} onClick={save}>
              {order.pending ? "Reintentar confirmacion" : "Crear nota"}
            </Button>
          </Group>
        </Stack>
      </Modal>
      <Confirm
        opened={cancel}
        close={() => setCancel(false)}
        title="Cancelar venta"
        danger
        confirm={() => {
          setState((s: any) => completeOrder(s, order.id));
          setCancel(false);
        }}
      >
        Se eliminara este borrador, no las otras ventas pendientes.
      </Confirm>
      <NotePreview sale={sale} close={() => setSale(null)} />
    </div>
  );
}
