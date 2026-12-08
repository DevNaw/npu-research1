import { Component, HostListener } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { SearchService } from '../../services/search.service';
import {
  OecdChild,
  OecdMajor,
  OecdSub,
  Organization,
} from '../../models/search-get.model';
import { ResearchItem, SearchResearchRequest } from '../../models/search.model';
import { MainComponent } from '../../shared/layouts/main/main.component';
import { Funding } from '../../models/funding.model';
import { FundingService } from '../../services/funding.service';
import Swal from 'sweetalert2';
import * as XLSX from 'xlsx';
import { Color, LegendPosition, ScaleType } from '@swimlane/ngx-charts';
import { BUDDHIST_DATE_FORMATS, BuddhistDateAdapter } from '../../services/buddhist-date-adapter';
import { DateAdapter, MAT_DATE_FORMATS, MAT_DATE_LOCALE } from '@angular/material/core';

/** สถิตินักวิจัย 1 คน (ใช้ใน export ชีต สรุปนักวิจัย / สรุปตามคณะ) */
interface ResearcherStat {
  name: string;
  org: string;
  external: boolean;
  count: number;
  project: number;
  article: number;
  innovation: number;
}

@Component({
  selector: 'app-admin-search-paper',
  standalone: false,
  templateUrl: './admin-search-paper.component.html',
  styleUrl: './admin-search-paper.component.css',
  providers: [
    { provide: DateAdapter, useClass: BuddhistDateAdapter },
    { provide: MAT_DATE_FORMATS, useValue: BUDDHIST_DATE_FORMATS },
    { provide: MAT_DATE_LOCALE, useValue: 'th-TH' },
  ],
})
export class AdminSearchPaperComponent {
  activeDropdown: string | null = null;

  // ── Search inputs ──────────────────────────────────────────
  researchItems = '';
  searchText = '';

  // ── Type / SubType ─────────────────────────────────────────
  selectedType: string | null = null;
  selectedSubType: string | null = null;
  searchType = '';
  searchSubType = '';

  typeList = [
    'ทั้งหมด',
    'โครงการวิจัย',
    'บทความ',
    'วารสาร',
    'นวัตกรรมสิ่งประดิษฐ์',
  ];

  subTypeMap: Record<string, string[]> = {
    โครงการวิจัย: [],
    บทความ: [
      'ประเภทย่อยทั้งหมด',
      'ประชุมวิชาการระดับชาติ',
      'ประชุมวิชาการระดับนานาชาติ',
    ],
    วารสาร: ['ประเภทย่อยทั้งหมด', 'TCI', 'Scopus'],
    นวัตกรรมสิ่งประดิษฐ์: [],
  };

  // ── OECD ───────────────────────────────────────────────────
  major: OecdMajor[] = [];
  selectedMajor: OecdMajor | null = null;
  selectedSub: OecdSub | null = null;
  selectedSubSub: OecdChild | null = null;
  searchMajor = '';
  searchSub = '';
  searchSubSub = '';

  // ── Agency ─────────────────────────────────────────────────
  organizations: Organization[] = [];
  selectedAgency: Organization | null = null;
  searchAgency = '';

  // ── Funding ────────────────────────────────────────────────
  fundings: Funding[] = [];
  selectedFunding:
    | 'แหล่งทุนทั้งหมด'
    | 'แหล่งทุนภายใน'
    | 'แหล่งทุนภายนอก'
    | null = null;
  selectedFundingSource: Funding | null = null;

  // ── Date / Year ────────────────────────────────────────────
  dateRange: { start: Date | null; end: Date | null } = {
    start: null,
    end: null,
  };
  selectedYear: number | null = null;
  thaiYears: number[] = [];

  customDateStart: Date | null = null;
  customDateEnd: Date | null = null;

  // ── Table / Pagination ─────────────────────────────────────
  allTableData: ResearchItem[] = [];
  filteredResearchers: ResearchItem[] = [];
  paginationData: ResearchItem[] = [];
  currentPage = 1;
  pageSize = 10;
  isSearched = false;
  loading = false;
  exporting = false;

  // ── Chart ──────────────────────────────────────────────────
  single: { name: string; value: number; main_oecd_name?: string }[] = [];
  chartSingle: { name: string; value: number; main_oecd_name?: string }[] = [];
  donutLabels: string[] = [];
  donutSeries: number[] = [];
  totalResearchers = 0;
  hasData = false;
  legendPosition: LegendPosition = LegendPosition.Below;

  colorScheme: Color = {
    name: 'horizon',
    selectable: true,
    group: ScaleType.Ordinal,
    domain: [
      '#FF6B6B',
      '#4ECDC4',
      '#FFD93D',
      '#1A73E8',
      '#6C5CE7',
      '#00B894',
      '#FDCB6E',
      '#E17055',
      '#0984E3',
      '#A29BFE',
      '#00CEC9',
      '#FAB1A0',
      '#2D3436',
      '#E84393',
      '#636E72',
      '#55EFC4',
      '#FD79A8',
      '#74B9FF',
      '#81ECEC',
      '#FFEAA7',
      '#D63031',
      '#00A8FF',
      '#9C88FF',
      '#44BD32',
      '#FBC531',
    ],
  };

  labelFormat = (name: string): string => {
    const item = this.single.find((d) => d.name === name);
    if (!item) return name;
    const total = this.single.reduce((sum, d) => sum + d.value, 0);
    const percent = total > 0 ? ((item.value / total) * 100).toFixed(1) : '0';
    return `${name}\n${percent}%`;
  };

  chartView: [number, number] = [300, 300];

  constructor(
    private router: Router,
    private authService: AuthService,
    private service: SearchService,
    private fundingService: FundingService
  ) {}

  // ============================================================
  // Lifecycle
  // ============================================================

  ngOnInit() {
    this.setChartView();
    MainComponent.showLoading();
    Promise.all([
      this.loadSubOrgan(),
      this.loadFundings(),
      this.generateThaiYears(),
      new Promise((resolve) => setTimeout(resolve, 1000)),
    ]).then(() => MainComponent.hideLoading());
  }

  // ============================================================
  // Data loading
  // ============================================================

  loadSubOrgan(): void {
    this.service.getData().subscribe({
      next: (res) => {
        this.major = res.data.oecd;
        this.organizations = res.data.organizations;
      },
    });
  }

  loadFundings(): void {
    this.fundingService.getFundings().subscribe({
      next: (res) => {
        this.fundings = res.data.fundings;
      },
      error: (err) => {
        console.error('Failed to load fundings:', err);
      },
    });
  }

