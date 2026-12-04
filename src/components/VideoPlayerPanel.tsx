import { ExternalLink, Video } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  getYouTubeEmbedUrl,
  isDirectVideoUrl,
  isSafeExternalUrl,
} from '../utils/format';
import { loadVideoObjectUrl } from '../utils/videoStorage';

interface VideoPlayerPanelProps {
  storageKey?: string;
  uploadedVideoName?: string;
  videoUrl?: string;
  title: string;
  compact?: boolean;
}

export function VideoPlayerPanel({
  storageKey,
  uploadedVideoName,
  videoUrl,
  title,
  compact = false,
}: VideoPlayerPanelProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    if (!storageKey || !uploadedVideoName) {
      setObjectUrl(null);
      return;
    }

    loadVideoObjectUrl(storageKey).then((url) => {
      if (!active) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      createdUrl = url;
      setObjectUrl(url);
    });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [storageKey, uploadedVideoName]);

  const cleanExternalUrl = videoUrl?.trim() || '';
  const hasExternal = isSafeExternalUrl(cleanExternalUrl);
  const youtubeEmbed = hasExternal ? getYouTubeEmbedUrl(cleanExternalUrl) : null;
  const directVideo = hasExternal ? isDirectVideoUrl(cleanExternalUrl) : false;

  if (!objectUrl && !hasExternal) {
    return null;
  }

  return (
    <div className="space-y-2.5">
      {objectUrl ? (
        <div className="rounded-xl overflow-hidden bg-zinc-950 border border-zinc-200">
          <video
            src={objectUrl}
            controls
            playsInline
            preload="metadata"
            aria-label={title}
            className={`w-full object-contain bg-zinc-950 ${
              compact ? 'max-h-64' : 'max-h-[420px]'
            }`}
          />
          {uploadedVideoName && (
            <div className="px-3 py-1.5 bg-stone-50 border-t border-zinc-200 flex items-center gap-1.5 text-[11px] text-zinc-600">
              <Video className="w-3.5 h-3.5 text-zinc-700 shrink-0" />
              <span className="truncate">{uploadedVideoName}</span>
            </div>
          )}
        </div>
      ) : youtubeEmbed ? (
        <div className="aspect-video w-full rounded-xl overflow-hidden bg-zinc-950 border border-zinc-200">
          <iframe
            src={youtubeEmbed}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="w-full h-full border-0"
          />
        </div>
      ) : directVideo ? (
        <div className="rounded-xl overflow-hidden bg-zinc-950 border border-zinc-200">
          <video
            src={cleanExternalUrl}
            controls
            playsInline
            preload="metadata"
            aria-label={title}
            className={`w-full object-contain bg-zinc-950 ${
              compact ? 'max-h-64' : 'max-h-[420px]'
            }`}
          />
        </div>
      ) : null}

      {hasExternal && (objectUrl || (!youtubeEmbed && !directVideo)) && (
        <a
          href={cleanExternalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[40px] px-4 py-2 rounded-lg border border-zinc-300 bg-white text-xs sm:text-sm font-medium text-zinc-900 inline-flex items-center gap-2 hover:border-zinc-950 whitespace-nowrap"
        >
          <Video className="w-4 h-4 shrink-0" />
          <span>{objectUrl ? 'Open Live / Video Link' : 'Watch Live / Order Video'}</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        </a>
      )}
    </div>
  );
}
