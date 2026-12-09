// ============================================================
// สถิติจำนวนนักวิจัยจำแนกตามหน่วยงาน — response model
// ตรงกับ API: { result, message: "สถิติจำนวนนักวิจัยจำแนกตามหน่วยงาน", data: { result: [...] } }
// ============================================================

export interface ResearcherStatisticsResponse {
    result: number;
    message: string;
    data: {
      result: OrgResearcherStat[];
    };
  }
  
  /** 1 แถว = 1 หน่วยงาน (ตัวเลขทุกช่องเป็นจำนวน "คน") */
  export interface OrgResearcherStat {
    /** null = ไม่ระบุหน่วยงาน */
    organization_id: number | null;
    organization_name: string;
    /** นักวิจัยที่มีโครงการวิจัย (คน) */
    project_count: number;
    /** นักวิจัยที่มีบทความ / ผลงานตีพิมพ์ (คน) */
    article_count: number;
    /** นักวิจัยที่มีนวัตกรรม (คน) */
    innovation_count: number;
    /** นักวิจัยทั้งหมดในหน่วยงาน (คน, ไม่ซ้ำ) */
    total_researchers: number;
  }