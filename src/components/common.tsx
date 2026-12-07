import {
  ActionIcon,
  Alert,
  Button,
  Center,
  Group,
  Loader,
  Modal,
  Select,
  Stack,
  Switch,
  Text,
  Tooltip,
} from "@mantine/core";
import { AlertTriangle, ImageOff, Printer, X } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { usePreferences } from "../core/session";
import type { Sale } from "../types";

export function Toggle({
  label,
  description,
  checked,
  onChange,
  disabled = false,
  collapsed = false,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  collapsed?: boolean;
}) {
  return (
    <Tooltip
      label={description}
      multiline
      w={240}
      withArrow
      position="right"
      events={{ hover: true, focus: true, touch: true }}
    >
      <div
        className="preference-toggle"
        data-collapsed={collapsed || undefined}
      >
        <Switch
          size="sm"
          label={collapsed ? undefined : label}
          aria-label={label}
          labelPosition="left"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.currentTarget.checked)}
        />
      </div>
    </Tooltip>
  );
}

export function Tool({
  label,
  children,
  onClick,
  color,
  disabled = false,
  loading = false,
}: {
  label: string;
  children: ReactNode;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  color?: string;
  disabled?: boolean;
  loading?: boolean;
}) {
  return (
    <Tooltip label={label} withArrow>
      <ActionIcon
        aria-label={label}
        variant="subtle"
        color={color}
        onClick={onClick}
        disabled={disabled}
        loading={loading}
        size="lg"
      >
        {children}
      </ActionIcon>
    </Tooltip>
  );
}
const broken = new Set<string>();
export const isMissingImage = (url: string) => !url || broken.has(url);
export function ProductImage({
  url,
  name,
  onClick,
}: {
  url: string;
  name: string;
  onClick?: () => void;
}) {
  const [failed, setFailed] = useState(broken.has(url));
  useEffect(() => setFailed(broken.has(url)), [url]);
  if (!url || failed)
    return (
      <div
        className="image-placeholder"
        aria-label="Sin imagen"
        onClick={onClick}
      >
        <ImageOff size={25} strokeWidth={1.4} />
      </div>
    );
  return (
    <img
      src={url}
      alt={name}
      loading="lazy"
      onClick={onClick}
      onError={() => {
        broken.add(url);
        setFailed(true);
        document.dispatchEvent(new Event("sxmy:image-failed"));
      }}
    />
  );
}
export const Busy = ({ label = "Cargando..." }: { label?: string }) => (
  <Center py="xl">
    <Group>
      <Loader size="sm" />
      <Text c="dimmed" size="sm">
        {label}
      </Text>
    </Group>
  </Center>
);
export const Failure = ({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => void;
}) => (
  <Alert
    color="red"
    icon={<AlertTriangle size={18} />}
    title="No se pudo completar"
  >
    <Stack gap="xs">
      <Text size="sm">
        {error instanceof Error ? error.message : String(error)}
      </Text>
      {retry && (
        <Button variant="light" size="xs" onClick={retry}>
          Reintentar
        </Button>
      )}
    </Stack>
  </Alert>
);
export const Empty = ({ children }: { children: ReactNode }) => (
  <div className="empty-state">{children}</div>
);
export function Confirm({
  opened,
  title,
  children,
  confirm,
  close,
  busy,
  danger = false,
}: {
  opened: boolean;
  title: string;
  children: ReactNode;
  confirm: () => void;
  close: () => void;
  busy?: boolean;
  danger?: boolean;
}) {
  return (
    <Modal
      opened={opened}
      onClose={close}
      title={title}
      centered
      closeOnClickOutside={!busy}
      closeOnEscape={!busy}
      withCloseButton={!busy}
    >
      <Stack>
        <Text size="sm">{children}</Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={close} disabled={busy}>
            Cancelar
          </Button>
          <Button
            color={danger ? "red" : undefined}
            loading={busy}
            onClick={confirm}
          >
            Confirmar
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
export function NotePreview({
  sale,
  close,
}: {
  sale: Sale | null;
  close: () => void;
}) {
  const { settings } = usePreferences();
  const [format, setFormat] = useState(settings.printing.format);
  useEffect(() => {
    if (sale) setFormat(settings.printing.format);
  }, [sale, settings.printing.format]);
  const ref = useCallback(
    (element: HTMLDivElement | null) => {
      let active = true;
      if (sale && element)
        void import("../../app/shared/sale-note/renderer.js").then(
          ({ renderSaleNote }) => {
            if (active && element.isConnected)
              renderSaleNote(sale, element, { format });
          },
        );
      return () => {
        active = false;
      };
    },
    [sale, format],
  );
  async function print() {
    if (!sale) return;
    const area = document.getElementById("print-note")!;
    const { renderSaleNote } =
      await import("../../app/shared/sale-note/renderer.js");
    renderSaleNote(sale, area, { format });
    await Promise.allSettled(
      Array.from(area.querySelectorAll("img")).map((img) => img.decode()),
    );
    requestAnimationFrame(() => window.print());
  }
  return (
    <Modal
      opened={!!sale}
      onClose={close}
      size="auto"
      title={`Nota ${sale?.numero || ""}`}
      className="note-modal"
      centered
    >
      <Group justify="space-between" mb="md">
        <Select
          aria-label="Formato de impresion"
          value={format}
          onChange={(v) => setFormat(v!)}
          data={[
            { value: "letter", label: "Carta" },
            { value: "ticket80", label: "80 mm" },
            { value: "ticket58", label: "58 mm" },
          ]}
          w={150}
        />
        <Button leftSection={<Printer size={16} />} onClick={print}>
          Imprimir
        </Button>
      </Group>
      <div className="note-preview">
        <div ref={ref} />
      </div>
    </Modal>
  );
}
