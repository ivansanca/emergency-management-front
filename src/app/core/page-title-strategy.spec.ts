import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, TitleStrategy } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PageTitleStrategy } from './page-title-strategy';

@Component({ template: '' })
class Blank {}

describe('PageTitleStrategy', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'titulada', title: 'Situación', component: Blank },
          { path: 'sin-titulo', component: Blank },
        ]),
        { provide: TitleStrategy, useClass: PageTitleStrategy },
      ],
    });
  });

  it('adds the application name after the page title', async () => {
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/titulada');

    expect(TestBed.inject(Title).getTitle()).toBe('Situación · Emergencias Cantabria');
  });

  it('uses only the application name when the route has no title', async () => {
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/sin-titulo');

    expect(TestBed.inject(Title).getTitle()).toBe('Emergencias Cantabria');
  });
});
