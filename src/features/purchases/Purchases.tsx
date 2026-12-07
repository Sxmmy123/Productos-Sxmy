import { useEffect, useState } from "react";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Collapse,
  FileButton,
  Group,
  Modal,
  NumberInput,
  Select,
  Stack,
  Table,
  Tabs,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Plus,
  Save,
  Search,
  Sparkles,
  Undo2,
} from "lucide-react";
import { api } from "@/api";
import { definiteFailure } from "../../core/errors";
import { useProducts, useRefreshProducts } from "../../core/data";
import { useSession } from "../../core/session";
import {
  Busy,
  Confirm,
  Empty,
  Failure,
  Tool,
  Toggle,
} from "../../components/common";
import { errorText, money, today, type Product } from "../../types";
import {
  attachInventory,
  buildInventoryUpdate,
  buildPurchase,
  candidateProducts,
  comparisonState,
  inventoryUnitPrice,
  isPackage,
  purchaseRow,
  purchaseSummary,
  rowAmounts,
  setUnitPrice,
  suggestedSalePrice,
  suggestNewSalePrice,
} from "../../../app/modules/compras/domain.js";
import {
  rememberPackages,
  packageCandidates,
  choosePackage,
} from "../../../app/modules/compras/package-memory.js";
const fresh = () => ({
  rows: [] as any[],
  texto: "",
  proveedor: "",
  fecha: today(),
  draftId: crypto.randomUUID(),
  pending: null as any,
  pendingInventory: null as any,
  pendingNew: null as any,
  registered: false,
  avisos: [] as string[],
  totalDeclarado: null as number | null,
});
function restore(uid: string) {
  try {
    const data = JSON.parse(
      localStorage.getItem(`sxmy-purchase-draft:${uid}`) || "null",
    );
    if (data && Array.isArray(data.rows) && data.rows.length <= 200)
      return { ...fresh(), ...data };
  } catch {
    /* Corrupt drafts do not block access. */
  }
  return fresh();
}
export default function Purchases() {
  const { profile } = useSession(),
    client = useQueryClient();
  const { data: products = [] } = useProducts(),
    refresh = useRefreshProducts();
  const [draft, setDraft] = useState(() => restore(profile!.uid));
  const [busy, setBusy] = useState(false),
    [problem, setProblem] = useState(""),
    [stored, setStored] = useState(true),
    [tab, setTab] = useState<string | null>("editor");
  const [useMemory, setUseMemory] = useState(true),
    [source, setSource] = useState(!draft.rows.length),
    [matchId, setMatchId] = useState(""),
    [newProduct, setNewProduct] = useState<any>(null),
    [inventory, setInventory] = useState<any>(null),
    [register, setRegister] = useState(false),
    [reset, setReset] = useState(false),
    [expanded, setExpanded] = useState("");
  const memory = useQuery({
    queryKey: ["package-memory", profile!.uid],
    queryFn: () => api.getPurchasePackageMemory(),
    staleTime: 30000,
    enabled: useMemory,
  });
  const history = useInfiniteQuery({
    queryKey: ["purchases", profile!.uid],
    queryFn: ({ pageParam }) => api.getPurchasesPage(pageParam),
    initialPageParam: null as any,
    getNextPageParam: (page: any) => (page.hasMore ? page.cursor : undefined),
    enabled: tab === "history",
  });
  const frozen = !!(
    draft.pending ||
    draft.pendingInventory ||
    draft.pendingNew
  );
  const rows = frozen
    ? draft.rows
    : attachInventory(
        rememberPackages(draft.rows, memory.data || [], useMemory),
        products,
      );
  const summary = purchaseSummary(rows),
    selected = rows.filter((r: any) => r.incluir && r.actualizar).length;
  useEffect(() => {
    try {
      localStorage.setItem(
        `sxmy-purchase-draft:${profile!.uid}`,
        JSON.stringify({ ...draft, version: 3 }),
      );
      setStored(true);
    } catch {
      setStored(false);
    }
  }, [draft, profile!.uid]);
  function patch(value: any) {
    setDraft((s: any) => ({ ...s, ...value }));
  }
  function rowPatch(id: string, values: any) {
    patch({
      rows: rows.map((r: any) => (r.id === id ? { ...r, ...values } : r)),
    });
  }
  async function interpret() {
    if (busy || frozen) return;
    setProblem("");
    setBusy(true);
    try {
      const result = await api.interpretPurchaseList(draft.texto, products);
      patch({
        rows: attachInventory(
          rememberPackages(result.filas, memory.data || [], useMemory),
          products,
        ),
        avisos: result.avisos || [],
        totalDeclarado: result.totalDeclarado,
        registered: false,
        draftId: crypto.randomUUID(),
      });
      setSource(false);
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  function choose(id: string) {
    const product = products.find((p) => p.id === id),
      row = rows.find((r: any) => r.id === matchId);
    if (!row) return;
    rowPatch(matchId, {
      productId: product?.id || "",
      nombreOriginal: row.nombreOriginal || row.nombre,
      nombre: product?.nombre || row.nombreOriginal || row.nombre,
      confirmado: !!product,
      updateChoice: null,
      cambiarVenta: false,
      precioVenta: product?.precioVenta ?? "",
      expectedCompra: product?.precioCompra,
      expectedVenta: product?.precioVenta,
    });
    setMatchId("");
  }
  async function registerPurchase() {
    setBusy(true);
    setProblem("");
    try {
      const payload =
        draft.pending ||
        buildPurchase({
          rows,
          requestId: draft.draftId,
          proveedor: draft.proveedor,
          fecha: draft.fecha,
          textoOriginal: draft.texto,
        });
      patch({ pending: payload, rows });
      await api.registerPurchase(payload);
      patch({ pending: null, registered: true });
      setRegister(false);
      void client.invalidateQueries({ queryKey: ["purchases"] });
      void client.invalidateQueries({ queryKey: ["package-memory"] });
      notifications.show({
        message: "Lista y total guardados. El inventario no se modifico.",
      });
    } catch (e) {
      if (definiteFailure(e)) patch({ pending: null });
      setProblem(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  function previewInventory() {
    setProblem("");
    try {
      setInventory(
        draft.pendingInventory ||
          buildInventoryUpdate({ rows, requestId: crypto.randomUUID() }),
      );
    } catch (e) {
      setProblem(errorText(e));
    }
  }
  async function applyInventory() {
    setBusy(true);
    setProblem("");
    const payload = draft.pendingInventory || inventory;
    patch({ pendingInventory: payload, rows });
    try {
      await api.applyPurchaseInventory(payload);
      await refresh();
      patch({
        pendingInventory: null,
        rows: rows.map((r: any) => ({
          ...r,
          actualizar: false,
          updateChoice: false,
        })),
      });
      setInventory(null);
      notifications.show({ message: "Precios seleccionados actualizados" });
    } catch (e) {
      if (definiteFailure(e)) {
        patch({ pendingInventory: null });
        setInventory(null);
        void refresh();
      }
      setProblem(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function openNew(row: any) {
    const pending = draft.pendingNew;
    if (pending) {
      setNewProduct(pending);
      return;
    }
    const initial = {
      requestId: row.newRequestId || crypto.randomUUID(),
      rowId: row.id,
      row: purchaseRow(row),
      nombre: row.nombre,
      descripcion: "",
      precioVenta: (row.precioVentaLista ?? "") as string | number,
    };
    setNewProduct(initial);
    setProblem("");
    setBusy(true);
    try {
      const details = await api.generatePurchaseProduct(
        row.nombreOriginal || row.nombre,
      );
      setNewProduct({ ...initial, ...details });
    } catch (e) {
      setProblem(`${errorText(e)} Puedes completar el producto manualmente.`);
    } finally {
      setBusy(false);
    }
  }
  async function createProduct() {
    if (
      newProduct.precioVenta === "" ||
      !Number.isFinite(Number(newProduct.precioVenta)) ||
      Number(newProduct.precioVenta) < 0
    ) {
      setProblem("Escribe el precio de venta.");
      return;
    }
    const payload = draft.pendingNew || {
      ...newProduct,
      precioVenta: Number(newProduct.precioVenta),
    };
    patch({ pendingNew: payload, rows });
    setBusy(true);
    setProblem("");
    try {
      const created = await api.createPurchaseProduct(payload);
      const product = (await api.getProducts()).find(
        (p) => p.id === created.id,
      );
      if (!product)
        throw new Error(
          "El producto se registro pero no se pudo recuperar. Reintenta para confirmar.",
        );
      await refresh();
      patch({
        pendingNew: null,
        rows: rows.map((r: any) =>
          r.id === payload.rowId
            ? {
                ...r,
                productId: product.id,
                nombre: product.nombre,
                confirmado: true,
                expectedCompra: product.precioCompra,
                expectedVenta: product.precioVenta,
                precioVenta: product.precioVenta,
                updateChoice: false,
              }
            : r,
        ),
      });
      setNewProduct(null);
      notifications.show({ message: "Producto registrado sin imagen" });
    } catch (e) {
      if (definiteFailure(e)) patch({ pendingNew: null });
      setProblem(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="module-toolbar">
        <div>
          <h1>Compras</h1>
          <Text size="xs" c="dimmed">
            Listas de pedido y comparacion de precios
          </Text>
        </div>
        <Button
          variant="default"
          disabled={busy || frozen}
          leftSection={<Plus size={17} />}
          onClick={() => setReset(true)}
        >
          Nueva lista
        </Button>
      </div>
      <Tabs value={tab} onChange={setTab}>
        <Tabs.List mb="md">
          <Tabs.Tab value="editor">Lista actual</Tabs.Tab>
          <Tabs.Tab value="history">Compras registradas</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="editor">
          {!stored && (
            <Alert color="orange" mb="sm">
              No se pudo guardar el borrador. No cierres esta pagina.
            </Alert>
          )}
          {problem && !newProduct && !inventory && !register && (
            <Alert color="orange" mb="sm">
              {problem}
            </Alert>
          )}
          {frozen && (
            <Alert color="orange" mb="sm">
              Hay una operacion pendiente. Reintenta su confirmacion antes de
              modificar la lista.
              <Group mt="xs">
                {draft.pending && (
                  <Button size="xs" onClick={() => setRegister(true)}>
                    Confirmar registro
                  </Button>
                )}
                {draft.pendingInventory && (
                  <Button
                    size="xs"
                    onClick={() => setInventory(draft.pendingInventory)}
                  >
                    Confirmar precios
                  </Button>
                )}
                {draft.pendingNew && (
                  <Button
                    size="xs"
                    onClick={() => setNewProduct(draft.pendingNew)}
                  >
                    Confirmar producto
                  </Button>
                )}
              </Group>
            </Alert>
          )}
          <div className="purchase-source">
            <Group justify="space-between">
              <Button
                variant="subtle"
                size="xs"
                rightSection={<ChevronDown size={14} />}
                onClick={() => setSource(!source)}
              >
                Lista original
              </Button>
              {draft.registered && (
                <Badge color="teal" leftSection={<Check size={12} />}>
                  Registrada
                </Badge>
              )}
            </Group>
            <Collapse in={source}>
              <Textarea
                aria-label="Lista de pedido"
                placeholder="Pega aqui la lista de pedido..."
                value={draft.texto}
                onChange={(e) => patch({ texto: e.target.value })}
                autosize
                minRows={6}
                maxRows={15}
                maxLength={16000}
                disabled={busy || frozen || draft.registered}
                mt="xs"
              />
              <Group mt="sm">
                <Button
                  leftSection={<Sparkles size={16} />}
                  loading={busy}
                  disabled={frozen || draft.registered || !draft.texto.trim()}
                  onClick={interpret}
                >
                  Interpretar lista
                </Button>
                <FileButton
                  accept=".txt,text/plain"
                  onChange={async (file) => {
                    if (!file) return;
                    if (file.size > 64000) {
                      setProblem("La lista admite hasta 16000 caracteres.");
                      return;
                    }
                    patch({ texto: (await file.text()).slice(0, 16000) });
                  }}
                >
                  {(props) => (
                    <Button
                      {...props}
                      variant="default"
                      disabled={busy || frozen || draft.registered}
                    >
                      Cargar TXT
                    </Button>
                  )}
                </FileButton>
                <Toggle
                  label="Recordar unidades por paquete"
                  description="Usa compras anteriores para completar cuantas piezas contiene una bolsa, caja o paquete cuando hay una coincidencia unica."
                  checked={useMemory}
                  disabled={busy || frozen}
                  onChange={setUseMemory}
                />
              </Group>
              {memory.error && (
                <Text size="xs" c="orange" mt="xs">
                  No se pudo consultar el historial de paquetes.
                </Text>
              )}
            </Collapse>
          </div>
          <div className="purchase-metadata">
            <TextInput
              label="Proveedor"
              value={draft.proveedor}
              onChange={(e) => patch({ proveedor: e.target.value })}
              disabled={frozen || draft.registered}
              maxLength={160}
            />
            <TextInput
              type="date"
              label="Fecha de compra"
              value={draft.fecha}
              onChange={(e) => patch({ fecha: e.target.value })}
              disabled={frozen || draft.registered}
            />
          </div>
          {draft.avisos.map((a: string, i: number) => (
            <Alert key={i} color="orange" mb="xs">
              {a}
            </Alert>
          ))}
          {draft.totalDeclarado != null &&
            Math.abs(draft.totalDeclarado - summary.total) > 0.01 && (
              <Alert color="orange" mb="sm">
                El total escrito ({money(draft.totalDeclarado)} Bs) no coincide
                con la suma: {money(summary.total)} Bs.
              </Alert>
            )}
          {rows.length ? (
            <div className="data-surface table-scroll">
              <Table className="purchase-table" verticalSpacing="xs">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th></Table.Th>
                    <Table.Th>Producto</Table.Th>
                    <Table.Th>Cant.</Table.Th>
                    <Table.Th>Compra uni. Bs</Table.Th>
                    <Table.Th>Comparacion</Table.Th>
                    <Table.Th>Inventario</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {rows.map((row: any, index: number) => {
                    const state = comparisonState(row),
                      unit = inventoryUnitPrice(row),
                      candidates = candidateProducts(
                        row,
                        products,
                      ) as Product[];
                    const labels: Record<string, string> = {
                      same: "Sin cambios",
                      new: "Producto nuevo",
                      up: "Subio precio",
                      down: "Bajo precio",
                      match: "Elegir producto",
                      package: "Unidades por paquete",
                      incomplete: "Completar cantidad y precio",
                    };
                    return (
                      <Table.Tr
                        key={row.id}
                        className={!row.incluir ? "excluded" : ""}
                      >
                        <Table.Td>
                          <Checkbox
                            aria-label={`Incluir fila ${index + 1}`}
                            checked={row.incluir}
                            disabled={busy || frozen || draft.registered}
                            onChange={(e) =>
                              rowPatch(row.id, {
                                incluir: e.currentTarget.checked,
                              })
                            }
                          />
                        </Table.Td>
                        <Table.Td>
                          <div className="purchase-product-heading">
                            <TextInput
                              aria-label={`Nombre fila ${index + 1}`}
                              value={row.nombre}
                              onChange={(e) =>
                                rowPatch(row.id, {
                                  nombre: e.target.value,
                                  nombreOriginal: e.target.value,
                                  productId: "",
                                  confirmado: false,
                                })
                              }
                              disabled={
                                busy ||
                                frozen ||
                                draft.registered ||
                                row.confirmado
                              }
                              variant={row.confirmado ? "unstyled" : "default"}
                            />
                            <Tool
                              label={`Elegir producto fila ${index + 1}`}
                              disabled={busy || frozen || draft.registered}
                              onClick={() => setMatchId(row.id)}
                            >
                              <Search size={16} />
                            </Tool>
                          </div>
                          {!row.confirmado && !draft.registered && (
                            <div className="candidate-buttons">
                              {candidates.map((p) => (
                                <Button
                                  key={p.id}
                                  variant="light"
                                  size="compact-xs"
                                  disabled={busy || frozen}
                                  onClick={() => {
                                    rowPatch(row.id, {
                                      productId: p.id,
                                      confirmado: true,
                                      nombreOriginal:
                                        row.nombreOriginal || row.nombre,
                                      nombre: p.nombre,
                                      expectedCompra: p.precioCompra,
                                      expectedVenta: p.precioVenta,
                                      precioVenta: p.precioVenta,
                                      updateChoice: null,
                                    });
                                  }}
                                >
                                  {p.nombre}
                                </Button>
                              ))}
                            </div>
                          )}
                        </Table.Td>
                        <Table.Td>
                          <NumberInput
                            aria-label={`Cantidad fila ${index + 1}`}
                            value={row.cantidad ?? ""}
                            min={1}
                            max={100000}
                            allowDecimal={false}
                            hideControls
                            disabled={busy || frozen || draft.registered}
                            onChange={(v) => rowPatch(row.id, { cantidad: v })}
                          />
                          <Text size="xs" c="dimmed">
                            {row.unidad || "unid."}
                          </Text>
                          {isPackage(row.unidad) && (
                            <NumberInput
                              label="Unid./paquete"
                              size="xs"
                              min={1}
                              hideControls
                              allowDecimal={false}
                              value={row.unidadesPorPaquete ?? ""}
                              disabled={busy || frozen || draft.registered}
                              onChange={(v) =>
                                rowPatch(row.id, {
                                  unidadesPorPaquete: v,
                                  empaqueRecordado: undefined,
                                  omitirMemoriaEmpaque: true,
                                })
                              }
                            />
                          )}
                          {row.empaqueRecordado && (
                            <Text size="xs" c="teal">
                              Del historial
                            </Text>
                          )}
                          {useMemory &&
                            !row.unidadesPorPaquete &&
                            !draft.registered &&
                            packageCandidates(row, memory.data || []).map(
                              (entry: any) => (
                                <Button
                                  key={entry.id}
                                  size="compact-xs"
                                  variant="light"
                                  disabled={busy || frozen}
                                  onClick={() =>
                                    rowPatch(row.id, choosePackage(row, entry))
                                  }
                                >
                                  {entry.unidades} unid. · {entry.fecha}
                                </Button>
                              ),
                            )}
                        </Table.Td>
                        <Table.Td>
                          <NumberInput
                            aria-label={`Compra unitaria fila ${index + 1}`}
                            value={unit ?? ""}
                            min={0}
                            decimalScale={4}
                            hideControls
                            disabled={
                              busy ||
                              frozen ||
                              draft.registered ||
                              (isPackage(row.unidad) && !row.unidadesPorPaquete)
                            }
                            onChange={(v) => {
                              const next = { ...row };
                              setUnitPrice(next, v);
                              rowPatch(row.id, next);
                            }}
                          />
                          {["up", "down"].includes(state.kind) && (
                            <span
                              className={
                                state.kind === "up"
                                  ? "purchase-up"
                                  : "purchase-down"
                              }
                            >
                              {state.kind === "up" ? (
                                <ArrowUp size={14} />
                              ) : (
                                <ArrowDown size={14} />
                              )}
                              {Number(state.delta) > 0 ? "+" : ""}
                              {money(state.delta)}
                              <small>Antes {money(row.expectedCompra)}</small>
                            </span>
                          )}
                        </Table.Td>
                        <Table.Td>
                          <Badge
                            variant="light"
                            color={
                              state.kind === "up"
                                ? "teal"
                                : state.kind === "down"
                                  ? "red"
                                  : state.kind === "same"
                                    ? "gray"
                                    : "navy"
                            }
                          >
                            {labels[state.kind]}
                          </Badge>
                        </Table.Td>
                        <Table.Td>
                          {["up", "down"].includes(state.kind) && (
                            <Stack gap="xs">
                              <Checkbox
                                label="Actualizar compra"
                                checked={row.actualizar}
                                disabled={busy || frozen}
                                onChange={(e) =>
                                  rowPatch(row.id, {
                                    actualizar: e.currentTarget.checked,
                                    updateChoice: e.currentTarget.checked,
                                  })
                                }
                              />
                              {row.actualizar && (
                                <Toggle
                                  label="Cambiar venta"
                                  description="Habilita la edicion del precio de venta. Solo se guarda al confirmar Aplicar al inventario."
                                  checked={!!row.cambiarVenta}
                                  disabled={busy || frozen}
                                  onChange={(cambiarVenta) =>
                                    rowPatch(row.id, {
                                      cambiarVenta,
                                      precioVenta:
                                        row.precioVenta ?? row.expectedVenta,
                                    })
                                  }
                                />
                              )}
                              {row.actualizar && row.cambiarVenta && (
                                <NumberInput
                                  label="Venta Bs"
                                  min={0}
                                  decimalScale={2}
                                  hideControls
                                  value={row.precioVenta ?? ""}
                                  disabled={busy || frozen}
                                  onChange={(v) =>
                                    rowPatch(row.id, { precioVenta: v })
                                  }
                                />
                              )}
                              {row.actualizar && row.cambiarVenta && (
                                <Button
                                  size="compact-xs"
                                  variant="subtle"
                                  onClick={() =>
                                    rowPatch(row.id, {
                                      precioVenta: suggestedSalePrice(row),
                                    })
                                  }
                                  disabled={busy || frozen}
                                >
                                  Sugerir margen actual
                                </Button>
                              )}
                            </Stack>
                          )}
                          {!row.confirmado && (
                            <Stack gap={4} align="flex-start">
                              <Button
                                size="compact-xs"
                                variant="light"
                                disabled={busy || frozen || unit == null}
                                onClick={() => openNew(row)}
                              >
                                Registrar producto
                              </Button>
                              {row.precioVentaLista != null && (
                                <Text size="xs" c="dimmed">
                                  Venta: {money(row.precioVentaLista)} Bs
                                </Text>
                              )}
                            </Stack>
                          )}
                        </Table.Td>
                      </Table.Tr>
                    );
                  })}
                </Table.Tbody>
              </Table>
            </div>
          ) : (
            <Empty>Pega una lista o agrega productos manualmente.</Empty>
          )}
          <Group mt="sm" justify="space-between">
            <Button
              variant="subtle"
              leftSection={<Plus size={15} />}
              disabled={
                busy || frozen || draft.registered || rows.length >= 200
              }
              onClick={() =>
                patch({
                  rows: [
                    ...rows,
                    {
                      id: crypto.randomUUID(),
                      nombre: "",
                      cantidad: 1,
                      importe: "",
                      unidad: "unid.",
                      tipoPrecio: "total",
                      incluir: true,
                      actualizar: false,
                    },
                  ],
                })
              }
            >
              Agregar fila
            </Button>
            <Text size="sm">
              {summary.count} productos ·{" "}
              <strong>{money(summary.total)} Bs</strong>
            </Text>
          </Group>
          <div className="purchase-actions">
            <Button
              variant="default"
              disabled={
                busy ||
                !!draft.pending ||
                !!draft.pendingNew ||
                (!selected && !draft.pendingInventory)
              }
              onClick={previewInventory}
            >
              Aplicar al inventario{selected ? ` (${selected})` : ""}
            </Button>
            <Button
              leftSection={<Save size={16} />}
              disabled={
                busy ||
                !!draft.pendingInventory ||
                !!draft.pendingNew ||
                draft.registered ||
                !summary.count ||
                !!summary.incomplete
              }
              onClick={() => {
                setProblem("");
                setRegister(true);
              }}
            >
              Registrar compra
            </Button>
          </div>
        </Tabs.Panel>
        <Tabs.Panel value="history">
          {history.isPending ? (
            <Busy />
          ) : history.error ? (
            <Failure error={history.error} retry={history.refetch} />
          ) : (
            <>
              {history.data?.pages
                .flatMap((p) => p.purchases)
                .map((p: any) => (
                  <article className="sale-row" key={p.id}>
                    <button
                      className="purchase-history-header"
                      onClick={() => setExpanded(expanded === p.id ? "" : p.id)}
                    >
                      <ChevronDown size={15} />
                      <span>
                        {p.proveedor || "Compra"}
                        <small>
                          {p.fecha} · {p.items.length} productos
                        </small>
                      </span>
                      <strong>{money(p.total)} Bs</strong>
                    </button>
                    <Collapse in={expanded === p.id}>
                      <div className="sale-details table-scroll">
                        <Table>
                          <Table.Thead>
                            <Table.Tr>
                              <Table.Th>Producto</Table.Th>
                              <Table.Th>Cant.</Table.Th>
                              <Table.Th>Compra uni.</Table.Th>
                              <Table.Th>Total</Table.Th>
                            </Table.Tr>
                          </Table.Thead>
                          <Table.Tbody>
                            {p.items.map((i: any, n: number) => (
                              <Table.Tr key={n}>
                                <Table.Td>{i.nombre}</Table.Td>
                                <Table.Td>
                                  {i.cantidad} {i.unidad}
                                </Table.Td>
                                <Table.Td>
                                  {money(inventoryUnitPrice(i))}
                                </Table.Td>
                                <Table.Td>
                                  {money(rowAmounts(i)?.total)}
                                </Table.Td>
                              </Table.Tr>
                            ))}
                          </Table.Tbody>
                        </Table>
                      </div>
                    </Collapse>
                  </article>
                ))}
              {history.hasNextPage && (
                <Button
                  onClick={() => history.fetchNextPage()}
                  loading={history.isFetchingNextPage}
                  variant="light"
                  mt="sm"
                >
                  Cargar mas compras
                </Button>
              )}
              {!history.data?.pages[0]?.purchases.length && (
                <Empty>Aun no hay compras registradas.</Empty>
              )}
            </>
          )}
        </Tabs.Panel>
      </Tabs>
      <Modal
        opened={!!matchId}
        onClose={() => setMatchId("")}
        title="Elegir producto"
        centered
      >
        <Stack>
          <Select
            searchable
            label="Producto del inventario"
            placeholder="Buscar por nombre o codigo"
            data={products.map((p) => ({
              value: p.id,
              label: `${p.codigo} · ${p.nombre}`,
            }))}
            onChange={(id) => id && choose(id)}
            comboboxProps={{ withinPortal: true }}
          />
          <Button variant="default" onClick={() => choose("")}>
            No existe: producto nuevo
          </Button>
        </Stack>
      </Modal>
      <Modal
        opened={register}
        onClose={() => !busy && setRegister(false)}
        title="Registrar compra"
        centered
      >
        <Stack>
          <Text size="sm">
            Se guardaran {summary.count} productos y el total de{" "}
            {money(summary.total)} Bs. Este boton no cambia precios ni stock del
            inventario.
          </Text>
          {problem && (
            <Alert color="orange">
              {problem} Reintenta para confirmar la misma operacion.
            </Alert>
          )}
          <Button onClick={registerPurchase} loading={busy}>
            Confirmar registro
          </Button>
        </Stack>
      </Modal>
      <Modal
        opened={!!inventory}
        onClose={() => !busy && setInventory(null)}
        title="Aplicar precios al inventario"
        centered
        size="lg"
      >
        <Stack>
          {inventory?.items.map((i: any) => (
            <div className="inventory-change" key={i.productId}>
              <span>{i.nombre}</span>
              <Text size="sm">
                Compra {money(i.expectedCompra)} →{" "}
                {money(inventoryUnitPrice(i))} Bs
              </Text>
              <Text size="xs" c="dimmed">
                {i.cambiarVenta
                  ? `Venta ${money(i.expectedVenta)} → ${money(i.precioVenta)} Bs`
                  : "Precio de venta sin cambios"}
              </Text>
            </div>
          ))}
          {problem && <Alert color="orange">{problem}</Alert>}
          <Button loading={busy} onClick={applyInventory}>
            Confirmar cambios
          </Button>
        </Stack>
      </Modal>
      <Modal
        opened={!!newProduct}
        onClose={() => !busy && setNewProduct(null)}
        title="Registrar producto sin imagen"
        centered
      >
        <Stack>
          {newProduct && (
            <>
              <TextInput
                label="Nombre"
                value={newProduct.nombre}
                disabled={busy || !!draft.pendingNew}
                onChange={(e) =>
                  setNewProduct({ ...newProduct, nombre: e.target.value })
                }
                maxLength={200}
              />
              <Textarea
                label="Descripcion"
                value={newProduct.descripcion}
                disabled={busy || !!draft.pendingNew}
                onChange={(e) =>
                  setNewProduct({ ...newProduct, descripcion: e.target.value })
                }
                autosize
                minRows={2}
                maxLength={1000}
              />
              <Text size="sm">
                Compra: {money(inventoryUnitPrice(newProduct.row))} Bs
              </Text>
              <NumberInput
                label="Precio de venta Bs"
                value={newProduct.precioVenta}
                min={0}
                decimalScale={2}
                disabled={busy || !!draft.pendingNew}
                onChange={(v) =>
                  setNewProduct({ ...newProduct, precioVenta: v })
                }
              />
              <Text size="xs" c="dimmed">
                Referencia segun tu inventario:{" "}
                {money(
                  suggestNewSalePrice(
                    inventoryUnitPrice(newProduct.row),
                    products,
                  ),
                )}{" "}
                Bs
              </Text>
              {problem && <Alert color="orange">{problem}</Alert>}
              <Button loading={busy} onClick={createProduct}>
                Confirmar producto
              </Button>
            </>
          )}
        </Stack>
      </Modal>
      <Confirm
        opened={reset}
        close={() => setReset(false)}
        title="Nueva lista"
        confirm={() => {
          setDraft(fresh());
          setSource(true);
          setReset(false);
          setProblem("");
        }}
      >
        Se reemplazara el borrador actual. Las compras ya registradas se
        conservaran.
      </Confirm>
    </>
  );
}
