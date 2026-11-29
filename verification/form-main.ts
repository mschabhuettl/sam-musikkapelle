import { Component, APP_INITIALIZER, inject, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter } from '@angular/router';
import { provideOptimus } from '@openng/optimus-ui/config';
import { MessageService } from '@openng/optimus-ui/api';
import Aura from '@openng/optimus-ui-themes/aura';
import { SheetForm } from './app/features/sheets/sheet-form';
import { CollectionSheets } from './app/features/collections/collection-sheets';
import { AuthService } from './app/core/auth/auth.service';
import { TranslationService } from './app/core/translation.service';
@Component({
  selector: 'app-root', imports: [SheetForm, CollectionSheets],
  template: `<main style="padding:16px;max-width:1000px;margin:auto">
    @if (collectionView) {
      <h1>Konzertprogramm</h1><app-collection-sheets collectionId="test-collection" />
    } @else {
      <h1>Notenblatt hinzufügen</h1><app-sheet-form (saved)="saved.set($event.title ?? '')" />
      <output aria-label="Gespeichert">{{ saved() }}</output>
    }</main>`,
})
class VerifyApp {
  saved = signal('');
  collectionView = new URLSearchParams(location.search).get('view') === 'collection';
}
bootstrapApplication(VerifyApp, { providers: [
  provideHttpClient(), provideAnimationsAsync(), provideRouter([]), MessageService,
  provideOptimus({ theme: { preset: Aura } }),
  { provide: AuthService, useValue: {
    canWrite: () => new URLSearchParams(location.search).get('write') === 'true',
    isAuthenticated: () => true, isAdmin: () => false,
  } },
  { provide: APP_INITIALIZER, multi: true, useFactory: () => {
    const i18n = inject(TranslationService); return () => i18n.setLocale('de');
  } },
] });
