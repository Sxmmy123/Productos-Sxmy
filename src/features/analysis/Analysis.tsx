import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Badge,
  Button,
  Group,
  SegmentedControl,
  Tabs,
  Text,
  TextInput,
} from "@mantine/core";
import {
  ShoppingBag,
  Package,
  ReceiptText,
  CalendarDays,
  Trophy,
  ChartColumn,
  LayoutDashboard,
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
import { money } from "../../types";
import {
  summarizeSales,
  lowStock,
  analysisPeriodRange,
  localDateKey,
} from "../../../app/shared/services/sales-domain.js";

const periods = [
  ["1d", "1 dia"],
  ["3d", "3 dias"],
  ["7d", "7 dias"],
  ["1m", "1 mes"],
  ["3m", "3 meses"],
  ["1y", "1 a\u00f1o"],
];
function presetDates(period: string) {
  const { start, end } = analysisPeriodRange(period);
  return {
    from: localDateKey(start),
    to: localDateKey(new Date(end.getTime() - 1)),
  };
}
export default function Analysis() {
  const { profile } = useSession(),
    { data: products = [] } = useProducts();
  const [initial] = useState(() => presetDates("7d"));
  const [from, setFrom] = useState(initial.from),
    [to, setTo] = useState(initial.to),
    [range, setRange] = useState(initial);
  const [period, setPeriod] = useState("7d"),
    [tab, setTab] = useState<string | null>("products"),
    [metric, setMetric] = useState("cantidad"),
    [problem, setProblem] = useState("");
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
    maxDay = Math.max(1, ...days.map((d) => d.total)),
    low = products.filter(lowStock);
  function choosePeriod(value: string) {
    const dates = presetDates(value);
    setPeriod(value);
    setFrom(dates.from);
    setTo(dates.to);
    setRange(dates);
    setProblem("");
  }
  return (
    <>
      <div className="module-toolbar">
        <h1>Analisis</h1>
      </div>
      <div className="analysis-filters">
        <div
          className="analysis-periods"
          role="group"
          aria-label="Periodo de analisis"
        >
          {periods.map(([value, label]) => (
            <Button
              key={value}
              size="compact-sm"
              variant={period === value ? "filled" : "default"}
              aria-pressed={period === value}
              onClick={() => choosePeriod(value)}
            >
              {label}
            </Button>
          ))}
        </div>
        <form
          className="analysis-dates"
          onSubmit={(e) => {
            e.preventDefault();
            if (!from || !to || from > to) {
              setProblem(
                "La fecha inicial no puede ser posterior a la fecha final.",
              );
              return;
            }
            setPeriod("");
            setRange({ from, to });
            setProblem("");
          }}
        >
          <TextInput
            type="date"
            label="Desde"
            aria-label="Desde"
            value={from}
            required
            onChange={(e) => setFrom(e.target.value)}
          />
          <TextInput
            type="date"
            label="Hasta"
            aria-label="Hasta"
            value={to}
            required
            min={from}
            onChange={(e) => setTo(e.target.value)}
          />
          <Button type="submit" variant="light">
            Aplicar rango
          </Button>
        </form>
        {problem && <Alert color="orange">{problem}</Alert>}
      </div>
      {result.isPending ? (
        <Busy />
      ) : result.error ? (
        <Failure error={result.error} retry={result.refetch} />
      ) : (
        <Tabs
          value={tab}
          onChange={setTab}
          keepMounted={false}
          className="analysis-tabs"
        >
          <Tabs.List mb="md">
            <Tabs.Tab value="products" leftSection={<Trophy size={16} />}>
              Mas vendidos
            </Tabs.Tab>
            <Tabs.Tab value="days" leftSection={<ChartColumn size={16} />}>
              Ventas por dia
            </Tabs.Tab>
            <Tabs.Tab
              value="summary"
              leftSection={<LayoutDashboard size={16} />}
            >
              Resumen
            </Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="products">
            <section className="ranking">
              <Group justify="space-between" mb="sm">
                <Text size="xs" c="dimmed">
                  Top {Math.min(30, ranked.length)} productos
                </Text>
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
              {!ranked.length && (
                <Empty>Sin productos vendidos en este periodo.</Empty>
              )}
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
          </Tabs.Panel>
          <Tabs.Panel value="days">
            {!days.length ? (
              <Empty>No hay ventas en este periodo.</Empty>
            ) : (
              <>
                <section
                  className="analysis-chart"
                  aria-label="Grafico de ventas por dia"
                >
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
                </section>
                <section className="daily-ranking">
                  {[...days].reverse().map((d) => (
                    <div className="day-row" key={d.nombre}>
                      <CalendarDays size={17} />
                      <div className="rank-track">
                        <div
                          className="rank-fill"
                          style={{ width: `${(d.total / maxDay) * 100}%` }}
                          key={`${range.from}-${range.to}-${d.nombre}`}
                        />
                        <div className="day-data">
                          <span>{d.nombre}</span>
                          <span>{money(d.total)} Bs</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </section>
              </>
            )}
          </Tabs.Panel>
          <Tabs.Panel value="summary">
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
          </Tabs.Panel>
        </Tabs>
      )}
    </>
  );
}