  // ============================================================
  // Dropdown helpers
  // ============================================================

  toggleDropdown(name: string, event: MouseEvent) {
    event.stopPropagation();
    this.activeDropdown = this.activeDropdown === name ? null : name;
  }

  isOpen(name: string): boolean {
    return this.activeDropdown === name;
  }

  displaySelectedType(): string {
    if (!this.selectedType) return 'เลือกประเภทผลงาน';
    return this.selectedSubType
      ? `${this.selectedType} / ${this.selectedSubType}`
      : this.selectedType;
  }

  // ============================================================
  // Select
  // ============================================================

  selectType(t: string) {
    this.selectedType = t;
    this.selectedSubType = null;
    this.searchType = '';
    this.searchSubType = '';
    this.activeDropdown = null;
  }

  selectSubType(st: string) {
    this.selectedSubType = st;
    this.searchSubType = '';
    this.activeDropdown = null;
  }

  selectMajor(major: OecdMajor | { major_id: null; name_th: string }) {
    this.selectedMajor = major.major_id === null ? null : (major as OecdMajor);
    this.searchMajor = '';
    this.selectedSub = null;
    this.selectedSubSub = null;
    this.activeDropdown = null;
  }

  selectSub(sub: OecdSub) {
    this.selectedSub = sub;
    this.searchSub = '';
    this.selectedSubSub = null;
    this.activeDropdown = null;
  }

  selectSubSub(subSub: OecdChild) {
    this.selectedSubSub = subSub;
    this.searchSubSub = '';
    this.activeDropdown = null;
  }

  selectFundingSource(funding: Funding) {
    this.selectedFundingSource = funding;
    this.activeDropdown = null;
  }

  selectAgency(org: Organization | { id: null; faculty: string }) {
    this.selectedAgency = org.id === null ? null : (org as Organization);
    this.searchAgency = '';
    this.activeDropdown = null;
  }

  selectYear(year: number) {
    this.selectedYear = year;
    this.activeDropdown = null;
  }

  // ============================================================
  // Filter lists
  // ============================================================

  filteredType(): string[] {
    return this.typeList.filter((t) =>
      t.toLowerCase().includes(this.searchType.toLowerCase())
    );
  }

  filteredSubType(): string[] {
    if (!this.selectedType) return [];
    return (
      this.subTypeMap[this.selectedType]?.filter((st) =>
        st.toLowerCase().includes(this.searchSubType.toLowerCase())
      ) ?? []
    );
  }

  filteredMajor(): ({ major_id: null; name_th: string } | OecdMajor)[] {
    const all = { major_id: null, name_th: 'ทั้งหมด' };
    if (!this.searchMajor) return [all, ...this.major];
    const keyword = this.searchMajor.toLowerCase();
    return this.major.filter((m) => m.name_th.toLowerCase().includes(keyword));
  }

  filteredSub(): OecdSub[] {
    const children = this.selectedMajor?.children ?? [];
    if (!this.searchSub) return children;
    const keyword = this.searchSub.toLowerCase();
    return children.filter((s) => s.name_th.toLowerCase().includes(keyword));
  }

  filteredSubSub(): OecdChild[] {
    const children = this.selectedSub?.children ?? [];
    if (!this.searchSubSub) return children;
    const keyword = this.searchSubSub.toLowerCase();
    return children.filter((ss) => ss.name_th.toLowerCase().includes(keyword));
  }

  filteredAgency(): (Organization | { id: null; faculty: string })[] {
    const all = { id: null, faculty: 'หน่วยงานทั้งหมด' };
    if (!this.searchAgency) return [all, ...this.organizations];
    return this.organizations.filter((o) =>
      o.faculty.toLowerCase().includes(this.searchAgency.toLowerCase())
    );
  }

  // ============================================================
  // Search
  // ============================================================

  /** true = ผู้ใช้ยังไม่ได้ระบุเงื่อนไขค้นหาใดๆ เลย (เลือก "ทั้งหมด" ถือว่ามีเจตนาแล้ว) */
  private hasNoSearchCriteria(): boolean {
    const hasKeyword = !!this.researchItems?.trim();
    const hasType = !!this.selectedType; // รวม "ทั้งหมด"
    const hasSubType = !!this.selectedSubType;
    const hasAgency = !!this.selectedAgency;
    const hasFunding = !!this.selectedFunding; // รวม "แหล่งทุนทั้งหมด"
    const hasFundingSource = !!this.selectedFundingSource;
    const hasYear = !!this.selectedYear;
    const hasDate =
      !!this.customDateStart ||
      !!this.customDateEnd ||
      !!this.dateRange.start ||
      !!this.dateRange.end;
    const hasOecd =
      !!this.selectedMajor || !!this.selectedSub || !!this.selectedSubSub;

    return !(
      hasKeyword ||
      hasType ||
      hasSubType ||
      hasAgency ||
      hasFunding ||
      hasFundingSource ||
      hasYear ||
      hasDate ||
      hasOecd
    );
  }

