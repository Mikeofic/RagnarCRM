import { beforeEach, describe, expect, it, vi } from "vitest";

import { decidirConviteDoSignup } from "@/lib/auth/convite-no-signup";
import { ensureTenantForUser, findActiveOrganizationForUser } from "@/lib/auth/provision";
import { recuperarSignupSemOrganizacao } from "@/lib/auth/recuperar-signup";

vi.mock("@/lib/auth/convite-no-signup", () => ({
  decidirConviteDoSignup: vi.fn(),
}));
vi.mock("@/lib/auth/provision", () => ({
  ensureTenantForUser: vi.fn(),
  findActiveOrganizationForUser: vi.fn(),
}));

const usuario = {
  id: "user-1",
  email: "dona@empresa.com.br",
  user_metadata: { org_name: "Empresa Nova" },
};

describe("recuperar signup sem organização", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(findActiveOrganizationForUser).mockResolvedValue(null);
    vi.mocked(decidirConviteDoSignup).mockReturnValue({ tipo: "provisionar" });
    vi.mocked(ensureTenantForUser).mockResolvedValue({
      provisioned: true,
      organizationId: "org-1",
    });
  });

  it("cria a organização perdida e envia o dono ao onboarding", async () => {
    await expect(recuperarSignupSemOrganizacao(usuario)).resolves.toEqual({
      recuperado: true,
      destino: "/onboarding/welcome",
    });
    expect(ensureTenantForUser).toHaveBeenCalledWith(usuario);
  });

  it("não toca no login de quem já possui organização", async () => {
    vi.mocked(findActiveOrganizationForUser).mockResolvedValue("org-existente");

    await expect(recuperarSignupSemOrganizacao(usuario)).resolves.toEqual({
      recuperado: false,
    });
    expect(decidirConviteDoSignup).not.toHaveBeenCalled();
    expect(ensureTenantForUser).not.toHaveBeenCalled();
  });

  it("não cria empresa fantasma para quem entrou por convite", async () => {
    vi.mocked(decidirConviteDoSignup).mockReturnValue({
      tipo: "convite",
      token: "convite-valido",
      payload: {
        invite_id: "invite-1",
        organization_id: "org-convidante",
        email: "dona@empresa.com.br",
        role: "member",
        exp: 9999999999,
      },
    });

    await expect(
      recuperarSignupSemOrganizacao({
        ...usuario,
        user_metadata: { invite_token: "convite-valido" },
      }),
    ).resolves.toEqual({
      recuperado: true,
      destino: "/team/accept-invite/convite-valido",
    });
    expect(ensureTenantForUser).not.toHaveBeenCalled();
  });

  it("falha fechada quando o convite é inválido", async () => {
    vi.mocked(decidirConviteDoSignup).mockReturnValue({
      tipo: "recusar",
      motivo: "token_invalido",
    });

    await expect(
      recuperarSignupSemOrganizacao({
        ...usuario,
        user_metadata: { invite_token: "convite-invalido" },
      }),
    ).resolves.toEqual({
      recuperado: true,
      destino: "/login?error=convite_invalido",
      conviteRecusado: "token_invalido",
    });
    expect(ensureTenantForUser).not.toHaveBeenCalled();
  });

  it("ignora usuário sem metadados do cadastro público", async () => {
    await expect(
      recuperarSignupSemOrganizacao({ id: "user-legado", email: "legado@example.com" }),
    ).resolves.toEqual({ recuperado: false });
    expect(findActiveOrganizationForUser).not.toHaveBeenCalled();
  });
});
