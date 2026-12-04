import {
  Alert,
  Button,
  Checkbox,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useState } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { resetPassword, useSession } from "../../core/session";
export default function Login() {
  const { login } = useSession();
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await login(email, password, remember);
    } catch (e: any) {
      setError(
        e.code === "auth/network-request-failed"
          ? "No hay conexion con Firebase. Intenta nuevamente."
          : "No se pudo ingresar. Verifica el correo y la contrasena.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function reset() {
    if (!email) {
      setError("Escribe tu correo para recuperar el acceso.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await resetPassword(email);
      setMessage("Si el correo esta registrado, recibiras las instrucciones.");
    } catch {
      setError("No se pudo enviar el correo. Intenta nuevamente.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login-page">
      <div className="login-art" />
      <main className="login-form">
        <img className="login-logo" src="assets/icons/icon.svg" alt="SXMY" />
        <Text c="dimmed" size="xs" tt="uppercase">
          Productos SXMY
        </Text>
        <Title order={1} size={28} fw={500}>
          Bienvenido de nuevo
        </Title>
        <Text c="dimmed" size="sm" mb="xl">
          Accede a tu espacio de trabajo.
        </Text>
        <form onSubmit={submit}>
          <Stack gap="md">
            <TextInput
              label="Correo"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
            <PasswordInput
              label="Contrasena"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              visibilityToggleButtonProps={{
                "aria-label": "Mostrar u ocultar contrasena",
              }}
            />
            <Checkbox
              label="Mantener sesion iniciada"
              checked={remember}
              onChange={(e) => setRemember(e.currentTarget.checked)}
            />
            {error && <Alert color="red">{error}</Alert>}
            {message && <Alert>{message}</Alert>}
            <Button
              type="submit"
              loading={busy}
              rightSection={<ArrowRight size={17} />}
            >
              Ingresar
            </Button>
            <Button variant="subtle" size="xs" disabled={busy} onClick={reset}>
              Recuperar contrasena
            </Button>
          </Stack>
        </form>
        <Text c="dimmed" size="xs" mt="xl">
          <ShieldCheck size={14} /> Acceso de administrador y cajeros
        </Text>
      </main>
    </div>
  );
}