  search() {
    // ── กันค้นหาแบบไม่มีเงื่อนไข → เด้ง modal เตือน ──
    if (this.hasNoSearchCriteria()) {
      Swal.fire({
        icon: 'info',
        title: 'กรุณาระบุเงื่อนไขการค้นหา',
        text: 'โปรดเลือกตัวกรองอย่างน้อย 1 อย่าง หรือพิมพ์คำค้นหา ก่อนกดค้นหา',
        confirmButtonColor: '#f2cb05',
        confirmButtonText: 'รับทราบ',
      });
      return;
    }

    const payload: SearchResearchRequest = {};
    let oecdId: number | null = null;

    if (this.researchItems?.trim()) payload.q = this.researchItems.trim();

    if (this.selectedType && this.selectedType !== 'ทั้งหมด') {
      payload.type = this.mapTypeToApi(this.selectedType);
      if (this.selectedType === 'บทความ') {
        payload.article_type = 'ประชุมวิชาการ';
      } else if (this.selectedType === 'วารสาร') {
        payload.article_type = 'วารสาร';
      }
    }

    if (this.selectedSubType) {
      if (this.selectedType === 'บทความ') {
        payload.article_type = 'ประชุมวิชาการ';
        payload.con_type = this.selectedSubType;
      } else if (this.selectedType === 'วารสาร') {
        payload.article_type = 'วารสาร';
        payload.db_type = this.selectedSubType;
      }
    }

    if (this.selectedAgency) payload.org_id = this.selectedAgency.id;
    if (this.selectedFundingSource)
      payload.funding_id = this.selectedFundingSource.id;

    // ── ช่วงวันที่: ใช้ input date (customDate) เป็นหลัก, fallback ไป picker วารสาร ──
    const from = this.customDateStart ?? this.dateRange.start;
    const to = this.customDateEnd ?? this.dateRange.end;
    if (from) payload.date_from = this.toDateString(from);
    if (to) payload.date_to = this.toDateString(to);

    if (this.selectedSubSub?.child_id) {
      oecdId = this.selectedSubSub.child_id;
    } else if (this.selectedSub?.sub_id) {
      oecdId = this.selectedSub.sub_id;
    } else if (this.selectedMajor?.major_id) {
      oecdId = this.selectedMajor.major_id;
    }

    if (oecdId) payload.oecd_id = oecdId;

    if (this.selectedFunding && this.selectedFunding !== 'แหล่งทุนทั้งหมด') {
      payload.funding = this.selectedFunding;
    }

    if (this.selectedYear) payload.year = this.selectedYear;

    this.loading = true;
    this.isSearched = false;

    this.service.searchData(payload).subscribe({
      next: (res) => {
        const data = res.data;
        this.isSearched = true;
        this.allTableData = [...data.result];
        this.filteredResearchers = data.result;
        this.totalResearchers = data.total;
        this.donutSeries = data.graph.map((g: any) => g.count);
        this.donutLabels = data.graph.map((g: any) => g.oecd_name);

        this.single = data.graph
          .map((g: any) => ({
            name: g.oecd_name,
            value: Number(g.count || 0),
            main_oecd_name: g.main_oecd_name,
          }))
          .sort((a, b) => b.value - a.value);

        // Top 6 + รวมที่เหลือเป็น "อื่นๆ" สำหรับ donut
        const top = this.single.slice(0, 6);
        const others = this.single.slice(6);
        const otherTotal = others.reduce((sum, item) => sum + item.value, 0);
        this.chartSingle = [
          ...top,
          ...(otherTotal > 0
            ? [{ name: 'อื่นๆ', value: otherTotal, main_oecd_name: 'อื่นๆ' }]
            : []),
        ];

        this.hasData = data.graph.length > 0;
        this.currentPage = 1;
        this.updatePagination();
        this.loading = false;
      },
      error: (err) => {
        // ← เพิ่ม error handler
        console.error('Search failed:', err);
        this.loading = false; // ← ป้องกัน loading ค้าง
        Swal.fire('เกิดข้อผิดพลาด', 'ไม่สามารถค้นหาข้อมูลได้', 'error');
      },
    });
  }

  /** แปลง Date หรือ string จาก input ให้เป็น 'YYYY-MM-DD' (กัน timezone shift) */
  private toDateString(value: Date | string): string {
    if (typeof value === 'string') {
      // input type="date" ให้ 'YYYY-MM-DD' อยู่แล้ว — ตัดเวลาทิ้งถ้ามี
      return value.slice(0, 10);
    }
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  onSearch(): void {
    const keyword = this.searchText?.trim().toLowerCase();

    if (!keyword) {
      this.filteredResearchers = [...this.allTableData];
    } else {
      this.filteredResearchers = this.allTableData.filter((item: any) => {
        const fields = [
          item.title_th,
          item.title_en,
          item.code,
          item.funding?.source_funds,
          item.oecd?.[0]?.name_th,
          item.own?.name,
          item.own?.organization,
        ];
        return fields.some((field) => field?.toLowerCase().includes(keyword));
      });
    }

    this.currentPage = 1;
    this.updatePagination();
  }

  // ============================================================
  // Pagination
  // ============================================================

  get totalItems(): number {
    return this.filteredResearchers.length;
  }

  get totalPages(): number {
    return Math.ceil(this.filteredResearchers.length / this.pageSize);
  }

  get visiblePages(): (number | string)[] {
    const total = this.totalPages;
    const current = this.currentPage;

    if (total <= 5) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }

    const pages: (number | string)[] = [1];
    if (current > 3) pages.push('...');

    for (
      let i = Math.max(2, current - 1);
      i <= Math.min(total - 1, current + 1);
      i++
    ) {
      pages.push(i);
    }

    if (current < total - 2) pages.push('...');
    pages.push(total);

    return pages;
  }

  updatePagination(): void {
    const start = (this.currentPage - 1) * this.pageSize;
    this.paginationData = this.filteredResearchers.slice(
      start,
      start + this.pageSize
    );
  }

  changePage(page: number) {
    if (page < 1 || page > this.totalPages || page === this.currentPage) return;
    this.currentPage = page;
    this.updatePagination();
  }

  // ============================================================
  // Utilities
  // ============================================================

