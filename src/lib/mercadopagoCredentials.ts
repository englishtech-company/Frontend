import { api } from "@/lib/api";

/** Nunca contém o token nem o segredo: só uma dica com os 4 últimos caracteres. */
export type MercadoPagoCredential = {
  id: number;
  name: string;
  public_key: string | null;
  access_token_hint: string | null;
  webhook_secret_hint: string | null;
  has_webhook_secret: boolean;
  is_active: boolean;
  last_tested_at: string | null;
  last_test_status: "ok" | "failed" | null;
  last_test_message: string | null;
  created_at: string | null;
  updated_at: string | null;
};

export type MercadoPagoCredentialList = {
  credentials: MercadoPagoCredential[];
  webhookUrl: string;
  envFallback: boolean;
};

/** Em edição, token/segredo em branco mantêm o valor atual. */
export type MercadoPagoCredentialInput = {
  name: string;
  access_token?: string;
  public_key?: string | null;
  webhook_secret?: string | null;
  is_active?: boolean;
};

type ListResponse = {
  mercadopago_credentials: MercadoPagoCredential[];
  webhook_url: string;
  env_fallback: boolean;
};

type OneResponse = { mercadopago_credential: MercadoPagoCredential };

const BASE = "/mercadopago-credentials";

export async function listMercadoPagoCredentials(): Promise<MercadoPagoCredentialList> {
  const response = await api<ListResponse>(BASE);

  return {
    credentials: response.mercadopago_credentials,
    webhookUrl: response.webhook_url,
    envFallback: response.env_fallback,
  };
}

export async function createMercadoPagoCredential(
  input: MercadoPagoCredentialInput
): Promise<MercadoPagoCredential> {
  const response = await api<OneResponse>(`${BASE}/create`, { method: "POST", body: input });

  return response.mercadopago_credential;
}

export async function updateMercadoPagoCredential(
  id: number,
  input: MercadoPagoCredentialInput
): Promise<MercadoPagoCredential> {
  const response = await api<OneResponse>(`${BASE}/${id}`, { method: "PUT", body: input });

  return response.mercadopago_credential;
}

export async function activateMercadoPagoCredential(id: number): Promise<MercadoPagoCredential> {
  const response = await api<OneResponse>(`${BASE}/${id}/activate`, { method: "POST" });

  return response.mercadopago_credential;
}

export async function testMercadoPagoCredential(id: number): Promise<MercadoPagoCredential> {
  const response = await api<OneResponse>(`${BASE}/${id}/test`, { method: "POST" });

  return response.mercadopago_credential;
}

export async function deleteMercadoPagoCredential(id: number): Promise<void> {
  await api(`${BASE}/${id}`, { method: "DELETE" });
}
