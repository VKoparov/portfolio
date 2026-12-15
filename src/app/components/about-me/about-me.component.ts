import {viewportHeight} from '../../shared/viewport-height';
import {observeScrollScene} from '../../shared/scroll-scene';
import {AfterViewInit, Component, ElementRef, Input, NgZone, OnDestroy, ViewChild} from '@angular/core';
import {Observable} from 'rxjs';
import {RESUME_LIQUID_FRAMES} from './resume-liquid-frames';

@Component({
  selector: 'app-about-me',
  templateUrl: './about-me.component.html',
  styleUrls: ['./about-me.component.scss']
})
export class AboutMeComponent implements AfterViewInit, OnDestroy {
  // Sparse, asymmetric landing points leave room for the label and biography.
  readonly resumeParticles = [
    [-215, -60, 4], [-126, -158, 7], [-38, -120, 3], [49, -208, 5],
    [163, -131, 3], [228, -28, 8], [137, 35, 4], [186, 112, 3],
    [95, 121, 6], [-122, 102, 3], [-192, 65, 6], [-109, -28, 3]
  ];
  private resumeTop = 0;
  private readingOffset = 0;
  private readingStops: number[] = [];
  private viewport = 0;
  private blocks: HTMLElement[] = [];
  private readonly mobileLayout = window.matchMedia('(max-width: 60em)');
  private liquidAtlas?: HTMLImageElement;
  private liquidFrame = -1;
  private liquidContext?: CanvasRenderingContext2D;
  private previousResumeProgress = -1;
  private previousLabelProgress = -1;
  private previousIconProgress = -1;

  private stopScene?: () => void;
  @Input() event!: Observable<string>;
  @ViewChild('scrollTrack') private track!: ElementRef<HTMLElement>;
  @ViewChild('stage') private stage!: ElementRef<HTMLElement>;
  @ViewChild('text') private text!: ElementRef<HTMLElement>;
  @ViewChild('biography') private biography!: ElementRef<HTMLElement>;
  @ViewChild('portrait') private portrait!: ElementRef<HTMLImageElement>;
  @ViewChild('liquidCanvas') private liquidCanvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild('resumeScene') private resumeScene!: ElementRef<SVGSVGElement>;

  private frame: number | null = null;
  private resizeObserver?: ResizeObserver;
  private needsMeasure = true;
  private canPin = false;
  private pinTop = 0;
  private travel = 1;
  private readonly motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor(private readonly zone: NgZone) {}