  get displayRange(): string {
    if (!this.dateRange.start || !this.dateRange.end) return '';
    const format = (d: Date) =>
      `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
    return `${format(this.dateRange.start)} - ${format(this.dateRange.end)}`;
  }

  mapTypeToApi(type: string): 'ARTICLE' | 'PROJECT' | 'INNOVATION' {
    const map: Record<string, 'ARTICLE' | 'PROJECT' | 'INNOVATION'> = {
      บทความ: 'ARTICLE',
      วารสาร: 'ARTICLE',
      โครงการวิจัย: 'PROJECT',
      นวัตกรรมสิ่งประดิษฐ์: 'INNOVATION',
    };
    return map[type];
  }

  getTypeLabel(
    type: 'ARTICLE' | 'PROJECT' | 'INNOVATION',
    article_type?: string
  ): string {
    if (type === 'ARTICLE') {
      return article_type === 'วารสาร' ? 'วารสาร' : 'บทความ';
    }
    const map: Record<string, string> = {
      PROJECT: 'โครงการวิจัย',
      INNOVATION: 'นวัตกรรม',
    };
    return map[type] ?? '-';
  }

  generateThaiYears(): void {
    const currentYear = new Date().getFullYear() + 543;
    this.thaiYears = Array.from({ length: 70 }, (_, i) => currentYear - i);
  }

  onFundingChange(
    value: 'แหล่งทุนทั้งหมด' | 'แหล่งทุนภายใน' | 'แหล่งทุนภายนอก' | null
  ) {
    this.selectedFunding = value;
    this.selectedFundingSource = null;
  }

  clearFilter() {
    this.selectedType = null;
    this.selectedSubType = null;
    this.selectedMajor = null;
    this.selectedSub = null;
    this.selectedSubSub = null;
    this.selectedAgency = null;
    this.selectedFunding = null;
    this.selectedFundingSource = null;
    this.selectedYear = null;
    this.dateRange = { start: null, end: null };
    this.searchText = '';
    this.searchMajor = '';
    this.searchSub = '';
    this.searchSubSub = '';
    this.searchAgency = '';
    this.searchType = '';
    this.searchSubType = '';
    this.researchItems = '';
    this.isSearched = false;
    this.filteredResearchers = [];
    this.customDateStart = null;
    this.customDateEnd = null;
    this.allTableData = [];
    this.currentPage = 1;
    this.updatePagination();
  }

  // ============================================================
  // Export
  // ============================================================

  exportExcel(): void {
    if (!this.filteredResearchers || this.filteredResearchers.length === 0) {
      Swal.fire('ไม่มีข้อมูลให้ Export', '', 'warning');
      return;
    }
    if (this.exporting) return;

    this.exporting = true;

    // ปล่อยให้ปุ่มขึ้น spinner ก่อน แล้วค่อยสร้างไฟล์
    setTimeout(() => {
      try {
        const items: any[] = this.filteredResearchers;
        const wb = XLSX.utils.book_new();

        // 1) สรุป
        XLSX.utils.book_append_sheet(wb, this.buildSummarySheet(items), 'สรุป');

        // 2) รายการทั้งหมด (1 แถว = 1 ผลงาน)
        const mainRows = items.map((r, i) => this.buildMainRow(r, i));
        XLSX.utils.book_append_sheet(
          wb,
          this.makeSheet(mainRows, ['บทคัดย่อ (ไทย)', 'บทคัดย่อ (อังกฤษ)']),
          'รายการทั้งหมด'
        );

        // 3) รายละเอียดเฉพาะแต่ละประเภท
        const typeSheets: { type: string; name: string }[] = [
          { type: 'PROJECT', name: 'โครงการวิจัย' },
          { type: 'ARTICLE', name: 'บทความ-วารสาร' },
          { type: 'INNOVATION', name: 'นวัตกรรม' },
        ];
        for (const t of typeSheets) {
          const rows = items
            .filter((r) => (r.type ?? r.research_type) === t.type)
            .map((r, i) => this.buildTypeRow(r, i));
          if (rows.length) {
            XLSX.utils.book_append_sheet(
              wb,
              this.makeSheet(rows, ['หลักการและที่มา', 'บทคัดย่อ']),
              t.name
            );
          }
        }

        // 4) ผู้ร่วมงาน (1 แถว = 1 คน)
        const memberRows = this.buildMemberRows(items);
        if (memberRows.length) {
          XLSX.utils.book_append_sheet(wb, this.makeSheet(memberRows), 'ผู้ร่วมงาน');
        }

        // 4.1) สรุปนักวิจัย (1 แถว = 1 คน) + 4.2) สรุปตามคณะ (1 แถว = 1 คณะ)
        const researcherStats = this.collectResearcherStats(items);
        if (researcherStats.length) {
          XLSX.utils.book_append_sheet(
            wb,
            this.makeSheet(this.buildResearcherSummaryRows(researcherStats)),
            'สรุปนักวิจัย'
          );
          XLSX.utils.book_append_sheet(
            wb,
            this.makeSheet(this.buildFacultySummaryRows(researcherStats)),
            'สรุปตามคณะ'
          );
        }

        // 5) สรุปตามสาขา OECD (จากกราฟ)
        if (this.single.length) {
          const oecdRows = this.single.map((s, i) => ({
            ลำดับ: i + 1,
            'สาขา OECD': s.name,
            'สาขาหลัก': s.main_oecd_name || '-',
            'จำนวนผลงาน': s.value,
            'ร้อยละ':
              this.totalResearchers > 0
                ? +((s.value / this.totalResearchers) * 100).toFixed(2)
                : 0,
          }));
          XLSX.utils.book_append_sheet(wb, this.makeSheet(oecdRows), 'สรุปตาม OECD');
        }

        XLSX.writeFile(wb, `ผลงานวิจัย_${this.fileDateStamp()}.xlsx`);
      } catch (err) {
        console.error('Export Excel failed:', err);
        Swal.fire('ส่งออกไม่สำเร็จ', 'เกิดข้อผิดพลาดระหว่างสร้างไฟล์ Excel', 'error');
      } finally {
        this.exporting = false;
      }
    }, 50);
  }

  // ── Export: แถวหลัก ────────────────────────────────────────
  private buildMainRow(r: any, i: number): Record<string, any> {
    const d = this.detailOf(r);
    const internal = this.sortMembers(r.internal_members);
    const external = this.sortMembers(r.external_members);
    const oecd = this.oecdInfo(r);

    return {
      ลำดับ: i + 1,
      'รหัสผลงาน': this.cell(r.code ?? r.research_code),
      'ประเภทผลงาน': this.typeLabelOf(r),
      'ประเภทย่อย': this.subTypeLabelOf(r),
      'ชื่อผลงาน (ไทย)': this.cell(r.title_th),
      'ชื่อผลงาน (อังกฤษ)': this.cell(r.title_en),
      'ปี (พ.ศ.)': this.toNumber(r.year),
      'วันที่เผยแพร่': this.thaiDate(r.published_date),
      'สถานะ': this.cell(r.status ?? d.status),
      'ประเภทแหล่งทุน': this.cell(
        r.funding?.source_funds ?? r.source_funds ?? d.source_funds
      ),
      'ชื่อแหล่งทุน': this.cell(
        r.funding?.funding_name ?? r.funding_name ?? d.name_funding
      ),
      'งบประมาณ (บาท)': this.toNumber(d.budget_amount ?? r.budget_amount),
      'ปีที่ได้รับทุน (พ.ศ.)': this.toNumber(
        d.year_received_budget ?? r.year_received_budget
      ),
      'เจ้าของผลงาน': this.cell(r.own?.name),
      'หน่วยงานเจ้าของผลงาน': this.cell(this.memberOrg(r.own)),
      'บทบาทเจ้าของผลงาน': this.cell(r.own?.role),
      'ผู้ร่วมงานภายใน': this.memberList(internal),
      'ผู้ร่วมงานภายนอก': this.memberList(external, true),
      'จำนวนผู้ร่วมงาน (คน)': internal.length + external.length,
      'สาขา OECD หลัก': oecd.main,
      'สาขา OECD ย่อย': oecd.sub,
      'สาขา OECD ที่เกี่ยวข้อง': oecd.child,
      'คำสำคัญ': this.keywordsOf(r),
      'ผู้บันทึก': this.cell(r.created_by),
      'วันที่บันทึกข้อมูล': this.thaiDate(r.created_at, true),
      'บทคัดย่อ (ไทย)': this.cell(r.abstract ?? d.abstract),
      'บทคัดย่อ (อังกฤษ)': this.cell(r.abstract_en ?? d.abstract_en),
    };
  }

  // ── Export: แถวรายละเอียดตามประเภท ─────────────────────────
  private buildTypeRow(r: any, i: number): Record<string, any> {
    return {
      ลำดับ: i + 1,
      'รหัสผลงาน': this.cell(r.code ?? r.research_code),
      'ประเภทย่อย': this.subTypeLabelOf(r),
      'ชื่อผลงาน (ไทย)': this.cell(r.title_th),
      'ชื่อผลงาน (อังกฤษ)': this.cell(r.title_en),
      'เจ้าของผลงาน': this.cell(r.own?.name),
      ...this.flattenDetail(this.detailOf(r)),
    };
  }

  // ── Export: ผู้ร่วมงาน ──────────────────────────────────────
  private buildMemberRows(items: any[]): Record<string, any>[] {
    const rows: Record<string, any>[] = [];

    for (const r of items) {
      const base = {
        'รหัสผลงาน': this.cell(r.code ?? r.research_code),
        'ชื่อผลงาน': this.cell(r.title_th && r.title_th !== '-' ? r.title_th : r.title_en),
        'ประเภทผลงาน': this.typeLabelOf(r),
      };

      this.sortMembers(r.internal_members).forEach((m, idx) =>
        rows.push({
          ...base,
          'ลำดับในทีม': idx + 1,
          'ชื่อ - นามสกุล': this.memberName(m),
          'กลุ่ม': 'ภายใน',
          'บทบาท': this.cell(m.role),
          'หน่วยงาน': this.cell(this.memberOrg(m)),
        })
      );

      this.sortMembers(r.external_members).forEach((m, idx) =>
        rows.push({
          ...base,
          'ลำดับในทีม': idx + 1,
          'ชื่อ - นามสกุล': this.memberName(m),
          'กลุ่ม': 'ภายนอก',
          'บทบาท': this.cell(m.role),
          'หน่วยงาน': this.cell(m.organization),
        })
      );
    }

    return rows.map((row, i) => ({ ลำดับ: i + 1, ...row }));
  }

  // ── Export: สรุปนักวิจัย / สรุปตามคณะ ───────────────────────
  private readonly EXTERNAL_ORG_LABEL = 'บุคคลภายนอก';
  private readonly UNKNOWN_ORG_LABEL = 'ไม่ระบุหน่วยงาน';

  private memberOrg(m: any): string {
    return m?.organization ?? m?.organization_name ?? m?.faculty ?? '';
  }

  /**
   * รวบรวมสถิตินักวิจัยแต่ละคน
   * - รวมเจ้าของผลงาน + ผู้ร่วมงานภายใน + ผู้ร่วมงานภายนอก
   * - ระบุตัวคนด้วย user_id (ถ้ามี) จึงไม่นับแยกเมื่อคำนำหน้าชื่อไม่ตรงกัน เช่น "ผศ." กับ "ผศ.ดร."
   *   ถ้าไม่มี user_id (เช่น บุคคลภายนอก) จะใช้ชื่อแทน
   * - ใน 1 ผลงาน คนเดียวกัน (เช่น เจ้าของอยู่ใน internal_members ด้วย) นับเพียง 1 ครั้ง
   * - หน่วยงาน: ใช้ organization ของ own / internal_members (ค่าแรกที่ไม่ว่าง)
   */
  private collectResearcherStats(items: any[]): ResearcherStat[] {
    const counter = new Map<string, ResearcherStat>();

    const normalize = (v: any): string => {
      const s = String(v ?? '')
        .replace(/\s+/g, ' ')
        .trim();
      return s === '-' ? '' : s;
    };
    const hasId = (id: any) => id !== null && id !== undefined && id !== '';

    // pre-pass: ชื่อ → user_id เพื่อให้รายการที่ไม่มี user_id แต่ชื่อตรงกัน รวมเป็นคนเดียวกัน
    const nameToUid = new Map<string, string>();
    for (const r of items) {
      for (const m of [r.own, ...this.sortMembers(r.internal_members)]) {
        const name = normalize(m && this.memberName(m)).toLowerCase();
        if (name && hasId(m?.user_id) && !nameToUid.has(name)) {
          nameToUid.set(name, `u:${m.user_id}`);
        }
      }
    }

    const keyOf = (name: string, userId: any): string => {
      if (hasId(userId)) return `u:${userId}`;
      const lower = name.toLowerCase();
      return nameToUid.get(lower) ?? `n:${lower}`;
    };

    for (const r of items) {
      const type = r.type ?? r.research_type;
      const inItem = new Map<string, { name: string; org: string; external: boolean }>();

      const add = (m: any, external: boolean) => {
        if (!m) return;
        const name = normalize(this.memberName(m));
        if (!name) return;
        const key = keyOf(name, external ? null : m.user_id);
        const org = normalize(this.memberOrg(m));
        const prev = inItem.get(key);
        if (!prev) {
          inItem.set(key, { name, org, external });
        } else {
          if (!prev.org && org) prev.org = org;
          if (!external) prev.external = false;
        }
      };

      add(r.own, false);
      this.sortMembers(r.internal_members).forEach((m) => add(m, false));
      this.sortMembers(r.external_members).forEach((m) => add(m, true));

      inItem.forEach((p, key) => {
        let e = counter.get(key);
        if (!e) {
          e = {
            name: p.name,
            org: p.org,
            external: p.external,
            count: 0,
            project: 0,
            article: 0,
            innovation: 0,
          };
          counter.set(key, e);
        } else {
          if (!e.org && p.org) e.org = p.org;
          if (!p.external) e.external = false;
        }
        e.count++;
        if (type === 'PROJECT') e.project++;
        else if (type === 'ARTICLE') e.article++;
        else if (type === 'INNOVATION') e.innovation++;
      });
    }

    return [...counter.values()];
  }

  /** กลุ่มหน่วยงานที่ใช้ในชีต "สรุปตามคณะ" */
  private facultyGroupOf(e: { org: string; external: boolean }): string {
    if (e.external) return this.EXTERNAL_ORG_LABEL;
    return e.org || this.UNKNOWN_ORG_LABEL;
  }

  /** ชีต "สรุปนักวิจัย": 1 แถว = 1 คน แยกจำนวนผลงานตามประเภท */
  private buildResearcherSummaryRows(
    stats: ResearcherStat[]
  ): Record<string, any>[] {
    return [...stats]
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'th'))
      .map((e) => ({
        นักวิจัย: e.name,
        'คณะ / หน่วยงาน': e.external
          ? e.org
            ? `${this.EXTERNAL_ORG_LABEL} (${e.org})`
            : this.EXTERNAL_ORG_LABEL
          : e.org || this.UNKNOWN_ORG_LABEL,
        โครงการวิจัย: e.project,
        'ผลงานตีพิมพ์ (บทความ/วารสาร)': e.article,
        นวัตกรรม: e.innovation,
        'จำนวนผลงานรวม': e.count,
      }));
  }

  /**
   * ชีต "สรุปตามคณะ": 1 แถว = 1 คณะ
   * นับจำนวน "คน" ที่มีผลงานแต่ละประเภท (คนเดียวมีหลายผลงาน นับ 1 คน)
   */
  private buildFacultySummaryRows(
    stats: ResearcherStat[]
  ): Record<string, any>[] {
    type Agg = {
      faculty: string;
      people: number;
      projectPeople: number;
      articlePeople: number;
      innovationPeople: number;
    };
    const map = new Map<string, Agg>();

    for (const e of stats) {
      const faculty = this.facultyGroupOf(e);
      let a = map.get(faculty);
      if (!a) {
        a = { faculty, people: 0, projectPeople: 0, articlePeople: 0, innovationPeople: 0 };
        map.set(faculty, a);
      }
      a.people++;
      if (e.project > 0) a.projectPeople++;
      if (e.article > 0) a.articlePeople++;
      if (e.innovation > 0) a.innovationPeople++;
    }

    // คณะเรียงตามจำนวนนักวิจัยมาก → น้อย, "ไม่ระบุ" และ "บุคคลภายนอก" ไว้ท้าย
    const rank = (f: string) =>
      f === this.EXTERNAL_ORG_LABEL ? 2 : f === this.UNKNOWN_ORG_LABEL ? 1 : 0;

    return [...map.values()]
      .sort(
        (a, b) =>
          rank(a.faculty) - rank(b.faculty) ||
          b.people - a.people ||
          a.faculty.localeCompare(b.faculty, 'th')
      )
      .map((a, i) => ({
        ลำดับ: i + 1,
        'คณะ / หน่วยงาน': a.faculty,
        'นักวิจัยที่มีโครงการวิจัย (คน)': a.projectPeople,
        'นักวิจัยที่มีผลงานตีพิมพ์ (คน)': a.articlePeople,
        'นักวิจัยที่มีนวัตกรรม (คน)': a.innovationPeople,
        'นักวิจัยทั้งหมด (คน)': a.people,
      }));
  }

  // ── Export: ชีตสรุป ─────────────────────────────────────────
  private buildSummarySheet(items: any[]): XLSX.WorkSheet {
    const total = items.length;
    const pct = (n: number) => (total > 0 ? +((n / total) * 100).toFixed(2) : 0);

    const countBy = (fn: (r: any) => string) => {
      const map = new Map<string, number>();
      items.forEach((r) => {
        const key = fn(r) || '-';
        map.set(key, (map.get(key) ?? 0) + 1);
      });
      return [...map.entries()].sort((a, b) => b[1] - a[1]);
    };

    const dateFrom = this.customDateStart ?? this.dateRange.start;
    const dateTo = this.customDateEnd ?? this.dateRange.end;
    const oecdPath = [
      this.selectedMajor?.name_th,
      this.selectedSub?.name_th,
      this.selectedSubSub?.name_th,
    ]
      .filter(Boolean)
      .join(' > ');

    const aoa: any[][] = [
      ['รายงานผลงานวิจัย / ผลงานตีพิมพ์ / นวัตกรรม'],
      ['วันที่ส่งออก', this.thaiDate(new Date(), true)],
      [],
      ['เงื่อนไขการค้นหา'],
      ['คำค้นหา', this.researchItems?.trim() || '-'],
      [
        'ประเภท',
        [this.selectedType, this.selectedSubType].filter(Boolean).join(' / ') || 'ทั้งหมด',
      ],
      ['หน่วยงาน', this.selectedAgency?.faculty || 'ทั้งหมด'],
      ['แหล่งทุน', this.selectedFunding || 'ทั้งหมด'],
      ['ชื่อแหล่งทุน', this.selectedFundingSource?.funding_name || '-'],
      ['ปี (พ.ศ.)', this.selectedYear || 'ทั้งหมด'],
      [
        'ช่วงวันที่',
        dateFrom || dateTo
          ? `${dateFrom ? this.thaiDate(dateFrom) : '...'} ถึง ${dateTo ? this.thaiDate(dateTo) : '...'}`
          : 'ทั้งหมด',
      ],
      ['สาขา OECD', oecdPath || 'ทั้งหมด'],
      ['ค้นหาในตาราง', this.searchText?.trim() || '-'],
      [],
      ['จำนวนผลงานที่ส่งออก', total],
      [],
      ['จำแนกตามประเภทผลงาน', 'จำนวน', 'ร้อยละ'],
      ...countBy((r) => this.typeLabelOf(r)).map(([k, n]) => [k, n, pct(n)]),
      [],
      ['จำแนกตามประเภทแหล่งทุน', 'จำนวน', 'ร้อยละ'],
      ...countBy((r) => r.funding?.source_funds ?? r.source_funds).map(([k, n]) => [
        k,
        n,
        pct(n),
      ]),
      [],
      ['จำแนกตามปี (พ.ศ.)', 'จำนวน', 'ร้อยละ'],
      ...countBy((r) => (r.year ? String(r.year) : '-'))
        .sort((a, b) => b[0].localeCompare(a[0]))
        .map(([k, n]) => [k, n, pct(n)]),
      [],
      ['ชีตในไฟล์นี้', 'คำอธิบาย'],
      ['รายการทั้งหมด', 'ข้อมูลหลักของทุกผลงาน (1 แถว = 1 ผลงาน)'],
      ['โครงการวิจัย / บทความ-วารสาร / นวัตกรรม', 'รายละเอียดเฉพาะของแต่ละประเภท'],
      ['ผู้ร่วมงาน', 'รายชื่อเจ้าของผลงานและผู้ร่วมงาน (1 แถว = 1 คน)'],
      ['สรุปนักวิจัย', 'จำนวนผลงานของนักวิจัยแต่ละคน แยกตามประเภท (1 แถว = 1 คน)'],
      ['สรุปตามคณะ', 'จำนวนนักวิจัยของแต่ละคณะ แยกตามประเภทผลงาน (1 แถว = 1 คณะ)'],
      ['สรุปตาม OECD', 'จำนวนผลงานตามสาขา OECD จากกราฟ'],
    ];

    const ws = XLSX.utils.aoa_to_sheet(
      aoa.map((row) => row.map((v) => this.sanitizeXml(v)))
    );
    ws['!cols'] = [{ wch: 40 }, { wch: 50 }, { wch: 10 }];
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }];
    return ws;
  }

  // ── Export: helpers ─────────────────────────────────────────
  private readonly EXCEL_MAX_CELL = 32000; // Excel รับได้ไม่เกิน 32,767 ตัวอักษรต่อช่อง

  private readonly DETAIL_SKIP = new Set([
    'id',
    'output_id',
    'created_at',
    'updated_at',
    'deleted_at',
    'funding_id',
    'funding',
  ]);

  private readonly DETAIL_LABELS: Record<string, string> = {
    // ทั่วไป / ทุน
    source_funds: 'ประเภทแหล่งทุน',
    name_funding: 'ชื่อแหล่งทุน',
    funding_name: 'ชื่อแหล่งทุน',
    funding_code: 'รหัสแหล่งทุน',
    budget_amount: 'งบประมาณ (บาท)',
    year_received_budget: 'ปีที่ได้รับทุน (พ.ศ.)',
    status: 'สถานะ',
    responsibilities: 'ความรับผิดชอบ',
    start_date: 'วันที่เริ่ม',
    end_date: 'วันที่สิ้นสุด',
    research_area: 'พื้นที่วิจัย',
    usable_area: 'พื้นที่ใช้ประโยชน์',
    abstract: 'บทคัดย่อ',
    abstract_en: 'บทคัดย่อ (อังกฤษ)',
    // นวัตกรรม
    application_number: 'เลขที่คำขอ',
    patent_number: 'เลขที่สิทธิบัตร',
    examination_url: 'ลิงก์ตรวจสอบ',
    principle: 'หลักการและที่มา',
    volume_no: 'เล่มที่ / จำนวน',
    // บทความ / วารสาร
    article_type: 'ประเภทบทความ',
    con_type: 'ระดับการประชุม',
    db_type: 'ฐานข้อมูล',
    journal_name: 'ชื่อวารสาร',
    conference_name: 'ชื่องานประชุม',
    publisher: 'ผู้จัดพิมพ์',
    volume: 'ปีที่ (Volume)',
    issue: 'ฉบับที่ (Issue)',
    pages: 'หน้า',
    page: 'หน้า',
    doi: 'DOI',
    issn: 'ISSN',
    isbn: 'ISBN',
    url: 'ลิงก์',
    quartile: 'Quartile',
    impact_factor: 'Impact Factor',
    tci_group: 'กลุ่ม TCI',
    location: 'สถานที่',
    country: 'ประเทศ',
  };

  /** แปลง object รายละเอียด (project_detail / article_detail / innovation_detail) เป็นคอลัมน์ */
  private flattenDetail(d: any): Record<string, any> {
    const out: Record<string, any> = {};
    if (!d || typeof d !== 'object') return out;

    for (const [key, raw] of Object.entries(d)) {
      if (this.DETAIL_SKIP.has(key)) continue;

      let value: any = raw;
      if (Array.isArray(raw)) {
        if (raw.some((x) => x && typeof x === 'object')) continue; // array ของ object ข้าม
        value = raw.join(', ');
      } else if (raw && typeof raw === 'object') {
        continue; // object ซ้อน ข้าม
      }

      const label = this.DETAIL_LABELS[key] ?? key;
      if (label in out) continue; // กันชื่อคอลัมน์ซ้ำ (เช่น name_funding / funding_name)

      if (key === 'budget_amount' || key === 'year_received_budget') {
        out[label] = this.toNumber(value);
      } else if (/_date$/.test(key)) {
        out[label] = this.thaiDate(value);
      } else {
        out[label] = this.cell(value);
      }
    }
    return out;
  }

  private detailOf(r: any): any {
    return r.project_detail ?? r.article_detail ?? r.innovation_detail ?? {};
  }

  private typeLabelOf(r: any): string {
    const type = r.type ?? r.research_type;
    return type ? this.getTypeLabel(type, r.article_type) : '-';
  }

  private subTypeLabelOf(r: any): string {
    if ((r.type ?? r.research_type) !== 'ARTICLE') return '-';
    const d = this.detailOf(r);
    return (
      [r.article_type, d.con_type ?? r.con_type, d.db_type ?? r.db_type]
        .filter((x) => x && x !== '-')
        .join(' / ') || '-'
    );
  }

  private sortMembers(list: any): any[] {
    if (!Array.isArray(list)) return [];
    return [...list].sort((a, b) => Number(a?.no ?? 0) - Number(b?.no ?? 0));
  }

  private memberName(m: any): string {
    return (
      m?.name ||
      m?.full_name ||
      [m?.prefix_th, m?.first_name, m?.last_name].filter(Boolean).join(' ') ||
      '-'
    );
  }

  /** "ผศ. ก (หัวหน้าโครงการ); นาย ข (ผู้ร่วมวิจัย)" */
  private memberList(list: any[], withOrg = false): string {
    if (!list.length) return '-';
    return list
      .map((m) => {
        const extra = [m?.role, withOrg ? m?.organization : null]
          .filter((x) => x && x !== '-')
          .join(', ');
        return extra ? `${this.memberName(m)} (${extra})` : this.memberName(m);
      })
      .join('; ');
  }

  /** ดึงสาขา OECD 3 ระดับจาก oecd[].oecd_full[].parent.parent */
  private oecdInfo(r: any): { main: string; sub: string; child: string } {
    const mains: string[] = [];
    const subs: string[] = [];
    const childs: string[] = [];
    const label = (n: any) => (n ? `${n.code ?? ''} ${n.name_th ?? ''}`.trim() : '');

    for (const o of r.oecd ?? []) {
      const fulls: any[] = o?.oecd_full?.length ? o.oecd_full : [null];
      for (const f of fulls) {
        const sub = f?.parent ?? o;
        const main = f?.parent?.parent;
        mains.push(main ? label(main) : o?.main_oecd_name);
        subs.push(label(sub));
        if (f) childs.push(label(f));
      }
    }

    const join = (arr: string[]) =>
      [...new Set(arr.filter(Boolean))].join('; ') || '-';
    return { main: join(mains), sub: join(subs), child: join(childs) };
  }

  private keywordsOf(r: any): string {
    const k = r.keywords ?? this.detailOf(r).keywords;
    if (Array.isArray(k)) {
      return (
        k
          .map((x) => (typeof x === 'string' ? x : x?.keyword))
          .filter(Boolean)
          .join(', ') || '-'
      );
    }
    return k ? String(k) : '-';
  }

  private cell(v: any): string | number {
    if (v === null || v === undefined) return '-';
    if (typeof v === 'number') return v;
    const s = String(v).trim();
    if (!s) return '-';
    return s.length > this.EXCEL_MAX_CELL ? s.slice(0, this.EXCEL_MAX_CELL) + '…' : s;
  }

  /**
   * ลบอักขระที่ XML 1.0 ไม่อนุญาต (สาเหตุที่ Excel แจ้งว่าไฟล์เสียและต้องซ่อมแซม)
   * - control characters เช่น \x00-\x08, \x0B (vertical tab), \x0C (form feed), \x0E-\x1F, \x7F
   *   มักติดมาจากการคัดลอกข้อความจาก Word / PDF
   * - ￾, ￿
   * - surrogate ที่ไม่มีคู่ (เกิดได้จากการตัดข้อความยาวตรงกลางอีโมจิ/อักขระพิเศษ)
   * เก็บ tab (\x09), newline (\x0A), carriage return (\x0D) ไว้ตามเดิม
   */
  private sanitizeXml(v: any): any {
    if (typeof v !== 'string') return v;
    return v
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F￾￿]/g, '')
      .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g, '')
      .replace(/(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1');
  }

  private toNumber(v: any): number | string {
    if (v === null || v === undefined || v === '' || v === '-') return '-';
    const n = Number(v);
    return isNaN(n) ? String(v) : n;
  }

  /** วันที่แบบไทย dd/mm/พ.ศ. (และเวลา ถ้าต้องการ) */
  private thaiDate(v: any, withTime = false): string {
    if (!v || v === '-') return '-';
    const d = v instanceof Date ? v : new Date(v);
    if (isNaN(d.getTime())) return String(v);
    const pad = (n: number) => String(n).padStart(2, '0');
    const date = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear() + 543}`;
    return withTime ? `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}` : date;
  }

