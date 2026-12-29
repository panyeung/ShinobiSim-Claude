import type { JSX } from 'preact';
import { imageUrl } from './images';
import { momentOf } from './image-spec';
import { Picture } from './picture';
import { useWorld } from './parts';
import type { Page } from './store';

/**
 * 页头插图。先用这一页自己的图；还没有就借一张现有的时节图，不画空框。
 * 缺的页头图由图像事项补，补上以后自动换上。
 */
export function PageHead({ page }: { page: Exclude<Page, 'home'> }): JSX.Element | null {
  const { world } = useWorld();
  const own = imageUrl('headers', page);
  if (own !== null) return <div class="masthead"><Picture kind="headers" id={page} /></div>;
  const season = momentOf([], world.month, (id) => imageUrl('moments', id) !== null);
  return season === null ? null : <div class="masthead"><Picture kind="moments" id={season} /></div>;
}
