import { Component, inject } from '@angular/core';
import { CircleAlert, LogIn, LucideAngularModule } from 'lucide-angular';
import { SessionExpiryService } from './session-expiry.service';

@Component({
  selector: 'app-session-expired-banner',
  standalone: true,
  imports: [LucideAngularModule],
  template: `
    @if (session.expired()) {
      <div
        class="flex flex-wrap items-center justify-between gap-3 rounded-md bg-red-50 px-4 py-3 text-sm text-brand-danger ring-1 ring-red-200"
        role="alert"
      >
        <span class="flex items-center gap-2">
          <lucide-icon [img]="icons.CircleAlert" [size]="16"></lucide-icon>
          Votre session a expiré. Redirection vers la page de connexion…
        </span>
        <button type="button" class="btn btn-primary btn-sm inline-flex items-center gap-1" (click)="session.reconnect()">
          <lucide-icon [img]="icons.LogIn" [size]="14"></lucide-icon> Se reconnecter
        </button>
      </div>
    }
  `,
})
export class SessionExpiredBannerComponent {
  readonly session = inject(SessionExpiryService);
  readonly icons = { CircleAlert, LogIn };
}
