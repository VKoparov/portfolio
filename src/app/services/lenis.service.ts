import {Injectable, NgZone, OnDestroy} from '@angular/core';
import Lenis, {LenisOptions, VirtualScrollData} from 'lenis';

@Injectable({providedIn: 'root'})
export class LenisService implements OnDestroy {

    private lenis?: Lenis;

    private rafId?: number;

    constructor(private zone: NgZone) {}

    init(opts: LenisOptions = {}) {
        if (this.lenis) return this.lenis;

        const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const iosVersion = navigator.userAgent.match(/\b(?:CPU(?: iPhone)? OS|iPhone OS) (\d+)_/);
        const supportsTouchSync = !iosVersion || Number(iosVersion[1]) >= 16;

        const options: LenisOptions = {
            duration: 1.1,
            wheelMultiplier: 0.7,
            syncTouch: supportsTouchSync,
            touchMultiplier: 1,
            syncTouchLerp: 0.19,
            touchInertiaExponent: 1.5,
            allowNestedScroll: true,
            ...opts,
            ...(reducedMotion ? {smoothWheel: false, syncTouch: false} : {}),
        };
        return this.zone.runOutsideAngular(() => {
            const lenis = new Lenis(options);
            this.lenis = lenis;
            if (options.syncTouch) {
                const acceptsGesture = this.verticalTouchScroll(opts.virtualScroll);
                lenis.options.virtualScroll = data => {
                    if (!acceptsGesture(data)) return false;
                    if ('touches' in data.event && data.event.type !== 'touchstart') {
                        // Lenis prioritizes duration over its touch-specific lerp.
                        // Suspend the wheel duration for this input dispatch only.
                        lenis.options.duration = 0;
                        queueMicrotask(() => { lenis.options.duration = options.duration; });
                    }
                    return true;
                };
            }
            if (!reducedMotion && !options.autoRaf) {
                const loop = (t: number) => {
                    lenis.raf(t);
                    this.rafId = requestAnimationFrame(loop);
                };
                this.rafId = requestAnimationFrame(loop);
            }
            return lenis;
        });
    }

    private verticalTouchScroll(filter?: LenisOptions['virtualScroll']): (data: VirtualScrollData) => boolean {
        let axis: 'vertical' | 'native' | undefined;

        return data => {
            if (filter?.(data) === false) return false;
            const {event, deltaX, deltaY} = data;
            if (!('touches' in event)) return true;

            if (event.type === 'touchstart') {
                axis = event.touches.length === 1 ? undefined : 'native';
                return axis !== 'native';
            }
            if (event.touches.length > 1) axis = 'native';
            if (event.type === 'touchmove' && !axis && (deltaX || deltaY)) {
                axis = event.cancelable && Math.abs(deltaY) >= Math.abs(deltaX) ? 'vertical' : 'native';
            }
            return axis === 'vertical';
        };
    }

    settle(): void {
        if (this.lenis && !this.lenis.isStopped) {
            this.lenis.scrollTo(this.lenis.actualScroll, {immediate: true, force: true});
        }
    }

    pause(): void { this.lenis?.stop(); }

    resume(): void { this.lenis?.start(); }

    ngOnDestroy() {
        if (this.rafId) cancelAnimationFrame(this.rafId);
        this.lenis?.destroy();
        this.lenis = undefined;
    }
}
