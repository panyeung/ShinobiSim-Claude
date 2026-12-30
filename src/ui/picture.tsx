import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { IMAGE_KINDS, type ImageKindId } from './image-spec';
import { imageUrl } from './images';

/** 清单里有图但浏览器没能载入时，也走缺图路径。切换图源后仍可显示新图。 */
export function useImageSource(source: string | null): [string | null, () => void] {
  const [failed, setFailed] = useState<string | null>(null);
  return [source === failed ? null : source, () => setFailed(source)];
}

/** 有图就显示，没有就什么也不显示。alt 写图里是什么；旁边的文字已经说清楚时留空。 */
export function Picture({ kind, id, alt = '' }: { kind: Exclude<ImageKindId, 'people'>; id: string; alt?: string }): JSX.Element | null {
  const [url, onError] = useImageSource(imageUrl(kind, id));
  if (url === null) return null;
  const { width, height } = IMAGE_KINDS[kind];
  return <img class={width > height ? 'scene' : 'thumb'} src={url} onError={onError} alt={alt} width={width} height={height} loading="lazy" decoding="async" />;
}
