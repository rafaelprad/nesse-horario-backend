export const EMAILS_ISENTOS_ASSINATURA_PADRAO: string[] = [
  'admin@nessehorario.com.br',
  'rafaelprad@gmail.com'
];

export function isEmailIsentoAssinatura(email?: string | null): boolean {
  if (!email) return false;
  const normalizado = email.trim().toLowerCase();
  if (EMAILS_ISENTOS_ASSINATURA_PADRAO.includes(normalizado)) {
    return true;
  }

  const extrasEnv = (process.env.VIP_EXEMPT_EMAILS || '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  return extrasEnv.includes(normalizado);
}
