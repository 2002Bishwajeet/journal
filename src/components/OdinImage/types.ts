import type { PayloadFileHeader, SystemFileType, TargetDrive } from '@homebase-id/js-lib/core';

export interface ImageSource {
  // Drive
  odinId?: string;
  targetDrive: TargetDrive;

  // File
  fileId: string | undefined;
  globalTransitId?: string | undefined;

  // Payload
  fileKey: string | undefined;

  // File params
  systemFileType?: SystemFileType;
  lastModified?: number;
  probablyEncrypted?: boolean;
  /** The file's header, for a file on the zero-knowledge drive (#1540): reads skip the header GET */
  header?: PayloadFileHeader;

  // Url params
  preferObjectUrl?: boolean;
}

export interface ImageEvents {
  onError?: () => void;
}