  private readonly schedule = (): void => {
    if (this.frame !== null) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      const track = this.track.nativeElement;
      const stage = this.stage.nativeElement;
      const blocks = this.blocks;
      const mobile = this.mobileLayout.matches;
      if (this.needsMeasure) {
        this.viewport = viewportHeight(mobile);
        const first = blocks[0].getBoundingClientRect();
        const last = blocks[blocks.length - 1].getBoundingClientRect();
        const stageHeight = stage.offsetHeight;
        const stageTop = stage.getBoundingClientRect().top;
        const copyTop = stageTop - (mobile ? this.readingOffset : 0);
        const firstTop = first.top - copyTop;
        const lastBottom = last.bottom - copyTop;
        const resume = this.liquidCanvas.nativeElement.parentElement!;
        this.resumeTop = resume.getBoundingClientRect().top - stageTop;

        const minimumTop = Math.min(0, this.viewport - stageHeight);
        const anchorTop = mobile ? this.resumeTop : firstTop;
        const anchorTarget = mobile ? Math.max(96, Math.min(160, this.viewport * 0.21)) : 96;
        let pinTop = anchorTarget - anchorTop;
        if (mobile) {
          const image = this.portrait.nativeElement;
          const portrait = image.getBoundingClientRect();
          const sourceRatio = Number(image.getAttribute('width')) / Number(image.getAttribute('height'));
          const coveredHeight = Math.max(portrait.height, portrait.width / sourceRatio);
          // The subject's head starts 46.5% down the source photo. Account for
          // the centered cover crop before placing it below the fixed header.
          const headTop = portrait.top - stageTop + (portrait.height - coveredHeight) / 2 + coveredHeight * 0.465;
          pinTop = Math.max(pinTop, 72 - headTop);
        }
        this.pinTop = Math.max(minimumTop, Math.min(0, pinTop));
        this.canPin = !this.motionPreference.matches && (mobile ||
          (firstTop + this.pinTop >= 80 && lastBottom + this.pinTop <= this.viewport - 24));
        this.readingStops = mobile && this.canPin ? [0, ...blocks.map(block =>
          Math.max(0, block.getBoundingClientRect().bottom - copyTop + this.pinTop - this.viewport + 24)
        )] : [];
        this.travel = this.viewport * 1.4;
        track.classList.toggle('pinned-enabled', this.canPin);
        track.style.setProperty('--pin-top', `${this.pinTop}px`);
        track.style.height = this.canPin
          ? `${stageHeight + this.travel + this.viewport * 0.1}px` : 'auto';
        this.needsMeasure = false;
      }
      const viewport = this.viewport;
      const trackTop = track.getBoundingClientRect().top;
      const progress = Math.max(0, Math.min(1, (this.pinTop - trackTop) / this.travel));
      // On phones the résumé starts animating on approach and finishes while
      // the portrait and button are pinned.
      const buttonTop = trackTop + this.resumeTop;
      const resumeProgress = this.canPin && !mobile ? progress :
        Math.max(0, Math.min(1, (viewport * 0.84 - buttonTop) / (viewport * 0.62)));
      this.renderResume(this.motionPreference.matches ? 1 : resumeProgress);

      const step = progress * blocks.length;
      const index = Math.min(Math.floor(step), blocks.length - 1);
      const start = this.readingStops[index] ?? 0;
      const end = this.readingStops[index + 1] ?? 0;
      const readingOffset = start + (end - start) * (step - index);
      if (readingOffset !== this.readingOffset) {
        this.readingOffset = readingOffset;
        this.biography.nativeElement.style.setProperty('--reading-offset', `${readingOffset}px`);
      }
      blocks.forEach((block, index) => {
        const reveal = this.motionPreference.matches ? 1 : this.canPin
          ? Math.max(0, Math.min(1, progress * blocks.length - index))
          : Math.max(0, Math.min(1, (viewport * 0.85 - block.getBoundingClientRect().top) / (viewport * 0.3)));
        const value = reveal.toFixed(4);
        if (block.style.getPropertyValue('--reveal') !== value) {
          block.style.setProperty('--reveal', value);
        }
      });
    });
  };

  // Every frame is a pure function of scroll position, so reversing scroll
  // retraces the same deformation and particle trajectories without timers.
  private renderResume(progress: number): void {
    if (progress === this.previousResumeProgress) return;
    this.previousResumeProgress = progress;
    const scene = this.resumeScene.nativeElement;
    const phase = (start: number, end: number): number => {
      const t = Math.max(0, Math.min(1, (progress - start) / (end - start)));
      return t * t * (3 - 2 * t);
    };
    // Wind the label along one continuous path. Each letter rolls off
    // the bottom tangent onto the line as it completes its last turn.
    const labelProgress = Math.min(progress, 0.63);
    if (labelProgress !== this.previousLabelProgress) {
      const turn = phase(0, 0.63);
      const placement = phase(0.39, 0.63);
      const radius = 55 + 15 * placement;
      const label = scene.querySelector<SVGTextElement>('.resume-label')!;
      if (Math.max(labelProgress, this.previousLabelProgress) > 0.39 || this.previousLabelProgress < 0) {
        const baseline = 55 + radius;
        const arc = `a${radius} ${radius} 0 0 0 0 ${-2 * radius} a${radius} ${radius} 0 0 0 0 ${2 * radius}`;
        const tangent = 55 + 84 * phase(0.47, 0.63);
        scene.querySelector('#resume-label-path')!.setAttribute('d', `M-80 ${baseline} H${tangent} ${arc} ${arc}`);
        label.style.letterSpacing = `${5 - 4.4 * placement}px`;
        label.style.fontSize = `${13 + 2 * placement}px`;
      }
      const remaining = (1 - turn) * 2.5 * Math.PI;
      label.querySelector('textPath')!.setAttribute('startOffset', String(135 + radius * remaining));
      this.previousLabelProgress = labelProgress;
    }

    const reveal = phase(0.58, 0.79);
    if (reveal !== this.previousIconProgress) {
      const icon = scene.querySelector('.resume-icon')!;
      icon.setAttribute('opacity', String(reveal));
      icon.setAttribute('transform', `translate(55 55) scale(${0.65 + 0.35 * reveal}) translate(-55 -55)`);
      this.previousIconProgress = reveal;
    }

    if (this.mobileLayout.matches && this.liquidAtlas && this.liquidContext) {
      const index = Math.round(Math.min(1, progress / 0.845) * (RESUME_LIQUID_FRAMES.length - 1));
      if (index !== this.liquidFrame) {
        const [sourceX, sourceY, width, height, x, y] = RESUME_LIQUID_FRAMES[index];
        if (this.liquidFrame !== -1) {
          const [, , previousWidth, previousHeight, previousX, previousY] = RESUME_LIQUID_FRAMES[this.liquidFrame];
          this.liquidContext.clearRect(previousX, previousY, previousWidth, previousHeight);
        }
        this.liquidContext.drawImage(this.liquidAtlas, sourceX, sourceY, width, height, x, y, width, height);
        this.liquidFrame = index;
      }
      return;
    }

    // Each quadrant changes from a round edge to a concave liquid tip.
    const split = phase(0.13, 0.43);
    const gather = phase(0.53, 0.81);
    const contraction = split * (1 - gather);
    const twist = 135 * phase(0.13, 0.79);
    const r = 66 - 43 * contraction - 19 * gather;
    const c = r * (0.5523 - 0.46 * contraction);
    const h = r * (1 - 0.88 * contraction);
    const surface = scene.querySelector('.resume-surface')!;
    surface.setAttribute('d', `M0 ${-r} C${c} ${-h} ${h} ${-c} ${r} 0
      C${h} ${c} ${c} ${h} 0 ${r} C${-c} ${h} ${-h} ${c} ${-r} 0
      C${-h} ${-c} ${-c} ${-h} 0 ${-r}Z`);
    surface.setAttribute('transform', `translate(55 55) rotate(${twist})`);
    scene.querySelectorAll<SVGGElement>('.resume-drop').forEach((drop, index) => {
      const [x, y, size] = this.resumeParticles[index];
      const delay = (index % 4) * 0.025;
      const flight = phase(0.1 + delay, 0.43 + delay) * (1 - phase(0.5 + delay, 0.77 + delay));
      const direction = Math.atan2(y, x) + 0.35 * Math.sin(flight * Math.PI);
      drop.setAttribute('transform', `translate(55 55) rotate(${direction * 180 / Math.PI})`);

      // Stretch a neck from inside the surface. The same geometry runs
      // backwards as each bead touches the growing disc and is absorbed.
      const distance = (r - 22) * (1 - flight) + Math.hypot(x, y) * flight;
      const beadRadius = size + 8 * (1 - flight);
      const gap = distance - r - beadRadius;
      const pinch = Math.max(0, Math.min(1, (gap + 12) / 38));
      const stretch = 1 + 0.55 * Math.sin(Math.PI * pinch);
      const bead = drop.querySelector('.bead')!;
      bead.setAttribute('cx', String(distance));
      bead.setAttribute('rx', String(beadRadius * stretch));
      bead.setAttribute('ry', String(beadRadius / Math.sqrt(stretch)));

      const neck = drop.querySelector('.neck')!;
      const root = r * (0.78 - 0.6 * contraction);
      const release = Math.max(0, (pinch - 0.55) / 0.45);
      const length = Math.max(0, distance - root) * (1 - release);
      neck.setAttribute('cx', String(root + length / 2));
      neck.setAttribute('rx', String(length / 2));
      neck.setAttribute('ry', String(beadRadius * 0.85 * (1 - pinch)));
    });
  }

  private readonly measure = (): void => {
    this.needsMeasure = true;
    this.schedule();
  };

  private readonly loadMobileLiquid = (): void => {
    this.previousResumeProgress = -1;
    this.measure();
    if (!this.mobileLayout.matches || this.liquidAtlas) return;

    const canvas = this.liquidCanvas.nativeElement;
    const context = canvas.getContext('2d');
    if (!context) return;
    const atlas = new Image();
    atlas.src = 'assets/images/resume-liquid.png';
    atlas.decode().then(() => {
      if (!canvas.isConnected) return;
      this.liquidAtlas = atlas;
      this.liquidContext = context;
      canvas.parentElement!.classList.add('has-liquid-atlas');
      this.previousResumeProgress = -1;
      this.schedule();
    }, () => {
      // The SVG stays active if the atlas cannot be loaded.
    });
  };

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      this.blocks = Array.from(this.text.nativeElement.querySelectorAll<HTMLElement>('.text-block'));
      this.resizeObserver = new ResizeObserver(this.measure);
      this.resizeObserver.observe(this.text.nativeElement);
      this.resizeObserver.observe(this.stage.nativeElement);
      const mobileViewport = document.getElementById('mobile-viewport');
      if (mobileViewport) this.resizeObserver.observe(mobileViewport);
      this.stopScene = observeScrollScene(this.track.nativeElement, this.schedule, this.measure);
      this.motionPreference.addEventListener('change', this.measure);
      this.mobileLayout.addEventListener('change', this.loadMobileLiquid);
      this.loadMobileLiquid();
    });
  }

  ngOnDestroy(): void {
    this.stopScene?.();
    this.mobileLayout.removeEventListener('change', this.loadMobileLiquid);
    this.motionPreference.removeEventListener('change', this.measure);
    this.resizeObserver?.disconnect();
    if (this.frame !== null) cancelAnimationFrame(this.frame);
  }
}
