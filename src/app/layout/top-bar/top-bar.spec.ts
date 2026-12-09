import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { TopBar } from './top-bar';

@Component({ template: '' })
class Blank {}

describe('TopBar', () => {
  let fixture: ComponentFixture<TopBar>;
  let router: Router;

  const element = () => fixture.nativeElement as HTMLElement;
  const sectionLinks = () =>
    Array.from(element().querySelectorAll<HTMLAnchorElement>('nav[aria-label="Principal"] a'));
  const currentLinks = () => sectionLinks().filter((link) => link.hasAttribute('aria-current'));
  const newReportLink = () =>
    Array.from(element().querySelectorAll('a')).find(
      (link) => link.textContent?.trim() === 'Nuevo aviso',
    );

  async function navigateTo(url: string) {
    await router.navigateByUrl(url);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'situacion', component: Blank },
          {
            path: 'incidentes',
            children: [
              { path: '', component: Blank },
              { path: 'nuevo', component: Blank },
            ],
          },
          { path: 'recursos', component: Blank },
          { path: 'otra', component: Blank },
        ]),
      ],
    });
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(TopBar);
    await fixture.whenStable();
  });

  it('shows the application name', () => {
    expect(element().querySelector('.brand')?.textContent?.trim()).toBe('Emergencias Cantabria');
  });

  it('links to the three sections in order', () => {
    expect(sectionLinks().map((link) => link.textContent?.trim())).toEqual([
      'Situación',
      'Incidentes',
      'Recursos',
    ]);
    expect(sectionLinks().map((link) => link.getAttribute('href'))).toEqual([
      '/situacion',
      '/incidentes',
      '/recursos',
    ]);
  });

  it.each([
    ['/situacion', 'Situación'],
    ['/incidentes', 'Incidentes'],
    ['/recursos', 'Recursos'],
  ])('marks only the current section at %s', async (url, label) => {
    await navigateTo(url);

    expect(currentLinks()).toHaveLength(1);
    expect(currentLinks()[0].textContent?.trim()).toBe(label);
    expect(currentLinks()[0].getAttribute('aria-current')).toBe('page');
    expect(currentLinks()[0].classList).toContain('active');
  });

  it('keeps Incidentes marked on its child pages', async () => {
    await navigateTo('/incidentes/nuevo');

    expect(currentLinks().map((link) => link.textContent?.trim())).toEqual(['Incidentes']);
  });

  it('marks no section on a page outside them', async () => {
    await navigateTo('/otra');

    expect(currentLinks()).toHaveLength(0);
  });

  it('has a Nuevo aviso link to the new incident form', () => {
    expect(newReportLink()?.getAttribute('href')).toBe('/incidentes/nuevo');
  });

  it('opens the new incident form when Nuevo aviso is clicked', async () => {
    newReportLink()?.click();
    await fixture.whenStable();

    expect(router.url).toBe('/incidentes/nuevo');
  });
});
