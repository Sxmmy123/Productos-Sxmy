import { useState } from "react";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Badge,
  Alert,
  Button,
  Collapse,
  Group,
  Modal,
  Stack,
  Select,
  Table,
  Text,
  TextInput,
} from "@mantine/core";
import {
  ChevronDown,
  ChevronRight,
  Pencil,
  Printer,
  Search,
} from "lucide-react";
import { notifications } from "@mantine/notifications";
import { api } from "@/api";
import { useSession } from "../../core/session";
import {
  Busy,
  Empty,
  Failure,
  NotePreview,
  Tool,
} from "../../components/common";
import { errorText, money, type Sale } from "../../types";
export default function History() {
  const { profile } = useSession();
  const client = useQueryClient();
  const [editing, setEditing] = useState<Sale | null>(null),
    [customer, setCustomer] = useState(""),
    [saving, setSaving] = useState(false),
    [problem, setProblem] = useState("");
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [seller, setSeller] = useState(""),
    [number, setNumber] = useState("");
  const [filters, setFilters] = useState<any>({}),
    [expanded, setExpanded] = useState(""),
    [sale, setSale] = useState<Sale | null>(null);
  const users = useQuery({
    queryKey: ["users", profile!.uid],
    queryFn: () => api.getUsers(),
    staleTime: 60000,
  });
  const result = useInfiniteQuery({
    queryKey: ["sales", profile!.uid, filters],
    initialPageParam: null as any,
    queryFn: ({ pageParam }) =>
      api.getSalesPage({ ...filters, cursor: pageParam }),
    getNextPageParam: (page: any) => (page.hasMore ? page.cursor : undefined),
  });
  const sales = result.data?.pages.flatMap((p) => p.sales) || [];
  function apply(e: React.FormEvent) {
    e.preventDefault();
    const start = from ? new Date(`${from}T00:00:00`) : null;
    let end = to ? new Date(`${to}T00:00:00`) : null;
    if (end) end.setDate(end.getDate() + 1);
    if (start && end && start >= end) return;
    setFilters({ start, end, seller, number: number.trim() });
  }
  async function saveCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || saving) return;
    setSaving(true);
    setProblem("");
    try {
      const updated = await api.updateSaleCustomer(editing.id, {
        cliente: customer,
        expectedCliente: editing.cliente,
      });
      client.setQueriesData(
        { queryKey: ["sales", profile!.uid] },
        (data: any) =>
          data
            ? {
                ...data,
                pages: data.pages.map((page: any) => ({
                  ...page,
                  sales: page.sales.map((note: Sale) =>
                    note.id === updated.id ? updated : note,
                  ),
                })),
              }
            : data,
      );
      setSale((current) =>
        current?.id === updated.id ? (updated as Sale) : current,
      );
      setEditing(null);
      notifications.show({
        message:
          "Cliente actualizado. La nota conserva sus productos e importes.",
      });
      void client.invalidateQueries({ queryKey: ["sales"] });
      void client.invalidateQueries({ queryKey: ["search-note"] });
    } catch (error) {
      setProblem(errorText(error));
      if ((error as any).code === "aborted") void result.refetch();
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <div className="module-toolbar">
        <div>
          <h1>Historial de ventas</h1>
          <Text size="xs" c="dimmed">
            {sales.length} notas cargadas
          </Text>
        </div>
      </div>
      <form className="filter-toolbar" onSubmit={apply}>
        <TextInput
          type="date"
          label="Desde"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
        <TextInput
          type="date"
          label="Hasta"
          value={to}
          min={from || undefined}
          onChange={(e) => setTo(e.target.value)}
        />
        <Select
          label="Vendedor"
          placeholder="Todos"
          clearable
          value={seller || null}
          onChange={(v) => setSeller(v || "")}
          data={(users.data || []).map((u) => ({
            value: u.uid,
            label: u.nombre,
          }))}
        />
        <TextInput
          label="No. de nota"
          placeholder="000001"
          value={number}
          onChange={(e) => setNumber(e.target.value)}
        />
        <Button type="submit" leftSection={<Search size={16} />}>
          Filtrar
        </Button>
      </form>
      {result.isPending ? (
        <Busy />
      ) : result.error ? (
        <Failure error={result.error} retry={result.refetch} />
      ) : !sales.length ? (
        <Empty>No hay ventas en este periodo.</Empty>
      ) : (
        <div className="sales-list">
          {sales.map((item: Sale) => (
            <article className="sale-row" key={item.id}>
              <div className="sale-row-header">
                <button
                  className="sale-expand"
                  onClick={() =>
                    setExpanded(expanded === item.id ? "" : item.id)
                  }
                  aria-expanded={expanded === item.id}
                >
                  {expanded === item.id ? (
                    <ChevronDown size={16} />
                  ) : (
                    <ChevronRight size={16} />
                  )}
                  <span className="sale-number">{item.numero}</span>
                  <span className="sale-customer">
                    {item.cliente || "Venta al publico"}
                    <small>
                      {item.fechaTexto} · {item.vendedorNombre}
                    </small>
                  </span>
                  <span className="sale-items-count">
                    {item.items.length} productos
                  </span>
                  <span className="sale-amount">{money(item.total)} Bs</span>
                </button>
                <Tool
                  label={`Editar cliente de nota ${item.numero}`}
                  onClick={() => {
                    setEditing(item);
                    setCustomer(item.cliente);
                    setProblem("");
                  }}
                >
                  <Pencil size={17} />
                </Tool>
                <Tool
                  label={`Imprimir nota ${item.numero}`}
                  onClick={() => setSale(item)}
                >
                  <Printer size={17} />
                </Tool>
              </div>
              <Collapse in={expanded === item.id}>
                <div className="sale-details">
                  <div className="table-scroll">
                    <Table>
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>#</Table.Th>
                          <Table.Th>Codigo</Table.Th>
                          <Table.Th>Producto</Table.Th>
                          <Table.Th>Cant.</Table.Th>
                          <Table.Th>Uni. Bs</Table.Th>
                          <Table.Th>Total Bs</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {item.items.map((line, i) => (
                          <Table.Tr key={`${line.productId}-${i}`}>
                            <Table.Td>{i + 1}</Table.Td>
                            <Table.Td>{line.codigo}</Table.Td>
                            <Table.Td>{line.nombre}</Table.Td>
                            <Table.Td>{line.cantidad}</Table.Td>
                            <Table.Td>{money(line.precio)}</Table.Td>
                            <Table.Td>{money(line.subtotal)}</Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </div>
                  {item.descuento > 0 && (
                    <Text size="xs" ta="right" mt="xs">
                      Descuento: {money(item.descuento)} Bs
                    </Text>
                  )}
                  {(item.telefono || item.direccion) && (
                    <Text size="xs" c="dimmed" mt="xs">
                      {item.telefono} {item.direccion}
                    </Text>
                  )}
                </div>
              </Collapse>
            </article>
          ))}
          {result.hasNextPage && (
            <Button
              variant="light"
              onClick={() => result.fetchNextPage()}
              loading={result.isFetchingNextPage}
              mt="sm"
            >
              Cargar mas notas
            </Button>
          )}
        </div>
      )}
      <NotePreview sale={sale} close={() => setSale(null)} />
      <Modal
        opened={!!editing}
        onClose={() => !saving && setEditing(null)}
        title={`Cliente de nota ${editing?.numero || ""}`}
        centered
        closeOnClickOutside={!saving}
        closeOnEscape={!saving}
        withCloseButton={!saving}
      >
        <form onSubmit={saveCustomer}>
          <Stack>
            <TextInput
              label="Cliente"
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
              required
              maxLength={200}
              autoFocus
              disabled={saving}
            />
            {problem && <Alert color="orange">{problem}</Alert>}
            <Group justify="flex-end">
              <Button
                variant="default"
                onClick={() => setEditing(null)}
                disabled={saving}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                loading={saving}
                disabled={!customer.trim()}
              >
                Guardar cliente
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </>
  );
}
