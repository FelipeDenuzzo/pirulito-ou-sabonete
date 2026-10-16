export type RecordingStatus =
  | 'idle'
  | 'requesting_permission'
  | 'ready_preview'
  | 'recording'
  | 'paused'
  | 'stopped'
  | 'error';

export interface RecordingResult {
  blob: Blob;
  url: string;
  mimeType: string;
  durationMs: number;
  sizeBytes: number;
  createdAt: string;
  extension: string;
}

export interface RecordingError {
  code: 'PERMISSION_DENIED' | 'MEDIA_NOT_SUPPORTED' | 'RECORDER_ERROR' | 'UNKNOWN';
  message: string;
  cameraDenied?: boolean;
  micDenied?: boolean;
}
