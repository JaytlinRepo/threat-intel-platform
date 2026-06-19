import { LoginForm } from "./login-form";
import { entraAuthConfigured } from "@/lib/auth/entra-configured";

export default function LoginPage() {
  return <LoginForm entraEnabled={entraAuthConfigured()} />;
}
