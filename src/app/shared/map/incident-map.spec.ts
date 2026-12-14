import { Component, signal } from '@angular/core';
import * as L from 'leaflet';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GeoPoint } from './cantabria';
import { IncidentMap, MapView } from './incident-map';
import type { MapMarker } from './incident-markers';

const CABUERNIGA: MapMarker = {
  id: 'INC-1',
  latitude: 43.2301,
  longitude: -4.2987,
  approximate: false,
  label: '2',
  tone: 'orange',
  name: 'Incendio forestal en Cabuérniga, IGP 2',
};

const SANTANDER: MapMarker = {
  id: 'INC-2',
  latitude: 43.4623,
  longitude: -3.81,
  approximate: true,
  label: '1',
  tone: undefined,
  name: 'Incendio estructural en Santander, Nivel 1',
};

@Component({
  imports: [IncidentMap],
  template: `
    <em-incident-map
      [markers]="markers()"
      [highlighted]="highlighted()"
      [card]="withCard() ? card : undefined"
      [pickPoint]="picking()"
      [point]="point()"
      [view]="view()"
      (markerSelected)="selected.push($event)"
      (pointPicked)="picked.push($event)"
    />
    <ng-template #card let-id>
      <p class="card-text">Ficha de {{ id }}</p>
      <a href="/incidentes/{{ id }}">Ver incidente</a>
    </ng-template>
  `,
})
class Host {
  readonly markers = signal<MapMarker[]>([CABUERNIGA, SANTANDER]);
  readonly highlighted = signal<string | undefined>(undefined);
  readonly withCard = signal(true);
  readonly picking = signal(false);
  readonly point = signal<GeoPoint | undefined>(undefined);
  readonly view = signal<MapView | undefined>(undefined);
  readonly selected: string[] = [];
  readonly picked: GeoPoint[] = [];
}

