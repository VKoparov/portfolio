import {observeScrollScene} from '../../shared/scroll-scene';
import {AfterViewInit, Component, ElementRef, Input, NgZone, OnDestroy, ViewChild} from '@angular/core';
import {Observable} from 'rxjs';

@Component({
  selector: 'app-about-me',
  templateUrl: './about-me.component.html',
  styleUrls: ['./about-me.component.scss']
})
export class AboutMeComponent implements AfterViewInit, OnDestroy {
  // Sparse, asymmetric landing points leave room for the label and biography.
  private readonly resumeParticles = [
    [-215, -60, 4], [-126, -158, 7], [-38, -120, 3], [49, -208, 5],
    [163, -131, 3], [228, -28, 8], [137, 35, 4], [186, 112, 3],
    [95, 121, 6], [-122, 102, 3], [-192, 65, 6], [-109, -28, 3]
  ];
  @Input() event!: Observable<string>;
  @ViewChild('scrollTrack') private track!: ElementRef<HTMLElement>;
  @ViewChild('stage') private stage!: ElementRef<HTMLElement>;
  @ViewChild('text') private text!: ElementRef<HTMLElement>;
  @ViewChild('mobileViewport') private mobileViewport!: ElementRef<HTMLElement>;
  @ViewChild('resumeButton') private resumeButton!: ElementRef<HTMLElement>;
  @ViewChild('labelPath') private labelPath!: ElementRef<SVGPathElement>;
  @ViewChild('label') private label!: ElementRef<SVGTextElement>;
  @ViewChild('labelTextPath') private labelTextPath!: ElementRef<SVGTextPathElement>;
  @ViewChild('surface') private surface!: ElementRef<SVGPathElement>;
  @ViewChild('drops') private drops!: ElementRef<SVGPathElement>;
  @ViewChild('liquidFilter') private liquidFilter!: ElementRef<SVGFilterElement>;
  @ViewChild('icon') private icon!: ElementRef<SVGGElement>;

  private stopScene?: () => void;
  private frame: number | null = null;
  private resizeObserver?: ResizeObserver;
  private needsMeasure = true;
  private canPin = false;
  private pinTop = 0;
  private panDistance = 0;
  private travel = 1;
  private viewport = 0;
  private resumeTop = 0;
  private blocks: {element: HTMLElement; top: number; reveal?: string}[] = [];
  private resumeProgress = -1;
  private labelProgress = -1;
  private liquidProgress = -1;
  private textOffset = 0;
  private readonly mobileLayout = window.matchMedia('(max-width: 60em)');
  private readonly motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(private readonly zone: NgZone) {}

