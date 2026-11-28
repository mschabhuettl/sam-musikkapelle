import { Component, APP_INITIALIZER, inject, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideOptimus } from '@openng/optimus-ui/config';
import Aura from '@openng/optimus-ui-themes/aura';
import { SheetForm } from './app/features/sheets/sheet-form';
import { AuthService } from './app/core/auth/auth.service';
import { TranslationService } from './app/core/translation.service';
@Component({
  selector: 'app-root', imports: [SheetForm],
  template: `<main style="padding:16px;max-width:1000px;margin:auto">
    <h1>Notenblatt hinzufügen</h1><app-sheet-form (saved)="saved.set($event.title ?? '')" />
    <output aria-label="Gespeichert">{{ saved() }}</output></main>`,
})
class VerifyApp { saved = signal(''); }
bootstrapApplication(VerifyApp, { providers: [
  provideHttpClient(), provideAnimationsAsync(),
  provideOptimus({ theme: { preset: Aura } }),
  { provide: AuthService, useValue: { canWrite: () => false, isAuthenticated: () => true, isAdmin: () => false } },
  { provide: APP_INITIALIZER, multi: true, useFactory: () => {
    const i18n = inject(TranslationService); return () => i18n.setLocale('de');
  } },
] });
