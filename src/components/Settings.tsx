import { Modal, Select, Stack, Switch, Tabs, Text } from "@mantine/core";
import { usePreferences, useSession } from "../core/session";
export default function Settings({
  opened,
  close,
}: {
  opened: boolean;
  close: () => void;
}) {
  const { profile } = useSession(),
    { settings, update, status } = usePreferences();
  return (
    <Modal opened={opened} onClose={close} title="Mi configuracion" centered>
      <Tabs defaultValue="general">
        <Tabs.List mb="lg">
          <Tabs.Tab value="general">General</Tabs.Tab>
          <Tabs.Tab value="products">Productos</Tabs.Tab>
          <Tabs.Tab value="printing">Impresion</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="general">
          <Stack>
            <Text size="sm">{profile?.nombre}</Text>
            <Select
              label="Apariencia"
              value={settings.general.theme}
              onChange={(theme) => update({ general: { theme } })}
              data={[
                { value: "light", label: "Clara" },
                { value: "dark", label: "Oscura" },
              ]}
            />
            <Switch
              label="Sonidos de venta"
              checked={settings.general.sounds}
              onChange={(e) =>
                update({ general: { sounds: e.currentTarget.checked } })
              }
            />
            <Switch
              label="Pushbuy"
              checked={settings.general.pushbuy}
              onChange={(e) =>
                update({ general: { pushbuy: e.currentTarget.checked } })
              }
            />
            <Switch
              label="Menu contraido en escritorio"
              checked={settings.general.sidebarCollapsed}
              onChange={(e) =>
                update({
                  general: { sidebarCollapsed: e.currentTarget.checked },
                })
              }
            />
          </Stack>
        </Tabs.Panel>
        <Tabs.Panel value="products">
          <Stack>
            {[
              ["showActive", "Habilitados"],
              ["showDisabled", "Deshabilitados"],
              ["onlyNoImage", "Solo sin imagen"],
              ["onlyLowStock", "Solo stock bajo"],
              ["showPriceHistory", "Precios anteriores"],
            ].map(([key, label]) => (
              <Switch
                key={key}
                label={label}
                checked={(settings.products as any)[key]}
                onChange={(e) =>
                  update({ products: { [key]: e.currentTarget.checked } })
                }
              />
            ))}
            <Select
              label="Vista inicial"
              value={settings.products.view}
              onChange={(view) => update({ products: { view } })}
              data={[
                { value: "table", label: "Tabla" },
                { value: "cards", label: "Tarjetas" },
                { value: "compact", label: "Compacta" },
              ]}
            />
          </Stack>
        </Tabs.Panel>
        <Tabs.Panel value="printing">
          <Select
            label="Formato de nota"
            value={settings.printing.format}
            onChange={(format) => update({ printing: { format } })}
            data={[
              { value: "letter", label: "Carta" },
              { value: "ticket80", label: "Ticket 80 mm" },
              { value: "ticket58", label: "Ticket 58 mm" },
            ]}
          />
        </Tabs.Panel>
      </Tabs>
      <Text size="xs" c="dimmed" mt="xl">
        {status.state === "synced"
          ? "Configuracion sincronizada"
          : status.state === "permissions"
            ? "Guardado local. Sin permiso para sincronizar."
            : status.state === "syncing"
              ? "Sincronizando..."
              : status.localSaved
                ? "Guardado en este dispositivo"
                : "No se pudo guardar en este dispositivo"}
      </Text>
    </Modal>
  );
}
