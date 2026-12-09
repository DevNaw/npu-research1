import { Component, HostListener, OnInit } from '@angular/core';
import { DateAdapter, MAT_DATE_FORMATS, MAT_DATE_LOCALE } from '@angular/material/core';
import { Color, LegendPosition, ScaleType } from '@swimlane/ngx-charts';
import Swal from 'sweetalert2';
import * as XLSX from 'xlsx';
import { OrgResearcherStat } from '../../models/researcher-statistics.model';
import { Organization } from '../../models/search-get.model';
import { SearchResearchRequest } from '../../models/search.model';
import {
  BUDDHIST_DATE_FORMATS,
  BuddhistDateAdapter,
} from '../../services/buddhist-date-adapter';
import { ResearcherStatisticsService } from '../../services/researcher-statistics.service';
import { SearchService } from '../../services/search.service';
import { MainComponent } from '../../shared/layouts/main/main.component';

type SortKey =
  | 'organization_name'
  | 'project_count'
  | 'article_count'
  | 'innovation_count'
  | 'total_researchers';

@Component({
  selector: 'app-researcher-statistics',
  standalone: false,
  templateUrl: './researcher-statistics.component.html',
  styleUrl: './researcher-statistics.component.css',
  providers: [
    { provide: DateAdapter, useClass: BuddhistDateAdapter },
    { provide: MAT_DATE_FORMATS, useValue: BUDDHIST_DATE_FORMATS },
    { provide: MAT_DATE_LOCALE, useValue: 'th-TH' },
  ],
})
export class ResearcherStatisticsComponent implements OnInit {
  activeDropdown: string | null = null;
  loading = false;
  exporting = false;
  /** true = กดค้นหาแล้ว → แสดงผลลัพธ์ (เหมือนหน้าค้นหางานวิจัย) */
  isSearched = false;

  // ── Type / SubType ─────────────────────────────────────────
  selectedType: string | null = null;
  selectedSubType: string | null = null;

  readonly typeList = [
    'ทั้งหมด',
    'โครงการวิจัย',
    'บทความ',
    'วารสาร',
    'นวัตกรรมสิ่งประดิษฐ์',
  ];

  readonly subTypeMap: Record<string, string[]> = {
    บทความ: ['ประเภทย่อยทั้งหมด', 'ประชุมวิชาการระดับชาติ', 'ประชุมวิชาการระดับนานาชาติ'],
    วารสาร: ['ประเภทย่อยทั้งหมด', 'TCI', 'Scopus'],
  };

  // ── Agency ─────────────────────────────────────────────────
  organizations: Organization[] = [];
  selectedAgency: Organization | null = null;
  searchAgency = '';

  // ── Year / Date ────────────────────────────────────────────
  thaiYears: number[] = [];
  selectedYear: number | null = null;
  customDateStart: Date | null = null;
  customDateEnd: Date | null = null;

  // ── Result ─────────────────────────────────────────────────
  rows: OrgResearcherStat[] = [];
  viewRows: OrgResearcherStat[] = [];
  hideEmpty = true;
  sortKey: SortKey = 'total_researchers';
  sortDir: 'asc' | 'desc' = 'desc';
  totals = { project: 0, article: 0, innovation: 0, researchers: 0 };

  // ── Chart ──────────────────────────────────────────────────
  chartData: { name: string; series: { name: string; value: number }[] }[] = [];
  readonly legendBelow = LegendPosition.Below;
  readonly typeScheme: Color = {
    name: 'types',
    selectable: true,
    group: ScaleType.Ordinal,
    domain: ['#F2CB05', '#1A73E8', '#00B894'],
  };

  constructor(
    private statService: ResearcherStatisticsService,
    private searchService: SearchService
  ) {}

  // ============================================================
  // Lifecycle
  // ============================================================

  ngOnInit(): void {
    const current = new Date().getFullYear() + 543;
    this.thaiYears = Array.from({ length: 70 }, (_, i) => current - i);

    // แสดง loading ระหว่างโหลดรายชื่อหน่วยงาน (ขั้นต่ำ 1 วินาที เหมือนหน้าค้นหางานวิจัย)
    // ยังไม่โหลดผลลัพธ์สถิติ — รอผู้ใช้กด "ค้นหา"
    MainComponent.showLoading();
    Promise.all([
      this.loadOrganizations(),
      new Promise((resolve) => setTimeout(resolve, 1000)),
    ]).finally(() => MainComponent.hideLoading());
  }

  /** โหลดรายชื่อหน่วยงานสำหรับ dropdown — resolve เมื่อโหลดเสร็จ (สำเร็จหรือไม่ก็ตาม) */
  private loadOrganizations(): Promise<void> {
    return new Promise((resolve) => {
      this.searchService.getData().subscribe({
        next: (res) => {
          this.organizations = res.data.organizations ?? [];
          resolve();
        },
        error: (err) => {
          console.error('Load organizations failed:', err);
          resolve();
        },
      });
    });
  }

  // ============================================================
  // Dropdown
  // ============================================================

