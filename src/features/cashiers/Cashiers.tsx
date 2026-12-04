import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Group,
  Modal,
  PasswordInput,
  Stack,
  Table,
  Text,
  TextInput,
} from "@mantine/core";
import { Pencil, Power, UserPlus } from "lucide-react";
import { notifications } from "@mantine/notifications";
import { api } from "@/api";
import { useSession } from "../../core/session";
import { Busy, Confirm, Empty, Failure, Tool } from "../../components/common";
import { errorText, type Profile } from "../../types";
export default function Cashiers() {
  const { profile } = useSession(),
    client = useQueryClient();
  const result = useQuery({
    queryKey: ["users", profile!.uid],
    queryFn: () => api.getUsers(),
  });
  const [editor, setEditor] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [status, setStatus] = useState<Profile | null>(null);
  if (profile!.rol !== "admin")
    return <Empty>Modulo reservado al administrador.</Empty>;
  async function save() {
    if (
      !editor?.nombre.trim() ||
      !editor.email.trim() ||
      (!editor.uid && editor.password.length < 6)
    ) {
      setError(
        "Completa nombre, correo y contrasena de al menos 6 caracteres.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (editor.uid)
        await api.updateCashierProfile(editor.uid, {
          nombre: editor.nombre,
          email: editor.email,
          expectedEmail: editor.expectedEmail,
        });
      else await api.createCashier(editor);
      await client.invalidateQueries({ queryKey: ["users"] });
      setEditor(null);
      notifications.show({ message: "Cajero guardado" });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="module-toolbar">
        <div>
          <h1>Cajeros</h1>
          <Text size="xs" c="dimmed">
            Accesos del equipo
          </Text>
        </div>
        <Button
          leftSection={<UserPlus size={17} />}
          onClick={() => {
            setError("");
            setEditor({ nombre: "", email: "", password: "" });
          }}
        >
          Nuevo cajero
        </Button>
      </div>
      {result.isPending ? (
        <Busy />
      ) : result.error ? (
        <Failure error={result.error} retry={result.refetch} />
      ) : (
        <div className="data-surface table-scroll">
          <Table highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Usuario</Table.Th>
                <Table.Th>Correo</Table.Th>
                <Table.Th>Rol</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th>Acciones</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {result.data?.map((u: any) => (
                <Table.Tr key={u.uid}>
                  <Table.Td>
                    <Group gap="sm" wrap="nowrap">
                      <Avatar size={30} radius="sm" color="navy">
                        {u.nombre[0]}
                      </Avatar>
                      {u.nombre}
                    </Group>
                  </Table.Td>
                  <Table.Td>{u.email}</Table.Td>
                  <Table.Td>{u.rol}</Table.Td>
                  <Table.Td>
                    <Badge size="xs" color={u.activo ? "teal" : "gray"}>
                      {u.activo ? "Activo" : "Deshabilitado"}
                    </Badge>
                  </Table.Td>
                  <Table.Td>
                    {u.rol === "cajero" && (
                      <Group gap={0} wrap="nowrap">
                        <Tool
                          label={`Editar ${u.nombre}`}
                          onClick={() => {
                            setError("");
                            setEditor({ ...u, expectedEmail: u.email });
                          }}
                        >
                          <Pencil size={16} />
                        </Tool>
                        <Tool
                          label={
                            u.activo
                              ? `Deshabilitar ${u.nombre}`
                              : `Habilitar ${u.nombre}`
                          }
                          onClick={() => setStatus(u)}
                        >
                          <Power size={16} />
                        </Tool>
                      </Group>
                    )}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </div>
      )}
      <Modal
        opened={!!editor}
        onClose={() => !busy && setEditor(null)}
        title={editor?.uid ? "Editar cajero" : "Nuevo cajero"}
        centered
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Stack gap="sm">
            <TextInput
              required
              label="Nombre"
              maxLength={120}
              value={editor?.nombre || ""}
              onChange={(e) => setEditor({ ...editor, nombre: e.target.value })}
            />
            <TextInput
              required
              label="Correo"
              type="email"
              value={editor?.email || ""}
              onChange={(e) => setEditor({ ...editor, email: e.target.value })}
            />
            {!editor?.uid && (
              <PasswordInput
                required
                minLength={6}
                label="Contrasena inicial"
                value={editor?.password || ""}
                onChange={(e) =>
                  setEditor({ ...editor, password: e.target.value })
                }
              />
            )}
            {error && <Alert color="red">{error}</Alert>}
            <Button type="submit" loading={busy}>
              Guardar cajero
            </Button>
          </Stack>
        </form>
      </Modal>
      <Confirm
        opened={!!status}
        close={() => !busy && setStatus(null)}
        title="Cambiar acceso"
        busy={busy}
        confirm={async () => {
          setBusy(true);
          try {
            await api.updateUserStatus(status!.uid, !status!.activo);
            await client.invalidateQueries({ queryKey: ["users"] });
            setStatus(null);
          } catch (e) {
            notifications.show({ color: "red", message: errorText(e) });
          } finally {
            setBusy(false);
          }
        }}
      >
        Se {status?.activo ? "deshabilitara" : "habilitara"} el acceso de{" "}
        {status?.nombre}. Sus ventas se conservaran.
      </Confirm>
    </>
  );
}
