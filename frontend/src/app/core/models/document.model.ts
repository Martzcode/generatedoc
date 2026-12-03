export interface DocumentTemplate {
  id: number;
  name: string;
  category: string;
  content: string;
  variables: string[];
  owner_name: string | null;
  created_at: string;
  updated_at: string;
}

export type DocumentTemplatePayload = Pick<DocumentTemplate, 'name' | 'category' | 'content'>;

export interface GeneratedDocument {
  id: number;
  template: number | null;
  template_name: string;
  generated_by_name: string | null;
  values: Record<string, string>;
  file_name: string;
  download_url: string;
  created_at: string;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}
