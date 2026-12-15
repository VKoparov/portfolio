import {observeScrollScene} from '../../shared/scroll-scene';
import {
    AfterViewInit,
    Component,
    ElementRef,
    NgZone,
    OnDestroy,
    ViewChild,
} from '@angular/core';

@Component({
    selector: 'app-homepage',
    templateUrl: './parallax-landing.component.html',
    styleUrls: ['./parallax-landing.component.scss'],
})
export class ParallaxLandingComponent implements AfterViewInit, OnDestroy {

    @ViewChild('dark', {static: true}) darkRef!: ElementRef<HTMLElement>;
    @ViewChild('logoImg', {static: true}) logoRef!: ElementRef<HTMLElement>;
    @ViewChild('fgDiv', {static: true}) fgRef!: ElementRef<HTMLElement>;

    private rafId: number | null = null;

    private readonly mobileLayout = window.matchMedia('(max-width: 60em)');
    private readonly nativeScrollAnimation = CSS.supports('animation-timeline: scroll(root block)')
        && CSS.supports('animation-range: 0px 500px');
    private progress = -1;
    private stopScene?: () => void;
    private readonly schedule = (): void => {
        if (this.nativeScrollAnimation && this.mobileLayout.matches) return;
        if (this.rafId !== null) return;
        this.rafId = requestAnimationFrame(() => {
            this.rafId = null;
            this.updateFrame(this.getScrollY());
        });
    };

    constructor(private zone: NgZone) {
    }

    ngAfterViewInit(): void {
        this.zone.runOutsideAngular(() => {
            this.stopScene = observeScrollScene(this.fgRef.nativeElement.parentElement!, this.schedule);
        });
    }

    ngOnDestroy(): void {
        this.stopScene?.();
        if (this.rafId != null) cancelAnimationFrame(this.rafId);
    }

    private getScrollY(): number {
        return window.scrollY || document.documentElement.scrollTop || 0;
    }

    private updateFrame(scrollTop: number) {
        const progress = Math.max(0, Math.min(1, scrollTop / 500));
        if (progress === this.progress) return;
        this.progress = progress;

        this.darkRef.nativeElement.style.opacity = String(progress * 0.7);
        this.fgRef.nativeElement.style.transform = `scale(${1 + progress * 0.7})`;
        this.logoRef.nativeElement.style.transform = `scale(${1 + progress * 0.2})`;
    }
}
