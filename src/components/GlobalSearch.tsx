import { Modal, Stack, Text, TextInput } from "@mantine/core";
import { useEffect, useState } from "react";
import { useDebouncedValue } from "@mantine/hooks";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { api } from "@/api";
import { useProducts } from "../core/data";
import { useSession } from "../core/session";
import { clean, money, type Sale } from "../types";
import { NotePreview } from "./common";
export default function GlobalSearch({
  opened,
  close,
}: {
  opened: boolean;
  close: () => void;
}) {
  const [query, setQuery] = useState(""),
    [value] = useDebouncedValue(query, 300),
    [sale, setSale] = useState<Sale | null>(null);
  const { profile } = useSession(),
    { data: products = [] } = useProducts(),
    navigate = useNavigate();
  const notes = useQuery({
    queryKey: ["search-note", profile!.uid, value],
    queryFn: () => api.getSalesPage({ number: value }),
    enabled: opened && /^\d{1,6}$/.test(value),
  });
  useEffect(() => {
    if (opened) setQuery("");
  }, [opened]);
  const filtered = query.trim()
    ? products
        .filter((p) => clean(`${p.codigo} ${p.nombre}`).includes(clean(query)))
        .slice(0, 15)
    : [];
  return (
    <>
      <Modal opened={opened} onClose={close} title="Buscar" centered size="lg">
        <TextInput
          autoFocus
          placeholder="Producto, codigo o numero de nota"
          aria-label="Busqueda global"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          leftSection={<Search size={17} />}
        />
        <Stack gap={0} mt="sm">
          {filtered.map((p) => (
            <button
              className="search-result"
              key={p.id}
              onClick={() => {
                navigate("/productos", { state: { search: p.codigo } });
                close();
              }}
            >
              <span>
                {p.nombre}
                <small>{p.codigo}</small>
              </span>
              <span>{money(p.precioVenta)} Bs</span>
            </button>
          ))}
          {notes.data?.sales.map((s: any) => (
            <button
              className="search-result"
              key={s.id}
              onClick={() => {
                close();
                setSale(s);
              }}
            >
              <span>
                Nota {s.numero}
                <small>{s.cliente || "Venta al publico"}</small>
              </span>
              <span>{money(s.total)} Bs</span>
            </button>
          ))}
          {query && !filtered.length && !notes.data?.sales.length && (
            <Text size="sm" c="dimmed" p="md">
              {notes.isFetching ? "Buscando..." : "Sin resultados."}
            </Text>
          )}
        </Stack>
      </Modal>
      <NotePreview sale={sale} close={() => setSale(null)} />
    </>
  );
}
