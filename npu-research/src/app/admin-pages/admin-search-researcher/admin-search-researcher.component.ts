import { Component, HostListener } from '@angular/core';
import { Router } from '@angular/router';
import { ApexChart, ApexLegend } from 'ng-apexcharts';
import { AuthService } from '../../services/auth.service';
import { SearchService } from '../../services/search.service';
import { Researcher } from '../../models/search-researchers.model';
import { Expertise, Organization } from '../../models/get-researcher.model';
import { MainComponent } from '../../shared/layouts/main/main.component';
import { Color, LegendPosition, ScaleType } from '@swimlane/ngx-charts';
import Swal from 'sweetalert2';
import * as XLSX from 'xlsx';

@Component({
  selector: 'app-admin-search-researcher',
  standalone: false,
  templateUrl: './admin-search-researcher.component.html',
  styleUrl: './admin-search-researcher.component.css',
})
export class AdminSearchResearcherComponent {
  chartOptions: any;
  isSearched = false;
  researcherName: string = '';

  searchMajor = '';
  selectedMajor = '';
  searchText = '';

  filteredData: Researcher[] = [];
  paginationData: Researcher[] = [];

  pageSize = 10;
  currentPage = 1;

  loading = false;
  exporting = false;
  error: string | null = null;

  /** ===== DONUT CHART ===== */
  donutLabels: string[] = [];
  donutSeries: number[] = [];
  totalResearchers = 0;

  filteredResearchers: Researcher[] = [];
  researchers: Researcher[] = [];
  organizations: Organization[] = [];
  expertises: Expertise[] = [];
  searchFaculitie: string = '';
  selectedFaculty: string | null = null;
  selectedFacultyId: number | null = null;
  selectedMajorId: number | null = null;
  activeDropdown: string | null = null;

