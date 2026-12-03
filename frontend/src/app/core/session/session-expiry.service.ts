import { Injectable, inject, signal } from '@angular/core';
import { AuthService } from '../auth/auth.service';

const REDIRECT_DELAY_MS = 5000;

@Injectable({ providedIn: 'root' })
export class SessionExpiryService {
  private auth = inject(AuthService);
  private timer: ReturnType<typeof setTimeout> | null = null;

  expired = signal(false);

  /** Avertit puis déconnecte après 5 s. */
  expire(): void {
    if (this.expired()) return;
    this.expired.set(true);
    this.timer = setTimeout(() => this.reconnect(), REDIRECT_DELAY_MS);
  }

  /** Déconnexion immédiate. */
  reconnect(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.expired.set(false);
    this.auth.logout();
  }
}
