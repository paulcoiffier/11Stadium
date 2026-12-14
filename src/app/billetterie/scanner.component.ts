import { CommonModule } from '@angular/common';
import { Component, ElementRef, OnDestroy, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { BrowserQRCodeReader, IScannerControls } from '@zxing/browser';
import { DecodeHintType } from '@zxing/library';
import { BilletterieService } from './billetterie.service';
import { TicketingTicket } from './billetterie.model';

@Component({ selector: 'stadium-scanner', standalone: true, imports: [CommonModule, FormsModule], templateUrl: './scanner.component.html', styleUrl: './scanner.component.css' })
export class ScannerComponent implements OnDestroy {
  private readonly service = inject(BilletterieService); private readonly router = inject(Router);
  @ViewChild('scannerVideo') scannerVideo?: ElementRef<HTMLVideoElement>;
  readonly opening = signal(false); readonly scanning = signal(false); readonly processing = signal(false); readonly fullscreen = signal(false); readonly error = signal(''); readonly result = signal<TicketingTicket | null>(null);
  manualToken = ''; private controls: IScannerControls | null = null;
  private readonly reader = new BrowserQRCodeReader(new Map([[DecodeHintType.TRY_HARDER, true]]), { delayBetweenScanAttempts: 70, delayBetweenScanSuccess: 250 });
  async start(): Promise<void> { if (this.opening() || this.scanning() || this.processing()) return; this.error.set(''); this.result.set(null); if (!navigator.mediaDevices?.getUserMedia) { this.error.set('Caméra indisponible. Saisissez le code du billet.'); return; } this.opening.set(true); this.fullscreen.set(true); try { const video = this.scannerVideo?.nativeElement; if (!video) throw new Error('Caméra indisponible.'); video.setAttribute('playsinline', 'true'); this.controls = await this.reader.decodeFromConstraints({ audio:false, video:{ facingMode:{ ideal:'environment' }, width:{ ideal:1920 }, height:{ ideal:1080 } } }, video, result => { if (result && !this.processing()) void this.validate(result.getText()); }); this.scanning.set(true); } catch (e) { this.stop(); this.error.set(e instanceof Error ? e.message : 'Autorisez l’accès à la caméra pour scanner.'); } finally { this.opening.set(false); } }
  stop(): void { this.scanning.set(false); this.fullscreen.set(false); this.controls?.stop(); this.controls = null; const video = this.scannerVideo?.nativeElement; if (video) video.srcObject = null; }
  async validateManual(): Promise<void> { await this.validate(this.manualToken); }
  async validate(token: string): Promise<void> { const value = token.trim(); if (!value || this.processing()) return; this.processing.set(true); this.error.set(''); this.result.set(null); try { this.result.set(await this.service.scan(value)); this.manualToken = ''; } catch (e) { this.error.set(e instanceof Error ? e.message : 'Contrôle impossible.'); } finally { this.stop(); this.processing.set(false); } }
  restart(): void { this.error.set(''); this.result.set(null); void this.start(); }
  back(): void { this.stop(); void this.router.navigate(['/']); }
  ngOnDestroy(): void { this.stop(); }
}