  single: { name: string; value: number }[] = [];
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
    private searchService: SearchService
  ) {}

  ngOnInit() {
    this.setChartView();
    MainComponent.showLoading();
    Promise.all([
      this.loadResearch(),
      new Promise((resolve) => setTimeout(resolve, 1000)),
    ]).then(() => MainComponent.hideLoading());
  }

  loadResearch() {
    this.loading = true;
    this.error = null;

    this.searchService.getResearchers().subscribe({
      next: (res) => {
        this.organizations = res.data.organizations;
        this.expertises = res.data.expertises;

        this.loading = false;
      },
      error: (err) => {
        console.error('โหลดข้อมูลล้มเหลว', err);
        this.loading = false;
      },
    });
  }

  /** ===== SEARCH ===== */
  search() {
    this.isSearched = true;
    this.loading = true;

    const payload: any = {};

    if (this.selectedFacultyId) {
      payload.org_id = this.selectedFacultyId;
    }

    if (this.selectedMajorId) {
      payload.expertise_id = this.selectedMajorId;
    }

    if (this.researcherName?.trim()) {
      payload.q = this.researcherName.trim();
    }

    this.searchService.searchResearchers(payload).subscribe({
      next: (res) => {
        const data = res.data;

        this.filteredData = data.result;
        this.filteredResearchers = data.result;
        this.donutLabels = data.graph.map((g) => g.faculty);
        this.donutSeries = data.graph.map((g) => g.count);
        this.totalResearchers = data.total;
        this.single = data.graph.map((g) => ({
          name: g.faculty,
          value: g.count,
        }));
        this.hasData = data.graph.length > 0;
        this.currentPage = 1;
        this.updatePagination();
        this.loading = false;
      },
      error: (err) => {
        console.error('ค้นหาล้มเหลว', err);
        console.log('error body:', err.error);
        this.loading = false;
      },
    });
  }

  /** ===== EXPORT EXCEL ===== */
  exportExcel(): void {
    if (this.filteredData.length === 0 || this.exporting) return;

    this.exporting = true;

    try {
      // Sheet 1: รายชื่อนักวิจัย (ทุกแถวตามผลค้นหา/ตัวกรองปัจจุบัน ไม่ใช่แค่หน้าที่แสดง)
      const rows = this.filteredData.map((r, i) => ({
        'ลำดับ': i + 1,
        'ชื่อ - นามสกุล': r.name ?? '-',
        'สาขาที่เชี่ยวชาญ': r.expertises || '-',
        'หน่วยงาน': r.organization || '-',
        'ตำแหน่ง': r.position || '-',
      }));

      const wsResearchers = XLSX.utils.json_to_sheet(rows);
      wsResearchers['!cols'] = [
        { wch: 8 },
        { wch: 35 },
        { wch: 40 },
        { wch: 45 },
        { wch: 25 },
      ];

      // Sheet 2: สรุปตามหน่วยงาน
      const total = this.single.reduce((sum, d) => sum + d.value, 0);
      const summaryRows = this.single.map((d, i) => ({
        'ลำดับ': i + 1,
        'หน่วยงาน': d.name,
        'จำนวน (คน)': d.value,
        'ร้อยละ': total > 0 ? +((d.value / total) * 100).toFixed(2) : 0,
      }));
      summaryRows.push({
        'ลำดับ': '' as any,
        'หน่วยงาน': 'รวมทั้งหมด',
        'จำนวน (คน)': total,
        'ร้อยละ': total > 0 ? 100 : 0,
      });

      const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
      wsSummary['!cols'] = [{ wch: 8 }, { wch: 45 }, { wch: 14 }, { wch: 10 }];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, wsResearchers, 'รายชื่อนักวิจัย');
      XLSX.utils.book_append_sheet(wb, wsSummary, 'สรุปตามหน่วยงาน');

      XLSX.writeFile(wb, `รายชื่อนักวิจัย_${this.getDateStamp()}.xlsx`);
    } catch (err) {
      console.error('ส่งออก Excel ล้มเหลว', err);
      Swal.fire({
        icon: 'error',
        title: 'ส่งออกไม่สำเร็จ',
        text: 'เกิดข้อผิดพลาดระหว่างสร้างไฟล์ Excel',
        confirmButtonColor: '#f2cb05',
        confirmButtonText: 'ปิด',
      });
    } finally {
      this.exporting = false;
    }
  }

  private getDateStamp(): string {
    const d = new Date();
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  toggleDropdown(name: string, event: MouseEvent) {
    event.stopPropagation();
    this.activeDropdown = this.activeDropdown === name ? null : name;
  }
  @HostListener('document:click')
  closeAll() {
    this.activeDropdown = null;
  }

  selectFaculities(org: Organization | { id: null; faculty: string }) {
    if (org.id === null) {
      this.selectedFaculty = null;
      this.selectedFacultyId = null;
    } else {
      this.selectedFaculty = org.faculty;
      this.selectedFacultyId = org.id;
    }

    this.searchFaculitie = '';
    this.activeDropdown = null;
  }

  filteredFaculties(): (Organization | { id: null; faculty: string })[] {
    const all = { id: null, faculty: 'หน่วยงานทั้งหมด' };

    if (!this.searchFaculitie) return [all, ...this.organizations];

    return this.organizations.filter((org) =>
      org.faculty.toLowerCase().includes(this.searchFaculitie.toLowerCase())
    );
  }

  selectMajor(exper: Expertise) {
    this.selectedMajor = exper.name_th;
    this.selectedMajorId = exper.expertise_id;
    this.activeDropdown = null;
    this.searchMajor = '';
  }

  filteredMajor(): Expertise[] {
    if (!this.searchMajor) return this.expertises;

    return this.expertises.filter((exper) =>
      exper.name_th.toLowerCase().includes(this.searchMajor.toLowerCase())
    );
  }

  onSearch(): void {
    const keyword = this.searchText.toLowerCase().trim();

    if (this.selectedFacultyId || this.selectedMajorId || this.researcherName) {
      this.search();
      return;
    }

    if (!keyword) {
      this.filteredData = [...this.filteredResearchers];
    } else {
      this.filteredData = this.filteredResearchers.filter(
        (item) =>
          (item.organization ?? '').toLowerCase().includes(keyword) ||
          (item.expertises ?? '').toLowerCase().includes(keyword) ||
          (item.name ?? '').toLowerCase().includes(keyword) ||
          (item.position ?? '').toLowerCase().includes(keyword)
      );
    }

    this.currentPage = 1;
    this.updatePagination();
  }

  updatePagination(): void {
    const start = (this.currentPage - 1) * this.pageSize;
    const end = start + this.pageSize;

    this.paginationData = this.filteredData.slice(start, end);
  }

  goToUserProfile(userId: number) {
    if (!this.authService.isLoggedIn()) {
      this.router.navigate(['/login']);
      return;
    }

    const base = this.authService.isAdmin() ? 'admin' : 'user';
    this.router.navigate(['/', base, 'profile-public', userId]);
  }

  changePage(page: number) {
    if (page < 1 || page > this.totalPages) return;
    if (page === this.currentPage) return;

    this.currentPage = page;
    this.updatePagination();
  }

  get totalPages(): number {
    return Math.ceil(this.filteredData.length / this.pageSize);
  }

  get totalItems(): number {
    return this.filteredData.length;
  }

  get pages(): number[] {
    return Array.from({ length: this.totalPages }, (_, i) => i + 1);
  }

  get visiblePages(): (number | string)[] {
    const total = this.totalPages;
    const current = this.currentPage;
    const pages: (number | string)[] = [];

    if (total <= 5) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }

    pages.push(1);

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

  @HostListener('window:resize')
  setChartView(): void {
    const w = window.innerWidth;
    if (w < 640) {
      this.chartView = [w - 40, 260];
    } else if (w < 1024) {
      this.chartView = [420, 320];
    } else {
      this.chartView = [0, 350];
    }
  }

  onChartSelect(event: any): void {
    const item = this.single.find((d) => d.name === event.name);
    if (!item) return;

    const total = this.single.reduce((sum, d) => sum + d.value, 0);
    const percent = total > 0 ? ((item.value / total) * 100).toFixed(1) : '0';

    // ดึงสีจาก colorScheme.domain ตาม index เดียวกับใน chart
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