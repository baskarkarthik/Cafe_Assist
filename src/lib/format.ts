export const HERO_IMAGE_PATH = '/src/assets/images/hero_artisan_cafe_1795963345956.jpg';

const FOOD_IMAGE_MAP: Record<string, string> = {
  croissant: '/src/assets/images/food_butter_croissant_1795963347256.jpg',
  sandwich: '/src/assets/images/food_focaccia_sandwich_1795963347508.jpg',
  danish: '/src/assets/images/food_berry_danish_1795963347209.jpg',
  matcha: '/src/assets/images/food_matcha_combo_1795963347386.jpg',
  coffee: '/src/assets/images/food_matcha_combo_1795963347386.jpg',
};

export function getFoodImage(imageKey: string): string {
  return FOOD_IMAGE_MAP[imageKey] || FOOD_IMAGE_MAP.croissant;
}

export function formatInrFromPaise(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: rupees % 1 === 0 ? 0 : 2,
  }).format(rupees);
}

export function formatStorageLabel(storage: string): string {
  if (storage === 'refrigerated_4c') return 'Chilled 4°C';
  if (storage === 'hot_hold_60c') return 'Hot Hold 60°C';
  return 'Ambient Tray';
}

export function formatTimeLeft(isoDeadline: string): string {
  const ms = new Date(isoDeadline).getTime() - Date.now();
  if (ms <= 0) return 'Expired';
  const totalMinutes = Math.floor(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins}m left`;
  return `${hours}h ${mins}m left`;
}

export function formatClockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatKgFromGrams(grams: number): string {
  return `${(grams / 1000).toFixed(2)} kg`;
}
