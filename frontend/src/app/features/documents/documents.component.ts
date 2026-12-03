import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  LucideAngularModule,
  CircleAlert,
  CircleCheck,
  Download,
  FileText,
  History,
  Inbox,
  LoaderCircle,
  RotateCw,
  Wand2,
} from 'lucide-angular';
import { EMPTY, Subject, catchError, startWith, switchMap, tap } from 'rxjs';
import { DocumentsApiService } from '../../core/documents/documents-api.service';
import { DocumentTemplate, GeneratedDocument } from '../../core/models/document.model';
import { SessionExpiredBannerComponent } from '../../core/session/session-expired-banner.component';
import { apiErrorMessage, fieldErrors } from '../../core/utils/api-error';
import { amountValidator } from '../../core/utils/amount.validator';
import { saveBlob } from '../../core/utils/download';
import {
  amountInputValue,
  formatVariableValue,
  isAmountVariable,
  isDateVariable,
  parseAmount,
  variableLabel,
} from '../../core/utils/template-variables';

type ValuesForm = FormGroup<Record<string, FormControl<string>>>;

@Component({
  selector: 'app-documents',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, LucideAngularModule, SessionExpiredBannerComponent],
  templateUrl: './documents.component.html',
})
export class DocumentsComponent implements OnInit {
  private api = inject(DocumentsApiService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  readonly icons = {
    CircleAlert,
    CircleCheck,
    Download,
    FileText,
    History,
    Inbox,
    LoaderCircle,
    RotateCw,
    Wand2,
  };

  readonly variableLabel = variableLabel;
  readonly isDateVariable = isDateVariable;
  readonly isAmountVariable = isAmountVariable;

  templates = signal<DocumentTemplate[]>([]);
  templatesLoading = signal(true);
  templatesError = signal<string | null>(null);

  templateControl = new FormControl<number | null>(null);
  private selectedId = toSignal(this.templateControl.valueChanges, { initialValue: null });
  selected = computed(() => this.templates().find((t) => t.id === this.selectedId()) ?? null);

  valuesForm = signal<ValuesForm>(new FormGroup({}));
  private formValues = signal<Record<string, string>>({});
  preview = computed(() => this.renderPreview(this.selected(), this.formValues()));

  generating = signal(false);
  generateError = signal<string | null>(null);
  lastGenerated = signal<GeneratedDocument | null>(null);

  history = signal<GeneratedDocument[]>([]);
  historyTotal = signal(0);
  historyPage = signal(1);
  historyHasNext = signal(false);
  historyLoading = signal(true);
  historyError = signal<string | null>(null);
  historyFilter = new FormControl<number | null>(null);
  downloadingId = signal<number | null>(null);
  downloadError = signal<string | null>(null);

  private historyReload$ = new Subject<void>();

  ngOnInit(): void {
    this.loadTemplates();
    this.watchSelection();
    this.watchHistory();
  }

  /** Charge modèles + présélection ?template=. */
  loadTemplates(): void {
    this.templatesLoading.set(true);
    this.templatesError.set(null);
    this.api.listAllTemplates().subscribe({
      next: (templates) => {
        this.templates.set(templates);
        this.templatesLoading.set(false);
        const requested = Number(this.route.snapshot.queryParamMap.get('template'));
        if (requested && templates.some((t) => t.id === requested)) {
          this.templateControl.setValue(requested);
        } else if (requested) {
          this.templatesError.set("Le modèle demandé est introuvable dans votre organisation.");
        }
      },
      error: (err) => {
        this.templatesLoading.set(false);
        this.templatesError.set(apiErrorMessage(err, 'Impossible de charger les modèles.'));
      },
    });
  }

  /** Nouveau formulaire à chaque changement de modèle. */
  private watchSelection(): void {
    this.templateControl.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((id) => {
      const template = this.templates().find((t) => t.id === id) ?? null;
      this.buildForm(template);
      this.generateError.set(null);
      this.lastGenerated.set(null);
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { template: id ?? null },
        replaceUrl: true,
      });
    });
  }

  /** Un champ obligatoire par variable. */
  private buildForm(template: DocumentTemplate | null): void {
    const controls: Record<string, FormControl<string>> = {};
    for (const name of template?.variables ?? []) {
      const validators = [Validators.required, Validators.maxLength(2000)];
      if (isAmountVariable(name)) validators.push(amountValidator);
      controls[name] = new FormControl('', { nonNullable: true, validators });
    }
    const form: ValuesForm = new FormGroup(controls);
    form.valueChanges
      .pipe(startWith(form.getRawValue()), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.formValues.set(form.getRawValue()));
    this.valuesForm.set(form);
  }

  /** Aperçu du texte, [variable] si vide. */
  private renderPreview(template: DocumentTemplate | null, values: Record<string, string>): string {
    if (!template) return '';
    return template.content.replace(/\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g, (_, name: string) =>
      values[name]?.trim() ? formatVariableValue(name, values[name]) : `[${name}]`
    );
  }

  /** Génère, télécharge, rafraîchit historique. */
  generate(): void {
    const template = this.selected();
    const form = this.valuesForm();
    if (!template) return;
    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }
    this.generating.set(true);
    this.generateError.set(null);
    this.lastGenerated.set(null);

    this.api.generate(template.id, form.getRawValue()).subscribe({
      next: (document) => {
        this.generating.set(false);
        this.lastGenerated.set(document);
        this.download(document);
        if (this.historyFilter.value === null || this.historyFilter.value === template.id) {
          this.goToHistoryPage(1);
        } else {
          this.historyFilter.setValue(null);
        }
      },
      error: (err) => {
        this.generating.set(false);
        const errors = fieldErrors(err, 'values');
        Object.entries(errors).forEach(([name, message]) => {
          const control = form.controls[name];
          control?.setErrors({ server: message });
          control?.markAsTouched();
        });
        this.generateError.set(
          Object.keys(errors).length
            ? 'Certaines valeurs sont invalides. Corrigez les champs signalés.'
            : apiErrorMessage(err, 'La génération du document a échoué.')
        );
      },
    });
  }

  /** Message d'erreur du champ. */
  fieldError(name: string): string | null {
    const control = this.valuesForm().controls[name];
    if (!control?.touched || control.valid) return null;
    if (control.hasError('required')) return 'Ce champ est obligatoire.';
    if (control.hasError('maxlength')) return '2000 caractères maximum.';
    if (control.hasError('amount')) return 'Montant invalide : deux décimales maximum (ex. 1500,50).';
    if (control.hasError('positive')) return 'Le montant ne peut pas être négatif.';
    return control.getError('server') ?? null;
  }

  /** Montant à 2 décimales en sortie de champ. */
  normalizeAmount(name: string): void {
    const control = this.valuesForm().controls[name];
    const amount = control ? parseAmount(control.value) : null;
    if (control && amount !== null) control.setValue(amountInputValue(amount));
  }

  /** Recharge historique (page, filtre). */
  private watchHistory(): void {
    this.historyReload$
      .pipe(
        tap(() => {
          this.historyLoading.set(true);
          this.historyError.set(null);
        }),
        switchMap(() =>
          this.api.history({ page: this.historyPage(), template: this.historyFilter.value }).pipe(
            catchError((err) => {
              this.historyLoading.set(false);
              this.historyError.set(apiErrorMessage(err, "Impossible de charger l'historique."));
              return EMPTY;
            })
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((res) => {
        this.history.set(res.results);
        this.historyTotal.set(res.count);
        this.historyHasNext.set(!!res.next);
        this.historyLoading.set(false);
      });

    this.historyFilter.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.goToHistoryPage(1));

    this.goToHistoryPage(1);
  }

  goToHistoryPage(page: number): void {
    this.historyPage.set(page);
    this.historyReload$.next();
  }

  /** Télécharge le PDF. */
  download(document: GeneratedDocument): void {
    this.downloadingId.set(document.id);
    this.downloadError.set(null);
    this.api.download(document).subscribe({
      next: (blob) => {
        this.downloadingId.set(null);
        saveBlob(blob, document.file_name);
      },
      error: (err) => {
        this.downloadingId.set(null);
        this.downloadError.set(apiErrorMessage(err, 'Le téléchargement a échoué.'));
      },
    });
  }

  /** Résumé des valeurs. */
  valuesSummary(document: GeneratedDocument): string {
    return Object.entries(document.values)
      .map(([name, value]) => `${variableLabel(name)} : ${value}`)
      .join(' · ');
  }
}
