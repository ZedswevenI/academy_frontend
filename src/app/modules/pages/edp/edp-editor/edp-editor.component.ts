import { AfterViewInit, Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';
import katex from 'katex';
import 'mathlive';
import { CommonapiService } from '../../../../service/commonapi/commonapi.service';
import { AlertService } from '../../../../service/alert/alert.service';
import { BredcrumpService } from '../../../../service/bredcrump/bredcrump.service';
import { AuthService } from '../../../../service/auth/auth.service';
import { environment } from '../../../../../environments/environments';

declare const Kekule: any;

@Component({
  selector: 'app-edp-editor',
  standalone: false,
  templateUrl: './edp-editor.component.html',
  styleUrls: ['./edp-editor.component.scss'],
})
export class EdpEditorComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('editorArea') editorArea!: ElementRef<HTMLDivElement>;
  @ViewChild('mathFieldEl') mathFieldEl?: ElementRef<any>;
  @ViewChild('chemComposerHost') chemComposerHost?: ElementRef<HTMLDivElement>;

  tenantId = '';
  category: 'question_paper' | 'assignment' | 'books' | 'front_page' = 'question_paper';
  parentId: string | null = null;
  nodeId = '';

  // Folder selection / Move to Folder
  foldersList: Array<{ nodeId: string; name: string; parentId: string | null; path: string }> = [];
  showMoveFolderModal = false;
  selectedFolderParentId = '';
  movingFolder = false;
  newInlineFolderName = '';

  // Front Page selection (for Question paper, Assignment, Books)
  frontPagesList: Array<{ nodeId: string; name: string }> = [];
  selectedFrontPageId = '';
  selectedFrontPageHtml = '';
  selectedFrontPageSafeHtml: SafeHtml = '';
  showFrontPagePreview = true;

  docTitle = 'Untitled Document';
  version = 0;
  breadcrumbs: Array<{ nodeId: string; name: string }> = [];
  backupStatus: any = null;
  versions: any[] = [];
  auditLogs: any[] = [];

  saving = false;
  loading = false;
  saveNote = '';
  watermarkText = 'CONFIDENTIAL - EDP';
  showWatermark = true;
  showHeaderFooterModal = false;
  editingHeaderFooter = false;
  headerText = '';
  footerText = '';
  headerData = { left: '', center: '', right: '' };
  footerData = { left: '', center: '', right: '' };
  hfDifferentFirstPage = false;
  hfShowPageNumbers = true;
  headerFontSize = 11;
  footerFontSize = 11;

  // Left Pages Sidebar & Page Zoom & Ruler
  showPagesSidebar = true;
  pageZoomMode: string = 'fit';
  effectiveZoom = 0.75;
  showRuler = true;
  rulerUnit: 'cm' | 'in' = 'cm';
  pagesList: Array<{ pageNo: number; snippet: string; scrollY: number }> = [{ pageNo: 1, snippet: 'Page 1', scrollY: 0 }];
  activePageNo = 1;
  @ViewChild('canvasScrollContainer') canvasScrollContainer?: ElementRef<HTMLDivElement>;

  // Auto-save & Offline Recovery
  isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  autoSaveStatus: 'idle' | 'local' | 'syncing' | 'synced' | 'offline' | 'conflict' = 'idle';
  lastAutoSavedAt: Date | null = null;
  pendingOfflineDraft: { title: string; frontPageId?: string; contentHtml: string; savedAt: string } | null = null;
  conflictMessage = '';
  private isDirty = false;
  private syncInFlight = false;
  private localSaveTimer: any = null;
  private autoSyncDebounceTimer: any = null;
  private serverSyncTimer: any = null;

  // Saved selection range before opening modals
  private savedRange: Range | null = null;
  private savedScrollTop = 0;

  // Modals
  showMathModal = false;
  mathInputMode: 'math' | 'text' = 'math';
  mathFontStyle: 'math' | 'bold' | 'roman' | 'sans' | 'mono' = 'math';
  mathFontSize = 12;
  mathLatexInput = '\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}';
  mathPreviewHtml: SafeHtml = '';
  activeMathTab: 'Algebra' | 'Derivs' | 'Statistics' | 'Matrices' | 'Sets' | 'Trig' | 'Geometry' | 'Chem' = 'Derivs';
  mathTabNames: Array<'Algebra' | 'Derivs' | 'Statistics' | 'Matrices' | 'Sets' | 'Trig' | 'Geometry' | 'Chem'> = [
    'Algebra', 'Derivs', 'Statistics', 'Matrices', 'Sets', 'Trig', 'Geometry', 'Chem'
  ];

  mathTopTemplates: Array<{ label: string; latex: string; title: string }> = [
    { label: 'a/b', latex: '\\frac{#?}{#?}', title: 'Fraction' },
    { label: '√', latex: '\\sqrt{#?}', title: 'Square root' },
    { label: 'ⁿ√', latex: '\\sqrt[#?]{#?}', title: 'Nth root' },
    { label: 'xⁿ', latex: '^{#?}', title: 'Superscript' },
    { label: 'xₙ', latex: '_{#?}', title: 'Subscript' },
    { label: 'xₙⁿ', latex: '_{#?}^{#?}', title: 'Sub & Superscript' },
    { label: '( )', latex: '\\left(#?\\right)', title: 'Parentheses' },
    { label: '[ ]', latex: '\\left[#?\\right]', title: 'Brackets' },
    { label: '{ }', latex: '\\left\\{#?\\right\\}', title: 'Braces' },
    { label: '| |', latex: '\\left|#?\\right|', title: 'Absolute value' },
    { label: '∑', latex: '\\sum_{#?}^{#?}', title: 'Summation' },
    { label: '∏', latex: '\\prod_{#?}^{#?}', title: 'Product' },
    { label: '∫', latex: '\\int_{#?}^{#?}', title: 'Integral' },
    { label: '∮', latex: '\\oint', title: 'Contour Integral' },
    { label: 'x̄', latex: '\\overline{#?}', title: 'Overbar' },
    { label: 'x⃗', latex: '\\vec{#?}', title: 'Vector' },
    { label: 'x̂', latex: '\\hat{#?}', title: 'Hat' },
    { label: 'ẋ', latex: '\\dot{#?}', title: 'Dot' },
    { label: 'x̃', latex: '\\tilde{#?}', title: 'Single Wave / Tilde' },
    { label: '∼', latex: '\\sim', title: 'Wave / Similar (∼)' },
    { label: '±', latex: '\\pm', title: 'Plus-Minus' },
    { label: '≠', latex: '\\neq', title: 'Not Equal' },
    { label: '≤', latex: '\\leq', title: 'Less or Equal' },
    { label: '≥', latex: '\\geq', title: 'Greater or Equal' },
    { label: '≈', latex: '\\approx', title: 'Approximately' },
    { label: '∝', latex: '\\propto', title: 'Proportional' },
    { label: '∞', latex: '\\infty', title: 'Infinity' },
    { label: '∂', latex: '\\partial', title: 'Partial' },
    { label: '∇', latex: '\\nabla', title: 'Nabla / Del' },
    { label: '→', latex: '\\rightarrow', title: 'Right Arrow' },
    { label: '→ᵃ', latex: '\\xrightarrow{#?}', title: 'Arrow with text above' },
    { label: '→_b', latex: '\\xrightarrow[#?]{}', title: 'Arrow with text below' },
    { label: '→ᵃ_b', latex: '\\xrightarrow[#?]{#?}', title: 'Arrow with text above & below' },
    { label: '⇌ᵃ_b', latex: '\\xrightleftharpoons[#?]{#?}', title: 'Equilibrium arrow above & below' },
    { label: '⇔', latex: '\\Leftrightarrow', title: 'If and only if' },
    { label: 'α', latex: '\\alpha', title: 'Alpha' },
    { label: 'β', latex: '\\beta', title: 'Beta' },
    { label: 'θ', latex: '\\theta', title: 'Theta' },
    { label: 'λ', latex: '\\lambda', title: 'Lambda' },
    { label: 'π', latex: '\\pi', title: 'Pi' },
    { label: 'σ', latex: '\\sigma', title: 'Sigma' },
    { label: 'Δ', latex: '\\Delta', title: 'Delta' },
    { label: 'Ω', latex: '\\Omega', title: 'Omega' },
    { label: 'Å', latex: '\\mathring{A}', title: 'Angstrom (Å)' },
    { label: 'x̊', latex: '\\mathring{#?}', title: 'Ring above' },
    { label: 'ε₀', latex: '\\varepsilon_0', title: 'Epsilon naught' },
  ];

  mathTabItems: Record<string, Array<{ latex: string; previewHtml?: SafeHtml }>> = {};

  private readonly rawMathTabDefs: Record<string, string[]> = {
    Algebra: [
      '\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
      '(a+b)^2 = a^2 + 2ab + b^2',
      'a^2 - b^2 = (a-b)(a+b)',
      '\\log_{b}(x)',
      '\\ln(x)',
      '\\binom{n}{r}',
      'n!',
      '\\left|x\\right|',
    ],
    Derivs: [
      '\\frac{dy}{dx}',
      '\\frac{\\Delta y}{\\Delta x}',
      '\\frac{\\partial y}{\\partial x}',
      '\\frac{\\partial^2 \\Omega}{\\partial u^2}',
      '\\frac{\\partial^2 \\Omega}{\\partial v^2}',
      '\\frac{\\partial^2 \\Omega}{\\partial u \\partial v}',
      '\\lim_{\\delta x \\to 0}',
      '\\frac{d^2y}{dx^2}',
      'dx',
      'dy',
    ],
    Statistics: [
      '\\bar{x} = \\frac{1}{n}\\sum_{i=1}^{n} x_i',
      '\\sigma^2 = \\frac{\\sum (x_i - \\mu)^2}{N}',
      'P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)}',
      'E[X]',
      '\\text{Var}(X)',
      '\\chi^2',
    ],
    Matrices: [
      '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}',
      '\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}',
      '\\begin{pmatrix} a & b & c \\\\ d & e & f \\\\ g & h & i \\end{pmatrix}',
      '\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix}',
      '\\begin{pmatrix} x \\\\ y \\end{pmatrix}',
      '\\begin{cases} x & x \\ge 0 \\\\ -x & x < 0 \\end{cases}',
    ],
    Sets: [
      'A \\cup B',
      'A \\cap B',
      'A \\subset B',
      'A \\subseteq B',
      'x \\in \\mathbb{R}',
      'x \\notin A',
      '\\emptyset',
      '\\forall x \\in A',
      '\\exists y',
    ],
    Trig: [
      '\\sin\\theta',
      '\\cos\\theta',
      '\\tan\\theta',
      '\\sin^2\\theta + \\cos^2\\theta = 1',
      'y = A \\sin(\\omega t - kx)',
      'v = f \\lambda',
      '\\sin^{-1}(x)',
      '\\csc\\theta',
      '\\sec\\theta',
      '\\cot\\theta',
    ],
    Geometry: [
      '\\angle ABC',
      '\\triangle ABC',
      '\\overline{AB}',
      '\\overrightarrow{AB}',
      '\\pi r^2',
      '90^\\circ',
      'AB \\perp CD',
      'AB \\parallel CD',
      '\\cong',
    ],
    Chem: [
      '\\text{H}_2\\text{O}',
      '\\rightleftharpoons',
      '\\xrightarrow{\\Delta}',
      '\\xrightarrow[\\text{below}]{}',
      '\\xrightarrow[\\text{H}_2\\text{O}]{\\text{NaOH}}',
      '\\xrightleftharpoons[\\text{below}]{\\text{above}}',
      '\\xleftarrow[\\text{below}]{\\text{above}}',
      '\\xleftrightarrow[\\text{below}]{\\text{above}}',
      '{}^{235}_{92}\\text{U}',
      '\\Delta H^\\circ',
      '\\mathring{A}',
      'K_c',
      '\\text{pH} = -\\log[\\text{H}^+]',
    ],
  };

  showChemModal = false;
  chemSmilesInput = '';
  chemLabelInput = '';
  chemArrowAbove = '';
  chemArrowBelow = '';
  chemArrowType: 'right' | 'eq' | 'res' | 'left' = 'right';
  showChemArrowPopup = false;
  chemScriptMode: 'normal' | 'sub' | 'sup' = 'normal';
  chemFontFamily = 'Arial';
  chemFontSize = 11;
  private chemComposer: any = null;
  private chemKekuleLib: any = null;

  chemQuickTemplates: Array<{ label: string; key: string; icon?: string }> = [
    { label: 'Benzene', key: 'benzene' },
    { label: 'Cyclohexane', key: 'cyclohexane' },
    { label: 'Cyclopentane', key: 'cyclopentane' },
    { label: 'Cyclobutane', key: 'cyclobutane' },
    { label: 'Cyclopropane', key: 'cyclopropane' },
    { label: 'Cycloheptane', key: 'cycloheptane' },
    { label: 'Cyclooctane', key: 'cyclooctane' },
    { label: 'Chair', key: 'chair' },
    { label: 'Cyclopentadiene', key: 'cyclopentadiene' },
    { label: 'Naphthalene', key: 'naphthalene' },
    { label: 'Phenol', key: 'phenol' },
    { label: 'Aniline', key: 'aniline' },
    { label: 'Benzoic Acid', key: 'benzoic' },
    { label: 'Toluene', key: 'toluene' },
    { label: 'Acetone', key: 'acetone' },
    { label: 'Ethanol', key: 'ethanol' },
  ];

  activeChemToolLabel = 'Single Bond';

  chemLeftTools: Array<{ label: string; symbol: string; actionClass?: string; fallbackRing?: string; openArrowPopup?: boolean }> = [
    { label: 'Lasso Select', symbol: '⌖', actionClass: 'ActionComposerSetManipulateControllerLasso' },
    { label: 'Marquee Select', symbol: '⬚', actionClass: 'ActionComposerSetManipulateControllerMarquee' },
    { label: 'Eraser', symbol: '⌫', actionClass: 'ActionComposerSetEraserController' },
    { label: 'Single Bond', symbol: '╱', actionClass: 'ActionComposerSetBondControllerSingle' },
    { label: 'Double Bond', symbol: '═', actionClass: 'ActionComposerSetBondControllerDouble' },
    { label: 'Triple Bond', symbol: '≡', actionClass: 'ActionComposerSetBondControllerTriple' },
    { label: 'Wedged Bond', symbol: '◢', actionClass: 'ActionComposerSetBondControllerWedgeUp' },
    { label: 'Hashed Wedge', symbol: '▤', actionClass: 'ActionComposerSetBondControllerWedgeDown' },
    { label: 'Wavy Bond', symbol: '〰', actionClass: 'ActionComposerSetBondControllerWedgeUpOrDown' },
    { label: 'Text (A)', symbol: 'A', actionClass: 'ActionComposerSetTextBlockController' },
    { label: 'Charge (+)', symbol: '⊕', actionClass: 'ActionComposerSetNodeElectronicBiasControllerPositive' },
    { label: 'Charge (-)', symbol: '⊖', actionClass: 'ActionComposerSetNodeElectronicBiasControllerNegative' },
    { label: 'Lone Pair', symbol: '••', actionClass: 'ActionComposerSetAttachedMarkerIaControllerLonePair' },
    { label: 'Reaction Arrow', symbol: '→', actionClass: 'ActionComposerSetRepositoryPathTriangleArrowLineController' },
    { label: 'Arrow + Text (Above/Below)', symbol: '→ᵃ_b', openArrowPopup: true },
    { label: 'Reversible Arrow', symbol: '⇌', actionClass: 'ActionComposerSetRepositoryPathDiTriangleArrowLineController' },
    { label: 'Electron Arrow', symbol: '↷', actionClass: 'ActionComposerSetRepositoryBondFormingElectronPushingArrowController' },
    { label: 'Cyclopropane', symbol: '△', actionClass: 'ActionComposerSetRepositoryRing3Controller' },
    { label: 'Cyclobutane', symbol: '□', actionClass: 'ActionComposerSetRepositoryRing4Controller' },
    { label: 'Cyclopentane', symbol: '⬠', actionClass: 'ActionComposerSetRepositoryRing5Controller' },
    { label: 'Cyclohexane', symbol: '⬡', actionClass: 'ActionComposerSetRepositoryRing6Controller' },
    { label: 'Cycloheptane', symbol: '⬢', actionClass: 'ActionComposerSetRepositoryRing7Controller' },
    { label: 'Cyclooctane', symbol: '⯃', actionClass: 'ActionComposerSetRepositoryRing8Controller' },
    { label: 'Cyclopentadiene', symbol: '⬟', actionClass: 'ActionComposerSetRepositoryRingAr5Controller' },
    { label: 'Benzene', symbol: '⌬', actionClass: 'ActionComposerSetRepositoryRingAr6Controller' },
    { label: 'Chair', symbol: '🪑', fallbackRing: 'chair' },
  ];

  showVersionsModal = false;
  showAuditModal = false;
  showTableModal = false;
  tableRows = 3;
  tableCols = 3;

  showFindReplace = false;
  findText = '';
  replaceText = '';
  showSymbolPicker = false;
  showShapesMenu = false;
  shapeStrokeColor = '#1e293b';
  shapeFillColor = '#e0f2fe';
  shapeNoFill = true;
  shapeSize: 'sm' | 'md' | 'lg' = 'md';
  showCaseMenu = false;
  showFontMenu = false;
  fontSearch = '';
  selectedFontName = 'Cambria';
  recentFonts: string[] = ['Times New Roman', 'Calibri', 'Arial'];
  themeFonts: string[] = ['Calibri', 'Cambria', 'Times New Roman', 'Arial'];
  allFonts: string[] = [
    'Agency FB', 'Algerian', 'Arial', 'Arial Black', 'Arial Narrow', 'Arial Rounded MT Bold',
    'Bahnschrift', 'Baskerville Old Face', 'Bauhaus 93', 'Bell MT', 'Berlin Sans FB',
    'Bernard MT Condensed', 'Book Antiqua', 'Bookman Old Style', 'Bradley Hand ITC',
    'Britannic Bold', 'Broadway', 'Brush Script MT', 'Calibri', 'Calibri Light', 'Cambria',
    'Cambria Math', 'Candara', 'Castellar', 'Centaur', 'Century', 'Century Gothic',
    'Century Schoolbook', 'Chiller', 'Colonna MT', 'Comic Sans MS', 'Consolas', 'Constantia',
    'Cooper Black', 'Copperplate Gothic Bold', 'Corbel', 'Courier New', 'Curlz MT', 'Ebrima',
    'Edwardian Script ITC', 'Elephant', 'Engravers MT', 'Eras Demi ITC', 'Felix Titling',
    'Footlight MT Light', 'Forte', 'Franklin Gothic Medium', 'Freestyle Script', 'French Script MT',
    'Gabriola', 'Gadugi', 'Garamond', 'Georgia', 'Gigi', 'Gill Sans MT', 'Gloucester MT Extra Condensed',
    'Goudy Old Style', 'Haettenschweiler', 'Harlow Solid Italic', 'Harrington', 'High Tower Text',
    'Impact', 'Imprint MT Shadow', 'Informal Roman', 'Inter', 'Javanese Text', 'Jokerman',
    'Juice ITC', 'Kristen ITC', 'Kunstler Script', 'Leelawadee UI', 'Lucida Bright',
    'Lucida Calligraphy', 'Lucida Console', 'Lucida Fax', 'Lucida Handwriting', 'Lucida Sans',
    'Lucida Sans Unicode', 'Magneto', 'Maiandra GD', 'Malgun Gothic', 'Matura MT Script Capitals',
    'Microsoft Himalaya', 'Microsoft JhengHei', 'Microsoft New Tai Lue', 'Microsoft PhagsPa',
    'Microsoft Sans Serif', 'Microsoft Tai Le', 'Microsoft YaHei', 'Microsoft Yi Baiti',
    'MingLiU-ExtB', 'Mistral', 'Modern No. 20', 'Mongolian Baiti', 'Monotype Corsiva',
    'MS Gothic', 'MS PGothic', 'MS Reference Sans Serif', 'MV Boli', 'Myanmar Text',
    'Niagara Engraved', 'Nirmala UI', 'Noto Sans', 'OCR A Extended', 'Old English Text MT',
    'Onyx', 'Palace Script MT', 'Palatino Linotype', 'Papyrus', 'Parchment', 'Perpetua',
    'Playbill', 'Poor Richard', 'Poppins', 'Pristina', 'Rage Italic', 'Ravie', 'Roboto',
    'Rockwell', 'Rockwell Condensed', 'Script MT Bold', 'Segoe Print', 'Segoe Script',
    'Segoe UI', 'Segoe UI Light', 'Segoe UI Semibold', 'Showcard Gothic', 'SimSun', 'Sitka Text',
    'Snap ITC', 'Stencil', 'Sylfaen', 'Symbol', 'Tahoma', 'Tempus Sans ITC', 'Times New Roman',
    'Trebuchet MS', 'Tw Cen MT', 'Verdana', 'Viner Hand ITC', 'Vivaldi', 'Vladimir Script',
    'Webdings', 'Wide Latin', 'Wingdings', 'Yu Gothic',
  ];
  showParagraphMarks = false;
  formatPainterActive = false;
  private copiedFormat: {
    fontFamily?: string;
    fontSize?: string;
    color?: string;
    backgroundColor?: string;
    fontWeight?: string;
    fontStyle?: string;
    textDecoration?: string;
  } | null = null;
  activeStyleTag: 'P' | 'H1' | 'H2' | 'H3' = 'P';
  wordCount = 0;
  charCount = 0;

  specialSymbols = ['α', 'β', 'γ', 'δ', 'ε', 'θ', 'λ', 'μ', 'π', 'σ', 'φ', 'ω', 'Δ', 'Ω', 'Σ', '±', '×', '÷', '≤', '≥', '≠', '≈', '∞', '√', '∫', '→', '←', '⇌', '°', 'Å'];

  showDeletePageModal = false;
  pageToDelete: { pageNo: number; snippet: string; scrollY: number } | null = null;

  latexSnippets = [
    { label: 'a/b', latex: '\\frac{a}{b}' },
    { label: 'x^n', latex: 'x^{n}' },
    { label: 'x_i', latex: 'x_{i}' },
    { label: '√x', latex: '\\sqrt{x}' },
    { label: '∫', latex: '\\int_{a}^{b} f(x)\\,dx' },
    { label: '∑', latex: '\\sum_{i=1}^{n} x_i' },
    { label: 'lim', latex: '\\lim_{x \\to \\infty}' },
    { label: 'Matrix', latex: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}' },
    { label: '→', latex: '\\xrightarrow{\\Delta}' },
    { label: '⇌', latex: '\\rightleftharpoons' },
    { label: 'α β θ', latex: '\\alpha, \\beta, \\theta, \\pi, \\varepsilon_0' },
  ];

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private http: HttpClient,
    private sanitizer: DomSanitizer,
    private commonApi: CommonapiService,
    private alert: AlertService,
    private breadcrumb: BredcrumpService,
    private authService: AuthService,
  ) {}

  ngOnInit(): void {
    this.tenantId = this.authService.getTenantId() || '';
    this.initMathTabPreviews();
    const qp = this.route.snapshot.queryParamMap;
    this.category = (qp.get('category') as any) || 'question_paper';
    this.parentId = qp.get('parentId') || null;
    this.nodeId = qp.get('nodeId') || '';

    this.breadcrumb.set([
      { label: 'EDP' },
      { label: this.categoryLabel, link: this.backRoute },
      { label: this.nodeId ? 'Edit Document' : 'Create Document' },
    ]);

    if (this.category !== 'front_page') {
      this.loadFrontPagesList();
    }
    this.loadFoldersList();

    if (this.nodeId) {
      this.loadDocument();
    } else {
      this.checkLocalDraft(null);
    }

    // Periodic server auto-save every 20s if dirty & online
    this.serverSyncTimer = setInterval(() => {
      if (this.isDirty && this.isOnline && !this.saving) {
        this.autoSyncToServer();
      }
    }, 20000);
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.recomputeZoom(), 50);
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.recomputeZoom();
  }

  setPageZoomMode(mode: string): void {
    this.pageZoomMode = mode;
    this.recomputeZoom();
  }

  stepZoom(delta: number): void {
    const next = Math.max(0.4, Math.min(1.5, Number((this.effectiveZoom + delta).toFixed(2))));
    this.effectiveZoom = next;
    this.pageZoomMode = String(next);
  }

  get isPresetZoom(): boolean {
    return ['fit', '0.5', '0.65', '0.75', '0.9', '1', '1.15', '1.25'].includes(this.pageZoomMode);
  }

  togglePagesSidebar(): void {
    this.showPagesSidebar = !this.showPagesSidebar;
    setTimeout(() => this.recomputeZoom(), 30);
  }

  recomputeZoom(): void {
    if (this.pageZoomMode !== 'fit') {
      this.effectiveZoom = Number(this.pageZoomMode) || 1;
      return;
    }
    const container = this.canvasScrollContainer?.nativeElement;
    if (!container) return;
    const availH = Math.max(300, container.clientHeight - 28);
    const availW = Math.max(300, container.clientWidth - 28);
    const fitH = availH / 1054;
    const fitW = availW / 824;
    this.effectiveZoom = Math.max(0.42, Math.min(1, Number(Math.min(fitH, fitW).toFixed(3))));
  }

  get rulerTicks(): Array<{ posPx: number; label: string; major: boolean; mid: boolean }> {
    const ticks: Array<{ posPx: number; label: string; major: boolean; mid: boolean }> = [];
    const marginPx = 52;
    const printableWidth = 820 - marginPx * 2; // 716px
    if (this.rulerUnit === 'in') {
      const quarterIn = 24; // 96px per inch
      const maxSteps = Math.floor(printableWidth / quarterIn);
      for (let i = 0; i <= maxSteps; i++) {
        const major = i % 4 === 0;
        const mid = !major && i % 2 === 0;
        ticks.push({
          posPx: marginPx + i * quarterIn,
          label: major ? String(i / 4) : '',
          major,
          mid,
        });
      }
    } else {
      const halfCm = 18.8976; // 37.795px per cm at 96dpi
      const maxSteps = Math.floor(printableWidth / halfCm);
      for (let i = 0; i <= maxSteps; i++) {
        const major = i % 2 === 0;
        ticks.push({
          posPx: marginPx + i * halfCm,
          label: major ? String(i / 2) : '',
          major,
          mid: !major,
        });
      }
    }
    return ticks;
  }

  ngOnDestroy(): void {
    if (this.isDirty) this.saveDraftToLocal();
    if (this.localSaveTimer) clearTimeout(this.localSaveTimer);
    if (this.autoSyncDebounceTimer) clearTimeout(this.autoSyncDebounceTimer);
    if (this.serverSyncTimer) clearInterval(this.serverSyncTimer);
  }

  @HostListener('window:online')
  onNetworkOnline(): void {
    this.isOnline = true;
    if (this.isDirty && !this.saving) {
      this.autoSyncToServer();
    }
  }

  @HostListener('window:offline')
  onNetworkOffline(): void {
    this.isOnline = false;
    this.saveDraftToLocal();
    this.autoSaveStatus = 'offline';
  }

  @HostListener('window:beforeunload')
  onBeforeUnload(): void {
    if (this.isDirty) this.saveDraftToLocal();
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      this.saveDocument();
    }
  }

  get categoryLabel(): string {
    if (this.category === 'assignment') return 'Assignment';
    if (this.category === 'books') return 'Books';
    if (this.category === 'front_page') return 'Front Page';
    return 'Question paper';
  }

  get backRoute(): string {
    if (this.category === 'assignment') return '/app/edp/assignment';
    if (this.category === 'books') return '/app/edp/books';
    if (this.category === 'front_page') return '/app/edp/front-page';
    return '/app/edp/question-paper';
  }

  async loadFrontPagesList(): Promise<void> {
    try {
      const res: any = await firstValueFrom(
        this.commonApi.fetchData({ tenantId: this.tenantId }, 'edp', 'front-pages/list')
      );
      if (res?.status) {
        this.frontPagesList = res.data || [];
      }
    } catch {
      // ignore
    }
  }

  async onFrontPageChange(fpId: string): Promise<void> {
    this.selectedFrontPageId = fpId || '';
    if (!this.selectedFrontPageId) {
      this.selectedFrontPageHtml = '';
      this.selectedFrontPageSafeHtml = '';
      this.scheduleAutoSave();
      return;
    }
    try {
      const res: any = await firstValueFrom(
        this.commonApi.fetchData({ tenantId: this.tenantId, nodeId: this.selectedFrontPageId }, 'edp', 'document/get')
      );
      if (res?.status && res.data) {
        this.selectedFrontPageHtml = res.data.contentHtml || '';
        this.selectedFrontPageSafeHtml = this.sanitizer.bypassSecurityTrustHtml(this.selectedFrontPageHtml);
        this.scheduleAutoSave();
      }
    } catch {
      this.alert.error('Failed to load selected front page.');
    }
  }

  goBack(): void {
    this.router.navigate([this.backRoute], {
      queryParams: this.parentId ? { parentId: this.parentId } : {},
    });
  }

  async loadDocument(): Promise<void> {
    this.loading = true;
    try {
      const res: any = await firstValueFrom(
        this.commonApi.fetchData({ tenantId: this.tenantId, nodeId: this.nodeId }, 'edp', 'document/get')
      );
      if (res?.status && res.data) {
        this.docTitle = res.data.name || 'Untitled';
        this.version = res.data.version || 1;
        this.selectedFrontPageId = res.data.frontPageId || '';
        this.selectedFrontPageHtml = res.data.frontPageHtml || '';
        this.selectedFrontPageSafeHtml = this.selectedFrontPageHtml
          ? this.sanitizer.bypassSecurityTrustHtml(this.selectedFrontPageHtml)
          : '';
        this.headerText = res.data.headerText || '';
        this.footerText = res.data.footerText || '';
        this.unpackHeaderFooter();
        this.breadcrumbs = res.data.breadcrumbs || [];
        this.backupStatus = res.data.backupStatus || null;
        this.versions = res.data.versions || [];
        this.auditLogs = res.data.auditLogs || [];
        setTimeout(() => {
          if (this.editorArea?.nativeElement) {
            this.editorArea.nativeElement.innerHTML = res.data.contentHtml || '';
            this.hydrateMathNodes();
            this.refreshPagesList();
            this.checkLocalDraft(res.data.updatedAt ? new Date(res.data.updatedAt).getTime() : null);
          }
        });
      }
    } catch (err: any) {
      this.checkLocalDraft(null);
      this.alert.error(err?.error?.message || 'Failed to load document from server. Checking offline draft...');
    } finally {
      this.loading = false;
    }
  }

  /* ── Offline LocalStorage Auto-Save & Recovery ── */
  private get draftStorageKey(): string {
    const scope = this.nodeId ? this.nodeId : `new_${this.parentId || 'root'}`;
    return `edp_draft_${this.tenantId || 'default'}_${this.category}_${scope}`;
  }

  scheduleAutoSave(): void {
    this.isDirty = true;
    if (this.localSaveTimer) clearTimeout(this.localSaveTimer);
    this.localSaveTimer = setTimeout(() => {
      this.saveDraftToLocal();
    }, 400);

    if (this.autoSyncDebounceTimer) clearTimeout(this.autoSyncDebounceTimer);
    this.autoSyncDebounceTimer = setTimeout(() => {
      if (this.isDirty && this.isOnline && !this.saving) {
        this.autoSyncToServer();
      }
    }, 1500);
  }

  private saveDraftToLocal(): void {
    const contentHtml = this.editorArea?.nativeElement?.innerHTML || '';
    const payload = {
      nodeId: this.nodeId || '',
      category: this.category,
      parentId: this.parentId || '',
      title: this.docTitle || 'Untitled Document',
      frontPageId: this.selectedFrontPageId || '',
      headerText: this.headerText || '',
      footerText: this.footerText || '',
      contentHtml,
      savedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(this.draftStorageKey, JSON.stringify(payload));
      this.lastAutoSavedAt = new Date();
      if (this.autoSaveStatus !== 'conflict') {
        this.autoSaveStatus = this.isOnline ? 'local' : 'offline';
      }
    } catch {
      // ignore quota errors
    }
  }

  private clearLocalDraft(): void {
    try {
      localStorage.removeItem(this.draftStorageKey);
    } catch {
      // ignore
    }
    this.pendingOfflineDraft = null;
  }

  private checkLocalDraft(serverUpdatedMs: number | null): void {
    try {
      const raw = localStorage.getItem(this.draftStorageKey);
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (!draft?.contentHtml && !draft?.title) return;
      const draftMs = draft.savedAt ? new Date(draft.savedAt).getTime() : 0;
      if (!serverUpdatedMs || draftMs > serverUpdatedMs + 2000) {
        this.pendingOfflineDraft = draft;
      }
    } catch {
      // ignore corrupt draft
    }
  }

  restoreOfflineDraft(): void {
    if (!this.pendingOfflineDraft) return;
    this.docTitle = this.pendingOfflineDraft.title || this.docTitle;
    if ((this.pendingOfflineDraft as any).headerText !== undefined) {
      this.headerText = (this.pendingOfflineDraft as any).headerText || '';
    }
    if ((this.pendingOfflineDraft as any).footerText !== undefined) {
      this.footerText = (this.pendingOfflineDraft as any).footerText || '';
    }
    this.unpackHeaderFooter();
    if (this.pendingOfflineDraft.frontPageId !== undefined) {
      this.onFrontPageChange(this.pendingOfflineDraft.frontPageId);
    }
    if (this.editorArea?.nativeElement) {
      this.editorArea.nativeElement.innerHTML = this.pendingOfflineDraft.contentHtml || '';
      this.refreshPagesList();
    }
    this.isDirty = true;
    this.pendingOfflineDraft = null;
    this.autoSaveStatus = this.isOnline ? 'local' : 'offline';
    this.alert.success('Paused offline work restored.');
  }

  discardOfflineDraft(): void {
    this.clearLocalDraft();
  }

  private async autoSyncToServer(): Promise<void> {
    if (!this.isDirty || !this.isOnline || this.syncInFlight || this.conflictMessage) return;
    const contentHtml = this.editorArea?.nativeElement?.innerHTML || '';
    if (!this.nodeId && !contentHtml.trim() && !this.headerText && !this.footerText) return;

    this.syncInFlight = true;
    this.autoSaveStatus = 'syncing';
    try {
      if (!this.nodeId) {
        const res: any = await firstValueFrom(
          this.commonApi.fetchData(
            {
              tenantId: this.tenantId,
              category: this.category,
              parentId: this.parentId,
              name: this.docTitle.trim() || 'Untitled Document',
              frontPageId: this.selectedFrontPageId,
              headerText: this.headerText,
              footerText: this.footerText,
              contentHtml,
            },
            'edp',
            'document/create'
          )
        );
        if (res?.status) {
          this.clearLocalDraft();
          this.nodeId = res.data.nodeId;
          this.version = res.data.version;
          this.backupStatus = res.data.backupStatus;
          this.isDirty = false;
          this.autoSaveStatus = 'synced';
          this.lastAutoSavedAt = new Date();
        }
      } else {
        const res: any = await firstValueFrom(
          this.commonApi.fetchData(
            {
              tenantId: this.tenantId,
              nodeId: this.nodeId,
              name: this.docTitle.trim() || 'Untitled Document',
              frontPageId: this.selectedFrontPageId,
              headerText: this.headerText,
              footerText: this.footerText,
              expectedVersion: this.version,
              contentHtml,
              note: 'Auto-saved',
            },
            'edp',
            'document/update'
          )
        );
        if (res?.status) {
          this.version = res.data.version;
          this.backupStatus = res.data.backupStatus;
          this.isDirty = false;
          this.autoSaveStatus = 'synced';
          this.lastAutoSavedAt = new Date();
          this.clearLocalDraft();
        }
      }
    } catch (err: any) {
      this.saveDraftToLocal();
      if (err?.status === 409 || err?.error?.code === 'VERSION_CONFLICT') {
        this.conflictMessage = err?.error?.message || 'Another user saved a newer version of this document.';
        this.autoSaveStatus = 'conflict';
      } else {
        this.autoSaveStatus = 'offline';
      }
    } finally {
      this.syncInFlight = false;
    }
  }

  /* ── Selection Helpers ── */
  private saveSelection(): void {
    this.savedScrollTop = this.canvasScrollContainer?.nativeElement?.scrollTop ?? 0;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      this.savedRange = sel.getRangeAt(0).cloneRange();
    }
  }

  private restoreSelection(): void {
    const el = this.editorArea?.nativeElement;
    if (!el) return;
    el.focus({ preventScroll: true });
    if (this.savedRange) {
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(this.savedRange);
    }
    const scroller = this.canvasScrollContainer?.nativeElement;
    if (scroller) {
      scroller.scrollTop = this.savedScrollTop;
    }
  }

  private insertHtmlAtCursor(html: string): void {
    this.restoreSelection();
    const scroller = this.canvasScrollContainer?.nativeElement;
    const keepTop = scroller ? this.savedScrollTop : 0;
    document.execCommand('insertHTML', false, html);
    if (scroller) {
      scroller.scrollTop = keepTop;
      requestAnimationFrame(() => {
        scroller.scrollTop = keepTop;
      });
    }
    this.scheduleAutoSave();
    this.refreshPagesList();
  }

  /* ── Rich Text Commands ── */
  exec(cmd: string, value?: string): void {
    this.editorArea?.nativeElement?.focus({ preventScroll: true });
    document.execCommand(cmd, false, value);
    this.scheduleAutoSave();
  }

  onHeadingChange(tag: string): void {
    this.activeStyleTag = (tag as any) || 'P';
    this.exec('formatBlock', tag);
  }

  /* ── Clipboard & Format Painter ── */
  async pasteFromClipboard(): Promise<void> {
    this.restoreSelection();
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        document.execCommand('insertText', false, text);
        this.scheduleAutoSave();
      }
    } catch {
      this.alert.error('Use Ctrl+V to paste directly into the editor.');
    }
  }

  toggleFormatPainter(): void {
    if (!this.formatPainterActive) {
      const sel = window.getSelection();
      let node: Node | null = sel?.anchorNode || null;
      if (node && node.nodeType === Node.TEXT_NODE) node = node.parentNode;
      if (node instanceof HTMLElement) {
        const cs = window.getComputedStyle(node);
        this.copiedFormat = {
          fontFamily: cs.fontFamily,
          fontSize: cs.fontSize,
          color: cs.color,
          backgroundColor: cs.backgroundColor,
          fontWeight: cs.fontWeight,
          fontStyle: cs.fontStyle,
          textDecoration: cs.textDecorationLine,
        };
        this.formatPainterActive = true;
      }
    } else {
      this.formatPainterActive = false;
      this.copiedFormat = null;
    }
  }

  onEditorMouseUp(): void {
    if (!this.formatPainterActive || !this.copiedFormat) return;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      const range = sel.getRangeAt(0);
      const span = document.createElement('span');
      Object.assign(span.style, this.copiedFormat);
      span.appendChild(range.extractContents());
      range.insertNode(span);
      this.scheduleAutoSave();
    }
    this.formatPainterActive = false;
    this.copiedFormat = null;
  }

  /* ── Font Size Step Up / Down & Change Case ── */
  stepFontSize(delta: number): void {
    this.restoreSelection();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    let node: Node | null = sel.anchorNode;
    if (node && node.nodeType === Node.TEXT_NODE) node = node.parentNode;
    const curPx = node instanceof HTMLElement ? parseFloat(window.getComputedStyle(node).fontSize) || 14 : 14;
    const nextPx = Math.max(9, Math.min(48, curPx + delta * 2));
    const range = sel.getRangeAt(0);
    const span = document.createElement('span');
    span.style.fontSize = `${nextPx}px`;
    span.appendChild(range.extractContents());
    range.insertNode(span);
    this.scheduleAutoSave();
  }

  changeTextCase(mode: 'upper' | 'lower' | 'title' | 'sentence'): void {
    this.showCaseMenu = false;
    this.restoreSelection();
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    const txt = sel.toString();
    let out = txt;
    if (mode === 'upper') out = txt.toUpperCase();
    else if (mode === 'lower') out = txt.toLowerCase();
    else if (mode === 'title') out = txt.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
    else if (mode === 'sentence') out = txt.charAt(0).toUpperCase() + txt.slice(1).toLowerCase();
    document.execCommand('insertText', false, out);
    this.scheduleAutoSave();
  }

  /* ── Paragraph Borders, Shading & Sort ── */
  toggleParagraphBorder(): void {
    const sel = window.getSelection();
    let node: Node | null = sel?.anchorNode || null;
    while (node && node !== this.editorArea?.nativeElement) {
      if (node instanceof HTMLElement && /^(P|DIV|LI|H[1-6])$/.test(node.tagName)) {
        node.style.border = node.style.border ? '' : '1px solid #334155';
        node.style.padding = node.style.border ? '6px 8px' : '';
        this.scheduleAutoSave();
        return;
      }
      node = node.parentNode;
    }
  }

  applyParagraphShading(event: any): void {
    const color = event?.target?.value;
    if (!color) return;
    const sel = window.getSelection();
    let node: Node | null = sel?.anchorNode || null;
    while (node && node !== this.editorArea?.nativeElement) {
      if (node instanceof HTMLElement && /^(P|DIV|LI|H[1-6]|TD|TH)$/.test(node.tagName)) {
        node.style.backgroundColor = color;
        this.scheduleAutoSave();
        return;
      }
      node = node.parentNode;
    }
  }

  sortSelectedLines(): void {
    this.restoreSelection();
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    const lines = sel.toString().split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return;
    lines.sort((a, b) => a.localeCompare(b));
    document.execCommand('insertText', false, lines.join('\n'));
    this.scheduleAutoSave();
  }

  selectAllContent(): void {
    const el = this.editorArea?.nativeElement;
    if (!el) return;
    el.focus();
    document.execCommand('selectAll', false);
  }

  onFontSizePt(pt: string): void {
    if (!pt) return;
    this.restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      const range = sel.getRangeAt(0);
      const span = document.createElement('span');
      span.style.fontSize = `${pt}pt`;
      span.appendChild(range.extractContents());
      range.insertNode(span);
      this.scheduleAutoSave();
    } else {
      // Map pt roughly to execCommand fontSize 1-7 when collapsed
      const n = Number(pt);
      const sz = n <= 9 ? '1' : n <= 11 ? '2' : n <= 13 ? '3' : n <= 16 ? '4' : n <= 20 ? '5' : n <= 28 ? '6' : '7';
      this.exec('fontSize', sz);
    }
  }

  onLineSpacingChange(spacing: string): void {
    if (!spacing) return;
    const sel = window.getSelection();
    let node: Node | null = sel?.anchorNode || null;
    while (node && node !== this.editorArea?.nativeElement) {
      if (node instanceof HTMLElement && /^(P|DIV|LI|H[1-6])$/.test(node.tagName)) {
        node.style.lineHeight = spacing;
        this.scheduleAutoSave();
        return;
      }
      node = node.parentNode;
    }
    if (this.editorArea?.nativeElement) {
      this.editorArea.nativeElement.style.lineHeight = spacing;
      this.scheduleAutoSave();
    }
  }

  onEditorKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Tab') {
      event.preventDefault();
      const sel = window.getSelection();
      let node: Node | null = sel?.anchorNode || null;
      let inList = false;
      let cellEl: HTMLTableCellElement | null = null;
      while (node && node !== this.editorArea?.nativeElement) {
        if (node instanceof HTMLElement) {
          if (node.tagName === 'LI') {
            inList = true;
            break;
          }
          if (node.tagName === 'TD' || node.tagName === 'TH') {
            cellEl = node as HTMLTableCellElement;
            break;
          }
        }
        node = node.parentNode;
      }

      if (inList) {
        document.execCommand(event.shiftKey ? 'outdent' : 'indent', false);
      } else if (cellEl) {
        const table = cellEl.closest('table');
        if (table) {
          const cells = Array.from(table.querySelectorAll('td, th')) as HTMLElement[];
          const idx = cells.indexOf(cellEl);
          const next = cells[idx + (event.shiftKey ? -1 : 1)];
          if (next) {
            const r = document.createRange();
            r.selectNodeContents(next);
            r.collapse(true);
            sel?.removeAllRanges();
            sel?.addRange(r);
          }
        }
      } else if (!event.shiftKey) {
        if (sel && !sel.isCollapsed && sel.toString().includes('\n')) {
          document.execCommand('indent', false);
        } else {
          document.execCommand('insertText', false, '\t');
        }
      } else {
        const anchor = sel?.anchorNode;
        const offset = sel?.anchorOffset ?? 0;
        if (anchor && anchor.nodeType === Node.TEXT_NODE && offset > 0 && anchor.textContent?.charAt(offset - 1) === '\t') {
          const r = document.createRange();
          r.setStart(anchor, offset - 1);
          r.setEnd(anchor, offset);
          sel?.removeAllRanges();
          sel?.addRange(r);
          document.execCommand('delete', false);
        } else {
          document.execCommand('outdent', false);
        }
      }
      this.scheduleAutoSave();
    }
  }

  insertSymbol(sym: string): void {
    this.showSymbolPicker = false;
    this.insertHtmlAtCursor(sym);
  }

  insertShape(shape: string): void {
    this.showShapesMenu = false;
    const stroke = this.shapeStrokeColor || '#1e293b';
    const fill = this.shapeNoFill ? 'none' : (this.shapeFillColor || '#e0f2fe');
    const sizePx = this.shapeSize === 'sm' ? 80 : this.shapeSize === 'lg' ? 200 : 130;

    if (shape === 'textbox') {
      const bg = this.shapeNoFill ? '#ffffff' : fill;
      this.insertHtmlAtCursor(
        `<div class="edp-textbox" style="display:inline-block; min-width:${sizePx}px; padding:8px 12px; border:1.5px solid ${stroke}; background:${bg}; border-radius:4px; margin:4px 6px; vertical-align:middle;">Text here</div>&nbsp;`
      );
      return;
    }

    const markerId = `arr_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    let w = sizePx;
    let h = sizePx;
    let vb = '0 0 100 100';
    let body = '';

    switch (shape) {
      case 'line':
        h = Math.round(sizePx * 0.25);
        vb = '0 0 100 25';
        body = `<line x1="4" y1="12.5" x2="96" y2="12.5" stroke="${stroke}" stroke-width="3"/>`;
        break;
      case 'dashed-line':
        h = Math.round(sizePx * 0.25);
        vb = '0 0 100 25';
        body = `<line x1="4" y1="12.5" x2="96" y2="12.5" stroke="${stroke}" stroke-width="3" stroke-dasharray="7 5"/>`;
        break;
      case 'arrow':
        h = Math.round(sizePx * 0.3);
        vb = '0 0 100 30';
        body = `<defs><marker id="${markerId}" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="${stroke}"/></marker></defs><line x1="4" y1="15" x2="90" y2="15" stroke="${stroke}" stroke-width="3" marker-end="url(#${markerId})"/>`;
        break;
      case 'double-arrow':
        h = Math.round(sizePx * 0.3);
        vb = '0 0 100 30';
        body = `<defs><marker id="${markerId}" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 Z" fill="${stroke}"/></marker></defs><line x1="10" y1="15" x2="90" y2="15" stroke="${stroke}" stroke-width="3" marker-start="url(#${markerId})" marker-end="url(#${markerId})"/>`;
        break;
      case 'up-arrow':
        w = Math.round(sizePx * 0.45);
        vb = '0 0 45 100';
        body = `<defs><marker id="${markerId}" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="${stroke}"/></marker></defs><line x1="22.5" y1="94" x2="22.5" y2="10" stroke="${stroke}" stroke-width="3" marker-end="url(#${markerId})"/>`;
        break;
      case 'down-arrow':
        w = Math.round(sizePx * 0.45);
        vb = '0 0 45 100';
        body = `<defs><marker id="${markerId}" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="${stroke}"/></marker></defs><line x1="22.5" y1="6" x2="22.5" y2="90" stroke="${stroke}" stroke-width="3" marker-end="url(#${markerId})"/>`;
        break;
      case 'curved-arrow':
        h = Math.round(sizePx * 0.55);
        vb = '0 0 100 55';
        body = `<defs><marker id="${markerId}" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="${stroke}"/></marker></defs><path d="M8,44 Q50,4 88,36" fill="none" stroke="${stroke}" stroke-width="3" marker-end="url(#${markerId})"/>`;
        break;
      case 'rect':
        h = Math.round(sizePx * 0.65);
        vb = '0 0 120 78';
        body = `<rect x="4" y="4" width="112" height="70" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>`;
        break;
      case 'round-rect':
        h = Math.round(sizePx * 0.65);
        vb = '0 0 120 78';
        body = `<rect x="4" y="4" width="112" height="70" rx="14" ry="14" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>`;
        break;
      case 'circle':
        body = `<circle cx="50" cy="50" r="44" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>`;
        break;
      case 'triangle':
        body = `<polygon points="50,6 94,92 6,92" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>`;
        break;
      case 'right-triangle':
        body = `<polygon points="8,8 8,92 92,92" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>`;
        break;
      case 'diamond':
        body = `<polygon points="50,5 95,50 50,95 5,50" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>`;
        break;
      case 'pentagon':
        body = `<polygon points="50,6 94,38 77,92 23,92 6,38" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>`;
        break;
      case 'hexagon':
        body = `<polygon points="50,6 90,28 90,72 50,94 10,72 10,28" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>`;
        break;
      case 'star':
        body = `<polygon points="50,5 63,36 96,38 70,59 79,92 50,74 21,92 30,59 4,38 37,36" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>`;
        break;
      case 'callout':
        h = Math.round(sizePx * 0.8);
        vb = '0 0 100 80';
        body = `<path d="M8,6 H92 A4,4 0 0 1 96,10 V54 A4,4 0 0 1 92,58 H38 L20,74 L24,58 H8 A4,4 0 0 1 4,54 V10 A4,4 0 0 1 8,6 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>`;
        break;
      case 'cube':
        body = `<polygon points="10,28 68,28 68,88 10,88" fill="${fill}" stroke="${stroke}" stroke-width="2.2"/><polygon points="10,28 30,10 88,10 68,28" fill="${fill}" stroke="${stroke}" stroke-width="2.2"/><polygon points="68,28 88,10 88,70 68,88" fill="${fill}" stroke="${stroke}" stroke-width="2.2"/>`;
        break;
      case 'cylinder':
        body = `<path d="M16,22 V78 A34,12 0 0 0 84,78 V22" fill="${fill}" stroke="${stroke}" stroke-width="2.4"/><ellipse cx="50" cy="22" rx="34" ry="12" fill="${fill}" stroke="${stroke}" stroke-width="2.4"/>`;
        break;
      case 'axes':
        body = `<defs><marker id="${markerId}" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="${stroke}"/></marker></defs><line x1="12" y1="50" x2="92" y2="50" stroke="${stroke}" stroke-width="2" marker-end="url(#${markerId})"/><line x1="50" y1="90" x2="50" y2="10" stroke="${stroke}" stroke-width="2" marker-end="url(#${markerId})"/><text x="86" y="43" font-size="11" fill="${stroke}" font-family="serif" font-style="italic">x</text><text x="56" y="16" font-size="11" fill="${stroke}" font-family="serif" font-style="italic">y</text><text x="41" y="61" font-size="10" fill="${stroke}" font-family="serif">O</text>`;
        break;
      default:
        body = `<rect x="4" y="4" width="92" height="92" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>`;
    }

    const html = `<span class="edp-shape-inline" contenteditable="false" style="display:inline-block; vertical-align:middle; margin:4px 6px;"><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vb}">${body}</svg></span>&nbsp;`;
    this.insertHtmlAtCursor(html);
  }

  insertHorizontalRule(): void {
    this.insertHtmlAtCursor('<hr style="border:0; border-top:1px solid #333; margin:12px 0;" />');
  }

  findAndReplaceAll(): void {
    const el = this.editorArea?.nativeElement;
    if (!el || !this.findText) return;
    const escaped = this.findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(escaped, 'g');
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let count = 0;
    let node: Node | null;
    while ((node = walk.nextNode())) {
      if (node.nodeValue && re.test(node.nodeValue)) {
        const matches = node.nodeValue.match(re);
        count += matches ? matches.length : 0;
        node.nodeValue = node.nodeValue.replace(re, this.replaceText || '');
      }
    }
    this.scheduleAutoSave();
    this.alert.success(`Replaced ${count} occurrence(s).`);
  }

  onFontSizeChange(size: string): void {
    this.exec('fontSize', size);
  }

  onFontNameChange(font: string): void {
    this.selectedFontName = font;
    this.showFontMenu = false;
    this.recentFonts = [font, ...this.recentFonts.filter((f) => f !== font)].slice(0, 5);
    this.exec('fontName', font);
  }

  get filteredAllFonts(): string[] {
    const q = (this.fontSearch || '').trim().toLowerCase();
    if (!q) return this.allFonts;
    return this.allFonts.filter((f) => f.toLowerCase().includes(q));
  }

  onColorChange(cmd: 'foreColor' | 'hiliteColor', event: any): void {
    const val = event?.target?.value;
    if (val) this.exec(cmd, val);
  }

  /* ── Table Insertion ── */
  openTableModal(): void {
    this.saveSelection();
    this.showTableModal = true;
  }

  insertTable(): void {
    const r = Math.max(1, Math.min(20, Number(this.tableRows) || 2));
    const c = Math.max(1, Math.min(10, Number(this.tableCols) || 2));
    let html = '<table class="edp-table" style="width:100%; border-collapse:collapse; margin:8px 0;"><tbody>';
    for (let i = 0; i < r; i++) {
      html += '<tr>';
      for (let j = 0; j < c; j++) {
        html += '<td style="border:1px solid #333; padding:6px 8px;">&nbsp;</td>';
      }
      html += '</tr>';
    }
    html += '</tbody></table><p><br></p>';
    this.showTableModal = false;
    this.insertHtmlAtCursor(html);
  }

  /* ── Image Paste & Upload ── */
  onPaste(event: ClipboardEvent): void {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        event.preventDefault();
        const blob = items[i].getAsFile();
        if (blob) this.insertImageBlob(blob);
        return;
      }
    }
  }

  onImageFileSelected(event: any): void {
    const file: File | null = event?.target?.files?.[0] || null;
    if (file) {
      this.saveSelection();
      this.insertImageBlob(file);
    }
    event.target.value = '';
  }

  private insertImageBlob(blob: Blob): void {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      this.insertHtmlAtCursor(`<img src="${dataUrl}" style="max-width:100%; height:auto; margin:4px 0;" />`);
    };
    reader.readAsDataURL(blob);
  }

  private initMathTabPreviews(): void {
    for (const tab of this.mathTabNames) {
      this.mathTabItems[tab] = (this.rawMathTabDefs[tab] || []).map((latex) => {
        let html = latex;
        try {
          html = katex.renderToString(latex, { throwOnError: false, displayMode: false });
        } catch {
          html = latex;
        }
        return {
          latex,
          previewHtml: this.sanitizer.bypassSecurityTrustHtml(html),
        };
      });
    }
  }

  /* ── MathType / MathLive + LaTeX Modal ── */
  openMathModal(initialLatex?: string): void {
    this.saveSelection();
    if (initialLatex) this.mathLatexInput = initialLatex;
    this.showMathModal = true;
    this.updateMathPreview();
    setTimeout(() => {
      const mf = this.mathFieldEl?.nativeElement;
      if (mf) {
        mf.value = this.mathLatexInput;
      }
    }, 60);
  }

  onMathFieldInput(event: any): void {
    const val = event?.target?.value ?? '';
    this.mathLatexInput = val;
    this.updateMathPreview();
  }

  setMathInputMode(mode: 'math' | 'text'): void {
    this.mathInputMode = mode;
    const mf = this.mathFieldEl?.nativeElement;
    if (mf) {
      mf.focus();
      if (typeof mf.executeCommand === 'function') {
        mf.executeCommand(['switchMode', mode]);
      } else {
        mf.mode = mode;
      }
    }
  }

  applyLatexSnippet(latex: string): void {
    const mf = this.mathFieldEl?.nativeElement;
    if (mf && typeof mf.insert === 'function') {
      mf.focus();
      mf.insert(latex);
      this.mathLatexInput = mf.value || '';
    } else {
      this.mathLatexInput = (this.mathLatexInput ? this.mathLatexInput + ' ' : '') + latex;
      if (mf) mf.value = this.mathLatexInput;
    }
    this.updateMathPreview();
  }

  private styledLatex(latex: string): string {
    const raw = (latex || '').trim();
    if (!raw) return raw;
    if (this.mathFontStyle === 'bold') return `\\mathbf{${raw}}`;
    if (this.mathFontStyle === 'roman') return `\\mathrm{${raw}}`;
    if (this.mathFontStyle === 'sans') return `\\mathsf{${raw}}`;
    if (this.mathFontStyle === 'mono') return `\\mathtt{${raw}}`;
    return raw;
  }

  updateMathPreview(): void {
    try {
      const html = katex.renderToString(this.styledLatex(this.mathLatexInput), {
        throwOnError: false,
        displayMode: false,
      });
      this.mathPreviewHtml = this.sanitizer.bypassSecurityTrustHtml(html);
    } catch {
      this.mathPreviewHtml = this.mathLatexInput;
    }
  }

  onLatexTextareaChange(val: string): void {
    this.mathLatexInput = val;
    const mf = this.mathFieldEl?.nativeElement;
    if (mf && mf.value !== val) {
      mf.value = val;
    }
    this.updateMathPreview();
  }

  closeMathModal(): void {
    this.showMathModal = false;
    const vk = (window as any).mathVirtualKeyboard;
    if (vk && typeof vk.hide === 'function') vk.hide();
  }

  insertMathIntoEditor(): void {
    const finalLatex = this.styledLatex(this.mathLatexInput);
    if (!finalLatex) return;
    let rendered = '';
    try {
      rendered = katex.renderToString(finalLatex, { throwOnError: false, displayMode: false });
    } catch {
      rendered = finalLatex;
    }
    const escaped = finalLatex.replace(/"/g, '&quot;');
    const spanHtml = `<span class="edp-math-inline" contenteditable="false" data-latex="${escaped}" style="display:inline-block; padding:0 3px; font-size:${this.mathFontSize}pt;">${rendered}</span>&nbsp;`;
    this.closeMathModal();
    this.insertHtmlAtCursor(spanHtml);
  }

  /* ── ChemDraw-style Chemical Editor (Kekule.js, lazy-loaded) ── */
  async openChemModal(): Promise<void> {
    this.saveSelection();
    this.showChemModal = true;
    try {
      const mod: any = await import('kekule');
      const KekuleLib = mod?.default || mod?.Kekule || (window as any).Kekule;
      this.chemKekuleLib = KekuleLib;
      setTimeout(() => {
        if (!this.chemComposerHost?.nativeElement || !KekuleLib) {
          this.alert.error('Chemical editor library failed to load.');
          return;
        }
        this.chemComposerHost.nativeElement.innerHTML = '';
        this.chemComposer = new KekuleLib.Editor.Composer(this.chemComposerHost.nativeElement);
        this.chemComposer.setDimension('100%', '520px');
        if (typeof this.chemComposer.setEnableStyleToolbar === 'function') {
          this.chemComposer.setEnableStyleToolbar(true);
        }
        if (typeof this.chemComposer.setEnableOperHistory === 'function') {
          this.chemComposer.setEnableOperHistory(true);
        }
        this.chemComposer.setCommonToolButtons([
          'newDoc', 'loadData', 'saveData', 'undo', 'redo',
          'copy', 'cut', 'paste', 'zoomIn', 'zoomOut', 'resetZoom', 'config',
        ]);
      }, 60);
    } catch {
      this.alert.error('Failed to load chemical editor.');
    }
  }

  loadChemTemplate(keyOrSmiles: string): void {
    if (!this.chemComposer || !this.chemKekuleLib || !keyOrSmiles?.trim()) return;
    const K = this.chemKekuleLib;
    const key = keyOrSmiles.trim();

    // Built-in native Kekule 2D templates (no external WASM required)
    const builtIn = this.buildNativeChemMolecule(K, key);
    if (builtIn) {
      this.chemComposer.setChemObj(builtIn);
      return;
    }

    // Fallback for custom SMILES/Mol input
    try {
      const mol = K.IO.loadFormatData(key, 'smi') || K.IO.loadFormatData(key, 'mol');
      if (mol) {
        if (typeof mol.generate2D === 'function') mol.generate2D();
        this.chemComposer.setChemObj(mol);
        return;
      }
      this.alert.error('SMILES parser requires OpenBabel; use the drawing tools or Quick Rings.');
    } catch {
      this.alert.error('Could not parse SMILES / structure.');
    }
  }

  private buildNativeChemMolecule(K: any, key: string): any {
    const createRing = (n: number, aromatic: boolean, cx = 0, cy = 0, r = 1.0) => {
      const mol = new K.Molecule();
      const atoms: any[] = [];
      for (let i = 0; i < n; i++) {
        const ang = (Math.PI / 2) + (i * 2 * Math.PI) / n;
        const a = new K.Atom(null, 'C');
        a.setCoord2D({ x: cx + r * Math.cos(ang), y: cy + r * Math.sin(ang) });
        mol.appendNode(a);
        atoms.push(a);
      }
      for (let i = 0; i < n; i++) {
        const order = aromatic && i % 2 === 0 ? 2 : 1;
        mol.appendConnector(new K.Bond(null, [atoms[i], atoms[(i + 1) % n]], order));
      }
      return { mol, atoms };
    };

    if (key === 'benzene') return createRing(6, true).mol;
    if (key === 'cyclohexane') return createRing(6, false).mol;
    if (key === 'cyclopentane') return createRing(5, false).mol;
    if (key === 'cyclobutane') return createRing(4, false).mol;
    if (key === 'cyclopropane') return createRing(3, false).mol;
    if (key === 'cycloheptane') return createRing(7, false, 0, 0, 1.15).mol;
    if (key === 'cyclooctane') return createRing(8, false, 0, 0, 1.3).mol;
    if (key === 'cyclopentadiene') {
      const { mol, atoms } = createRing(5, false);
      mol.getConnectorAt(0).setBondOrder(2);
      mol.getConnectorAt(2).setBondOrder(2);
      return mol;
    }
    if (key === 'chair') {
      const mol = new K.Molecule();
      const pts = [
        { x: -1.4, y: 0.2 },
        { x: -0.4, y: 0.6 },
        { x: 0.6, y: 0.0 },
        { x: 1.4, y: 0.3 },
        { x: 0.4, y: -0.4 },
        { x: -0.6, y: -0.1 },
      ];
      const atoms = pts.map((pt) => {
        const a = new K.Atom(null, 'C');
        a.setCoord2D(pt);
        mol.appendNode(a);
        return a;
      });
      for (let i = 0; i < 6; i++) {
        mol.appendConnector(new K.Bond(null, [atoms[i], atoms[(i + 1) % 6]], 1));
      }
      return mol;
    }

    if (key === 'phenol' || key === 'aniline' || key === 'toluene') {
      const { mol, atoms } = createRing(6, true);
      const elem = key === 'phenol' ? 'O' : key === 'aniline' ? 'N' : 'C';
      const sub = new K.Atom(null, elem);
      const top = atoms[0].getCoord2D();
      sub.setCoord2D({ x: top.x, y: top.y + 1.0 });
      mol.appendNode(sub);
      mol.appendConnector(new K.Bond(null, [atoms[0], sub], 1));
      return mol;
    }

    if (key === 'benzoic') {
      const { mol, atoms } = createRing(6, true);
      const top = atoms[0].getCoord2D();
      const c = new K.Atom(null, 'C');
      c.setCoord2D({ x: top.x, y: top.y + 1.0 });
      const o1 = new K.Atom(null, 'O');
      o1.setCoord2D({ x: top.x - 0.85, y: top.y + 1.5 });
      const o2 = new K.Atom(null, 'O');
      o2.setCoord2D({ x: top.x + 0.85, y: top.y + 1.5 });
      mol.appendNode(c); mol.appendNode(o1); mol.appendNode(o2);
      mol.appendConnector(new K.Bond(null, [atoms[0], c], 1));
      mol.appendConnector(new K.Bond(null, [c, o1], 2));
      mol.appendConnector(new K.Bond(null, [c, o2], 1));
      return mol;
    }

    if (key === 'naphthalene') {
      const { mol, atoms: a1 } = createRing(6, true, 0, 0, 1.0);
      const dx = Math.sqrt(3);
      const pts2 = [
        { x: dx, y: 1.0 },
        { x: dx + dx / 2, y: 0.5 },
        { x: dx + dx / 2, y: -0.5 },
        { x: dx, y: -1.0 },
      ];
      const a2 = pts2.map((pt) => {
        const at = new K.Atom(null, 'C');
        at.setCoord2D(pt);
        mol.appendNode(at);
        return at;
      });
      mol.appendConnector(new K.Bond(null, [a1[5], a2[0]], 1));
      mol.appendConnector(new K.Bond(null, [a2[0], a2[1]], 2));
      mol.appendConnector(new K.Bond(null, [a2[1], a2[2]], 1));
      mol.appendConnector(new K.Bond(null, [a2[2], a2[3]], 2));
      mol.appendConnector(new K.Bond(null, [a2[3], a1[4]], 1));
      return mol;
    }

    if (key === 'acetone') {
      const mol = new K.Molecule();
      const c1 = new K.Atom(null, 'C'); c1.setCoord2D({ x: -0.86, y: -0.5 });
      const c2 = new K.Atom(null, 'C'); c2.setCoord2D({ x: 0, y: 0 });
      const c3 = new K.Atom(null, 'C'); c3.setCoord2D({ x: 0.86, y: -0.5 });
      const o = new K.Atom(null, 'O'); o.setCoord2D({ x: 0, y: 1.0 });
      [c1, c2, c3, o].forEach((a) => mol.appendNode(a));
      mol.appendConnector(new K.Bond(null, [c1, c2], 1));
      mol.appendConnector(new K.Bond(null, [c2, c3], 1));
      mol.appendConnector(new K.Bond(null, [c2, o], 2));
      return mol;
    }

    if (key === 'ethanol') {
      const mol = new K.Molecule();
      const c1 = new K.Atom(null, 'C'); c1.setCoord2D({ x: -0.86, y: 0 });
      const c2 = new K.Atom(null, 'C'); c2.setCoord2D({ x: 0, y: 0.5 });
      const o = new K.Atom(null, 'O'); o.setCoord2D({ x: 0.86, y: 0 });
      [c1, c2, o].forEach((a) => mol.appendNode(a));
      mol.appendConnector(new K.Bond(null, [c1, c2], 1));
      mol.appendConnector(new K.Bond(null, [c2, o], 1));
      return mol;
    }

    return null;
  }

  clearChemCanvas(): void {
    if (this.chemComposer && typeof this.chemComposer.newDoc === 'function') {
      this.chemComposer.newDoc();
    }
  }

  private toUnicodeSubSup(text: string, mode: 'sub' | 'sup'): string {
    const subMap: Record<string, string> = {
      '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
      '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
      'a': 'ₐ', 'e': 'ₑ', 'h': 'ₕ', 'i': 'ᵢ', 'j': 'ⱼ', 'k': 'ₖ', 'l': 'ₗ', 'm': 'ₘ',
      'n': 'ₙ', 'o': 'ₒ', 'p': 'ₚ', 'r': 'ᵣ', 's': 'ₛ', 't': 'ₜ', 'u': 'ᵤ', 'v': 'ᵥ', 'x': 'ₓ',
    };
    const supMap: Record<string, string> = {
      '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
      '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
      'a': 'ᵃ', 'b': 'ᵇ', 'c': 'ᶜ', 'd': 'ᵈ', 'e': 'ᵉ', 'f': 'ᶠ', 'g': 'ᵍ', 'h': 'ʰ',
      'i': 'ⁱ', 'j': 'ʲ', 'k': 'ᵏ', 'l': 'ˡ', 'm': 'ᵐ', 'n': 'ⁿ', 'o': '°', 'p': 'ᵖ',
      'r': 'ʳ', 's': 'ˢ', 't': 'ᵗ', 'u': 'ᵘ', 'v': 'ᵛ', 'w': 'ʷ', 'x': 'ˣ', 'y': 'ʸ', 'z': 'ᶻ',
    };
    const map = mode === 'sub' ? subMap : supMap;
    return text.split('').map((ch) => map[ch] || map[ch.toLowerCase()] || ch).join('');
  }

  applyChemSubSup(mode: 'sub' | 'sup'): void {
    const active = document.activeElement;
    if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
      const start = active.selectionStart ?? 0;
      const end = active.selectionEnd ?? 0;
      if (end > start) {
        const before = active.value.slice(0, start);
        const selText = active.value.slice(start, end);
        const after = active.value.slice(end);
        const converted = this.toUnicodeSubSup(selText, mode);
        active.value = before + converted + after;
        active.setSelectionRange(start, start + converted.length);
        active.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
    }

    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString()) {
      const converted = this.toUnicodeSubSup(sel.toString(), mode);
      document.execCommand('insertText', false, converted);
      return;
    }

    this.chemScriptMode = this.chemScriptMode === mode ? 'normal' : mode;
  }

  onChemLabelInputChange(val: string): void {
    if (this.chemScriptMode !== 'normal' && val.length > this.chemLabelInput.length) {
      const added = val.slice(this.chemLabelInput.length);
      const converted = this.toUnicodeSubSup(added, this.chemScriptMode);
      this.chemLabelInput = val.slice(0, this.chemLabelInput.length) + converted;
    } else {
      this.chemLabelInput = val;
    }
  }

  async copyChemLabelAndActivateText(): Promise<void> {
    const text = this.chemLabelInput.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore clipboard fallback
    }
    const textTool = this.chemLeftTools.find((t) => t.actionClass === 'ActionComposerSetTextBlockController');
    if (textTool) this.onChemLeftToolClick(textTool);
    this.alert.success(`"${text}" copied! Click on canvas and press Ctrl+V to place.`);
  }

  insertChemReactionArrow(): void {
    const above = (this.chemArrowAbove || '').trim();
    const below = (this.chemArrowBelow || '').trim();
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const maxLen = Math.max(above.length, below.length, 4);
    const width = Math.max(72, Math.min(260, maxLen * 9 + 28));
    const mid = Math.round(width / 2);
    const font = this.chemFontFamily || 'Arial';
    const fontPx = Math.round((Number(this.chemFontSize) || 11) * 1.15);
    const markerId = `chem_arr_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

    let arrowSvg = '';
    if (this.chemArrowType === 'eq') {
      arrowSvg =
        `<path d="M4,25 H${width - 6} L${width - 14},20" fill="none" stroke="#111" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` +
        `<path d="M${width - 4},30 H6 L14,35" fill="none" stroke="#111" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
    } else if (this.chemArrowType === 'res') {
      arrowSvg =
        `<defs><marker id="${markerId}" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto-start-reverse"><path d="M0,0 L7,3.5 L0,7 Z" fill="#111"/></marker></defs>` +
        `<line x1="10" y1="27" x2="${width - 10}" y2="27" stroke="#111" stroke-width="1.8" marker-start="url(#${markerId})" marker-end="url(#${markerId})"/>`;
    } else if (this.chemArrowType === 'left') {
      arrowSvg =
        `<defs><marker id="${markerId}" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="#111"/></marker></defs>` +
        `<line x1="${width - 6}" y1="27" x2="10" y2="27" stroke="#111" stroke-width="1.8" marker-end="url(#${markerId})"/>`;
    } else {
      arrowSvg =
        `<defs><marker id="${markerId}" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="#111"/></marker></defs>` +
        `<line x1="6" y1="27" x2="${width - 10}" y2="27" stroke="#111" stroke-width="1.8" marker-end="url(#${markerId})"/>`;
    }

    const aboveEl = above
      ? `<text x="${mid}" y="18" text-anchor="middle" font-family="${font}" font-size="${fontPx}" fill="#111">${esc(above)}</text>`
      : '';
    const belowEl = below
      ? `<text x="${mid}" y="48" text-anchor="middle" font-family="${font}" font-size="${fontPx}" fill="#111">${esc(below)}</text>`
      : '';

    const html = `<span class="edp-chem-arrow" contenteditable="false" style="display:inline-block; vertical-align:middle; margin:0 4px;"><svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="56" viewBox="0 0 ${width} 56">${aboveEl}${arrowSvg}${belowEl}</svg></span>&nbsp;`;
    this.showChemArrowPopup = false;
    this.showChemModal = false;
    this.insertHtmlAtCursor(html);
  }

  onChemLeftToolClick(tool: { label: string; symbol: string; actionClass?: string; fallbackRing?: string; openArrowPopup?: boolean }): void {
    if (tool.openArrowPopup) {
      this.activeChemToolLabel = tool.label;
      this.showChemArrowPopup = !this.showChemArrowPopup;
      return;
    }
    this.showChemArrowPopup = false;
    if (!this.chemComposer) return;
    this.activeChemToolLabel = tool.label;
    if (tool.fallbackRing) {
      this.loadChemTemplate(tool.fallbackRing);
      return;
    }
    if (tool.actionClass && this.chemKekuleLib?.Editor?.[tool.actionClass]) {
      try {
        const ActionCls = this.chemKekuleLib.Editor[tool.actionClass];
        const act = new ActionCls(this.chemComposer);
        act.execute();
      } catch {
        this.alert.error(`Could not activate ${tool.label}.`);
      }
    }
  }

  applyChemFontSettings(targetWidget?: any): void {
    const widget = targetWidget || this.chemComposer;
    if (!widget) return;
    try {
      const cfg = widget.getRenderConfigs?.();
      const tfc = cfg?.getTextFontConfigs?.();
      if (tfc) {
        if (typeof tfc.setAtomFontFamily === 'function') tfc.setAtomFontFamily(this.chemFontFamily);
        if (typeof tfc.setLabelFontFamily === 'function') tfc.setLabelFontFamily(this.chemFontFamily);
        if (typeof tfc.setTextFontFamily === 'function') tfc.setTextFontFamily(this.chemFontFamily);
        const pxSize = Math.round(Number(this.chemFontSize) * 1.333);
        if (typeof tfc.setAtomFontSize === 'function') tfc.setAtomFontSize(pxSize);
        if (typeof tfc.setLabelFontSize === 'function') tfc.setLabelFontSize(pxSize);
        if (typeof tfc.setTextFontSize === 'function') tfc.setTextFontSize(pxSize);
      }
      if (!targetWidget && typeof widget.repaint === 'function') {
        widget.repaint();
      }
    } catch {
      // ignore render config fallback
    }
  }

  async insertChemIntoEditor(): Promise<void> {
    if (!this.chemComposer) return;
    try {
      const mod: any = await import('kekule');
      const KekuleLib = mod?.default || mod?.Kekule || (window as any).Kekule;
      const chemObj = this.chemComposer.getChemObj();
      const viewer = new KekuleLib.ChemWidget.Viewer(document.createElement('div'));
      viewer.setRenderType(KekuleLib.Render.RendererType.R2D);
      this.applyChemFontSettings(viewer);
      viewer.setChemObj(chemObj);
      viewer.setAutofit(true);
      const dataUrl = viewer.exportToDataUri('image/png');
      if (dataUrl) {
        this.showChemModal = false;
        this.insertHtmlAtCursor(
          `<img class="edp-chem-struct" src="${dataUrl}" style="max-height:220px; vertical-align:middle; margin:4px;" />`
        );
        return;
      }
      this.alert.error('Please draw a chemical structure first.');
    } catch (err: any) {
      this.alert.error('Unable to export chemical structure: ' + (err?.message || ''));
    }
  }

  /* ── Import into current editor ── */
  async onImportIntoEditor(event: any): Promise<void> {
    const file: File | null = event?.target?.files?.[0] || null;
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (this.tenantId) fd.append('tenantId', this.tenantId);
      const res: any = await firstValueFrom(this.commonApi.uploadImage(fd, 'edp', 'document/import'));
      if (res?.status && this.editorArea?.nativeElement) {
        this.editorArea.nativeElement.innerHTML += res.data.contentHtml || '';
        this.alert.success('Imported into editor.');
      }
    } catch {
      this.alert.error('Import failed.');
    } finally {
      event.target.value = '';
    }
  }

  /* ── Save (Encrypted DB + Local + S3) ── */
  async saveDocument(forceNewCopy = false): Promise<void> {
    const title = this.docTitle.trim();
    if (!title) {
      this.alert.error('Please enter a document title.');
      return;
    }
    if (this.syncInFlight) return;
    const contentHtml = this.editorArea?.nativeElement?.innerHTML || '';
    this.saving = true;
    this.syncInFlight = true;
    try {
      if (!this.nodeId || forceNewCopy) {
        const copyName = forceNewCopy ? `${title} (Copy ${new Date().toLocaleTimeString()})` : title;
        const res: any = await firstValueFrom(
          this.commonApi.fetchData(
            {
              tenantId: this.tenantId,
              category: this.category,
              parentId: this.parentId,
              name: copyName,
              frontPageId: this.selectedFrontPageId,
              headerText: this.headerText,
              footerText: this.footerText,
              contentHtml,
            },
            'edp',
            'document/create'
          )
        );
        if (res?.status) {
          this.clearLocalDraft();
          this.conflictMessage = '';
          this.isDirty = false;
          this.autoSaveStatus = 'synced';
          this.lastAutoSavedAt = new Date();
          this.nodeId = res.data.nodeId;
          this.docTitle = copyName;
          this.version = res.data.version;
          this.backupStatus = res.data.backupStatus;
          this.alert.success('Saved, encrypted & backed up!');
          await this.loadDocument();
        }
      } else {
        const res: any = await firstValueFrom(
          this.commonApi.fetchData(
            {
              tenantId: this.tenantId,
              nodeId: this.nodeId,
              name: title,
              frontPageId: this.selectedFrontPageId,
              headerText: this.headerText,
              footerText: this.footerText,
              expectedVersion: this.version,
              contentHtml,
              note: this.saveNote || 'Updated',
            },
            'edp',
            'document/update'
          )
        );
        if (res?.status) {
          this.clearLocalDraft();
          this.conflictMessage = '';
          this.isDirty = false;
          this.autoSaveStatus = 'synced';
          this.lastAutoSavedAt = new Date();
          this.version = res.data.version;
          this.backupStatus = res.data.backupStatus;
          this.saveNote = '';
          this.alert.success(`Saved v${this.version} & backed up!`);
          await this.loadDocument();
        }
      }
    } catch (err: any) {
      this.saveDraftToLocal();
      if (err?.status === 409 || err?.error?.code === 'VERSION_CONFLICT') {
        this.conflictMessage = err?.error?.message || 'Another user saved a newer version of this document.';
        this.autoSaveStatus = 'conflict';
        this.alert.error(this.conflictMessage);
      } else {
        this.alert.error(err?.error?.message || 'Saved locally (offline). Failed to reach server.');
      }
    } finally {
      this.saving = false;
      this.syncInFlight = false;
    }
  }

  async reloadLatestFromServer(): Promise<void> {
    this.conflictMessage = '';
    this.clearLocalDraft();
    this.isDirty = false;
    await this.loadDocument();
  }

  get currentFolderLabel(): string {
    if (!this.parentId) return 'Root Folder';
    const found = this.foldersList.find((f) => f.nodeId === this.parentId);
    if (found) return found.path;
    if (this.breadcrumbs.length) return this.breadcrumbs.map((b) => b.name).join(' / ');
    return 'Folder';
  }

  async loadFoldersList(): Promise<void> {
    try {
      const res: any = await firstValueFrom(
        this.commonApi.fetchData({ tenantId: this.tenantId, category: this.category }, 'edp', 'folders/list')
      );
      this.foldersList = res?.data?.folders || [];
    } catch {
      this.foldersList = [];
    }
  }

  async openMoveFolderModal(): Promise<void> {
    this.selectedFolderParentId = this.parentId || '';
    this.newInlineFolderName = '';
    this.showMoveFolderModal = true;
    await this.loadFoldersList();
  }

  async createInlineFolder(): Promise<void> {
    const name = this.newInlineFolderName.trim();
    if (!name) return;
    try {
      const res: any = await firstValueFrom(
        this.commonApi.fetchData(
          {
            tenantId: this.tenantId,
            category: this.category,
            parentId: this.selectedFolderParentId || null,
            name,
          },
          'edp',
          'folder/create'
        )
      );
      if (res?.status && res.data?.nodeId) {
        this.newInlineFolderName = '';
        await this.loadFoldersList();
        this.selectedFolderParentId = res.data.nodeId;
        this.alert.success('Folder created.');
      } else {
        this.alert.error(res?.message || 'Could not create folder.');
      }
    } catch (err: any) {
      this.alert.error(err?.error?.message || 'Could not create folder.');
    }
  }

  async confirmMoveToFolder(): Promise<void> {
    const targetParentId = this.selectedFolderParentId || null;
    if (!this.nodeId) {
      this.parentId = targetParentId;
      this.showMoveFolderModal = false;
      this.alert.success('Folder selected. File will be saved into this folder.');
      return;
    }
    if (this.movingFolder) return;
    this.movingFolder = true;
    try {
      const res: any = await firstValueFrom(
        this.commonApi.fetchData(
          {
            tenantId: this.tenantId,
            nodeId: this.nodeId,
            targetParentId,
          },
          'edp',
          'node/move'
        )
      );
      if (res?.status) {
        this.parentId = targetParentId;
        this.showMoveFolderModal = false;
        this.alert.success('File moved to folder.');
        await this.loadDocument();
      } else {
        this.alert.error(res?.message || 'Move failed.');
      }
    } catch (err: any) {
      this.alert.error(err?.error?.message || 'Move failed.');
    } finally {
      this.movingFolder = false;
    }
  }

  async restoreVersion(verNum: number): Promise<void> {
    if (!confirm(`Restore version v${verNum} as the latest version?`)) return;
    try {
      const res: any = await firstValueFrom(
        this.commonApi.fetchData(
          { tenantId: this.tenantId, nodeId: this.nodeId, version: verNum },
          'edp',
          'document/restore-version'
        )
      );
      if (res?.status) {
        this.showVersionsModal = false;
        this.alert.success(res.message || 'Restored.');
        await this.loadDocument();
      }
    } catch {
      this.alert.error('Failed to restore version.');
    }
  }

  /* ── Export Word (.docx) & Print/PDF ── */
  async exportDocx(): Promise<void> {
    const contentHtml = this.editorArea?.nativeElement?.innerHTML || '';
    try {
      const blob = await firstValueFrom(
        this.http.post(
          `${environment.baseURL}/edp/document/export-docx`,
          {
            tenantId: this.tenantId,
            nodeId: this.nodeId,
            title: this.docTitle,
            frontPageHtml: this.selectedFrontPageHtml || '',
            headerText: this.resolveHfTokens(this.formatHfPlain(this.headerData), 1),
            footerText: this.resolveHfTokens(this.formatHfPlain(this.footerData), 1),
            contentHtml,
          },
          { responseType: 'blob' }
        )
      );
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${this.docTitle.replace(/[^a-z0-9_\-\s]/gi, '_')}.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch {
      this.alert.error('Failed to export Word file.');
    }
  }

  onEditorInput(): void {
    this.refreshPagesList();
    this.scheduleAutoSave();
  }

  hydrateMathNodes(): void {
    const el = this.editorArea?.nativeElement;
    if (!el) return;
    const nodes = Array.from(el.querySelectorAll('.edp-math-inline[data-latex]')) as HTMLElement[];
    for (const node of nodes) {
      if (node.querySelector('.katex')) continue;
      const latex = node.getAttribute('data-latex') || '';
      if (!latex) continue;
      try {
        node.innerHTML = katex.renderToString(latex, { throwOnError: false, displayMode: false });
      } catch {
        // leave fallback text
      }
    }
  }

  refreshPagesList(): void {
    this.hydrateMathNodes();
    const el = this.editorArea?.nativeElement;
    if (!el) return;
    const plain = (el.innerText || '').trim();
    this.charCount = plain.length;
    this.wordCount = plain ? plain.split(/\s+/).length : 0;
    const PAGE_HEIGHT = 980;
    const totalH = Math.max(PAGE_HEIGHT, el.scrollHeight);
    const breaks = Array.from(el.querySelectorAll('.edp-page-break')) as HTMLElement[];

    if (breaks.length > 0) {
      const list: Array<{ pageNo: number; snippet: string; scrollY: number }> = [];
      const firstText = (el.innerText || '').trim().split('\n')[0]?.slice(0, 32) || 'Start of document';
      list.push({ pageNo: 1, snippet: firstText, scrollY: 0 });
      breaks.forEach((brk, idx) => {
        const nextText = (brk.nextElementSibling as HTMLElement)?.innerText?.trim()?.slice(0, 32) || `Page ${idx + 2}`;
        list.push({ pageNo: idx + 2, snippet: nextText, scrollY: brk.offsetTop });
      });
      this.pagesList = list;
      return;
    }

    const count = Math.max(1, Math.ceil(totalH / PAGE_HEIGHT));
    const lines = (el.innerText || '').split('\n').map((l) => l.trim()).filter(Boolean);
    const list: Array<{ pageNo: number; snippet: string; scrollY: number }> = [];
    for (let i = 0; i < count; i++) {
      const approxLineIdx = Math.min(lines.length - 1, i * 18);
      const snippet = lines[approxLineIdx]?.slice(0, 32) || `Page ${i + 1}`;
      list.push({ pageNo: i + 1, snippet, scrollY: i * PAGE_HEIGHT });
    }
    this.pagesList = list;
  }

  scrollToPage(page: { pageNo: number; scrollY: number }): void {
    this.activePageNo = page.pageNo;
    const container = this.canvasScrollContainer?.nativeElement;
    if (container) {
      container.scrollTo({ top: page.scrollY * this.effectiveZoom, behavior: 'smooth' });
    }
  }

  insertPageBreak(): void {
    this.saveSelection();
    this.insertHtmlAtCursor(
      '<div class="edp-page-break" contenteditable="false">— Page Break —</div><p><br></p>'
    );
    this.refreshPagesList();
  }

  openDeletePageModal(pg: { pageNo: number; snippet: string; scrollY: number }, event: Event): void {
    event.stopPropagation();
    this.pageToDelete = pg;
    this.showDeletePageModal = true;
  }

  confirmDeletePage(): void {
    const el = this.editorArea?.nativeElement;
    const pg = this.pageToDelete;
    if (!el || !pg) {
      this.showDeletePageModal = false;
      return;
    }

    const breaks = Array.from(el.querySelectorAll('.edp-page-break')) as HTMLElement[];
    if (breaks.length > 0) {
      const idx = pg.pageNo - 1; // 0-based page index
      const children = Array.from(el.childNodes);
      const startBreak = idx > 0 ? breaks[idx - 1] : null;
      const endBreak = idx < breaks.length ? breaks[idx] : null;

      let inRange = startBreak === null;
      const toRemove: ChildNode[] = [];
      for (const child of children) {
        if (child === startBreak) {
          inRange = true;
          // If deleting the last page, also remove the preceding page break
          if (endBreak === null) toRemove.push(child);
          continue;
        }
        if (inRange) {
          toRemove.push(child);
          if (child === endBreak) break;
        }
      }
      toRemove.forEach((n) => n.parentNode?.removeChild(n));
    } else {
      const PAGE_HEIGHT = 980;
      const minY = (pg.pageNo - 1) * PAGE_HEIGHT;
      const maxY = pg.pageNo * PAGE_HEIGHT;
      const children = Array.from(el.children) as HTMLElement[];
      for (const child of children) {
        if (child.offsetTop >= minY && child.offsetTop < maxY) {
          child.remove();
        }
      }
    }

    this.showDeletePageModal = false;
    this.pageToDelete = null;
    this.refreshPagesList();
    if (this.activePageNo > this.pagesList.length) {
      this.activePageNo = Math.max(1, this.pagesList.length);
    }
    this.alert.success(`Page ${pg.pageNo} removed.`);
  }

  /* ── WPS-Style Header & Footer Helpers ── */
  private unpackHeaderFooter(): void {
    try {
      const h = this.headerText ? JSON.parse(this.headerText) : null;
      if (h && typeof h === 'object' && ('left' in h || 'center' in h || 'right' in h)) {
        this.headerData = { left: h.left || '', center: h.center || '', right: h.right || '' };
        this.hfDifferentFirstPage = !!h.differentFirstPage;
        this.headerFontSize = Number(h.fontSize) || 11;
      } else {
        this.headerData = { left: '', center: this.headerText || '', right: '' };
      }
    } catch {
      this.headerData = { left: '', center: this.headerText || '', right: '' };
    }
    try {
      const f = this.footerText ? JSON.parse(this.footerText) : null;
      if (f && typeof f === 'object' && ('left' in f || 'center' in f || 'right' in f)) {
        this.footerData = { left: f.left || '', center: f.center || '', right: f.right || '' };
        this.hfShowPageNumbers = f.showPageNumbers !== false;
        this.footerFontSize = Number(f.fontSize) || 11;
      } else {
        this.footerData = { left: '', center: this.footerText || '', right: '' };
      }
    } catch {
      this.footerData = { left: '', center: this.footerText || '', right: '' };
    }
  }

  syncHeaderFooter(): void {
    const hasH = this.headerData.left || this.headerData.center || this.headerData.right;
    const hasF = this.footerData.left || this.footerData.center || this.footerData.right;
    this.headerText = hasH
      ? JSON.stringify({ ...this.headerData, differentFirstPage: this.hfDifferentFirstPage, fontSize: this.headerFontSize })
      : '';
    this.footerText = hasF
      ? JSON.stringify({ ...this.footerData, showPageNumbers: this.hfShowPageNumbers, fontSize: this.footerFontSize })
      : '';
    this.scheduleAutoSave();
  }

  resolveHfTokens(txt: string, pageNo: number): string {
    if (!txt) return '';
    return txt
      .replace(/\{page\}/gi, String(pageNo))
      .replace(/\{pages\}/gi, String(this.pagesList.length || 1))
      .replace(/\{date\}/gi, new Date().toLocaleDateString())
      .replace(/\{title\}/gi, this.docTitle || '');
  }

  insertHfField(target: 'header' | 'footer', slot: 'left' | 'center' | 'right', token: string): void {
    const obj = target === 'header' ? this.headerData : this.footerData;
    obj[slot] = (obj[slot] ? obj[slot] + ' ' : '') + token;
    this.syncHeaderFooter();
  }

  get hasHeaderContent(): boolean {
    return !!(this.headerData.left || this.headerData.center || this.headerData.right);
  }

  get hasFooterContent(): boolean {
    return !!(this.footerData.left || this.footerData.center || this.footerData.right);
  }

  private formatHfPlain(obj: { left: string; center: string; right: string }): string {
    return [obj.left, obj.center, obj.right].filter(Boolean).join('   |   ');
  }

  printOrSavePdf(): void {
    const contentHtml = this.editorArea?.nativeElement?.innerHTML || '';
    const fpHtml = this.selectedFrontPageHtml
      ? `<div class="front-page-wrap">${this.selectedFrontPageHtml}</div><div class="edp-page-break"></div>`
      : '';
    const title = (this.docTitle || 'EDP Document').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const wm = (this.watermarkText || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const esc = (s: string) => (s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const hL = esc(this.resolveHfTokens(this.headerData.left, 1));
    const hC = esc(this.resolveHfTokens(this.headerData.center, 1));
    const hR = esc(this.resolveHfTokens(this.headerData.right, 1));
    const fL = esc(this.resolveHfTokens(this.footerData.left, 1));
    const fC = esc(this.resolveHfTokens(this.footerData.center, 1));
    const fR = esc(this.resolveHfTokens(this.footerData.right, 1));
    const hasH = !!(hL || hC || hR);
    const hasF = !!(fL || fC || fR);

    // Collect existing stylesheet links/styles (includes KaTeX CSS) so math renders identically offline
    const headStyles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
      .map((el) => el.outerHTML)
      .join('\n');

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      window.print();
      return;
    }

    doc.open();
    doc.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  ${headStyles}
  <style>
    @page { size: A4; margin: 0; }
    html, body {
      background: #ffffff !important;
      margin: 0 !important;
      padding: 14mm !important;
      font-family: Calibri, Arial, sans-serif;
      font-size: 14px;
      line-height: 1.55;
      color: #000000;
    }
    .print-watermark {
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(-32deg);
      font-size: 48px;
      font-weight: 700;
      color: rgba(150, 150, 150, 0.16);
      pointer-events: none;
      white-space: nowrap;
      text-align: center;
      z-index: 0;
    }
    .print-header {
      position: fixed;
      top: 5mm;
      left: 14mm;
      right: 14mm;
      font-size: ${this.headerFontSize}pt;
      color: #334155;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 3px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      z-index: 2;
    }
    .print-footer {
      position: fixed;
      bottom: 5mm;
      left: 14mm;
      right: 14mm;
      font-size: ${this.footerFontSize}pt;
      color: #475569;
      border-top: 1px solid #cbd5e1;
      padding-top: 3px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      z-index: 2;
    }
    .print-body {
      position: relative;
      z-index: 1;
      white-space: pre-wrap;
      tab-size: 48px;
    }
    .edp-page-break {
      page-break-after: always;
      break-after: page;
      border: none !important;
      height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      visibility: hidden;
    }
    table { border-collapse: collapse; width: 100%; }
    td, th { border: 1px solid #333; padding: 6px 8px; }
    img { max-width: 100%; height: auto; }
  </style>
</head>
<body>
  ${this.showWatermark && wm ? `<div class="print-watermark">${wm}</div>` : ''}
  ${hasH ? `<div class="print-header"><span>${hL}</span><span>${hC}</span><span>${hR}</span></div>` : ''}
  ${hasF ? `<div class="print-footer"><span>${fL}</span><span>${fC}</span><span>${fR}</span></div>` : ''}
  <div class="print-body">${fpHtml}${contentHtml}</div>
</body>
</html>`);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }, 350);
  }
}
