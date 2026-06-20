import { LoginForm } from "./login-form";
import { entraAuthConfigured } from "@/lib/auth/entra-configured";
import { demoLoginEnabled } from "@/lib/auth/demo-login-enabled";

export default function LoginPage() {
  return (
    <LoginForm
      entraEnabled={entraAuthConfigured()}
      demoLoginEnabled={demoLoginEnabled()}
    />
  );
}
