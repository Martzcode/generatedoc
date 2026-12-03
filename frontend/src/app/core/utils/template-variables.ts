const VARIABLE_PATTERN = /\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g;

export const VARIABLE_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Noms de variables sans doublon (même règle que backend). */
export function extractVariables(content: string | null | undefined): string[] {
  const names = Array.from((content ?? '').matchAll(VARIABLE_PATTERN), (match) => match[1]);
  return [...new Set(names)];
}

/** Variable date ? (date, date_echeance…) */
export function isDateVariable(name: string): boolean {
  return /(^|_)date(_|$)/i.test(name);
}

/** Variable montant ? (montant, prix…) */
export function isAmountVariable(name: string): boolean {
  return /(^|_)(montant|prix|somme|total|amount)(_|$)/i.test(name);
}

/** Lit un montant saisi, sinon null. */
export function parseAmount(value: string): number | null {
  const compact = value.replace(/[\s  ]/g, '');
  return /^\d+([.,]\d{1,2})?$/.test(compact) ? Number(compact.replace(',', '.')) : null;
}

/** Montant pour saisie (1500,50). */
export function amountInputValue(amount: number): string {
  return amount.toFixed(2).replace('.', ',');
}

const AMOUNT_FORMAT = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Valeur formatée pour aperçu (comme backend). */
export function formatVariableValue(name: string, value: string): string {
  const trimmed = value.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isDateVariable(name) && iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const amount = isAmountVariable(name) ? parseAmount(trimmed) : null;
  if (amount !== null) return AMOUNT_FORMAT.format(amount).replace(/ /g, ' ');
  return trimmed;
}

/** Libellé depuis nom de variable. */
export function variableLabel(name: string): string {
  const label = name.replace(/_/g, ' ').trim();
  return label.charAt(0).toUpperCase() + label.slice(1);
}
