import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  LucideAngularModule,
  Braces,
  CircleAlert,
  LoaderCircle,
  Save,
  X,
} from 'lucide-angular';
import { DocumentsApiService } from '../../core/documents/documents-api.service';
import { DocumentTemplate } from '../../core/models/document.model';
import { apiErrorMessage, fieldErrors } from '../../core/utils/api-error';
import { VARIABLE_NAME_PATTERN, extractVariables } from '../../core/utils/template-variables';

@Component({
  selector: 'app-template-editor',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, LucideAngularModule],
  templateUrl: './template-editor.component.html',
})
export class TemplateEditorComponent implements OnChanges {
  @Input() template: DocumentTemplate | null = null;
  @Output() saved = new EventEmitter<DocumentTemplate>();
  @Output() cancelled = new EventEmitter<void>();
  @ViewChild('contentArea') contentArea?: ElementRef<HTMLTextAreaElement>;

  private api = inject(DocumentsApiService);
  private fb = inject(FormBuilder);

  readonly icons = { Braces, CircleAlert, LoaderCircle, Save, X };

  form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(255)]],
    category: ['', Validators.maxLength(100)],
    content: ['', Validators.required],
  });
  variableName = this.fb.nonNullable.control('', Validators.pattern(VARIABLE_NAME_PATTERN));

  saving = signal(false);
  error = signal<string | null>(null);
  serverErrors = signal<Record<string, string>>({});

  private content = toSignal(this.form.controls.content.valueChanges, { initialValue: '' });
  variables = computed(() => extractVariables(this.content()));

  ngOnChanges(): void {
    this.resetForm();
  }

  /** Remplit ou vide le formulaire. */
  private resetForm(): void {
    this.form.reset({
      name: this.template?.name ?? '',
      category: this.template?.category ?? '',
      content: this.template?.content ?? '',
    });
    this.variableName.reset();
    this.error.set(null);
    this.serverErrors.set({});
  }

  /** Insère {{ nom }} au curseur. */
  insertVariable(name = this.variableName.value.trim()): void {
    if (!name || !VARIABLE_NAME_PATTERN.test(name)) {
      this.variableName.markAsTouched();
      return;
    }
    const area = this.contentArea?.nativeElement;
    const control = this.form.controls.content;
    const value = control.value;
    const start = area?.selectionStart ?? value.length;
    const end = area?.selectionEnd ?? value.length;
    const token = `{{ ${name} }}`;

    control.setValue(value.slice(0, start) + token + value.slice(end));
    control.markAsDirty();
    this.variableName.reset();

    const caret = start + token.length;
    requestAnimationFrame(() => {
      area?.focus();
      area?.setSelectionRange(caret, caret);
    });
  }

  /** Crée ou modifie le modèle. */
  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.serverErrors.set({});

    const payload = this.form.getRawValue();
    const request = this.template
      ? this.api.updateTemplate(this.template.id, payload)
      : this.api.createTemplate(payload);

    request.subscribe({
      next: (template) => {
        this.saving.set(false);
        if (this.template) this.form.markAsPristine();
        else this.resetForm();
        this.saved.emit(template);
      },
      error: (err) => {
        this.saving.set(false);
        this.serverErrors.set(fieldErrors(err));
        this.error.set(apiErrorMessage(err, "Le modèle n'a pas pu être enregistré."));
      },
    });
  }

  /** Message d'erreur du champ. */
  fieldError(field: 'name' | 'category' | 'content'): string | null {
    const control = this.form.controls[field];
    if (control.touched && control.hasError('required')) return 'Ce champ est obligatoire.';
    if (control.touched && control.hasError('maxlength')) return 'Texte trop long.';
    return this.serverErrors()[field] ?? null;
  }
}