  private readonly schedule = (): void => {
    if (this.frame !== null) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      if (this.needsMeasure) this.measureLayout();

      const trackTop = this.track.nativeElement.getBoundingClientRect().top;
      const progress = this.clamp((this.pinTop - trackTop) / this.travel);
      const resumeProgress = this.canPin ? progress :
        this.clamp((this.viewport * 0.84 - trackTop - this.resumeTop) / (this.viewport * 0.62));

      this.renderResume(this.motionPreference.matches ? 1 : resumeProgress);
      const offset = -this.panDistance * progress;
      if (offset !== this.textOffset) {
        this.text.nativeElement.style.setProperty('--text-offset', `${offset}px`);
        this.textOffset = offset;
      }
      this.blocks.forEach((block, index) => {
        const reveal = this.motionPreference.matches ? 1 : this.canPin
          ? this.clamp(progress * this.blocks.length - index)
          : this.clamp((this.viewport * 0.85 - trackTop - block.top) / (this.viewport * 0.3));
        const value = reveal.toFixed(4);
        if (value !== block.reveal) {
          block.element.style.setProperty('--reveal', value);
          block.reveal = value;
        }
      });
    });
  };

  private measureLayout(): void {
    const track = this.track.nativeElement;
    const stage = this.stage.nativeElement;
    const mobile = this.mobileLayout.matches;
    const viewport = mobile ? this.mobileViewport.nativeElement.offsetHeight : window.innerHeight;
    const stageHeight = stage.offsetHeight;
    const stageTop = stage.getBoundingClientRect().top + this.textOffset;
    const firstTop = this.blocks[0].element.getBoundingClientRect().top - stageTop;
    const lastBottom = this.blocks[this.blocks.length - 1].element.getBoundingClientRect().bottom - stageTop;

    this.viewport = viewport;
    this.resumeTop = this.resumeButton.nativeElement.getBoundingClientRect().top - stageTop;
    for (const block of this.blocks) {
      block.top = block.element.getBoundingClientRect().top - stageTop;
    }

    const minimumTop = Math.min(0, viewport - stageHeight);
    const anchorTarget = mobile ? Math.max(96, Math.min(140, viewport * 0.15)) : 96;
    const anchorTop = mobile ? this.resumeTop : firstTop;
    this.pinTop = Math.max(minimumTop, Math.min(0, anchorTarget - anchorTop));
    this.canPin = !this.motionPreference.matches && (mobile ||
      (firstTop + this.pinTop >= 80 && lastBottom + this.pinTop <= viewport - 24));
    this.panDistance = 0;

    // Keep the résumé in its usual place when the biography fits. On shorter
    // screens, bring as much text into view as possible before the pin starts.
    if (this.canPin && mobile && lastBottom + this.pinTop > viewport - 24) {
      this.pinTop = Math.max(minimumTop, Math.min(this.pinTop,
        Math.max(24 - this.resumeTop, viewport - 24 - lastBottom)));
      this.panDistance = Math.max(0, lastBottom + this.pinTop - viewport + 24);
    }

    this.travel = viewport * 1.4;
    track.classList.toggle('pinned-enabled', this.canPin);
    track.style.setProperty('--pin-top', `${this.pinTop}px`);
    track.style.height = this.canPin ? `${stageHeight + this.travel + viewport * 0.1}px` : 'auto';
    this.needsMeasure = false;
  }

  private clamp(value: number): number {
    return Math.max(0, Math.min(1, value));
  }

  // Every frame is a pure function of scroll position, so reversing scroll
  // retraces the same deformation and particle trajectories without timers.
  private renderResume(progress: number): void {
    if (progress === this.resumeProgress) return;
    this.resumeProgress = progress;

    const phase = (start: number, end: number): number => {
      const t = this.clamp((progress - start) / (end - start));
      return t * t * (3 - 2 * t);
    };

    // Wind the label along one continuous path. Each letter rolls off
    // the bottom tangent onto the line as it completes its last turn.
    const labelProgress = Math.min(progress, 0.63);
    if (labelProgress !== this.labelProgress) {
      this.labelProgress = labelProgress;
      const turn = phase(0, 0.63);
      const placement = phase(0.39, 0.63);
      const radius = 55 + 15 * placement;
      const baseline = 55 + radius;
      const arc = `a${radius} ${radius} 0 0 0 0 ${-2 * radius} a${radius} ${radius} 0 0 0 0 ${2 * radius}`;
      const tangent = 55 + 84 * phase(0.47, 0.63);
      this.labelPath.nativeElement.setAttribute('d', `M-80 ${baseline} H${tangent} ${arc} ${arc}`);
      const remaining = (1 - turn) * 2.5 * Math.PI;
      this.labelTextPath.nativeElement.setAttribute('startOffset', String(135 + radius * remaining));
      this.label.nativeElement.style.letterSpacing = `${5 - 4.4 * placement}px`;
      this.label.nativeElement.style.fontSize = `${13 + 2 * placement}px`;
    }

    const liquidProgress = Math.max(0.1, Math.min(progress, 0.845));
    if (liquidProgress === this.liquidProgress) return;
    this.liquidProgress = liquidProgress;

    // Each quadrant changes from a round edge to a concave liquid tip.
    const split = phase(0.13, 0.43);
    const gather = phase(0.53, 0.81);
    const contraction = split * (1 - gather);
    const twist = 135 * phase(0.13, 0.79);
    const r = 66 - 43 * contraction - 19 * gather;
    const c = r * (0.5523 - 0.46 * contraction);
    const h = r * (1 - 0.88 * contraction);
    this.surface.nativeElement.setAttribute('d', `M0 ${-r} C${c} ${-h} ${h} ${-c} ${r} 0
      C${h} ${c} ${c} ${h} 0 ${r} C${-c} ${h} ${-h} ${c} ${-r} 0
      C${-h} ${-c} ${-c} ${-h} 0 ${-r}Z`);
    this.surface.nativeElement.setAttribute('transform', `translate(55 55) rotate(${twist})`);
    const reveal = phase(0.58, 0.79);
    this.icon.nativeElement.setAttribute('opacity', String(reveal));
    this.icon.nativeElement.setAttribute('transform',
      `translate(55 55) scale(${0.65 + 0.35 * reveal}) translate(-55 -55)`);

    // Batch the droplets into a single path so WebKit invalidates one SVG
    // shape per frame. Keep the blur surface bounded to the moving geometry.
    let path = '';
    let left = 55 - r;
    let right = 55 + r;
    let top = left;
    let bottom = right;
    this.resumeParticles.forEach(([x, y, size], index) => {
      const delay = (index % 4) * 0.025;
      const flight = phase(0.1 + delay, 0.43 + delay) * (1 - phase(0.5 + delay, 0.77 + delay));
      const direction = Math.atan2(y, x) + 0.35 * Math.sin(flight * Math.PI);
      const cos = Math.cos(direction);
      const sin = Math.sin(direction);
      const angle = direction * 180 / Math.PI;
      const distance = (r - 22) * (1 - flight) + Math.hypot(x, y) * flight;
      const beadRadius = size + 8 * (1 - flight);
      const gap = distance - r - beadRadius;
      const pinch = this.clamp((gap + 12) / 38);
      const stretch = 1 + 0.55 * Math.sin(Math.PI * pinch);

      // Stretch a neck from inside the surface as the bead separates.
      const root = r * (0.78 - 0.6 * contraction);
      const release = Math.max(0, (pinch - 0.55) / 0.45);
      const length = Math.max(0, distance - root) * (1 - release);
      const beadWidth = beadRadius * stretch;
      const beadX = 55 + distance * cos;
      const beadY = 55 + distance * sin;
      path += this.ellipsePath(beadX, beadY, beadWidth, beadRadius / Math.sqrt(stretch), cos, sin, angle);
      if (length > 0) {
        const neckCenter = root + length / 2;
        path += this.ellipsePath(55 + neckCenter * cos, 55 + neckCenter * sin,
          length / 2, beadRadius * 0.85 * (1 - pinch), cos, sin, angle);
      }
      left = Math.min(left, beadX - beadWidth);
      right = Math.max(right, beadX + beadWidth);
      top = Math.min(top, beadY - beadWidth);
      bottom = Math.max(bottom, beadY + beadWidth);
    });
    this.drops.nativeElement.setAttribute('d', path);

    const blurPadding = 12;
    const filter = this.liquidFilter.nativeElement;
    filter.setAttribute('x', String(Math.floor(left - blurPadding)));
    filter.setAttribute('y', String(Math.floor(top - blurPadding)));
    filter.setAttribute('width', String(Math.ceil(right - left + 2 * blurPadding) + 1));
    filter.setAttribute('height', String(Math.ceil(bottom - top + 2 * blurPadding) + 1));
  }

  private ellipsePath(
    x: number, y: number, rx: number, ry: number, cos: number, sin: number, angle: number
  ): string {
    const dx = rx * cos;
    const dy = rx * sin;
    return `M${x - dx} ${y - dy} A${rx} ${ry} ${angle} 0 1 ${x + dx} ${y + dy}
      A${rx} ${ry} ${angle} 0 1 ${x - dx} ${y - dy}Z`;
  }

  private readonly measure = (): void => {
    this.needsMeasure = true;
    this.schedule();
  };

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      this.blocks = Array.from(this.text.nativeElement.querySelectorAll<HTMLElement>('.text-block'),
        element => ({element, top: 0}));
      this.resizeObserver = new ResizeObserver(this.measure);
      this.resizeObserver.observe(this.mobileViewport.nativeElement);
      this.resizeObserver.observe(this.text.nativeElement);
      this.resizeObserver.observe(this.stage.nativeElement);
      this.stopScene = observeScrollScene(this.track.nativeElement, this.schedule, this.measure);
      this.motionPreference.addEventListener('change', this.measure);
      this.schedule();
    });
  }

  ngOnDestroy(): void {
    this.stopScene?.();
    this.motionPreference.removeEventListener('change', this.measure);
    this.resizeObserver?.disconnect();
    if (this.frame !== null) cancelAnimationFrame(this.frame);
  }
}
