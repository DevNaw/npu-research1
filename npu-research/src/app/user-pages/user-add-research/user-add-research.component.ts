import { Component, HostListener } from '@angular/core';
import { Major, Sub, Child } from '../../models/subject.model';
import { ResearchProjectData } from '../../models/researchs-detai.model';
import { Researcher } from '../../models/researchers.model';
import {
  ExternalMemberRow,
  InternalMemberRow,
} from '../../models/member.model';
import { ActivatedRoute, Router } from '@angular/router';
import { ResearchService } from '../../services/research.service';
import Swal from 'sweetalert2';
import { Funding } from '../../models/funding.model';
import { FundingService } from '../../services/funding.service';
import { MainComponent } from '../../shared/layouts/main/main.component';
import { firstValueFrom } from 'rxjs';
import {
  DuplicateResearchItem,
  ResearchTypeApi,
} from '../../models/duplicate-check.model';

const FIRST_AUTHOR = 'หัวหน้าโครงการ';
const RESEARCH_TYPE: ResearchTypeApi = 'PROJECT';

/** ทำให้ชื่อที่ต่างกันแค่ช่องว่าง/ตัวพิมพ์ กลายเป็นค่าเดียวกัน (ใช้ระบุว่าช่องไหนซ้ำ) */
function normalizeTitle(v: string | null | undefined): string {
  return (v ?? '')
    .normalize('NFC')
    .replace(/\u0E4D\u0E32/g, '\u0E33') // นิคหิต+สระอา → สระอำ
    .replace(/[\s\u00A0\u200B-\u200D\u2060\uFEFF]+/g, '')
    .toLowerCase();
}

const DEFAULT_RESEARCH: ResearchProjectData = {
  id: 0,
  title_th: '',
  title_en: '',
  abstract: '',
  abstract_en: '',
  keywords: [],
  year: '',
  status: '',
  published_date: '',
  call_other: null,
  image: '',
  source_funds: '',
  name_funding: '',
  budget_amount: '',
  year_received_budget: 0,
  research_area: '',
  usable_area: '',
  start_date: '',
  end_date: '',
  responsibilities: '',
  subject_area_id: 0,
  internal_members: [{ user_id: 0, role: '', no: '' }],
  external_members: [{ full_name: '', role: '', organization: '', no: '' }],
  full_report: null,
  contract_file: null,
  oecd_id: 0,
  funding_code: '',
  funding_id: null,
};

@Component({
  selector: 'app-user-add-research',
  standalone: false,
  templateUrl: './user-add-research.component.html',
  styleUrl: './user-add-research.component.css',
})
export class UserAddResearchComponent {
  isEdit = false;
  activeDropdown: string | null = null;
  activeRowIndex: number | null = null;
  activeMajor: Major | null = null;

  oecdList: Major[] = [];

  selectedMajor: Major | null = null;
  selectedSub: Sub | null = null;
  selectedSubSub: Child | null = null;

  searchMajor = '';
  searchSub = '';

  researchers: Researcher[] = [];
  filteredResearchers: Researcher[] = [];
  searchResearcher = '';

  internalRow: InternalMemberRow[] = [
    { id: 0, researcher_id: null, name: '', responsibilities: '' },
  ];
  externalRow: ExternalMemberRow[] = [
    { name: '', organization: '', responsibilities: '' },
  ];

  selectedFileName = '';
  selectedFile: File | null = null;
  selectedContractFile: File | null = null;
  selectedContractFileName = '';

  projectData: ResearchProjectData = { ...DEFAULT_RESEARCH };

  researchId?: number;

  fundings: Funding[] = [];

  abstractType: string = '';

  keywordInput = '';
  keywordInputEn = '';

  searchSubSub = '';
  thaiYears: number[] = [];

