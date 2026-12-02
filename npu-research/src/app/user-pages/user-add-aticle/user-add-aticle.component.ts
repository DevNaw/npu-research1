import {
  Component,
  ElementRef,
  HostListener,
  QueryList,
  ViewChildren,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import Swal from 'sweetalert2';
import { ResearchService } from '../../services/research.service';
import { Major, Sub, Child } from '../../models/subject.model';
import { Researcher } from '../../models/researchers.model';
import { Article } from '../../models/aticle.model';
import { MainComponent } from '../../shared/layouts/main/main.component';
import { firstValueFrom } from 'rxjs';
import {
  DuplicateResearchItem,
  ResearchTypeApi,
} from '../../models/duplicate-check.model';

interface InternalMemberRow {
  id: number;
  researcher_id: number | null;
  name: string;
  responsibilities: string;
}

interface ExternalMemberRow {
  name: string;
  organization: string;
  responsibilities: string;
}

const FIRST_AUTHOR = 'First Author (ผู้ประพันธ์อันดับแรก)';
const RESEARCH_TYPE: ResearchTypeApi = 'ARTICLE';

/** ทำให้ชื่อที่ต่างกันแค่ช่องว่าง/ตัวพิมพ์ กลายเป็นค่าเดียวกัน (ใช้ระบุว่าช่องไหนซ้ำ) */
function normalizeTitle(v: string | null | undefined): string {
  return (v ?? '')
    .normalize('NFC')
    .replace(/\u0E4D\u0E32/g, '\u0E33') // นิคหิต+สระอา → สระอำ
    .replace(/[\s\u00A0\u200B-\u200D\u2060\uFEFF]+/g, '')
    .toLowerCase();
}

const DEFAULT_ARTICLE: Article = {
  id: 0,
  lang_type: '',
  title_th: '',
  title_en: '',
  abstract: '',
  abstract_en: '',
  keywords: [],
  year: '',
  published_date: '',
  call_other: null,
  image: null,
  db_type: '',
  country: '',
  article_file: null,
  journal_name: '',
  pre_location: '',
  pages: '',
  year_published: 0,
  year_published_ad: 0,
  volume: '',
  volume_no: '',
  is_cooperation: '',
  doi: '',
  subject_area_id: 0,
  responsibilities: '',
  internal_members: [{ user_id: 0, role: '', no: '' }],
  external_members: [{ full_name: '', role: '', organization: '', no: '' }],
  article_type: '',
  major_id: null,
  sub_id: null,
  oecd_id: 0,
  article_type_code: '',
  con_type: '',
  article_published: '',
};

@Component({
  selector: 'app-user-add-aticle',
  standalone: false,
  templateUrl: './user-add-aticle.component.html',
  styleUrl: './user-add-aticle.component.css',
})
export class UserAddAticleComponent {
  @ViewChildren('subItem') subItems!: QueryList<ElementRef>;

  isEdit = false;
  oecdList: Major[] = [];
  selectedSub: Sub | null = null;
  selectedMajor: Major | null = null;
  searchMajor = '';
  searchSub = '';
  thaiYears: number[] = [];
  gregorianYears: number[] = []; 
  searchSubSub = '';
  selectedSubSub: Child | null = null;
  activeDropdown: string | null = null;
  researchers: Researcher[] = [];
  filteredResearchers: Researcher[] = [];
  activeRowIndex: number | null = null;
  internalRow: InternalMemberRow[] = [
    { id: 0, researcher_id: null, name: '', responsibilities: '' },
  ];
  externalRow: ExternalMemberRow[] = [
    { name: '', organization: '', responsibilities: '' },
  ];

  selectedFileName = '';
  selectedFile: File | null = null;
  submitted = false;
  articleData: Article = { ...DEFAULT_ARTICLE };
  researchId?: number;
  activeMajor: Major | null = null;
  searchResearcher = '';
  type: 'th' | 'en' = 'th';
  keywords: string[] = [];
  
  keywordInput = '';
  keywordInputEn = '';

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
    private researchService: ResearchService
  ) {}

  ngOnInit() {
    this.resetForm();

    MainComponent.showLoading();
    this.loadSubjectAreas();
    this.loadResearchersData();
    this.generateThaiYears();

    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');

      if (id) {
        this.isEdit = true;
        this.articleData.id = +id;
        this.loadAticleData(this.articleData.id);
      } else {
        this.isEdit = false;
        // this.resetForm();
      }
      MainComponent.hideLoading();
    });
  }

  loadSubjectAreas(): void {
    this.researchService.getSubjectArea().subscribe({
      next: (res) => {
        this.oecdList = res.data.oecd;
      },
      error: (err) => {
        console.error('Failed to load subject areas:', err);
      },
    });
  }

  loadResearchersData(): void {
    this.researchService.getResearchers().subscribe({
      next: (res) => {
        this.researchers = res.data.$researchers ?? [];
        this.filteredResearchers = this.researchers;
      },
      error: (err) => console.error('Failed to load researchers:', err),
    });
  }

  loadAticleData(id: number): void {
    this.researchService.getArticleById(id).subscribe({
      next: (res) => {
        const data = res.data.researchArticle;
        const oecd = data.oecd?.[0];

        this.type =  data.lang_type as 'th' | 'en';

        if (oecd) {
          this.selectedMajor = {
            major_id: oecd.major_id,
            name_th: oecd.name_th,
            children: [oecd.children],
          };

          this.selectedSub = oecd.children;
          this.selectedSubSub = oecd.children?.children;
        }

        this.articleData = {
          ...this.articleData,
          ...data,
          keywords: (data.keywords || []).map((k: any) => k.keyword),
        };

        if (data.abstract) {
          this.articleData.lang_type = 'th';
        } else if (data.abstract_en) {
          this.articleData.lang_type = 'en';
        }

        this.selectedFileName = data.articleFile?.file_name ?? '';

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
      error: (err) => console.error('Failed to load article:', err),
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

  @HostListener('document:click')
  closeAll(): void {
    this.activeDropdown = null;
    this.activeMajor = null;
    this.activeRowIndex = null;
  }

  selectValue<K extends keyof Article>(field: K, value: Article[K]): void {
    if (
      field === 'responsibilities' &&
      value === FIRST_AUTHOR &&
      this.isFirstAuthorTaken()
    )
      return;
    this.articleData[field] = value;
    this.activeDropdown = null;
  }

  selectSub(sub: Sub): void {
    this.selectedSub = sub;
    this.selectedSubSub = null;
    this.articleData.subject_area_id = sub.sub_id;

    this.selectedMajor =
      this.oecdList.find((m) =>
        m.children.some((c) => c.sub_id === sub.sub_id)
      ) ?? null;

    this.activeDropdown = null;
  }

  selectMajor(m: Major) {
    this.selectedMajor = m;
    this.selectedSub = null;
    this.selectedSubSub = null;
    this.searchSub = '';
    this.searchSubSub = '';

    this.articleData.subject_area_id = 0;
    this.activeDropdown = null;
  }

  selectSubSub(subSub: Child) {
    this.selectedSubSub = subSub;
    this.articleData.subject_area_id = subSub.child_id;

    this.activeDropdown = null;
  }

  // -------- First Author Guard -------------------------------------------------------
  isFirstAuthorTaken(excludeRow?: any): boolean {
    if (this.articleData.responsibilities === FIRST_AUTHOR) return true;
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

  removeExternalRow(index: number) {
    this.externalRow.splice(index, 1);
  }

  selectRowResponsibility(row: any, value: string): void {
    if (value === FIRST_AUTHOR && this.isFirstAuthorTaken(row)) {
      return;
    }

    row.responsibilities = value;
    this.activeDropdown = null;
  }

  trackById(index: number) {
    return index;
  }

  // ----- Researcher Search -------------------------------------------------------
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

  // -----File -------------------------------------------------------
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
    this.articleData.article_file = null;
  }

  // ----- ตรวจชื่อซ้ำ -------------------------------------------------------
  onTitleChange(): void {
    // แก้ชื่อ/เปลี่ยนภาษาเมื่อไหร่ ผลเดิมใช้ไม่ได้ → ล้าง แล้วเช็คใหม่ตอน blur / submit
    this.dupSeq++;
    this.dupChecking = false;
    this.dupCheckedKey = '';
    this.dupSameType = [];
    this.dupOtherType = [];
    this.dupField = { th: false, en: false };
  }

  /**
   * เรียก API check-duplicate (ส่งเฉพาะชื่อของภาษาที่เลือก + exclude_id ตอนแก้ไข)
   * คืนค่า true = ซ้ำกับบทความ/วารสารอื่น → ห้ามบันทึก
   * ถ้าเรียก API ไม่สำเร็จจะไม่บล็อก (ให้ backend เป็นด่านสุดท้ายตอนบันทึก)
   */
  async checkDuplicateTitle(force = false): Promise<boolean> {
    const lang = this.type;
    const title = (
      (lang === 'th' ? this.articleData.title_th : this.articleData.title_en) ?? ''
    ).trim();

    if (!title) {
      this.onTitleChange();
      return false;
    }

    const key = `${lang}|${normalizeTitle(title)}`;
    if (!force && key === this.dupCheckedKey) {
      return this.dupSameType.length > 0;
    }

    const seq = ++this.dupSeq;
    this.dupChecking = true;

    try {
      const res = await firstValueFrom(
        this.researchService.checkDuplicate({
          research_type: RESEARCH_TYPE,
          ...(lang === 'th' ? { title_th: title } : { title_en: title }),
          ...(this.isEdit && this.articleData.id
            ? { exclude_id: this.articleData.id }
            : {}),
        })
      );

      // ผู้ใช้พิมพ์ต่อระหว่างรอผล → ทิ้งผลเก่า
      if (seq !== this.dupSeq) return this.dupSameType.length > 0;

      // backend ตัดตัวเองออกให้แล้วผ่าน exclude_id — กรองซ้ำอีกชั้นกันพลาด
      const list = (res.data?.result ?? []).filter(
        (r) => !(this.isEdit && r.id === this.articleData.id)
      );

      this.dupSameType = list.filter(
        (r) => r.same_type || r.research_type === RESEARCH_TYPE
      );
      this.dupOtherType = list.filter((r) => !this.dupSameType.includes(r));

      const blocked = this.dupSameType.length > 0;
      this.dupField = { th: blocked && lang === 'th', en: blocked && lang === 'en' };

      this.dupCheckedKey = key;
      return blocked;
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

  // ----- Submit -------------------------------------------------------
  async submitArticle() {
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
        title: 'ชื่อบทความซ้ำ',
        html: `มีบทความ/วารสารชื่อนี้อยู่แล้ว ${this.dupSameType.length} รายการ<br>
          <small style="color:#888">เช่น ${first.research_code ?? ''} ${this.dupTitle(first)}</small><br><br>
          กรุณาเปลี่ยนชื่อบทความก่อนบันทึก`,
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
      ? this.researchService.updateArticle(this.articleData.id, formData)
      : this.researchService.createArticle(formData);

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
              .navigate(['/performance/article', this.articleData.id])
              .then(() => {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              });
          }, 1000);
        } else {
          this.router.navigate(['/performance/article', res.data.research_id]);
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

  private buildFormData(): FormData {
    const fd = new FormData();
    const d = this.articleData;
    const subSub = this.selectedSubSub?.child_id ?? '';
    let article_type_code = '';

    const required = (key: string, val: any) => fd.append(key, val ?? '');

    const optional = (key: string, val: any) => {
      if (val !== null && val !== undefined && val !== '') {
        fd.append(key, val);
      }
    };

    required('lang_type', this.type);
    if (this.type === 'th') {
      optional('title_th', d.title_th);
    } else {
      optional('title_en', d.title_en);
    }

    optional('abstract', d.abstract);
    optional('abstract_en', d.abstract_en);

    d.keywords.forEach((k, i) => {
      fd.append(`keywords[${i}]`, k);
    });

    if (d.article_type === 'วารสาร') {
      optional('article_published', d.article_published);
    }
    
    required('published_date', d.published_date);
    required('article_type', d.article_type);
    required('journal_name', d.journal_name);
    optional('pages', d.pages);
    if (this.type === 'en') {
      required('year_published_ad', d.year_published_ad);
    } else {
      required('year_published', d.year_published);
    }
    required('volume', d.volume);
    required('volume_no', d.volume_no);

    const isJournal = ['วารสาร', 'Journal'].includes(d.article_type);

    if (isJournal) {
      required('doi', d.doi);
    } else {
      optional('doi', d.doi);
    }
    required('is_cooperation', d.is_cooperation);
    optional('db_type', d.db_type);
    optional('responsibilities', d.responsibilities);
    optional('pre_location', d.pre_location);
    optional('con_type', d.con_type);

    if (d.subject_area_id > 0)
      fd.append('subject_area_id', String(d.subject_area_id));
    if (this.selectedFile) fd.append('article_file', this.selectedFile);

    if (d.db_type === 'Scopus') {
      article_type_code = '01';
    } else if (d.db_type === 'TCI') {
      article_type_code = '02';
    } else if (d.con_type === 'การประชุมวิชาการนานาชาติ') {
      article_type_code = '03';
    } else if (d.con_type === 'การประชุมวิชาการ') {
      article_type_code = '04';
    }

    required('oecd_id', subSub);
    optional('article_type_code', d.article_type_code);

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

  private resetForm(): void {
    this.articleData = { ...DEFAULT_ARTICLE };
    this.internalRow = [
      { id: 0, researcher_id: null, name: '', responsibilities: '' },
    ];
    this.externalRow = [{ name: '', organization: '', responsibilities: '' }];
    this.selectedFile = null;
    this.selectedFileName = '';
    this.selectedMajor = null;
    this.selectedSub = null;
    this.searchMajor = '';
    this.searchSub = '';
    this.keywordInput = '';
    this.keywordInputEn = '';
    this.articleData.lang_type = 'th';
    this.articleData.keywords = [];
    this.onTitleChange();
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
    const d = this.articleData;

    if (
      !d.lang_type||
      (d.lang_type === 'th' && !d.title_th) ||
      (d.lang_type === 'en' && !d.title_en) ||
      !d.article_type ||
      !d.journal_name ||
      (this.type === 'en' ? !d.year_published_ad : !d.year_published) ||
      !d.volume ||
      !d.volume_no ||
      !d.doi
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
        if (this.articleData.keywords.length >= 5) return;

        if (this.keywordInput.trim()) {
          this.articleData.keywords.push(this.keywordInput.trim());
          this.keywordInput = '';
        }
      }

      if (type === 'en') {
        if (this.articleData.keywords.length >= 5) return;

        if (this.keywordInputEn.trim()) {
          this.articleData.keywords.push(this.keywordInputEn.trim());
          this.keywordInputEn = '';
        }
      }
    }
  }

  removeKeyword(i: number) {
    this.articleData.keywords.splice(i, 1);
  }

  removeKeywordEn(i: number) {
    this.articleData.keywords.splice(i, 1);
  }

  generateThaiYears() {
    const currentYear = new Date().getFullYear() + 543;
  
    this.thaiYears = [];
    this.gregorianYears = [];
    for (let i = 0; i < 70; i++) {
      this.thaiYears.push(currentYear - i);
      this.gregorianYears.push(currentYear - i - 543);
    }
  }

  selectYear(year: number) {
    this.articleData.year_published = year;
    this.activeDropdown = null;
  }
  
  selectYearAD(yearAD: number) {
    this.articleData.year_published_ad = yearAD;
    this.activeDropdown = null;
  }

  filteredSubSubs() {
    if (!this.selectedSub) return [];

    return (this.selectedSub.children || []).filter((ss: Child) =>
      (ss.name_th || '')
        .toLowerCase()
        .includes((this.searchSubSub || '').toLowerCase())
    );
  }

  filteredMajors() {
    return this.oecdList.filter((m) =>
      m.name_th.toLowerCase().includes(this.searchMajor.toLowerCase())
    );
  }

  filteredSubs() {
    if (!this.selectedMajor) return [];

    return (this.selectedMajor.children || []).filter((s: Sub) =>
      (s.name_th || '')
        .toLowerCase()
        .includes((this.searchSub || '').toLowerCase())
    );
  }

  onAbstractTypeChange(type: 'th' | 'en') {
    this.articleData.lang_type = type;
    this.onTitleChange(); // เปลี่ยนภาษา = เปลี่ยนชื่อที่ใช้เช็ค
  
    if (type === 'en') {
      this.keywordInputEn = '';
      this.articleData.keywords = [];
      this.articleData.abstract_en = '';
      this.articleData.year_published = 0;      // ← เพิ่ม
    } else {
      this.keywordInput = '';
      this.articleData.keywords = [];
      this.articleData.abstract = '';
      this.articleData.year_published_ad = 0;   // ← เพิ่ม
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
      if (this.type === 'en') {
        this.articleData.abstract_en = textarea.value;
      } else {
        this.articleData.abstract = textarea.value;
      }
    }
  }
}