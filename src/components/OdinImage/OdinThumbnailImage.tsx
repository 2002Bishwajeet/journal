import { DotYouClient, type ImageSize } from "@homebase-id/js-lib/core";
import { useImage } from "@/hooks/image/useImage";
import { useEffect } from "react";
import type { ImageEvents, ImageSource } from "./types";

export interface OdinThumbnailImageProps
  extends ImageSource,
    ImageEvents,
    Omit<
      React.DetailedHTMLProps<
        React.ImgHTMLAttributes<HTMLImageElement>,
        HTMLImageElement
      >,
      "onError"
    > {
  dotYouClient: DotYouClient;

  loadSize: ImageSize | undefined;
  naturalSize?: ImageSize;
}

// Component to render a tiny thumb image;
// Uses either the previewThumbnail provided or fetches the thumbnail from the server
export const OdinThumbnailImage = ({
  dotYouClient,
  odinId,
  targetDrive,
  fileId,
  globalTransitId,
  fileKey,
  systemFileType,
  lastModified,
  naturalSize,

  loadSize,
  probablyEncrypted,

  onError,
  preferObjectUrl,
  header,
  ...props
}: OdinThumbnailImageProps) => {
  const fetchThumb = loadSize !== undefined;

  const {
    data: imageData,
    error: imageError,
    isFetched: isImageFetched,
  } = useImage({
    dotYouClient,
    odinId,
    imageFileId: fetchThumb ? fileId : undefined,
    imageGlobalTransitId: fetchThumb ? globalTransitId : undefined,
    imageFileKey: fileKey,
    imageDrive: targetDrive,
    size: loadSize,
    probablyEncrypted,
    naturalSize,
    systemFileType,
    lastModified,
    preferObjectUrl,
    header,
  }).fetch;

  // Error handling
  useEffect(() => {
    if (imageError) onError?.();
  }, [imageError, onError]);

  useEffect(() => {
    if (isImageFetched && !imageData) onError?.();
  }, [imageData, isImageFetched, onError]);

  return <img src={imageData?.url} crossOrigin="anonymous" onError={onError} {...props} />;
};
