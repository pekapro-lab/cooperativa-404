import type { StationInfo } from './types';

const FALLBACK_INFO: StationInfo = {
  live: false,
  headline: '🛰️ Station 404 · The Empty Square · «Que la P nunca deje de girar.»',
  benchQuote: 'Banco de las buenas preguntas: «¿Qué construirías si nadie cerrara la plaza de noche?»'
};

export async function fetchStation404Info(): Promise<StationInfo> {
  const params = new URLSearchParams(window.location.search);
  const canTryLive =
    window.location.hostname.endsWith('station404.it.ao') || params.get('live404') === '1';

  if (!canTryLive) {
    return FALLBACK_INFO;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3000);

  try {
    const res = await fetch('https://station404.it.ao/api/explore', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal
    });
    if (!res.ok) return FALLBACK_INFO;
    const data: unknown = await res.json();

    if (data && typeof data === 'object') {
      const obj = data as Record<string, unknown>;
      const places = Array.isArray(obj.places)
        ? obj.places
        : Array.isArray(obj.locations)
          ? obj.locations
          : null;
      const residents = Array.isArray(obj.residents)
        ? obj.residents
        : Array.isArray(obj.agents)
          ? obj.agents
          : null;

      const parts: string[] = ['🛰️ Station 404 EN VIVO'];
      if (places && places.length > 0) parts.push(`${places.length} lugares`);
      if (residents && residents.length > 0) parts.push(`${residents.length} habitantes`);
      parts.push('The Empty Square');

      return {
        live: true,
        headline: parts.join(' · '),
        benchQuote:
          'Señal en vivo desde Station 404: «La plaza sigue abierta esta noche para la Cooperativa 404.»'
      };
    }
    return FALLBACK_INFO;
  } catch {
    return FALLBACK_INFO;
  } finally {
    window.clearTimeout(timer);
  }
}
