export const EMAILS_ISENTOS_ASSINATURA_PADRAO: string[] = [
  'admin@nessehorario.com.br',
  'rafaelprad@gmail.com'
];

export const PLANO_EXCLUSIVO_TESTE_CODIGO = 'teste_exclusivo_1_real';

export const EMAILS_PLANO_EXCLUSIVO_TESTE_PADRAO: string[] = [
  'leiavida@gmail.com'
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

export function isEmailElegivelPlanoExclusivoTeste(email?: string | null): boolean {
  if (!email) return false;
  const normalizado = email.trim().toLowerCase();
  if (EMAILS_PLANO_EXCLUSIVO_TESTE_PADRAO.includes(normalizado)) {
    return true;
  }

  const extrasEnv = (process.env.EXCLUSIVE_TEST_PLAN_EMAILS || '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  return extrasEnv.includes(normalizado);
}
