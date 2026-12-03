import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { parseAmount } from './template-variables';

/** Montant : 2 décimales max, >= 0. */
export const amountValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value = String(control.value ?? '').trim();
  if (!value) return null;
  const negative = value.startsWith('-');
  const amount = parseAmount(negative ? value.slice(1) : value);
  if (amount === null) return { amount: true };
  return negative ? { positive: true } : null;
};