describe('IncidentMap', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;

  beforeEach(() => {
    // jsdom does not lay out: the map takes the size of a screen.
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  });

  afterEach(() => vi.restoreAllMocks());

  async function open(setup: (host: Host) => void = () => undefined) {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    setup(host);
    await fixture.whenStable();
  }

  const element = () => fixture.nativeElement as HTMLElement;
  const canvas = () => element().querySelector<HTMLElement>('.em-map__canvas')!;
  const markers = () => Array.from(element().querySelectorAll<HTMLElement>('.em-marker'));
  const marker = (name: string) =>
    markers().find((candidate) => candidate.getAttribute('aria-label')?.startsWith(name))!;
  const card = () => element().querySelector<HTMLElement>('.em-map__card');

  it('is a named region with the base map of the IGN and its credit', async () => {
    await open();

    expect(canvas().getAttribute('role')).toBe('region');
    expect(canvas().getAttribute('aria-label')).toBe('Mapa de incidentes abiertos');
    const tile = element().querySelector<HTMLImageElement>('img.leaflet-tile');
    expect(tile?.src).toContain('https://www.ign.es/wmts/ign-base?');
    expect(tile?.src).toContain('LAYER=IGNBaseTodo');
    const credit = element().querySelector('.leaflet-control-attribution')?.textContent;
    expect(credit).toContain('IGN');
    expect(credit).toContain('CC BY 4.0 scne.es');
  });

  it('draws each incident with the number of its level, its colour and a name', async () => {
    await open();

    expect(markers()).toHaveLength(2);
    const fire = marker('Incendio forestal');
    expect(fire.textContent).toBe('2');
    expect(fire.classList).toContain('em-marker--orange');
    expect(fire.classList).not.toContain('em-marker--approximate');
    expect(fire.getAttribute('aria-label')).toBe('Incendio forestal en Cabuérniga, IGP 2');
    expect(fire.getAttribute('role')).toBe('button');
    expect(fire.tabIndex).toBe(0);
  });

  it('draws an incident at the capital of its municipality as approximate', async () => {
    await open();

    const approximate = marker('Incendio estructural');
    expect(approximate.classList).toContain('em-marker--approximate');
    expect(approximate.classList).toContain('em-marker--none');
    expect(approximate.getAttribute('aria-label')).toBe(
      'Incendio estructural en Santander, Nivel 1, ubicación aproximada',
    );
  });

  it('follows the incidents: removes the closed ones and redraws the changed ones', async () => {
    await open();
    const fire = marker('Incendio forestal');

    host.markers.set([
      { ...CABUERNIGA, label: '3', tone: 'red', name: 'Incendio forestal, IGP 3' },
    ]);
    await fixture.whenStable();

    expect(markers()).toHaveLength(1);
    expect(markers()[0].textContent).toBe('3');
    expect(markers()[0].classList).toContain('em-marker--red');
    // The same element, redrawn: a marker with the focus keeps it.
    expect(markers()[0]).toBe(fire);

    const moved = { ...CABUERNIGA, latitude: 43.3, label: '3', tone: 'red' as const };
    host.markers.set([{ ...moved, name: 'Incendio forestal, IGP 3' }]);
    await fixture.whenStable();
    expect(markers()).toHaveLength(1);
  });

  it('makes the highlighted incident stand out', async () => {
    await open((host) => host.highlighted.set('INC-2'));
    expect(marker('Incendio estructural').classList).toContain('em-marker--highlighted');

    host.highlighted.set('INC-1');
    await fixture.whenStable();

    expect(marker('Incendio estructural').classList).not.toContain('em-marker--highlighted');
    expect(marker('Incendio forestal').classList).toContain('em-marker--highlighted');
  });

  it('opens the card of a clicked marker and says which one it is', async () => {
    await open();

    marker('Incendio forestal').click();
    await fixture.whenStable();

    expect(host.selected).toEqual(['INC-1']);
    expect(card()?.textContent).toContain('Ficha de INC-1');

    marker('Incendio estructural').click();
    await fixture.whenStable();

    expect(element().querySelectorAll('.em-map__card')).toHaveLength(1);
    expect(card()?.textContent).toContain('Ficha de INC-2');
  });

  it('opens the card with the keyboard, takes the focus to it and gives it back', async () => {
    await open();
    const fire = marker('Incendio forestal');
    fire.focus();

    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    fire.dispatchEvent(enter);
    await fixture.whenStable();

    expect(enter.defaultPrevented).toBe(true);
    expect(document.activeElement?.textContent).toBe('Ver incidente');

    element().querySelector<HTMLElement>('.leaflet-popup-close-button')!.click();
    await fixture.whenStable();

    expect(card()).toBeNull();
    expect(document.activeElement).toBe(fire);
  });

  it('closes the card with Escape and gives the focus back to its marker', async () => {
    await open();
    const fire = marker('Incendio forestal');
    fire.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    await fixture.whenStable();

    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }),
    );
    expect(card()).not.toBeNull();
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await fixture.whenStable();

    expect(card()).toBeNull();
    expect(document.activeElement).toBe(fire);
  });

  it('ignores other keys on a marker', async () => {
    await open();

    marker('Incendio forestal').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'a', bubbles: true }),
    );
    await fixture.whenStable();

    expect(host.selected).toEqual([]);
  });

  it('only says which marker was selected when there is no card', async () => {
    await open((host) => host.withCard.set(false));

    marker('Incendio forestal').click();
    await fixture.whenStable();

    expect(host.selected).toEqual(['INC-1']);
    expect(card()).toBeNull();
  });

  it('gives the point of a click on the map only when choosing a point', async () => {
    await open();
    const click = () =>
      canvas().dispatchEvent(
        new MouseEvent('click', { bubbles: true, clientX: 400, clientY: 300 }),
      );

    click();
    expect(host.picked).toEqual([]);

    host.picking.set(true);
    await fixture.whenStable();
    click();

    expect(host.picked).toHaveLength(1);
    expect(host.picked[0].latitude).toBeCloseTo(43.125, 0);
    expect(host.picked[0].longitude).toBeCloseTo(-4, 0);
    expect(element().querySelector('em-incident-map')?.classList).toContain('em-map--picking');
  });

  it('starts on the given point, shows it and follows it', async () => {
    await open((host) => host.point.set({ latitude: 43.2259, longitude: -4.2911 }));

    expect(element().querySelector('.em-map__point')).not.toBeNull();

    host.point.set({ latitude: 43.3, longitude: -4 });
    await fixture.whenStable();
    expect(element().querySelectorAll('.em-map__point')).toHaveLength(1);

    host.point.set(undefined);
    await fixture.whenStable();
    expect(element().querySelector('.em-map__point')).toBeNull();
  });

  it('moves to a new point out of sight, and not to one in sight', async () => {
    await open((host) => host.point.set({ latitude: 43.2259, longitude: -4.2911 }));
    const setView = vi.spyOn(L.Map.prototype, 'setView');

    // A few metres away, as when the operator corrects it: the map stays where it is.
    host.point.set({ latitude: 43.226, longitude: -4.2912 });
    await fixture.whenStable();
    expect(setView).not.toHaveBeenCalled();

    // Another address, in Santander.
    host.point.set({ latitude: 43.4603, longitude: -3.811 });
    await fixture.whenStable();
    expect(setView).toHaveBeenCalledTimes(1);
    const [center, zoom] = setView.mock.calls[0];
    expect(L.latLng(center).equals([43.4603, -3.811])).toBe(true);
    expect(zoom).toBeGreaterThanOrEqual(13);
  });

  it('goes to each view it is given, as close as it says', async () => {
    const portal = { latitude: 43.4603, longitude: -3.811 };
    await open((host) => {
      host.point.set(portal);
      host.view.set({ center: portal, zoom: 18 });
    });
    const setView = vi.spyOn(L.Map.prototype, 'setView');

    // Corrected a few metres away: the view stays.
    host.point.set({ latitude: 43.4604, longitude: -3.8111 });
    await fixture.whenStable();
    expect(setView).not.toHaveBeenCalled();

    // Another address, a village this time.
    host.view.set({ center: { latitude: 43.2263, longitude: -4.3011 }, zoom: 14 });
    host.point.set({ latitude: 43.2263, longitude: -4.3011 });
    await fixture.whenStable();
    expect(setView).toHaveBeenCalledTimes(1);
    expect(setView.mock.calls[0][1]).toBe(14);
    expect(L.latLng(setView.mock.calls[0][0]).equals([43.2263, -4.3011])).toBe(true);
  });

  it('starts as close as its first view says', async () => {
    const setView = vi.spyOn(L.Map.prototype, 'setView');
    const portal = { latitude: 43.4603, longitude: -3.811 };

    await open((host) => {
      host.point.set(portal);
      host.view.set({ center: portal, zoom: 18 });
    });

    expect(setView.mock.calls.at(-1)?.[1]).toBe(18);
  });

  it('can be given the focus, as the place where a point is missing', async () => {
    await open();

    fixture.debugElement.query((node) => node.name === 'em-incident-map').componentInstance.focus();

    expect(document.activeElement).toBe(canvas());
  });

  it('says so when the base map does not load, and stops saying it when it does', async () => {
    await open();
    const tile = element().querySelector<HTMLImageElement>('img.leaflet-tile')!;

    tile.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(element().querySelector('.em-map__notice')?.textContent).toContain(
      'No se ha podido cargar el mapa base',
    );

    element().querySelector<HTMLImageElement>('img.leaflet-tile')!.dispatchEvent(new Event('load'));
    await fixture.whenStable();
    expect(element().querySelector('.em-map__notice')).toBeNull();
  });

  it('fits the map again when its box changes size, and stops watching it when removed', async () => {
    let resized: () => void = () => undefined;
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe = vi.fn();
        disconnect = disconnect;
      },
    );
    await open();

    expect(() => resized()).not.toThrow();
    fixture.destroy();

    expect(disconnect).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('removes the map with the page', async () => {
    await open();
    marker('Incendio forestal').click();
    await fixture.whenStable();

    fixture.destroy();

    expect(element().querySelector('.leaflet-pane')).toBeNull();
  });
});
