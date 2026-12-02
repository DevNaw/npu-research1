// src/app/models/duplicate-check.model.ts

export type ResearchTypeApi = 'PROJECT' | 'ARTICLE' | 'INNOVATION';

export interface DuplicateCheckRequest {
  research_type: ResearchTypeApi;
  title_th?: string;
  title_en?: string;
  /** id ของผลงานที่กำลังแก้ไข — ส่งเฉพาะตอนแก้ไข เพื่อไม่ให้นับว่าซ้ำกับตัวเอง */
  exclude_id?: number;
}

export interface DuplicateResearchOwner {
  user_id: number;
  name: string;
  role: string;
}

export interface DuplicateResearchItem {
  id: number;
  research_type: ResearchTypeApi;
  research_code: string | null;
  title_th: string | null;
  title_en: string | null;
  year: number | null;
  published_date: string | null;
  article_published: string | null;
  same_type: boolean;
  own: DuplicateResearchOwner | null;
}

export interface DuplicateCheckData {
  is_duplicate: boolean;
  is_same_type_duplicate: boolean;
  can_create: boolean;
  total: number;
  same_type_total: number;
  result: DuplicateResearchItem[];
}

export interface DuplicateCheckResponse {
  result: number;
  message: string;
  data: DuplicateCheckData;
}