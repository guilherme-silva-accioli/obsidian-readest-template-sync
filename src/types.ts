export type AnnotationLinkType = 'app' | 'web';
export type LinkModeSetting = 'readest' | 'app' | 'web';
export type GroupByMode = 'page' | 'flat';

export interface ReadestNoteExportConfig {
  customTemplate?: string;
  useCustomTemplate?: boolean;
  linkType?: AnnotationLinkType;
  excludedColors?: string[];
  excludedStyles?: string[];
  includeCoverImage?: boolean;
}

export interface ReadestSettingsFile {
  localBooksDir?: string;
  globalViewSettings?: {
    noteExportConfig?: ReadestNoteExportConfig;
  };
}

export interface ReadestBookMetadata {
  title?: string;
  author?: string;
  publisher?: string;
  language?: string;
  description?: string;
  identifier?: string;
}

export interface ReadestLibraryEntry {
  hash: string;
  metaHash?: string;
  title?: string;
  sourceTitle?: string;
  author?: string;
  format?: string;
  createdAt?: number;
  updatedAt?: number;
  deletedAt?: number | null;
  progress?: [number, number];
  metadata?: ReadestBookMetadata;
}

export interface ReadestBookNote {
  id: string;
  bookHash?: string;
  metaHash?: string;
  type?: string; // 'annotation' | 'ink' | 'bookmark' | 'excerpt'
  cfi?: string;
  page?: number;
  text?: string;
  note?: string;
  style?: string | null;
  color?: string | null;
  createdAt?: number;
  updatedAt?: number;
  deletedAt?: number | null;
}

export interface ReadestBookConfig {
  booknotes?: ReadestBookNote[];
  updatedAt?: number;
}

export interface TemplateAnnotation {
  id: string;
  cfi: string;
  bookHash: string;
  link: string;
  webLink: string;
  appLink: string;
  text: string;
  context: string;
  note: string;
  style: string;
  color: string;
  page: number | string;
  timestamp: number;
}

export interface TemplateChapter {
  title: string;
  annotations: TemplateAnnotation[];
}

export interface NoteTemplateData {
  title: string;
  author: string;
  exportDate: number;
  coverImageUrl: string;
  bookHash: string;
  chapters: TemplateChapter[];
}

export interface LoadedReadestBook {
  hash: string;
  title: string;
  author: string;
  format: string;
  coverDiskPath: string | null;
  annotations: ReadestBookNote[];
  updatedAt: number;
}

export interface ReadestTemplateSyncSettings {
  readestDataDir: string;
  outputFolder: string;
  copyCovers: boolean;
  coverFolder: string;
  useReadestTemplate: boolean;
  overrideTemplate: string;
  linkMode: LinkModeSetting;
  groupBy: GroupByMode;
  skipEmptyBooks: boolean;
  preserveManualEdits: boolean;
  syncOnStartup: boolean;
  autoSyncIntervalMinutes: number;
}

export const FALLBACK_DEFAULT_TEMPLATE = `{%- set a = (author or "") | replace(";", ",") | replace(" and ", ",") -%}
{%- set first_author = a.split(",")[0] | trim | replace('"', "'") -%}
{%- set cat_map = { green: "important", blue: "question", red: "disagree", violet: "tldr" } -%}
{%- set callout_map = { green: "tip", blue: "question", red: "failure", violet: "abstract" } -%}
---
Title: "{{ (title or "") | replace('"', "'") }}"
tags:
  - literature/unfiled
author: {% if first_author %}"[[{{ first_author }}]]"{% endif %}
cover: {% if coverImageUrl %}{% if "http" in coverImageUrl %}"{{ coverImageUrl }}"{% else %}"[[{{ coverImageUrl }}]]"{% endif %}{% endif %}
Year:
type:
date: {{ exportDate | date('%Y-%m-%d') }}
summary:
keywords:
---

{% if coverImageUrl -%}
![book-cover]({{ coverImageUrl }})

{% endif -%}
> [!abstract]- Metadata
> - Author: {% if author %}[[{{ author }}]]{% endif %}
> - Full Title: {{ title }}
> - Exported: {{ exportDate | date('%Y-%m-%d') }}
> - Source: #readest

{% for chapter in chapters -%}
### {{ chapter.title }}

{% for annotation in chapter.annotations -%}
{%- set col = (annotation.color or "") | lower -%}
{%- set cat = cat_map[col] or "note" -%}
{%- set callout = callout_map[col] or "note" -%}
{%- set txt = (annotation.text or "") | trim -%}
{%- set kind = "highlight" -%}
{%- if not txt -%}{%- set kind = "note" -%}{%- endif -%}
{%- if "![" in txt -%}{%- set kind = "image" -%}{%- endif -%}
{%- set href = annotation.link or annotation.appLink -%}
> [!{{ callout }}]+ **{{ cat }} - {{ kind }}{% if annotation.timestamp %} - {{ annotation.timestamp | date('%b %d, %Y') }}{% endif %}**
{%- if href %}
> **Link:** [Open in Readest]({{ href }})
{%- endif %}
{%- if txt %}
> **Content:** {{ annotation.text }}
{%- endif %}
{%- if chapter.title or annotation.page %}
> **Location:** {% if chapter.title %}{{ chapter.title }}{% endif %}{% if chapter.title and annotation.page %} · {% endif %}{% if annotation.page %}p. {{ annotation.page }}{% endif %}
{%- endif %}
{%- if annotation.note %}
> **Note:** {{ annotation.note }}
{%- endif %}

{% endfor -%}
{% endfor -%}`;

export const DEFAULT_SETTINGS: ReadestTemplateSyncSettings = {
  readestDataDir: '',
  outputFolder: 'Readest',
  copyCovers: true,
  coverFolder: 'Attachments/ReadestCovers',
  useReadestTemplate: true,
  overrideTemplate: FALLBACK_DEFAULT_TEMPLATE,
  linkMode: 'readest',
  groupBy: 'page',
  skipEmptyBooks: true,
  preserveManualEdits: true,
  syncOnStartup: false,
  autoSyncIntervalMinutes: 0,
};
