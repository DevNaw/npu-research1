import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { SearchResearchRequest } from '../models/search.model';
import { ResearcherStatisticsResponse } from '../models/researcher-statistics.model';

@Injectable({ providedIn: 'root' })
export class ResearcherStatisticsService {
  private readonly baseUrl = `${environment.apiBaseUrl}/v1/extreme`;

  constructor(private http: HttpClient) {}

  /**
   * สถิติจำนวนนักวิจัยจำแนกตามหน่วยงาน
   * POST /v1/extreme/search/researcher-statistics
   * body (JSON): ตัวกรองชุดเดียวกับหน้าค้นหา เช่น { org_id, type, year, date_from, date_to }
   * ไม่ส่งตัวกรอง = ภาพรวมทั้งมหาวิทยาลัย
   */
  getByOrganization(
    filters: SearchResearchRequest = {}
  ): Observable<ResearcherStatisticsResponse> {
    // ตัดค่าว่างออก ไม่ให้ backend ได้ field ที่เป็น null / ""
    const body: Record<string, string | number> = {};
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') {
        body[key] = value as string | number;
      }
    });

    return this.http.post<ResearcherStatisticsResponse>(
      `${this.baseUrl}/search/researcher-statistics`,
      body
    );
  }
}