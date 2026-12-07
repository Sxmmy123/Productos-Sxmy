import { useEffect, useMemo, useState } from "react";
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Checkbox,
  FileInput,
  Group,
  Menu,
  Modal,
  NumberInput,
  Pagination,
  Select,
  SegmentedControl,
  Stack,
  Table,
  Text,
  TextInput,
  Textarea,
} from "@mantine/core";
import {
  useReactTable,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { notifications } from "@mantine/notifications";
import {
  Camera,
  ChevronDown,
  Download,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  Settings2,
  Table2,
  Trash2,
  Upload,
} from "lucide-react";
import Papa from "papaparse";
import { useLocation } from "react-router-dom";
import { api } from "@/api";
import { useProducts, useRefreshProducts } from "../../core/data";
import { usePreferences, useSession } from "../../core/session";
import {
  Busy,
  Confirm,
  Empty,
  Failure,
  isMissingImage,
  ProductImage,
  Tool,
  Toggle,
} from "../../components/common";
import { clean, errorText, money, type Product } from "../../types";
import { lowStock } from "../../../app/shared/services/sales-domain.js";
const blank = (): Partial<Product> => ({
  codigo: "",
  nombre: "",
  descripcion: "",
  precioCompra: 0,
  precioVenta: 0,
  stock: "",
  stockMinimo: "",
  imagenUrl: "",
  activo: true,
});
type CsvProduct = Partial<Product> & { imageFileName?: string };
const imageKey = (value: string) =>
  clean(value.split(/[\\/]/).pop() || "")
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-z0-9]+/g, "");
function download(name: string, text: string) {
  const url = URL.createObjectURL(
    new Blob(["\ufeff", text], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function Products() {
  const location = useLocation();
  const { data: products = [], isPending, error, refetch } = useProducts();
  const refresh = useRefreshProducts(),
    { profile } = useSession(),
    { settings, update } = usePreferences();
  const prefs = settings.products;
  const [query, setQuery] = useState(""),
    [editing, setEditing] = useState<Partial<Product> | null>(null),
    [image, setImage] = useState<Product | null>(null),
    [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false),
    [problem, setProblem] = useState(""),
    [deleting, setDeleting] = useState<Product | null>(null),
    [selected, setSelected] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (location.state?.search) setQuery(String(location.state.search));
  }, [location.key]);
  const [sorting, setSorting] = useState<SortingState>([
    { id: "codigo", desc: false },
  ]);
  const [visibility, setVisibility] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(
        localStorage.getItem(`sxmy-columns:${profile!.uid}`) || "{}",
      );
    } catch {
      return {};
    }
  });
  const [savedViews, setSavedViews] = useState<any[]>(() => {
    try {
      return JSON.parse(
        localStorage.getItem(`sxmy-product-views:${profile!.uid}`) || "[]",
      );
    } catch {
      return [];
    }
  });
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [importRows, setImportRows] = useState<CsvProduct[] | null>(null),
    [importError, setImportError] = useState(""),
    [bulk, setBulk] = useState<string | null>(null),
    [stockDelta, setStockDelta] = useState<string | number>(0);
  const [imageState, imageRevision] = useState(0);
  useEffect(() => {
    const update = () => imageRevision((x) => x + 1);
    document.addEventListener("sxmy:image-failed", update);
    return () => document.removeEventListener("sxmy:image-failed", update);
  }, []);
  const filtered = useMemo(
    () =>
      products.filter(
        (p) =>
          (p.activo ? prefs.showActive : prefs.showDisabled) &&
          (!prefs.onlyNoImage || isMissingImage(p.imagenUrl)) &&
          (!prefs.onlyLowStock || lowStock(p)) &&
          clean(`${p.codigo} ${p.nombre}`).includes(clean(query)),
      ),
    [products, prefs, query, imageState],
  );
  const [page, setPage] = useState(1);
  useEffect(() => {
    setPage(1);
    setSelected({});
  }, [
    query,
    prefs.showActive,
    prefs.showDisabled,
    prefs.onlyNoImage,
    prefs.onlyLowStock,
  ]);
  function changePrefs(patch: any) {
    update({ products: patch });
  }
  async function perform(
    task: () => Promise<any>,
    success: string,
    close?: () => void,
  ) {
    setBusy(true);
    setProblem("");
    try {
      await task();
      await refresh();
      close?.();
      notifications.show({ message: success });
    } catch (e) {
      setProblem(errorText(e));
      notifications.show({ color: "red", message: errorText(e) });
    } finally {
      setBusy(false);
    }
  }
  function edit(p?: Product) {
    setProblem("");
    setEditing(
      p ? { ...p } : { ...blank(), codigo: api.nextProductCode(products) },
    );
  }
  async function saveProduct() {
    if (!editing) return;
    if (
      !editing.nombre?.trim() ||
      !editing.codigo?.trim() ||
      !Number.isFinite(Number(editing.precioVenta)) ||
      Number(editing.precioVenta) < 0 ||
      Number(editing.precioCompra) < 0
    ) {
      setProblem("Revisa nombre, codigo y precios.");
      return;
    }
    if (
      products.some((p) => p.id !== editing.id && p.codigo === editing.codigo)
    ) {
      setProblem("El codigo ya existe.");
      return;
    }
    if (
      [editing.stock, editing.stockMinimo].some(
        (v) => v !== "" && (!Number.isSafeInteger(Number(v)) || Number(v) < 0),
      )
    ) {
      setProblem("El stock debe ser un entero positivo o quedar vacio.");
      return;
    }
    const original = products.find((p) => p.id === editing.id);
    const changed =
      original && Number(editing.precioVenta) !== original.precioVenta;
    const history = changed
      ? [
          ...original.historialPrecios,
          {
            fechaIso: new Date().toISOString(),
            fechaTexto: api.dateTimeText(new Date()),
            anterior: original.precioVenta,
            nuevo: Number(editing.precioVenta),
          },
        ].slice(-12)
      : original?.historialPrecios || [];
    await perform(
      () =>
        api.saveProduct(
          {
            ...editing,
            nombre: editing.nombre!.trim(),
            historialPrecios: history,
            precioAnterior: changed
              ? original!.precioVenta
              : (original?.precioAnterior ?? ""),
          },
          editing.id,
        ),
      "Producto guardado",
      () => setEditing(null),
    );
  }
  const actions = (product: Product) => (
    <Group gap={0} wrap="nowrap">
      <Tool label={`Editar ${product.nombre}`} onClick={() => edit(product)}>
        <Pencil size={16} />
      </Tool>
      <Tool
        label={
          product.activo
            ? `Deshabilitar ${product.nombre}`
            : `Habilitar ${product.nombre}`
        }
        disabled={busy}
        onClick={() =>
          perform(
            () => api.updateProduct(product.id, { activo: !product.activo }),
            "Estado actualizado",
          )
        }
        color={product.activo ? "gray" : "green"}
      >
        <Power size={16} />
      </Tool>
      <Tool
        label={`Eliminar ${product.nombre}`}
        onClick={() => setDeleting(product)}
        color="red"
      >
        <Trash2 size={16} />
      </Tool>
    </Group>
  );
  const picture = (product: Product) => (
    <button
      className="product-picture"
      aria-label={`Cambiar imagen de ${product.nombre}`}
      onClick={() => {
        setImage(product);
        setFile(null);
        setProblem("");
      }}
    >
      <ProductImage url={product.imagenUrl} name={product.nombre} />
      <span className="change-photo">
        <Camera size={16} />
      </span>
    </button>
  );
  const columns = useMemo<ColumnDef<Product>[]>(
    () => [
      {
        id: "select",
        header: ({ table }) => (
          <Checkbox
            aria-label="Seleccionar pagina"
            checked={table.getIsAllPageRowsSelected()}
            indeterminate={table.getIsSomePageRowsSelected()}
            onChange={table.getToggleAllPageRowsSelectedHandler()}
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            aria-label={`Seleccionar ${row.original.nombre}`}
            checked={row.getIsSelected()}
            onChange={row.getToggleSelectedHandler()}
          />
        ),
        enableHiding: false,
        enableSorting: false,
      },
      { accessorKey: "codigo", header: "Codigo", size: 75 },
      {
        id: "imagen",
        header: "Imagen",
        cell: ({ row }) => picture(row.original),
        enableSorting: false,
      },
      {
        accessorKey: "nombre",
        header: "Producto",
        cell: ({ row }) => (
          <div className="table-product-name">
            <span>{row.original.nombre}</span>
            <small>{row.original.descripcion}</small>
          </div>
        ),
        enableHiding: false,
      },
      {
        accessorKey: "precioCompra",
        header: "Compra Bs",
        cell: ({ getValue }) => (
          <span className="purchase-price">{money(getValue())}</span>
        ),
      },
      {
        accessorKey: "precioVenta",
        header: "Venta Bs",
        cell: ({ row }) => (
          <div>
            <span className="table-sale-price">
              {money(row.original.precioVenta)}
            </span>
            {prefs.showPriceHistory && row.original.precioAnterior !== "" && (
              <Text size="xs" c="dimmed">
                Anterior {money(row.original.precioAnterior)}
              </Text>
            )}
          </div>
        ),
      },
      {
        accessorKey: "stock",
        header: "Stock",
        cell: ({ row }) => (
          <span className={lowStock(row.original) ? "low-stock" : ""}>
            {row.original.stock === "" ? "Libre" : row.original.stock}
          </span>
        ),
      },
      {
        accessorKey: "activo",
        header: "Estado",
        cell: ({ getValue }) => (
          <Badge size="xs" color={getValue() ? "teal" : "gray"} variant="light">
            {getValue() ? "Habilitado" : "Deshabilitado"}
          </Badge>
        ),
      },
      {
        id: "acciones",
        header: "Acciones",
        cell: ({ row }) => actions(row.original),
        enableHiding: false,
        enableSorting: false,
      },
    ],
    [products, busy, prefs.showPriceHistory],
  );
  const table = useReactTable({
    autoResetPageIndex: false,
    data: filtered,
    columns,
    state: { sorting, rowSelection: selected, columnVisibility: visibility },
    onSortingChange: setSorting,
    onRowSelectionChange: setSelected,
    onColumnVisibilityChange: setVisibility,
    enableRowSelection: true,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 30 } },
  });
  useEffect(() => {
    table.setPageIndex(0);
  }, [
    query,
    prefs.showActive,
    prefs.showDisabled,
    prefs.onlyNoImage,
    prefs.onlyLowStock,
  ]);
  const chosen = Object.keys(selected).filter((id) => selected[id]);
  useEffect(() => {
    try {
      localStorage.setItem(
        `sxmy-columns:${profile!.uid}`,
        JSON.stringify(visibility),
      );
    } catch {
      notifications.show({
        color: "orange",
        message: "No se guardaron las columnas en este dispositivo.",
      });
    }
  }, [visibility]);
  function saveView() {
    const name = `Vista ${savedViews.length + 1}`;
    const next = [
      ...savedViews,
      { name, prefs, query, visibility, sorting },
    ].slice(-10);
    try {
      localStorage.setItem(
        `sxmy-product-views:${profile!.uid}`,
        JSON.stringify(next),
      );
      setSavedViews(next);
    } catch {
      notifications.show({
        color: "orange",
        message: "No se pudo guardar la vista.",
      });
    }
  }
  async function parseFile(csv: File | null) {
    if (!csv) return;
    setImportError("");
    Papa.parse<Record<string, string>>(csv, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (h) => clean(h).replace(/\s/g, ""),
      complete(result) {
        try {
          if (result.errors.length)
            throw new Error("CSV no valido: " + result.errors[0].message);
          if (!result.data.length || result.data.length > 1000)
            throw new Error("El CSV debe contener entre 1 y 1000 productos.");
          const ids = new Set<string>();
          const parsed = result.data.map((row, index) => {
            const codigo = api.formatCode(row.codigo || row.code),
              nombre = row.nombre || row.name;
            const precioCompra = Number(row.preciocompra || row.compra || 0),
              precioVenta = Number(row.precioventa || row.venta || row.precio);
            const stock: number | "" = row.stock ? Number(row.stock) : "";
            if (
              !codigo ||
              !nombre ||
              !Number.isFinite(precioCompra) ||
              !Number.isFinite(precioVenta) ||
              precioCompra < 0 ||
              precioVenta < 0 ||
              (stock !== "" && (!Number.isSafeInteger(stock) || stock < 0))
            )
              throw new Error(`Revisa la fila ${index + 2}.`);
            if (ids.has(codigo) || products.some((p) => p.codigo === codigo))
              throw new Error(
                `Codigo ${codigo} repetido o ya existente. La importacion no sobrescribe productos.`,
              );
            ids.add(codigo);
            return {
              ...blank(),
              codigo,
              nombre,
              precioCompra,
              precioVenta,
              stock,
              descripcion: row.descripcion || "",
              imagenUrl: /^https:\/\//.test(row.imagenurl || "")
                ? row.imagenurl
                : "",
              activo: row.activo !== "false",
              imageFileName:
                row.imagenarchivo || row.archivoimagen || row.imagen || codigo,
            };
          });
          setImportRows(parsed);
        } catch (e) {
          setImportError(errorText(e));
          setImportRows([]);
        }
      },
    });
  }
  async function importAll() {
    if (!importRows?.length) return;
    setBusy(true);
    setImportError("");
    let remaining = [...importRows];
    try {
      while (remaining.length) {
        const row = remaining[0];
        const image = imageFiles.find(
          (file) =>
            imageKey(file.name) ===
            imageKey(row.imageFileName || row.codigo || ""),
        );
        if (image && !row.imagenUrl)
          row.imagenUrl = await api.uploadProductImage(image, row.codigo);
        await api.saveProduct(remaining[0]);
        remaining = remaining.slice(1);
        setImportRows(remaining);
      }
      setImportRows(null);
      notifications.show({ message: "Importacion completada" });
    } catch (e) {
      setImportError(
        `${errorText(e)} Quedan ${remaining.length} productos por importar. Los anteriores ya se guardaron.`,
      );
    } finally {
      setBusy(false);
      await refresh();
    }
  }
  async function applyBulk() {
    if (
      bulk === "stock" &&
      (!Number.isSafeInteger(Number(stockDelta)) || stockDelta === "")
    ) {
      setProblem("El ajuste debe ser un entero.");
      return;
    }
    const ids = [...chosen];
    let done = 0;
    await perform(async () => {
      try {
        for (const id of ids) {
          const p = products.find((p) => p.id === id)!;
          if (bulk === "stock" && p.stock === "") continue;
          if (bulk === "stock") {
            if (await api.adjustProductStock(id, Number(stockDelta))) done++;
          } else {
            await api.updateProduct(id, { activo: bulk === "enable" });
            done++;
          }
        }
      } catch (e) {
        throw new Error(
          `${done} actualizados. ${errorText(e)} Actualiza la lista antes de reintentar.`,
        );
      } finally {
        await refresh();
        setSelected({});
        setBulk(null);
      }
    }, "Productos actualizados");
  }
  const sortedCards = table.getSortedRowModel().rows.map((row) => row.original);
  const cards = sortedCards.slice((page - 1) * 30, page * 30);
  return (
    <>
      <div className="module-toolbar">
        <div>
          <h1>Productos</h1>
          <Text size="xs" c="dimmed">
            {products.filter((p) => p.activo).length} activos ·{" "}
            {products.filter((p) => !p.activo).length} deshabilitados
          </Text>
        </div>
        <Group gap="xs">
          <TextInput
            placeholder="Nombre o codigo"
            aria-label="Buscar productos"
            leftSection={<Search size={16} />}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Menu closeOnItemClick={false} position="bottom-end">
            <Menu.Target>
              <Button
                variant="default"
                leftSection={<Settings2 size={16} />}
                rightSection={<ChevronDown size={13} />}
              >
                Opciones
              </Button>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Label>Filtros</Menu.Label>
              {[
                ["showActive", "Habilitados"],
                ["showDisabled", "Deshabilitados"],
                ["onlyNoImage", "Sin imagen"],
                ["onlyLowStock", "Stock bajo"],
                ["showPriceHistory", "Precios anteriores"],
              ].map(([key, label]) => (
                <Menu.Item
                  key={key}
                  onClick={() => changePrefs({ [key]: !(prefs as any)[key] })}
                >
                  <Checkbox
                    label={label}
                    checked={(prefs as any)[key]}
                    readOnly
                    tabIndex={-1}
                    style={{ pointerEvents: "none" }}
                  />
                </Menu.Item>
              ))}
              <Menu.Divider />
              <Menu.Label>Columnas</Menu.Label>
              {table
                .getAllLeafColumns()
                .filter((col) => col.getCanHide())
                .map((col) => (
                  <Menu.Item
                    key={col.id}
                    onClick={col.getToggleVisibilityHandler()}
                  >
                    <Checkbox
                      label={String(col.columnDef.header)}
                      checked={col.getIsVisible()}
                      readOnly
                      tabIndex={-1}
                      style={{ pointerEvents: "none" }}
                    />
                  </Menu.Item>
                ))}
              <Menu.Divider />
              <Menu.Item onClick={saveView}>Guardar vista actual</Menu.Item>
              {savedViews.map((v, i) => (
                <Menu.Item
                  key={i}
                  onClick={() => {
                    changePrefs(v.prefs);
                    setQuery(v.query);
                    setVisibility(v.visibility);
                    setSorting(v.sorting);
                  }}
                >
                  {v.name}
                </Menu.Item>
              ))}
              <Menu.Divider />
              <Menu.Item
                leftSection={<Download size={15} />}
                onClick={() =>
                  download(
                    "productos.csv",
                    Papa.unparse(
                      filtered.map(
                        ({
                          codigo,
                          nombre,
                          precioCompra,
                          precioVenta,
                          stock,
                          descripcion,
                          activo,
                          imagenUrl,
                        }) => ({
                          codigo,
                          nombre,
                          precioCompra,
                          precioVenta,
                          stock,
                          descripcion,
                          activo,
                          imagenUrl,
                        }),
                      ),
                    ),
                  )
                }
              >
                Exportar CSV
              </Menu.Item>
              <Menu.Item
                leftSection={<Upload size={15} />}
                onClick={() => {
                  setImportRows([]);
                  setImportError("");
                }}
              >
                Importar CSV
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
          <Tool label="Actualizar productos" onClick={() => refetch()}>
            <RefreshCw size={17} />
          </Tool>
          <Button leftSection={<Plus size={17} />} onClick={() => edit()}>
            Producto
          </Button>
        </Group>
      </div>
      <div className="view-toolbar">
        <SegmentedControl
          aria-label="Vista de productos"
          value={prefs.view}
          onChange={(view) => changePrefs({ view })}
          data={[
            { value: "table", label: <Table2 size={16} aria-label="Tabla" /> },
            {
              value: "cards",
              label: <LayoutGrid size={16} aria-label="Tarjetas" />,
            },
            {
              value: "compact",
              label: <List size={16} aria-label="Compacta" />,
            },
          ]}
        />
        {chosen.length > 0 && (
          <Group gap="xs">
            <Text size="xs">{chosen.length} seleccionados</Text>
            <Button
              size="compact-xs"
              variant="light"
              onClick={() => setBulk("enable")}
            >
              Habilitar
            </Button>
            <Button
              size="compact-xs"
              variant="light"
              onClick={() => setBulk("disable")}
            >
              Deshabilitar
            </Button>
            <Button
              size="compact-xs"
              variant="light"
              onClick={() => setBulk("stock")}
            >
              Ajustar stock
            </Button>
          </Group>
        )}
        <Text size="xs" c="dimmed" ml="auto">
          {filtered.length} resultados
        </Text>
      </div>
      {isPending ? (
        <Busy />
      ) : error ? (
        <Failure error={error} retry={refetch} />
      ) : !filtered.length ? (
        <Empty>No hay productos con estos filtros.</Empty>
      ) : prefs.view === "table" ? (
        <div className="data-surface">
          <div className="table-scroll">
            <Table className="products-table" striped highlightOnHover>
              <Table.Thead>
                {table.getHeaderGroups().map((group) => (
                  <Table.Tr key={group.id}>
                    {group.headers.map((header) => (
                      <Table.Th
                        key={header.id}
                        onClick={header.column.getToggleSortingHandler()}
                        style={{
                          cursor: header.column.getCanSort()
                            ? "pointer"
                            : "default",
                        }}
                      >
                        {flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                        {header.column.getIsSorted()
                          ? header.column.getIsSorted() === "asc"
                            ? " ↑"
                            : " ↓"
                          : ""}
                      </Table.Th>
                    ))}
                  </Table.Tr>
                ))}
              </Table.Thead>
              <Table.Tbody>
                {table.getRowModel().rows.map((row) => (
                  <Table.Tr key={row.id}>
                    {row.getVisibleCells().map((cell) => (
                      <Table.Td key={cell.id}>
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </Table.Td>
                    ))}
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </div>
          <Pagination
            size="sm"
            total={Math.max(1, table.getPageCount())}
            value={table.getState().pagination.pageIndex + 1}
            onChange={(p) => table.setPageIndex(p - 1)}
            p="sm"
          />
        </div>
      ) : (
        <>
          <div
            className={`inventory-grid ${prefs.view === "compact" ? "compact" : ""}`}
          >
            {cards.map((product) => (
              <article className="inventory-product" key={product.id}>
                <div className="inventory-image">
                  {picture(product)}
                  <span className="image-code">{product.codigo}</span>
                  <Badge
                    variant="light"
                    size="xs"
                    color={product.activo ? "teal" : "gray"}
                  >
                    {product.activo ? "Habilitado" : "Deshabilitado"}
                  </Badge>
                </div>
                <div className="inventory-info">
                  <h2>{product.nombre}</h2>
                  <p className="product-description">{product.descripcion}</p>
                  <Group justify="space-between" gap={3}>
                    <Text className="purchase-price">
                      Compra {money(product.precioCompra)} Bs
                    </Text>
                    <Text size="xs" c={lowStock(product) ? "red" : "dimmed"}>
                      {product.stock === ""
                        ? "Stock libre"
                        : `${product.stock} unid.`}
                    </Text>
                  </Group>
                  <div className="inventory-bottom">
                    <span className="sale-price">
                      {money(product.precioVenta)} <small>Bs</small>
                    </span>
                    {actions(product)}
                  </div>
                  {prefs.showPriceHistory && product.precioAnterior !== "" && (
                    <Text size="xs" c="dimmed">
                      Venta anterior: {money(product.precioAnterior)} Bs
                    </Text>
                  )}
                </div>
              </article>
            ))}
          </div>
          <Pagination
            total={Math.max(1, Math.ceil(filtered.length / 30))}
            value={Math.min(page, Math.ceil(filtered.length / 30))}
            onChange={setPage}
            mt="md"
            size="sm"
          />
        </>
      )}
      <Modal
        opened={!!editing}
        onClose={() => !busy && setEditing(null)}
        title={editing?.id ? "Editar producto" : "Nuevo producto"}
        centered
        size="lg"
      >
        <Stack gap="sm">
          {editing && (
            <>
              <div className="form-two">
                <TextInput
                  label="Codigo"
                  value={editing.codigo}
                  onChange={(e) =>
                    setEditing({ ...editing, codigo: e.target.value })
                  }
                  required
                />
                <TextInput
                  label="Nombre"
                  value={editing.nombre}
                  onChange={(e) =>
                    setEditing({ ...editing, nombre: e.target.value })
                  }
                  maxLength={200}
                  required
                />
              </div>
              <Textarea
                label="Descripcion"
                value={editing.descripcion}
                onChange={(e) =>
                  setEditing({ ...editing, descripcion: e.target.value })
                }
                autosize
                minRows={2}
                maxLength={1000}
              />
              <div className="form-two">
                <NumberInput
                  label="Compra Bs"
                  min={0}
                  decimalScale={2}
                  value={editing.precioCompra}
                  onChange={(v) =>
                    setEditing({ ...editing, precioCompra: Number(v) })
                  }
                />
                <NumberInput
                  label="Venta Bs"
                  min={0}
                  decimalScale={2}
                  value={editing.precioVenta}
                  onChange={(v) =>
                    setEditing({ ...editing, precioVenta: Number(v) })
                  }
                />
                <NumberInput
                  label="Stock (vacio = libre)"
                  min={0}
                  allowDecimal={false}
                  value={editing.stock}
                  onChange={(v) => setEditing({ ...editing, stock: v })}
                />
                <NumberInput
                  label="Stock minimo"
                  min={0}
                  allowDecimal={false}
                  value={editing.stockMinimo}
                  onChange={(v) => setEditing({ ...editing, stockMinimo: v })}
                />
              </div>
              <Toggle
                label="Habilitado"
                description="Permite vender este producto en Tienda. Al deshabilitarlo se conserva en el inventario."
                checked={!!editing.activo}
                onChange={(activo) => setEditing({ ...editing, activo })}
              />
              {problem && <Alert color="red">{problem}</Alert>}
              <Button loading={busy} onClick={saveProduct}>
                Guardar producto
              </Button>
            </>
          )}
        </Stack>
      </Modal>
      <Modal
        opened={!!image}
        onClose={() => !busy && setImage(null)}
        title="Cambiar imagen"
        centered
      >
        <Stack>
          {image && (
            <div className="image-editor-preview">
              <ProductImage url={image.imagenUrl} name={image.nombre} />
            </div>
          )}
          <Text size="sm">{image?.nombre}</Text>
          <FileInput
            label="Seleccionar imagen"
            accept="image/jpeg,image/png,image/webp"
            value={file}
            onChange={setFile}
            leftSection={<Camera size={17} />}
          />
          {problem && <Alert color="red">{problem}</Alert>}
          <Button
            loading={busy}
            disabled={!file}
            onClick={() =>
              perform(
                async () => {
                  const imagenUrl = await api.uploadProductImage(
                    file!,
                    image!.codigo,
                  );
                  await api.updateProduct(image!.id, { imagenUrl });
                },
                "Imagen actualizada",
                () => setImage(null),
              )
            }
          >
            Guardar imagen
          </Button>
          <Button
            variant="subtle"
            color="red"
            disabled={busy || !image?.imagenUrl}
            onClick={() =>
              perform(
                () => api.updateProduct(image!.id, { imagenUrl: "" }),
                "Imagen eliminada",
                () => setImage(null),
              )
            }
          >
            Quitar imagen
          </Button>
        </Stack>
      </Modal>
      <Confirm
        opened={!!deleting}
        close={() => !busy && setDeleting(null)}
        title="Eliminar producto"
        busy={busy}
        danger
        confirm={() =>
          perform(
            () => api.deleteProduct(deleting!.id),
            "Producto eliminado",
            () => setDeleting(null),
          )
        }
      >
        Se eliminara {deleting?.nombre} de la base de datos. Las notas
        anteriores se conservaran.
      </Confirm>
      <Modal
        opened={importRows !== null}
        onClose={() => !busy && setImportRows(null)}
        title="Importar productos CSV"
        centered
      >
        <Stack>
          <FileInput
            label="Archivo CSV"
            accept=".csv,text/csv"
            onChange={parseFile}
            disabled={busy}
          />
          <FileInput
            label="Imagenes por codigo o imagenArchivo"
            multiple
            accept="image/jpeg,image/png,image/webp"
            value={imageFiles}
            onChange={setImageFiles}
            disabled={busy}
          />
          <Button
            variant="subtle"
            size="xs"
            onClick={() =>
              download(
                "plantilla.csv",
                "codigo,nombre,precioCompra,precioVenta,stock,descripcion,imagenUrl,activo\n001,Motorreductor,9.50,15,30,Motor amarillo,,true",
              )
            }
          >
            Descargar plantilla
          </Button>
          {importError && <Alert color="red">{importError}</Alert>}
          {!!importRows?.length && (
            <Text size="sm">
              {importRows.length} productos nuevos. No se reemplazaran los
              existentes.
            </Text>
          )}
          <Button
            disabled={!importRows?.length}
            loading={busy}
            onClick={importAll}
          >
            Confirmar importacion
          </Button>
        </Stack>
      </Modal>
      <Modal
        opened={!!bulk}
        onClose={() => !busy && setBulk(null)}
        title="Actualizar seleccion"
        centered
      >
        <Stack>
          <Text size="sm">{chosen.length} productos seleccionados.</Text>
          {problem && <Alert color="red">{problem}</Alert>}
          {bulk === "stock" ? (
            <NumberInput
              label="Sumar o restar unidades de stock"
              allowDecimal={false}
              value={stockDelta}
              onChange={setStockDelta}
              description="No modifica productos con stock libre."
            />
          ) : (
            <Text size="sm">
              Se {bulk === "enable" ? "habilitaran" : "deshabilitaran"} los
              productos seleccionados.
            </Text>
          )}
          <Button loading={busy} onClick={applyBulk}>
            Aplicar cambios
          </Button>
        </Stack>
      </Modal>
    </>
  );
}
