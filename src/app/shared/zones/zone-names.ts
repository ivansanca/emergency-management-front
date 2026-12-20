import type { ZoneSummary } from '../../core/api/generated/api';

/** A municipality name as the operator may write it: without case, accents nor extra spaces. */
export function zoneKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('es')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The municipalities whose name contains what was typed, those that start
 * with it first: «San» gives San Vicente before Pesquera de San…. All of
 * them: the panel scrolls, and the operator can browse the 102 without typing.
 */
export function matchingZones(zones: readonly ZoneSummary[], typed: string): ZoneSummary[] {
  const key = zoneKey(typed);
  const matches = zones.filter((zone) => zoneKey(zone.name ?? '').includes(key));
  return matches.sort(
    (a, b) =>
      Number(!zoneKey(a.name ?? '').startsWith(key)) -
      Number(!zoneKey(b.name ?? '').startsWith(key)),
  );
}

/** The municipality written, whatever its case and accents; undefined if there is none such. */
export function zoneNamed(zones: readonly ZoneSummary[], name: string): ZoneSummary | undefined {
  const key = zoneKey(name);
  return key ? zones.find((zone) => zoneKey(zone.name ?? '') === key) : undefined;
}