  /** ===== ตรวจชื่อซ้ำ ===== */
  submitting = false;
  dupChecking = false;
  dupSameType: DuplicateResearchItem[] = [];
  dupOtherType: DuplicateResearchItem[] = [];
  dupField = { th: false, en: false };
  private dupSeq = 0;
  private dupCheckedKey = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private service: ResearchService,
    private fundingService: FundingService
  ) {}

  ngOnInit(): void {
    MainComponent.showLoading();
    this.loadSubjectArea();
    this.loadResearchersData();
    this.loadFundings();
    this.generateThaiYears();

    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');

      if (id) {
        this.isEdit = true;
        this.projectData.id = +id;
        this.loadProjectData(this.projectData.id);
      } else {
        this.isEdit = false;
      }
      MainComponent.hideLoading();
    });
  }

  // =========== Load Data ==========
  loadSubjectArea(): void {
    this.service.getSubjectArea().subscribe({
      next: (res) => {
        this.oecdList = res.data.oecd;
      },
      error: (err) => {
        console.error('Failed to load Subject Area:', err);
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

  loadResearchersData(): void {
    this.service.getResearchers().subscribe({
      next: (res) => {
        this.researchers = res.data.$researchers ?? [];
        this.filteredResearchers = this.researchers;
      },
      error: (err) => {
        console.error('Failed to load researchers:', err);
      },
    });
  }

  loadProjectData(id: number): void {
    this.service.getProjectById(id).subscribe({
      next: (res) => {
        const data = res.data.projectDetail;
        const oecd = data.oecd?.[0];
        if (oecd) {
          this.selectedMajor = {
            major_id: oecd.major_id,
            name_th: oecd.name_th,
            children: [oecd.children],
          };
          this.selectedSub = oecd.children;
          this.selectedSubSub = oecd.children?.children;
        }

        this.projectData = {
          ...this.projectData,
          ...data,
          keywords: data.keywords?.map((k: any) => k.keyword) ?? [],
        };

        if (data.abstract) {
          this.abstractType = 'th';
        } else if (data.abstract_en) {
          this.abstractType = 'en';
        }

        this.selectedFileName = data.full_report?.file_name ?? '';
        this.selectedContractFileName = data.contract_file?.file_name ?? '';

        if (data.internal_members?.length) {
          this.internalRow = data.internal_members.map(
            (m: any, index: number) => ({
              id: index,
              researcher_id: m.user_id,
              name: m.full_name ?? '',
              responsibilities: m.role ?? '',
            })
          );
        }

        if (data.external_members?.length) {
          this.externalRow = data.external_members.map(
            (m: any, index: number) => ({
              id: index + 1,
              name: m.full_name ?? '',
              organization: m.organization ?? '',
              responsibilities: m.role ?? '',
            })
          );
        }
      },
      error: (err) => {
        console.error('Failed to load article:', err);
      },
    });
  }

  toggleDropdown(type: string, event: Event): void {
    event.stopPropagation();

    if (this.activeDropdown === type) {
      this.activeDropdown = null;
    } else {
      this.activeDropdown = type;

      if (this.selectedSub) {
        this.activeMajor =
          this.oecdList.find((m) =>
            m.children.some((c) => c.sub_id === this.selectedSub?.sub_id)
          ) ?? null;

        this.selectedMajor = this.activeMajor;
        this.selectedSub =
          this.activeMajor?.children.find(
            (c) => c.sub_id === this.selectedSub?.sub_id
          ) ?? null;
      }
    }
  }

  @HostListener('document: click')
  closeAll(): void {
    this.activeDropdown = null;
    this.activeMajor = null;
    this.activeRowIndex = null;
  }

  selectValue<K extends keyof ResearchProjectData>(
    field: K,
    value: ResearchProjectData[K]
  ): void {
    if (
      field === 'responsibilities' &&
      value === FIRST_AUTHOR &&
      this.isFirstAuthorTaken()
    )
      return;

    this.projectData[field] = value;
    this.activeDropdown = null;
  }

  selectSub(sub: any): void {
    this.selectedSub = sub;
    this.projectData.subject_area_id = sub.sub_id;

    const major = this.oecdList.find((m) =>
      m.children.some((c) => c.sub_id === sub.sub_id)
    );

    if (major) {
      this.selectedMajor = major;
      this.activeMajor = major;
    }

    this.activeDropdown = null;

    setTimeout(() => {
      this.scrollToSelectedSub();
    });
  }

  selectMajor(m: Major) {
    this.selectedMajor = m;
    this.selectedSub = null;
    this.selectedSubSub = null;
    this.searchSub = '';
    this.searchSubSub = '';

    this.projectData.subject_area_id = 0;
    this.activeDropdown = null;
  }

  selectRowResponsibility(row: any, value: string) {
    if (value === FIRST_AUTHOR && this.isFirstAuthorTaken(row)) {
      return;
    }

    row.responsibilities = value;
    this.activeDropdown = null;
  }

  selectResearcher(r: Researcher, row: InternalMemberRow): void {
    if (this.isResearcherAlreadySelected(r.user_id, row)) {
      Swal.fire({
        icon: 'warning',
        title: 'เลือกซ้ำไม่ได้',
        text: 'ผู้ร่วมโครงการคนนี้ถูกเลือกแล้ว',
        confirmButtonColor: '#3085d6',
      });
      return;
    }

    row.name = r.full_name;
    row.researcher_id = r.user_id;

    this.activeRowIndex = null;
  }

  toggleMajor(major: Major, event: Event): void {
    event.stopPropagation();

    this.activeMajor =
      this.activeMajor?.major_id === major.major_id ? null : major;
  }

  selectSubSub(subSub: any) {
    this.selectedSubSub = subSub;
    this.projectData.subject_area_id = subSub.child_id;

    this.activeDropdown = null;
  }

  isFirstAuthorTaken(excludeRow?: any): boolean {
    if (this.projectData.responsibilities === FIRST_AUTHOR) return true;

    return [...this.internalRow, ...this.externalRow].some(
      (row) => row !== excludeRow && row.responsibilities === FIRST_AUTHOR
    );
  }

  addInternalRow(): void {
    this.internalRow.push({
      id: this.internalRow.length,
      researcher_id: null,
      name: '',
      responsibilities: '',
    });
  }

  removeInternalRow(index: number): void {
    this.internalRow.splice(index, 1);
  }

  addExternalRow(): void {
    this.externalRow.push({
      name: '',
      organization: '',
      responsibilities: '',
    });
  }

  removeExternalRow(index: number): void {
    this.externalRow.splice(index, 1);
  }

  trackById(index: number) {
    return index;
  }

  onFocus(index: InternalMemberRow): void {
    this.activeRowIndex = index.id;
    this.filteredResearchers = this.researchers;
  }

  onSearch(value: string): void {
    this.filteredResearchers = value
      ? this.researchers.filter((r) =>
          r.full_name?.toLowerCase().includes(value.toLowerCase())
        )
      : this.researchers;
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;

    if (input.files && input.files.length > 0) {
      const file = input.files[0];

      this.selectedFile = file;
      this.selectedFileName = this.selectedFile.name;
    }
  }

  removeFile() {
    this.selectedFile = null;
    this.selectedFileName = '';
    this.projectData.full_report = null;
  }

  removeFileI() {
    this.selectedContractFile = null;
    this.selectedContractFileName = '';
    this.projectData.contract_file = null;
  }

  onContractFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;

    if (input.files && input.files.length > 0) {
      const file = input.files[0];

      this.selectedContractFile = file;
      this.selectedContractFileName = this.selectedContractFile.name;
    }
  }

  removeContractFile() {
    this.selectedContractFile = null;
    this.selectedContractFileName = '';
    this.projectData.contract_file = null;
  }

  // =========== ตรวจชื่อซ้ำ ==========
  onTitleChange(): void {
    // แก้ชื่อเมื่อไหร่ ผลเดิมถือว่าใช้ไม่ได้ → ล้าง แล้วเช็คใหม่ตอน blur / submit
    this.dupSeq++;
    this.dupChecking = false;
    this.dupCheckedKey = '';
    this.dupSameType = [];
    this.dupOtherType = [];
    this.dupField = { th: false, en: false };
  }

  /**
   * เรียก API check-duplicate แล้วแยกผลเป็น ซ้ำประเภทเดียวกัน (บล็อก) / ซ้ำประเภทอื่น (เตือน)
   * คืนค่า true = มีชื่อซ้ำกับโครงการวิจัยอื่น → ห้ามบันทึก
   * ถ้าเรียก API ไม่สำเร็จจะไม่บล็อก (ให้ backend เป็นด่านสุดท้ายตอนบันทึก)
   */
  async checkDuplicateTitle(force = false): Promise<boolean> {
    const th = (this.projectData.title_th ?? '').trim();
    const en = (this.projectData.title_en ?? '').trim();

    if (!th && !en) {
      this.onTitleChange();
      return false;
    }

    const key = `${normalizeTitle(th)}|${normalizeTitle(en)}`;
    if (!force && key === this.dupCheckedKey) {
      return this.dupSameType.length > 0;
    }

    const seq = ++this.dupSeq;
    this.dupChecking = true;

    try {
      const res = await firstValueFrom(
        this.service.checkDuplicate({
          research_type: RESEARCH_TYPE,
          ...(th ? { title_th: th } : {}),
          ...(en ? { title_en: en } : {}),
        })
      );

      // ผู้ใช้พิมพ์ต่อระหว่างรอผล → ทิ้งผลเก่า
      if (seq !== this.dupSeq) return this.dupSameType.length > 0;

      // ตอนแก้ไข ไม่นับตัวเอง
      const list = (res.data?.result ?? []).filter(
        (r) => !(this.isEdit && r.id === this.projectData.id)
      );

      this.dupSameType = list.filter(
        (r) => r.same_type || r.research_type === RESEARCH_TYPE
      );
      this.dupOtherType = list.filter((r) => !this.dupSameType.includes(r));

      const nTh = normalizeTitle(th);
      const nEn = normalizeTitle(en);
      this.dupField = {
        th: !!nTh && this.dupSameType.some((r) => normalizeTitle(r.title_th) === nTh),
        en:
          !!nEn &&
          nEn !== '-' &&
          this.dupSameType.some((r) => normalizeTitle(r.title_en) === nEn),
      };
      // API บอกว่าซ้ำแต่จับคู่ช่องไม่ได้ (เช่น backend normalize ต่างจากเรา) → ไฮไลต์ช่องไทย
      if (this.dupSameType.length && !this.dupField.th && !this.dupField.en) {
        this.dupField.th = !!th;
      }

      this.dupCheckedKey = key;
      return this.dupSameType.length > 0;
    } catch (err) {
      console.error('ตรวจสอบชื่อซ้ำไม่สำเร็จ', err);
      this.dupCheckedKey = '';
      return false;
    } finally {
      if (seq === this.dupSeq) this.dupChecking = false;
    }
  }

  dupTitle(r: DuplicateResearchItem): string {
    return r.title_th && r.title_th !== '-' ? r.title_th : r.title_en || '-';
  }

  typeLabel(type: ResearchTypeApi): string {
    const map: Record<ResearchTypeApi, string> = {
      PROJECT: 'โครงการวิจัย',
      ARTICLE: 'บทความ',
      INNOVATION: 'นวัตกรรม',
    };
    return map[type] ?? type;
  }

  /** เปิดผลงานที่ซ้ำในแท็บใหม่ (ฟอร์มที่กรอกอยู่จะไม่หาย) */
  openDuplicate(r: DuplicateResearchItem): void {
    const routeMap: Record<ResearchTypeApi, string> = {
      PROJECT: 'project',
      ARTICLE: 'article',
      INNOVATION: 'innovation',
    };
    const url = this.router.serializeUrl(
      this.router.createUrlTree(['/performance', routeMap[r.research_type], r.id])
    );
    window.open(url, '_blank');
  }

  async submit() {
    if (this.submitting) return;
    if (!this.validateForm()) {
      return;
    }

    this.submitting = true;
    const blocked = await this.checkDuplicateTitle(true);

    if (blocked) {
      this.submitting = false;
      const first = this.dupSameType[0];
      Swal.fire({
        icon: 'warning',
        title: 'ชื่องานวิจัยซ้ำ',
        html: `มีโครงการวิจัยชื่อนี้อยู่แล้ว ${this.dupSameType.length} รายการ<br>
          <small style="color:#888">เช่น ${first.research_code ?? ''} ${this.dupTitle(first)}</small><br><br>
          กรุณาเปลี่ยนชื่องานวิจัยก่อนบันทึก`,
        confirmButtonColor: '#f2cb05',
        confirmButtonText: 'รับทราบ',
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const formData = this.buildFormData();

    Swal.fire({
      title: 'กำลังบันทึก...',
      allowOutsideClick: false,
      didOpen: () => Swal.showLoading(),
    });

    const request$ = this.isEdit
      ? this.service.updateProject(this.projectData.id, formData)
      : this.service.createProject(formData);
    request$.subscribe({
      next: (res: any) => {
        this.submitting = false;
        Swal.fire({
          icon: 'success',
          title: this.isEdit ? 'อัพเดทสำเร็จ' : 'บันทึกสำเร็จ',
          showConfirmButton: false,
          timer: 1000,
        });
        if (this.isEdit) {
          setTimeout(() => {
            this.router
              .navigate(['/performance/project', this.projectData.id])
              .then(() => {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              });
          }, 1000);
        } else {
          this.router.navigate(['/performance/project', res.data.research_id]);
          this.resetForm();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      },
      error: (err) => {
        console.error(err);
        this.submitting = false;
        Swal.fire({
          icon: 'error',
          title: this.isEdit ? 'อัพเดทไม่สำเร็จ' : 'บันทึกไม่สำเร็จ',
        });
      },
    });
  }

  buildFormData(): FormData {
    const fd = new FormData();
    const d = this.projectData;
    let funding_code = '';

    const required = (key: string, val: any) =>
      fd.append(key, val !== null && val !== undefined ? String(val) : '');

    const optional = (key: string, val: any) => {
      if (val !== null && val !== undefined && val !== '') {
        fd.append(key, val);
      }
    };
    const subSub = this.selectedSubSub?.child_id ?? '';

    required('title_th', d.title_th);
    required('title_en', d.title_en);
    optional('abstract', d.abstract);
    optional('abstract_en', d.abstract_en);

    d.keywords.forEach((k, i) => {
      fd.append(`keywords[${i}]`, k);
    });

    required('published_date', d.published_date);
    required('source_funds', d.source_funds);
    required('name_funding', d.name_funding);
    required('budget_amount', d.budget_amount);
    required('year_received_budget', d.year_received_budget);
    optional('research_area', d.research_area);
    optional('usable_area', d.usable_area);
    required('responsibilities', d.responsibilities);
    required('status', d.status);

    if (d.subject_area_id > 0)
      fd.append('subject_area_id', String(d.subject_area_id));
    if (this.selectedFile) fd.append('full_report', this.selectedFile);
    if (this.selectedContractFile)
      fd.append('contract_file', this.selectedContractFile);

    if (d?.source_funds === 'แหล่งทุนภายใน') {
      funding_code = '01';
    
    } else if (d?.source_funds === 'แหล่งทุนภายนอก') {
    
      const selectedFund = this.fundings?.find(
        (f) => f?.funding_name === d?.name_funding
      );
      
      funding_code = selectedFund?.funding_code ?? '';
    } else {
      funding_code = '99';
    }

    required('oecd_id', subSub);
    optional('funding_code', d.funding_code);
    optional('funding_id', d.funding_id);

    this.internalRow
      .filter((r) => r.researcher_id)
      .forEach((r, i) => {
        fd.append(`internal_members[${i}][user_id]`, String(r.researcher_id));
        fd.append(`internal_members[${i}][role]`, r.responsibilities ?? '');
        fd.append(`internal_members[${i}][no]`, String(i + 1));
      });

    this.externalRow
      .filter((r) => r.name)
      .forEach((r, i) => {
        fd.append(`external_members[${i}][full_name]`, r.name);
        fd.append(`external_members[${i}][role]`, r.responsibilities ?? '');
        fd.append(`external_members[${i}][organization]`, r.organization);
        fd.append(`external_members[${i}][no]`, String(i + 1));
      });

    return fd;
  }

  resetForm(): void {
    this.projectData = { ...DEFAULT_RESEARCH };
    this.internalRow = [
      { id: 0, researcher_id: null, name: '', responsibilities: '' },
    ];
    this.externalRow = [{ name: '', organization: '', responsibilities: '' }];
    this.selectedFile = null;
    this.selectedFileName = '';
    this.selectedContractFile = null;
    (this.selectedContractFileName = ''), (this.selectedMajor = null);
    this.selectedSub = null;
    this.searchMajor = '';
    this.onTitleChange();
  }

  goToResearchDetail() {
    this.router.navigate(['/user/profile']);
  }

  isResearcherAlreadySelected(
    userId: number,
    currentRow: InternalMemberRow
  ): boolean {
    return this.internalRow.some(
      (row) => row !== currentRow && row.researcher_id === userId
    );
  }

  getAvailableResearchers(row: InternalMemberRow): Researcher[] {
    return this.filteredResearchers.filter(
      (res) =>
        !this.internalRow.some(
          (r) => r !== row && r.researcher_id === res.user_id
        )
    );
  }

  validateForm(): boolean {
    const d = this.projectData;

    if (
      !d.title_th ||
      !d.title_en ||
      !d.source_funds ||
      !d.name_funding ||
      !d.budget_amount ||
      !d.year_received_budget
    ) {
      Swal.fire({
        icon: 'warning',
        title: 'กรอกข้อมูลไม่ครบ',
        text: 'กรุณากรอกข้อมูลบทความให้ครบถ้วน',
      });
      return false;
    }

    const invalidInternal = this.internalRow.some(
      (r) => r.researcher_id && !r.responsibilities
    );

    if (invalidInternal) {
      Swal.fire({
        icon: 'warning',
        title: 'ข้อมูลผู้ร่วมโครงการไม่ครบ',
        text: 'กรุณาเลือกประเภทความรับผิดชอบให้ครบ',
      });
      return false;
    }

    // ✅ external member
    const invalidExternal = this.externalRow.some(
      (r) => (r.name && !r.responsibilities) || (r.responsibilities && !r.name)
    );

    if (invalidExternal) {
      Swal.fire({
        icon: 'warning',
        title: 'ข้อมูลผู้ร่วมภายนอกไม่ครบ',
        text: 'กรุณากรอกชื่อและประเภทความรับผิดชอบให้ครบ',
      });
      return false;
    }

    return true;
  }

  addKeyword(event: KeyboardEvent, type: string) {
    if (event.key === 'Enter') {
      event.preventDefault();

      if (type === 'th') {
        if (this.projectData.keywords.length >= 5) return;

        if (this.keywordInput.trim()) {
          this.projectData.keywords.push(this.keywordInput.trim());
          this.keywordInput = '';
        }
      }

      if (type === 'en') {
        if (this.projectData.keywords.length >= 5) return;

        if (this.keywordInputEn.trim()) {
          this.projectData.keywords.push(this.keywordInputEn.trim());
          this.keywordInputEn = '';
        }
      }
    }
  }

  removeKeyword(i: number) {
    this.projectData.keywords.splice(i, 1);
  }

  removeKeywordEn(i: number) {
    this.projectData.keywords.splice(i, 1);
  }

  scrollToSelectedSub() {
    if (!this.selectedSub) return;

    setTimeout(() => {
      const element = document.querySelector(
        `[data-id="${this.selectedSub?.sub_id}"]`
      ) as HTMLElement;

      if (element) {
        element.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }
    }, 200);
  }

  filteredSubs() {
    if (!this.selectedMajor) return [];

    return (this.selectedMajor.children || []).filter((s: Sub) =>
      (s.name_th || '')
        .toLowerCase()
        .includes((this.searchSub || '').toLowerCase())
    );
  }

  filteredSubSubs() {
    if (!this.selectedSub) return [];

    return (this.selectedSub.children || []).filter((ss: Child) =>
      (ss.name_th || '')
        .toLowerCase()
        .includes((this.searchSubSub || '').toLowerCase())
    );
  }

  generateThaiYears() {
    const currentYear = new Date().getFullYear() + 543;

    this.thaiYears = [];
    for (let i = 0; i < 70; i++) {
      this.thaiYears.push(currentYear - i);
    }
  }

  selectYear(year: number) {
    this.projectData.year_received_budget = year;
    this.activeDropdown = null;
  }

  onAbstractTypeChange(type: 'th' | 'en') {
    this.abstractType = type;
  
    if (type === 'en') {
      // 👇 reset ตอนเลือก EN
      this.keywordInputEn = '';
      this.projectData.keywords = [];
      this.projectData.abstract_en = '';
    } else {
      // 👇 reset ตอนเลือก TH
      this.keywordInput = '';
      this.projectData.keywords = [];
      this.projectData.abstract = '';
    }
  }

  handleTab(event: KeyboardEvent) {
    if (event.key === 'Tab') {
      event.preventDefault(); // ❗ หยุดการเปลี่ยน focus
  
      const textarea = event.target as HTMLTextAreaElement;
  
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
  
      // ใส่ tab (\t) หรือจะใช้ช่องว่าง 4 ตัวก็ได้
      const tab = '\t'; // หรือ '    '
  
      textarea.value =
        textarea.value.substring(0, start) +
        tab +
        textarea.value.substring(end);
  
      // อัปเดต cursor
      textarea.selectionStart = textarea.selectionEnd = start + tab.length;
  
      // sync กับ ngModel ตามช่องที่กำลังพิมพ์อยู่
      if (this.abstractType === 'en') {
        this.projectData.abstract_en = textarea.value;
      } else {
        this.projectData.abstract = textarea.value;
      }
    }
  }
}