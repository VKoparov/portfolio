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
  readonly resumeParticles = [
    [-215, -60, 4], [-126, -158, 7], [-38, -120, 3], [49, -208, 5],
    [163, -131, 3], [228, -28, 8], [137, 35, 4], [186, 112, 3],
    [95, 121, 6], [-122, 102, 3], [-192, 65, 6], [-109, -28, 3]
  ];
  private resumeTop = 0;

  private stopScene?: () => void;
  @Input() event!: Observable<string>;
  @ViewChild('scrollTrack') private track!: ElementRef<HTMLElement>;
  @ViewChild('stage') private stage!: ElementRef<HTMLElement>;
  @ViewChild('text') private text!: ElementRef<HTMLElement>;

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
      const blocks = Array.from(this.text.nativeElement.querySelectorAll<HTMLElement>('.text-block'));
      const viewport = window.innerHeight;
      if (this.needsMeasure) {
        const first = blocks[0].getBoundingClientRect();
        const last = blocks[blocks.length - 1].getBoundingClientRect();
        const stageTop = stage.getBoundingClientRect().top;
        // Never pull the bottom of the original section above the viewport.
        const minimumTop = Math.min(0, viewport - stage.offsetHeight);
        const mobile = window.matchMedia('(max-width: 60em)').matches;
        const resume = this.text.nativeElement.querySelector<HTMLElement>('.download-cv');
        // On mobile preserve the portrait and resume composition, rather than scrolling
        // past them to align the paragraphs with the top of the viewport.
        this.resumeTop = (resume?.getBoundingClientRect().top ?? first.top) - stageTop;
        const anchorTop = mobile && resume ? resume.getBoundingClientRect().top : first.top;
        const anchorTarget = mobile ? Math.max(96, Math.min(140, viewport * 0.15)) : 96;
        this.pinTop = Math.max(minimumTop, Math.min(0, anchorTarget - (anchorTop - stageTop)));
        const firstPinnedTop = first.top - stageTop + this.pinTop;
        const lastPinnedBottom = last.bottom - stageTop + this.pinTop;
        this.canPin = !this.motionPreference.matches && firstPinnedTop >= 80 &&
          lastPinnedBottom <= (mobile ? viewport * 1.12 : viewport - 24);
        this.travel = viewport * 1.4;
        track.classList.toggle('pinned-enabled', this.canPin);
        track.style.setProperty('--pin-top', `${this.pinTop}px`);
        track.style.height = this.canPin ? `${stage.offsetHeight + this.travel + viewport * 0.1}px` : 'auto';
        this.needsMeasure = false;
      }
      const progress = Math.max(0, Math.min(1, (this.pinTop - track.getBoundingClientRect().top) / this.travel));
      const buttonTop = stage.getBoundingClientRect().top + this.resumeTop;
      const resumeProgress = this.canPin ? progress :
        Math.max(0, Math.min(1, (viewport * 0.84 - buttonTop) / (viewport * 0.62)));
      this.renderResume(this.motionPreference.matches ? 1 : resumeProgress);
      blocks.forEach((block, index) => {
        const reveal = this.motionPreference.matches ? 1 : this.canPin
          ? Math.max(0, Math.min(1, progress * blocks.length - index))
          : Math.max(0, Math.min(1, (viewport * 0.85 - block.getBoundingClientRect().top) / (viewport * 0.3)));
        block.style.setProperty('--reveal', reveal.toFixed(4));
      });
    });
  };

  // Every frame is a pure function of scroll position, so reversing scroll
  // retraces the same deformation and particle trajectories without timers.
  private renderResume(progress: number): void {
    const scene = this.text.nativeElement.querySelector<SVGSVGElement>('.resume-scene');
    if (!scene) return;
    const phase = (start: number, end: number): number => {
      const t = Math.max(0, Math.min(1, (progress - start) / (end - start)));
      return t * t * (3 - 2 * t);
    };
    const split = phase(0.13, 0.43);
    const gather = phase(0.53, 0.81);
    // Wind the label along one continuous path. Each letter rolls off
    // the bottom tangent onto the line as it completes its last turn.
    const turn = phase(0, 0.63);
    const placement = phase(0.39, 0.63);
    const radius = 55 + 15 * placement;
    const baseline = 55 + radius;
    const arc = `a${radius} ${radius} 0 0 0 0 ${-2 * radius} a${radius} ${radius} 0 0 0 0 ${2 * radius}`;
    const tangent = 55 + 84 * phase(0.47, 0.63);
    const path = `M-80 ${baseline} H${tangent} ${arc} ${arc}`;
    scene.querySelector('#resume-label-path')!.setAttribute('d', path);
    const label = scene.querySelector<SVGTextElement>('.resume-label')!;
    const remaining = (1 - turn) * 2.5 * Math.PI;
    label.querySelector('textPath')!.setAttribute('startOffset', String(135 + radius * remaining));
    label.style.letterSpacing = `${5 - 4.4 * placement}px`;
    label.style.fontSize = `${13 + 2 * placement}px`;

    // Each quadrant changes from a round edge to a concave liquid tip.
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
    const icon = scene.querySelector('.resume-icon')!;
    const reveal = phase(0.58, 0.79);
    icon.setAttribute('opacity', String(reveal));
    icon.setAttribute('transform', `translate(55 55) scale(${0.65 + 0.35 * reveal}) translate(-55 -55)`);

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

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      this.resizeObserver = new ResizeObserver(this.measure);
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
