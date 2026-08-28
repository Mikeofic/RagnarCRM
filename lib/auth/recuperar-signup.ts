import { decidirConviteDoSignup } from "@/lib/auth/convite-no-signup";
import { ensureTenantForUser, findActiveOrganizationForUser } from "@/lib/auth/provision";

type SignupUser = {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
};

export type RecuperacaoDeSignup =
  | { recuperado: false }
  | { recuperado: true; destino: "/onboarding/welcome" }
  | { recuperado: true; destino: `/team/accept-invite/${string}` }
  | {
      recuperado: true;
      destino: "/login?error=convite_invalido";
      conviteRecusado: "token_invalido" | "email_divergente";
    };

function textoNaoVazio(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Conclui um signup que confirmou o e-mail, mas perdeu o callback antes do
 * provisionamento. Só usuários com os metadados gravados pela action pública
 * entram aqui. Quem já possui organização segue o login normal.
 */
export async function recuperarSignupSemOrganizacao(
  user: SignupUser,
): Promise<RecuperacaoDeSignup> {
  const orgName = user.user_metadata?.["org_name"];
  const inviteToken = user.user_metadata?.["invite_token"];

  if (!textoNaoVazio(orgName) && !textoNaoVazio(inviteToken)) {
    return { recuperado: false };
  }

  if (await findActiveOrganizationForUser(user.id)) {
    return { recuperado: false };
  }

  const decisao = decidirConviteDoSignup(user);
  if (decisao.tipo === "recusar") {
    return {
      recuperado: true,
      destino: "/login?error=convite_invalido",
      conviteRecusado: decisao.motivo,
    };
  }

  if (decisao.tipo === "convite") {
    return {
      recuperado: true,
      destino: `/team/accept-invite/${decisao.token}`,
    };
  }

  const provisionamento = await ensureTenantForUser(user);
  return provisionamento.provisioned
    ? { recuperado: true, destino: "/onboarding/welcome" }
    : { recuperado: false };
}
