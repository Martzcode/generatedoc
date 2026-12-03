import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, catchError, expand, reduce, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  DocumentTemplate,
  DocumentTemplatePayload,
  GeneratedDocument,
  Paginated,
} from '../models/document.model';
import { SessionExpiryService } from '../session/session-expiry.service';

export interface HistoryQuery {
  page?: number;
  template?: number | null;
}

@Injectable({ providedIn: 'root' })
export class DocumentsApiService {
  private http = inject(HttpClient);
  private session = inject(SessionExpiryService);
  private baseUrl = `${environment.apiUrl}/documents`;

  /** Modèles de l'organisation, recherche optionnelle. */
  listTemplates(search = '', page = 1): Observable<Paginated<DocumentTemplate>> {
    let params = new HttpParams().set('page', page);
    if (search) params = params.set('search', search);
    return this.watch(this.http.get<Paginated<DocumentTemplate>>(`${this.baseUrl}/templates/`, { params }));
  }

  /** Tous les modèles (toutes les pages). */
  listAllTemplates(): Observable<DocumentTemplate[]> {
    return this.listTemplates('', 1).pipe(
      expand((res, index) => (res.next ? this.listTemplates('', index + 2) : EMPTY)),
      reduce((all, res) => [...all, ...res.results], [] as DocumentTemplate[])
    );
  }

  getTemplate(id: number): Observable<DocumentTemplate> {
    return this.watch(this.http.get<DocumentTemplate>(`${this.baseUrl}/templates/${id}/`));
  }

  createTemplate(payload: DocumentTemplatePayload): Observable<DocumentTemplate> {
    return this.watch(this.http.post<DocumentTemplate>(`${this.baseUrl}/templates/`, payload));
  }

  updateTemplate(id: number, payload: DocumentTemplatePayload): Observable<DocumentTemplate> {
    return this.watch(this.http.put<DocumentTemplate>(`${this.baseUrl}/templates/${id}/`, payload));
  }

  deleteTemplate(id: number): Observable<void> {
    return this.watch(this.http.delete<void>(`${this.baseUrl}/templates/${id}/`));
  }

  /** Génère PDF depuis modèle + valeurs. */
  generate(templateId: number, values: Record<string, string>): Observable<GeneratedDocument> {
    return this.watch(
      this.http.post<GeneratedDocument>(`${this.baseUrl}/templates/${templateId}/generate/`, { values })
    );
  }

  /** Historique paginé. */
  history(query: HistoryQuery = {}): Observable<Paginated<GeneratedDocument>> {
    let params = new HttpParams().set('page', query.page ?? 1);
    if (query.template) params = params.set('template', query.template);
    return this.watch(this.http.get<Paginated<GeneratedDocument>>(`${this.baseUrl}/generated/`, { params }));
  }

  /** PDF d'un document. */
  download(document: GeneratedDocument): Observable<Blob> {
    return this.watch(this.http.get(document.download_url, { responseType: 'blob' }));
  }

  /** 401 = session expirée, erreur relayée. */
  private watch<T>(request: Observable<T>): Observable<T> {
    return request.pipe(
      catchError((error) => {
        if (error instanceof HttpErrorResponse && error.status === 401) this.session.expire();
        return throwError(() => error);
      })
    );
  }
}
