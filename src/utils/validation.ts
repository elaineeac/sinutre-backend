// Validação de dados: campo obrigatório + tipo coerente com o banco.
// Cada função devolve a lista de erros (vazia = dados válidos).

export class ValidationError extends Error {
  constructor(public errors: string[]) {
    super(errors.join(' '));
  }
}

function isPresent(value: unknown): boolean {
  return value !== undefined && value !== null && value !== '';
}

export function requiredNumber(
  body: Record<string, unknown>,
  field: string,
  label: string,
  opts: { min?: number; max?: number; integer?: boolean } = {},
): string | null {
  const raw = body[field];

  if (!isPresent(raw)) return `${label} é obrigatório.`;

  const value = typeof raw === 'string' ? Number(raw) : raw;

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return `${label} deve ser um número.`;
  }
  if (opts.integer && !Number.isInteger(value)) {
    return `${label} deve ser um número inteiro.`;
  }
  if (opts.min !== undefined && value < opts.min) {
    return `${label} deve ser maior ou igual a ${opts.min}.`;
  }
  if (opts.max !== undefined && value > opts.max) {
    return `${label} deve ser menor ou igual a ${opts.max}.`;
  }
  return null;
}

export function requiredString(
  body: Record<string, unknown>,
  field: string,
  label: string,
  maxLength = 120,
): string | null {
  const raw = body[field];

  if (!isPresent(raw)) return `${label} é obrigatório.`;
  if (typeof raw !== 'string') return `${label} deve ser um texto.`;
  if (raw.trim().length === 0) return `${label} é obrigatório.`;
  if (raw.trim().length > maxLength) {
    return `${label} deve ter no máximo ${maxLength} caracteres.`;
  }
  return null;
}

export function collect(...errors: (string | null)[]): string[] {
  return errors.filter((e): e is string => e !== null);
}
