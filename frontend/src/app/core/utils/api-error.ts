import { HttpErrorResponse } from '@angular/common/http';

/** Message d'erreur API pour l'utilisateur. */
export function apiErrorMessage(error: unknown, fallback = 'Une erreur est survenue.'): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  if (error.status === 0) return 'Serveur injoignable. Vérifiez votre connexion.';
  if (error.status === 401) return 'Session expirée. Reconnectez-vous.';
  if (error.status === 404) return 'Élément introuvable.';
  const detail = error.error?.detail;
  return typeof detail === 'string' ? detail : fallback;
}

/** Erreurs par champ d'un 400 DRF. */
export function fieldErrors(error: unknown, key?: string): Record<string, string> {
  if (!(error instanceof HttpErrorResponse) || error.status !== 400) return {};
  const source = key ? error.error?.[key] : error.error;
  if (!source || typeof source !== 'object') return {};
  return Object.fromEntries(
    Object.entries(source).map(([field, messages]) => [
      field,
      Array.isArray(messages) ? messages.join(' ') : String(messages),
    ])
  );
}
