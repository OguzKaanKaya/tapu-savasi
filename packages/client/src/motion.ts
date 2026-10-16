/**
 * Piyon animasyonu ne zamana kadar sürüyor? Para animasyonları piyon yerine
 * vardıktan sonra başlasın diye tahta bu süreyi bildirir.
 */
let busyUntil = 0;

export function markBusy(ms: number) {
  busyUntil = Math.max(busyUntil, Date.now() + ms);
}

/** Piyon hareketi bitene kadar kaç ms kaldı. */
export function busyLeft(): number {
  return Math.max(0, busyUntil - Date.now());
}