  private fileDateStamp(): string {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  /** สร้างชีตจาก rows พร้อมตั้งความกว้างคอลัมน์ + ใส่ตัวกรอง (AutoFilter) ที่หัวตาราง */
  private makeSheet(rows: Record<string, any>[], wideCols: string[] = []): XLSX.WorkSheet {
    const headers: string[] = [];
    rows.forEach((row) =>
      Object.keys(row).forEach((k) => {
        if (!headers.includes(k)) headers.push(k);
      })
    );

    // ทำความสะอาดทุกค่าที่เป็นข้อความ ก่อนเขียนลง XML ของ Excel
    rows = rows.map((row) => {
      const clean: Record<string, any> = {};
      for (const [k, v] of Object.entries(row)) clean[k] = this.sanitizeXml(v);
      return clean;
    });

    const ws = XLSX.utils.json_to_sheet(rows, { header: headers });

    ws['!cols'] = headers.map((h) => {
      if (wideCols.includes(h)) return { wch: 80 };
      let longest = h.length;
      for (const row of rows) {
        const len = String(row[h] ?? '').length;
        if (len > longest) longest = len;
      }
      return { wch: Math.min(Math.max(longest + 2, 8), 60) };
    });

    if (ws['!ref']) ws['!autofilter'] = { ref: ws['!ref'] };
    return ws;
  }

  // ============================================================
  // Navigation
  // ============================================================

  goToResearch(id: number, type: 'ARTICLE' | 'PROJECT' | 'INNOVATION') {
    const routeMap: Record<string, string> = {
      PROJECT: 'project',
      ARTICLE: 'article',
      INNOVATION: 'innovation',
    };
    const mappedType = routeMap[type];
    let basePath = '/performance';

    if (this.authService.isLoggedIn()) {
      basePath = this.authService.isAdmin()
        ? '/admin/performance-by-departmaent'
        : '/user/performance-by-departmaent';
    }

    this.router.navigate([basePath, mappedType, id]);
  }

  trackById(_: number, item: any): number {
    return item.id;
  }

  @HostListener('document:click')
  closeAll() {
    this.activeDropdown = null;
  }

  @HostListener('window:resize')
  setChartView(): void {
    const w = window.innerWidth;
    if (w < 640) {
      this.chartView = [280, 280];
    } else if (w < 1024) {
      this.chartView = [340, 340];
    } else {
      this.chartView = [390, 390];
    }
  }

  onChartSelect(event: any): void {
    const item = this.single.find((d) => d.name === event.name);
    if (!item) return;

    const total = this.single.reduce((sum, d) => sum + d.value, 0);
    const percent = total > 0 ? ((item.value / total) * 100).toFixed(1) : '0';

    // ดึงสีจาก colorScheme.domain ตาม index จริง
    const index = this.single.indexOf(item);
    const color =
      this.colorScheme.domain[index % this.colorScheme.domain.length];

    Swal.fire({
      title: item.name,
      html: `
        <div style="
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 12px;
          padding: 8px 0 4px;
        ">
          <div style="
            width: 48px;
            height: 5px;
            border-radius: 99px;
            background: ${color};
          "></div>
  
          <div style="display: flex; align-items: baseline; gap: 6px;">
            <span style="
              font-size: 2.4rem;
              font-weight: 700;
              color: ${color};
              line-height: 1;
            ">${item.value}</span>
            <span style="
              font-size: 1rem;
              font-weight: 500;
              color: #555;
            ">ผลงาน</span>
          </div>
  
          <div style="
            background: #f5f5f5;
            border-radius: 20px;
            padding: 4px 16px;
          ">
            <span style="font-size: 0.875rem; color: #888; font-weight: 500;">
              ${percent}% ของทั้งหมด
            </span>
          </div>
        </div>
      `,
      confirmButtonColor: '#f2cb05',
      confirmButtonText: 'ปิด',
      width: 320,
    });
  }
}