  toggleDropdown(name: string, event: MouseEvent): void {
    event.stopPropagation();
    this.activeDropdown = this.activeDropdown === name ? null : name;
  }

  isOpen(name: string): boolean {
    return this.activeDropdown === name;
  }

  @HostListener('document:click')
  closeAll(): void {
    this.activeDropdown = null;
  }

  selectType(t: string): void {
    this.selectedType = t;
    this.selectedSubType = null;
    this.activeDropdown = null;
  }

  selectSubType(st: string): void {
    this.selectedSubType = st;
    this.activeDropdown = null;
  }

  get subTypes(): string[] {
    return this.selectedType ? this.subTypeMap[this.selectedType] ?? [] : [];
  }

  selectAgency(org: Organization | null): void {
    this.selectedAgency = org;
    this.searchAgency = '';
    this.activeDropdown = null;
  }

  filteredAgency(): Organization[] {
    const kw = this.searchAgency.trim().toLowerCase();
    return kw
      ? this.organizations.filter((o) => o.faculty?.toLowerCase().includes(kw))
      : this.organizations;
  }

  selectYear(year: number | null): void {
    this.selectedYear = year;
    this.activeDropdown = null;
  }

  // ============================================================
  // Load
  // ============================================================

  private buildPayload(): SearchResearchRequest {
    const payload: SearchResearchRequest = {};

    if (this.selectedType && this.selectedType !== 'ทั้งหมด') {
      payload.type = this.mapTypeToApi(this.selectedType);
      if (this.selectedType === 'บทความ') payload.article_type = 'ประชุมวิชาการ';
      if (this.selectedType === 'วารสาร') payload.article_type = 'วารสาร';
    }

    if (this.selectedSubType && this.selectedSubType !== 'ประเภทย่อยทั้งหมด') {
      if (this.selectedType === 'บทความ') payload.con_type = this.selectedSubType;
      if (this.selectedType === 'วารสาร') payload.db_type = this.selectedSubType;
    }

    if (this.selectedAgency) payload.org_id = this.selectedAgency.id;
    if (this.selectedYear) payload.year = this.selectedYear;
    if (this.customDateStart) payload.date_from = this.toDateString(this.customDateStart);
    if (this.customDateEnd) payload.date_to = this.toDateString(this.customDateEnd);

    return payload;
  }

  /** กดปุ่มค้นหา (ไม่เลือกตัวกรอง = ภาพรวมทั้งมหาวิทยาลัย) */
  search(): void {
    if (this.loading) return;
    this.loading = true;
    this.isSearched = false;
    this.statService.getByOrganization(this.buildPayload()).subscribe({
      next: (res) => {
        this.rows = (res.data?.result ?? []).map((r) => ({
          ...r,
          project_count: Number(r.project_count) || 0,
          article_count: Number(r.article_count) || 0,
          innovation_count: Number(r.innovation_count) || 0,
          total_researchers: Number(r.total_researchers) || 0,
        }));
        this.applyView();
        this.isSearched = true;
        this.loading = false;
      },
      error: (err) => {
        console.error('Load researcher statistics failed:', err);
        this.loading = false;
        Swal.fire('เกิดข้อผิดพลาด', 'ไม่สามารถโหลดสถิตินักวิจัยได้', 'error');
      },
    });
  }

  clearFilter(): void {
    this.selectedType = null;
    this.selectedSubType = null;
    this.selectedAgency = null;
    this.searchAgency = '';
    this.selectedYear = null;
    this.customDateStart = null;
    this.customDateEnd = null;
    this.activeDropdown = null;

    // ซ่อนผลลัพธ์ จนกว่าจะกดค้นหาใหม่
    this.isSearched = false;
    this.rows = [];
    this.applyView();
  }

  get hasFilter(): boolean {
    return !!(
      this.selectedType ||
      this.selectedAgency ||
      this.selectedYear ||
      this.customDateStart ||
      this.customDateEnd
    );
  }

  // ============================================================
  // Table view (sort / hide empty / totals / chart)
  // ============================================================

  private isUnknown(r: OrgResearcherStat): boolean {
    return r.organization_id === null;
  }

  isEmpty(r: OrgResearcherStat): boolean {
    return !r.total_researchers && !r.project_count && !r.article_count && !r.innovation_count;
  }

  get emptyCount(): number {
    return this.rows.filter((r) => this.isEmpty(r)).length;
  }

  toggleHideEmpty(): void {
    this.hideEmpty = !this.hideEmpty;
    this.applyView();
  }

  sortBy(key: SortKey): void {
    if (this.sortKey === key) {
      this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortKey = key;
      this.sortDir = key === 'organization_name' ? 'asc' : 'desc';
    }
    this.applyView();
  }

  sortIcon(key: SortKey): string {
    if (this.sortKey !== key) return 'bi-arrow-down-up text-gray-300';
    return this.sortDir === 'asc' ? 'bi-sort-up text-[#F2CB05]' : 'bi-sort-down text-[#F2CB05]';
  }

