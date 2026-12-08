// ============================================================
// Search research — response / request models
// ตรงกับ response ของ API ค้นหาผลงาน ("สรุปผลงานตามสาขา OECD")
// ============================================================

export type ResearchType = 'ARTICLE' | 'PROJECT' | 'INNOVATION';

export interface SummaryBySubjectResponse {
  result: number;
  message: string;
  data: SummaryBySubjectData;
}

export interface SummaryBySubjectData {
  total: number;
  graph: SubjectGraphItem[];
  result: ResearchItem[];
}

/** 1 แท่ง/ชิ้นในกราฟสาขา OECD */
export interface SubjectGraphItem {
  oecd_id: number;
  oecd_name: string;
  main_oecd_id: number;
  main_oecd_name: string;
  count: number;
  percent: number;
  /** @deprecated รูปแบบเดิม (subject area) — API ปัจจุบันใช้ oecd_id */
  subject_area_id?: number;
}

export interface ResearchItem {
  id: number;
  code: string;
  research_code?: string;
  type: ResearchType;
  research_type?: ResearchType;
  lang_type?: string | null;
  article_type?: string | null;
  title_th: string;
  title_en: string | null;
  year: number;
  published_date?: string | null;
  status?: string | null;
  abstract?: string | null;
  abstract_en?: string | null;
  image?: string | null;
  image_url: string | null;
  research_count_number?: number | null;

  own: Owner | null;
  internal_members?: InternalMember[];
  external_members?: ExternalMember[];

  funding: Funding;
  funding_id?: number | null;
  funding_name?: string | null;
  source_funds?: string | null;

  oecd?: ResearchOecd[];
  /** @deprecated รูปแบบเดิม — API ปัจจุบันใช้ oecd */
  subject_area?: SubjectArea[];

  project_detail?: Record<string, any> | null;
  article_detail?: Record<string, any> | null;
  innovation_detail?: Record<string, any> | null;
  article_published?: any;
  call_other?: any;

  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface SubjectArea {
  id: number;
  name_en: string;
}

/** เจ้าของผลงาน */
export interface Owner {
  user_id: number;
  name: string;
  role: string;
  /** คณะ / หน่วยงานของเจ้าของผลงาน (เพิ่มใหม่) */
  organization?: string | null;
}

/** ผู้ร่วมงานภายใน (บุคลากร มนพ.) */
export interface InternalMember {
  user_id: number;
  no: number;
  role: string;
  prefix_th?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  name?: string | null;
  organization?: string | null;
}

/** ผู้ร่วมงานภายนอก */
export interface ExternalMember {
  no?: number;
  role?: string | null;
  prefix_th?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  name?: string | null;
  organization?: string | null;
}

/** สาขา OECD ของผลงาน (ระดับย่อย + ลูก) */
export interface ResearchOecd {
  id: number;
  name_th: string;
  main_oecd_id: number;
  main_oecd_name: string;
  code?: string;
  oecd_full?: OecdFullNode[];
}

export interface OecdFullNode {
  id: number;
  parent_id: number | null;
  code: string;
  name_th: string;
  parent?: OecdFullNode | null;
}

export interface Funding {
  funding_id: number | null;
  funding_name: string | null;
  source_funds: string | null;
}

export interface SearchResearchRequest {
  q?: string;
  org_id?: number;
  oecd_id?: number;
  article_type?: string;
  db_type?: string;
  con_type?: string;
  funding?: string;
  funding_id?: number;
  subject_area_id?: number;
  type?: ResearchType;
  year?: number;
  per_page?: number;
  date_from?: string;
  date_to?: string;
}