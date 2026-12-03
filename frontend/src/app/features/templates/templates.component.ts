import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  LucideAngularModule,
  CircleAlert,
  CircleCheck,
  FileText,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wand2,
} from 'lucide-angular';
import { EMPTY, Subject, catchError, debounceTime, distinctUntilChanged, switchMap, tap } from 'rxjs';
import { DocumentsApiService } from '../../core/documents/documents-api.service';
import { DocumentTemplate } from '../../core/models/document.model';
import { SessionExpiredBannerComponent } from '../../core/session/session-expired-banner.component';
import { apiErrorMessage } from '../../core/utils/api-error';
import { TemplateEditorComponent } from './template-editor.component';

@Component({
  selector: 'app-templates',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    TemplateEditorComponent,
    LucideAngularModule,
    SessionExpiredBannerComponent,
  ],
  templateUrl: './templates.component.html',
})
export class TemplatesComponent implements OnInit {
  private api = inject(DocumentsApiService);
  private destroyRef = inject(DestroyRef);

  readonly icons = {
    CircleAlert,
    CircleCheck,
    FileText,
    LoaderCircle,
    Pencil,
    Plus,
    Search,
    Trash2,
    Wand2,
  };

  search = new FormControl('', { nonNullable: true });
  templates = signal<DocumentTemplate[]>([]);
  total = signal(0);
  page = signal(1);
  hasNext = signal(false);
  loading = signal(true);
  error = signal<string | null>(null);
  notice = signal<string | null>(null);
  editing = signal<DocumentTemplate | null>(null);
  deletingId = signal<number | null>(null);

  private reload$ = new Subject<void>();

  /** Charge liste (recherche, rechargement). */
  ngOnInit(): void {
    this.reload$
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.error.set(null);
        }),
        switchMap(() =>
          this.api.listTemplates(this.search.value.trim(), this.page()).pipe(
            catchError((err) => {
              this.loading.set(false);
              this.error.set(apiErrorMessage(err, 'Impossible de charger les modèles.'));
              return EMPTY;
            })
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((res) => {
        this.templates.set(res.results);
        this.total.set(res.count);
        this.hasNext.set(!!res.next);
        this.loading.set(false);
      });

    this.search.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.goToPage(1));

    this.reload();
  }

  reload(): void {
    this.reload$.next();
  }

  goToPage(page: number): void {
    this.page.set(page);
    this.reload();
  }

  /** Ouvre dans l'éditeur. */
  edit(template: DocumentTemplate): void {
    this.notice.set(null);
    this.editing.set(template);
    document.getElementById('template-editor')?.scrollIntoView({ behavior: 'smooth' });
  }

  /** Éditeur en mode création. */
  createNew(): void {
    this.notice.set(null);
    this.editing.set(null);
  }

  /** Rafraîchit après enregistrement. */
  onSaved(template: DocumentTemplate): void {
    const created = this.editing() === null;
    const action = created ? 'créé' : 'mis à jour';
    this.notice.set(`Modèle « ${template.name} » ${action}.`);
    this.editing.set(created ? null : template);
    this.reload();
  }

  /** Supprime après confirmation. */
  remove(template: DocumentTemplate): void {
    const confirmed = window.confirm(
      `Supprimer le modèle « ${template.name} » ? Les documents déjà générés restent dans l'historique.`
    );
    if (!confirmed) return;

    this.deletingId.set(template.id);
    this.api.deleteTemplate(template.id).subscribe({
      next: () => {
        this.deletingId.set(null);
        if (this.editing()?.id === template.id) this.editing.set(null);
        this.notice.set(`Modèle « ${template.name} » supprimé.`);
        if (this.templates().length === 1 && this.page() > 1) this.page.update((p) => p - 1);
        this.reload();
      },
      error: (err) => {
        this.deletingId.set(null);
        this.error.set(apiErrorMessage(err, 'La suppression a échoué.'));
      },
    });
  }
}