  applyView(): void {
    const dir = this.sortDir === 'asc' ? 1 : -1;
    const key = this.sortKey;

    this.viewRows = this.rows
      .filter((r) => !this.hideEmpty || !this.isEmpty(r))
      .sort((a, b) => {
        // "ไม่ระบุหน่วยงาน" อยู่ท้ายเสมอ
        const unknown = Number(this.isUnknown(a)) - Number(this.isUnknown(b));
        if (unknown) return unknown;
        const va = a[key];
        const vb = b[key];
        const cmp =
          typeof va === 'number' && typeof vb === 'number'
            ? va - vb
            : String(va ?? '').localeCompare(String(vb ?? ''), 'th');
        return (
          cmp * dir ||
          b.total_researchers - a.total_researchers ||
          a.organization_name.localeCompare(b.organization_name, 'th')
        );
      });

    this.totals = this.rows.reduce(
      (t, r) => ({
        project: t.project + r.project_count,
        article: t.article + r.article_count,
        innovation: t.innovation + r.innovation_count,
        researchers: t.researchers + r.total_researchers,
      }),
      { project: 0, article: 0, innovation: 0, researchers: 0 }
    );

    this.chartData = this.viewRows
      .filter((r) => !this.isEmpty(r))
      .map((r) => ({
        name: r.organization_name,
        series: [
          { name: 'โครงการ', value: r.project_count },
          { name: 'บทความ', value: r.article_count },
          { name: 'นวัตกรรม', value: r.innovation_count },
        ],
      }));
  }

  get maxTotal(): number {
    return Math.max(1, ...this.rows.map((r) => r.total_researchers));
  }

  get chartHeight(): number {
    return Math.max(260, this.chartData.length * 56 + 90);
  }

  get activeOrgCount(): number {
    return this.rows.filter((r) => !this.isUnknown(r) && r.total_researchers > 0).length;
  }

  percent(n: number, total: number): number {
    return total > 0 ? (n / total) * 100 : 0;
  }

  trackByOrg(_: number, r: OrgResearcherStat): string {
    return `${r.organization_id ?? 'none'}`;
  }

  // ============================================================
  // Export
  // ============================================================

  exportExcel(): void {
    if (!this.rows.length) {
      Swal.fire('ไม่มีข้อมูลให้ Export', '', 'warning');
      return;
    }
    if (this.exporting) return;
    this.exporting = true;

    setTimeout(() => {
      try {
        const aoa: (string | number)[][] = [
          ['สถิติจำนวนนักวิจัยจำแนกตามหน่วยงาน'],
          ['ประเภท', [this.selectedType, this.selectedSubType].filter(Boolean).join(' / ') || 'ทั้งหมด'],
          ['หน่วยงาน', this.selectedAgency?.faculty || 'ทั้งหมด'],
          ['ปี (พ.ศ.)', this.selectedYear ?? 'ทั้งหมด'],
          [
            'ช่วงวันที่',
            this.customDateStart || this.customDateEnd
              ? `${this.thaiDate(this.customDateStart)} ถึง ${this.thaiDate(this.customDateEnd)}`
              : 'ทั้งหมด',
          ],
          ['หมายเหตุ', 'ตัวเลขทุกช่องเป็นจำนวนนักวิจัย (คน) — คนเดียวมีผลงานได้หลายประเภท'],
          [],
          ['หน่วยงาน', 'โครงการ', 'บทความ', 'นวัตกรรม', 'รวม'],
          ...this.viewRows.map((r) => [
            r.organization_name,
            r.project_count,
            r.article_count,
            r.innovation_count,
            r.total_researchers,
          ]),
          [
            'รวมทั้งหมด',
            this.totals.project,
            this.totals.article,
            this.totals.innovation,
            this.totals.researchers,
          ],
        ];

        const ws = XLSX.utils.aoa_to_sheet(aoa);
        ws['!cols'] = [{ wch: 44 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }];
        ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 4 } }];

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'สถิตินักวิจัย');

        const d = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        XLSX.writeFile(
          wb,
          `สถิตินักวิจัย_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.xlsx`
        );
      } catch (err) {
        console.error('Export failed:', err);
        Swal.fire('ส่งออกไม่สำเร็จ', 'เกิดข้อผิดพลาดระหว่างสร้างไฟล์ Excel', 'error');
      } finally {
        this.exporting = false;
      }
    }, 50);
  }

  // ============================================================
  // Utilities
  // ============================================================

  private mapTypeToApi(type: string): 'ARTICLE' | 'PROJECT' | 'INNOVATION' {
    const map: Record<string, 'ARTICLE' | 'PROJECT' | 'INNOVATION'> = {
      บทความ: 'ARTICLE',
      วารสาร: 'ARTICLE',
      โครงการวิจัย: 'PROJECT',
      นวัตกรรมสิ่งประดิษฐ์: 'INNOVATION',
    };
    return map[type];
  }

  private toDateString(value: Date | string): string {
    if (typeof value === 'string') return value.slice(0, 10);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }

  private thaiDate(v: Date | null): string {
    if (!v) return '...';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(v.getDate())}/${pad(v.getMonth() + 1)}/${v.getFullYear() + 543}`;
  }
}