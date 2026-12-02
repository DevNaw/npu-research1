import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import {
  Research,
  ResearchPublicResponse,
  ResearchDataPublic,
} from '../models/research.model';
import { Observable } from 'rxjs/internal/Observable';
import { map } from 'rxjs/operators';
import { OecdResponse } from '../models/subject.model';
import { ResearcherResponse } from '../models/researchers.model';
import { InnovationResponse } from '../models/innovation-public.model';
import { ProjectResponse } from '../models/project-public.model';
import { ArticleResponse } from '../models/article-public.model';
import {
  DuplicateCheckRequest,
  DuplicateCheckResponse,
} from '../models/duplicate-check.model';

export type ResearchType = 'project' | 'article' | 'innovation';

@Injectable({
  providedIn: 'root',
})
export class ResearchService {
  private readonly baseUrl = `${environment.apiBaseUrl}/v1/extreme`;

  constructor(private http: HttpClient) {}

  // ===== Helper =====
  private spoof(method: 'PUT' | 'PATCH' | 'DELETE', data?: any): FormData {
    const fd = new FormData();
    fd.append('_method', method);

    if (data) {
      Object.entries(data).forEach(([key, value]) => {
        fd.append(key, value as string);
      });
    }

    return fd;
  }

  // ======= สร้าง research ทุกประเภท ======
  createResearch(data: any) {
    return this.http.post(`${this.baseUrl}/research/add-project`, data);
  }

  // ✅ ดึงทั้งหมด
  getPublicData(): Observable<{
    research: Research[];
    article: Research[];
    innovation: Research[];
  }> {
    return this.http.get<any>(`${this.baseUrl}/public/research/lists`).pipe(
      map((res) => {
        const list = res?.data?.researchs ?? [];

        const research: Research[] = [];
        const article: Research[] = [];
        const innovation: Research[] = [];

        list.forEach((r: any) => {
          const mapped: Research = {
            id: r.research_id,
            type:
              r.research_type === 'PROJECT'
                ? 'project'
                : r.research_type === 'ARTICLE'
                ? 'article'
                : 'innovation',
            subType: '',
            faculty: '',
            agency: r.call_other ?? '',
            funding: 'internal',
            year: r.year,
            date: new Date(r.published_date),
            name: this.mapOwners(r.own),
            title: r.title_th || r.title_en,
            img: r.img_url || 'assets/logoNPU.png',
          };

          if (r.research_type === 'PROJECT') {
            research.push(mapped);
          } else if (r.research_type === 'ARTICLE') {
            article.push(mapped);
          } else if (r.research_type === 'INNOVATION') {
            innovation.push(mapped);
          }
        });

        return { research, article, innovation };
      })
    );
  }

  private mapOwners(owners: any[]): string {
    if (!owners || owners.length === 0) return '-';

    return owners.map((o) => `${o.full_name} (${o.role})`).join(', ');
  }

  // Public
  getDataResearchPublic(): Observable<ProjectResponse> {
    return this.http.get<ProjectResponse>(
      `${this.baseUrl}/public/research/project-lists`
    );
  }

  getDataArticlePublic(): Observable<ArticleResponse> {
    return this.http.get<ArticleResponse>(
      `${this.baseUrl}/public/research/article-lists`
    );
  }

  getDataInnovationPublic() {
    return this.http.get<InnovationResponse>(
      `${this.baseUrl}/public/research/innovation-lists`
    );
  }

  getResearch(): Observable<Research[]> {
    return this.http
      .get<ResearchPublicResponse>(`${this.baseUrl}/research/lists`)
      .pipe(
        map((res) =>
          (res.data.projects ?? []).map(
            (r: ResearchDataPublic): Research => ({
              id: r.research_id,
              type:
                r.research_type === 'PROJECT'
                  ? 'project'
                  : r.research_type === 'ARTICLE'
                  ? 'article'
                  : 'innovation',
              subType: '',
              faculty: '',
              agency: r.call_other ?? '',
              funding: 'internal',
              year: r.year,
              date: new Date(r.published_date),
              name: this.mapOwners(r.own),
              title: r.title_th || r.title_en,
              img: r.img_url || 'assets/logoNPU.png',
            })
          )
        )
      );
  }

  // ======= ตรวจชื่อผลงานซ้ำ (ใช้ได้ทั้ง PROJECT / ARTICLE / INNOVATION) ======
  checkDuplicate(body: DuplicateCheckRequest): Observable<DuplicateCheckResponse> {
    return this.http.post<DuplicateCheckResponse>(
      `${this.baseUrl}/research/check-duplicate`,
      body
    );
  }

  // Subject Area
  getSubjectArea() {
    return this.http.get<OecdResponse>(`${this.baseUrl}/research/oecd`);
  }

  // ดึงรายชื่อนักวิจัย
  getResearchers(): Observable<ResearcherResponse> {
    return this.http.get<ResearcherResponse>(
      `${this.baseUrl}/research/researchers`
    );
  }

  // ================= Article Project =====================
  createArticle(data: any) {
    return this.http.post(`${this.baseUrl}/research/add-article`, data);
  }

  getArticleById(id: number): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrl}/research/${id}/article-for-update`
    );
  }

  getArticles(id: number): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/research/${id}/article`);
  }
  // Public
  getArticlesPublic(id: number): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/public/research/${id}/article`);
  }

  updateArticle(id: number, data: any) {
    return this.http.post(
      `${this.baseUrl}/research/${id}/update-article`,
      data
    );
  }

  // ====================== Project =======================
  createProject(data: any) {
    return this.http.post(`${this.baseUrl}/research/add-project`, data);
  }

  getProjectById(id: number): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrl}/research/${id}/project-for-update`
    );
  }

  updateProject(id: number, data: any) {
    return this.http.post(
      `${this.baseUrl}/research/${id}/update-project`,
      data
    );
  }

  getProjects(id: number): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/research/${id}/project`);
  }

  // Public
  getProjectsPublic(id: number): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/public/research/${id}/project`);
  }

  // ==================== Innovation =====================
  createInnovation(data: any) {
    return this.http.post(`${this.baseUrl}/research/add-innovation`, data);
  }

  updateInnovation(id: number, data: any) {
    return this.http.post(
      `${this.baseUrl}/research/${id}/update-innovation`,
      data
    );
  }

  getInnovationById(id: number): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrl}/research/${id}/innovation-for-update`
    );
  }

  getInnovations(id: number): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/research/${id}/innovation`);
  }

  // Public
  getInnovationsPublic(id: number): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrl}/public/research/${id}/innovation`
    );
  }

  deleteImage(id: number) {
    return this.http.post(`${this.baseUrl}/innovation/${id}/image`, this.spoof('DELETE'));
  }

  // =========== Admin Update Article, Project, Innovation =============
  adminUpdateArticle(id: number, data: any) {
    return this.http.post(
      `${this.baseUrl}/m/research/${id}/update-article`,
      data
    );
  }

  adminUpdateProject(id: number, data: any) {
    return this.http.post(
      `${this.baseUrl}/m/research/${id}/update-project`,
      data
    );
  }

  adminUpdateInnovation(id: number, data: any) {
    return this.http.post(
      `${this.baseUrl}/m/research/${id}/update-innovation`,
      data
    );
  }

  adminCreateArticle(data: any) {
    return this.http.post(`${this.baseUrl}/m/research/create-article`, data);
  }

  adminCreateProject(data: any) {
    return this.http.post(`${this.baseUrl}/m/research/create-project`, data);
  }

  adminCreateInnovation(data: any) {
    return this.http.post(`${this.baseUrl}/m/research/create-innovation`, data);
  }
}