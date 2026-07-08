/**
 * Utilidades de formato para el panel.
 */

/** Formatea un monto en pesos chilenos (CLP), ej: 19990 -> "$19.990". */
export function formatCLP(amount: number): string {
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0,
  }).format(amount);
}
