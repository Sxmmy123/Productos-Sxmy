import { Divider, Modal, Select, Stack, Text } from "@mantine/core";
import { usePreferences } from "../core/session";
import { Toggle } from "./common";

export default function Settings({
  opened,
  close,
}: {
  opened: boolean;
  close: () => void;
}) {
  const { settings, update, status } = usePreferences();
  return (
    <Modal opened={opened} onClose={close} title="Mi configuracion" centered>
      <Stack gap="lg">
        <Toggle
          label="Sonidos de venta"
          description="Reproduce sonidos diferentes al agregar o quitar productos de la venta."
          checked={settings.general.sounds}
          onChange={(sounds) => update({ general: { sounds } })}
        />
        <Divider />
        <Select
          label="Formato de impresion"
          value={settings.printing.format}
          onChange={(format) => update({ printing: { format } })}
          allowDeselect={false}
          data={[
            { value: "letter", label: "Carta" },
            { value: "ticket80", label: "Ticket 80 mm" },
            { value: "ticket58", label: "Ticket 58 mm" },
          ]}
        />
        <Text size="xs" c="dimmed" role="status">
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
      </Stack>
    </Modal>
  );
}
