import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Badge,
  Button,
  Group,
  SegmentedControl,
  Text,
  TextInput,
} from "@mantine/core";
import {
  ArrowDownRight,
  ArrowUpRight,
  ShoppingBag,
  Package,
  ReceiptText,
  CalendarDays,
} from "lucide-react";
import {
  ResponsiveContainer,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Bar,
  BarChart,
} from "recharts";
import { api } from "@/api";
import { useSession } from "../../core/session";
import { useProducts } from "../../core/data";
import { Busy, Empty, Failure, ProductImage } from "../../components/common";
import { money, today } from "../../types";
import {
  summarizeSales,
  lowStock,
} from "../../../app/shared/services/sales-domain.js";
function monthStart() {
  return today().slice(0, 8) + "01";
}
export default function Analysis() {
  const { profile } = useSession(),
    { data: products = [] } = useProducts();
  const [from, setFrom] = useState(monthStart),
    [to, setTo] = useState(today),
    [range, setRange] = useState({ from: monthStart(), to: today() });
  const [metric, setMetric] = useState("cantidad");
  const result = useQuery({
    queryKey: ["analysis", profile!.uid, range],
    queryFn: async () => {
      const start = new Date(`${range.from}T00:00:00`),
        end = new Date(`${range.to}T00:00:00`);
      end.setDate(end.getDate() + 1);
      const previousStart = new Date(
        start.getTime() - (end.getTime() - start.getTime()),
      );
      const current = await api.getSales({ start, end });
      const previous = await api.getSales({ start: previousStart, end: start });
      return { current, previous };
    },
  });
  const stats = summarizeSales(result.data?.current || [], products),
    prev = summarizeSales(result.data?.previous || [], products);
  const diff = prev.income ? (stats.income / prev.income - 1) * 100 : null;
  const ranked = [...stats.products].sort(
    (a: any, b: any) => b[metric] - a[metric],
  );
  const max = Number((ranked[0] as any)?.[metric]) || 1;
  const days = [...stats.days].reverse(),
    maxDay = Math.max(1, ...days.map((d) => d.total));
  const low = products.filter(lowStock);
  return (
    <>
      <div className="module-toolbar">
        <div>
          <h1>Analisis</h1>
          <Text size="xs" c="dimmed">
            Ventas y movimiento de productos
          </Text>
        </div>
        <form
          className="inline-filter"
          onSubmit={(e) => {
            e.preventDefault();
            if (from && to && from <= to) setRange({ from, to });
          }}
        >
          <TextInput
            type="date"
            aria-label="Desde"
            value={from}
            required
            onChange={(e) => setFrom(e.target.value)}
          />
          <TextInput
            type="date"
            aria-label="Hasta"
            value={to}
            min={from}
            required
            onChange={(e) => setTo(e.target.value)}
          />
          <Button variant="light" type="submit">
            Aplicar
          </Button>
        </form>
      </div>
      {result.isPending ? (
        <Busy />
      ) : result.error ? (
        <Failure error={result.error} retry={result.refetch} />
      ) : (
        <>
          <div className="metrics">
            <div>
              <ShoppingBag size={18} />
              <span>Vendido</span>
              <strong>
                {money(stats.income)} <small>Bs</small>
              </strong>
              <small
                className={diff != null && diff < 0 ? "negative" : "positive"}
              >
                {diff == null
                  ? "Sin base anterior"
                  : `${diff >= 0 ? "+" : ""}${diff.toFixed(1)}% vs. periodo anterior`}
              </small>
            </div>
            <div>
              <ReceiptText size={18} />
              <span>Notas de venta</span>
              <strong>{result.data?.current.length || 0}</strong>
              <small>Anterior: {result.data?.previous.length || 0}</small>
            </div>
            <div>
              <Package size={18} />
              <span>Unidades vendidas</span>
              <strong>{stats.units}</strong>
              <small>{stats.products.length} productos</small>
            </div>
            <div>
              <CalendarDays size={18} />
              <span>Promedio por nota</span>
              <strong>
                {money(stats.income / (result.data?.current.length || 1))}{" "}
                <small>Bs</small>
              </strong>
            </div>
          </div>
          <section className="analysis-chart">
            <h2>Ventas por dia</h2>
            {days.length ? (
              <div style={{ width: "100%", height: 220, minWidth: 0 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={days}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="var(--line)"
                    />
                    <XAxis
                      dataKey="nombre"
                      tick={{ fontSize: 11, fill: "var(--muted)" }}
                      tickFormatter={(s) => String(s).slice(5)}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "var(--muted)" }}
                      width={52}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "var(--surface)",
                        border: "1px solid var(--line)",
                        borderRadius: 6,
                        color: "var(--text)",
                      }}
                      formatter={(v: any) => [`${money(v)} Bs`, "Vendido"]}
                    />
                    <Bar
                      dataKey="total"
                      fill="var(--chart)"
                      radius={[3, 3, 0, 0]}
                      animationDuration={700}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <Empty>No hay ventas en este periodo.</Empty>
            )}
          </section>
          <section className="ranking">
            <Group justify="space-between" mb="sm">
              <h2>Mas vendidos</h2>
              <SegmentedControl
                size="xs"
                value={metric}
                onChange={setMetric}
                data={[
                  { value: "cantidad", label: "Unidades" },
                  { value: "total", label: "Importe" },
                ]}
              />
            </Group>
            {!ranked.length && <Empty>Sin productos vendidos.</Empty>}
            {ranked.slice(0, 30).map((p: any, i: number) => {
              const percent = Math.round((p[metric] / max) * 100);
              return (
                <div className="rank-row" key={p.codigo || p.nombre}>
                  <span className="rank-number">{i + 1}</span>
                  <div className="rank-image">
                    <ProductImage url={p.imagenUrl} name={p.nombre} />
                  </div>
                  <div className="rank-track">
                    <div
                      className="rank-fill"
                      style={{ width: `${percent}%` }}
                      key={`${range.from}-${range.to}-${metric}-${percent}`}
                    />
                    <div className="rank-data">
                      <span className="rank-name">
                        {p.nombre}
                        <small>{p.codigo}</small>
                      </span>
                      <span>
                        {p.cantidad}
                        <small>unid.</small>
                      </span>
                      <span>
                        {money(p.total)}
                        <small>Bs</small>
                      </span>
                    </div>
                  </div>
                  <span className="rank-percent">{percent}%</span>
                </div>
              );
            })}
          </section>
          <section className="daily-ranking">
            <h2>Detalle por dia</h2>
            {[...days].reverse().map((d) => (
              <div className="day-row" key={d.nombre}>
                <CalendarDays size={17} />
                <div className="rank-track">
                  <div
                    className="rank-fill"
                    style={{ width: `${(d.total / maxDay) * 100}%` }}
                  />
                  <div className="day-data">
                    <span>{d.nombre}</span>
                    <span>{money(d.total)} Bs</span>
                  </div>
                </div>
              </div>
            ))}
          </section>
          <section className="stock-alerts">
            <Group justify="space-between">
              <h2>Stock bajo</h2>
              <Badge color="orange">{low.length}</Badge>
            </Group>
            {low.length ? (
              low.map((p) => (
                <div className="stock-alert-row" key={p.id}>
                  <span>
                    {p.codigo} · {p.nombre}
                  </span>
                  <Text size="sm" c="red">
                    {p.stock} / min. {p.stockMinimo}
                  </Text>
                </div>
              ))
            ) : (
              <Empty>Sin alertas de stock.</Empty>
            )}
          </section>
        </>
      )}
    </>
  );
}
