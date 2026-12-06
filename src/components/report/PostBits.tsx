import { useRef } from 'react';
import type { PaidStatus, Post } from '../../lib/types';
import { CATEGORY_NAMES, type MetaMap } from '../../lib/categories';
import { categoryColor } from '../../lib/view';
import { updatePostMeta } from '../../lib/db';

/** Shrink a screenshot so it fits comfortably in IndexedDB. */
async function toSmallDataUrl(file: File, max = 480): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PostPreview({ post, meta, size = 'md' }: { post: Post; meta: MetaMap; size?: 'sm' | 'md' }) {
  const input = useRef<HTMLInputElement>(null);
  const image = meta.get(post.id)?.image;
  const box = size === 'sm' ? 'h-14 w-14' : 'h-24 w-24';
  const addLink = () => {
    const link = window.prompt('Paste an image link for this post (Meta links often don\'t work; a screenshot is more reliable):', image?.startsWith('http') ? image : '');
    if (link != null) updatePostMeta(post.id, { image: link.trim() || undefined });
  };
  return (
    <div className={`group relative shrink-0 overflow-hidden rounded-lg bg-blush-100 ${box}`}>
      {image ? (
        <img src={image} alt="" className="h-full w-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
      ) : (
        <div className="grid h-full w-full place-items-center p-1 text-center text-[10px] leading-tight text-brand-400">
          {post.type}
        </div>
      )}
      <div className="no-print absolute inset-0 hidden flex-col items-center justify-center gap-1 bg-brand-800/75 text-[10px] font-medium text-white group-hover:flex">
        <button onClick={() => input.current?.click()} className="hover:underline">Add screenshot</button>
        <button onClick={addLink} className="hover:underline">Paste link</button>
        {image && <button onClick={() => updatePostMeta(post.id, { image: undefined })} className="text-pink-200 hover:underline">Remove</button>}
      </div>
      <input ref={input} type="file" accept="image/*" className="hidden"
        onChange={async (e) => { const f = e.target.files?.[0]; if (f) await updatePostMeta(post.id, { image: await toSmallDataUrl(f) }); e.target.value = ''; }} />
    </div>
  );
}

export function CategorySelect({ post, value, manual }: { post: Post; value: string; manual: boolean }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: categoryColor(value) }} />
      <select value={value} onChange={(e) => updatePostMeta(post.id, { category: e.target.value })}
        title={manual ? 'Set by you' : 'Suggested from caption keywords. Change it if it is wrong.'}
        className={`max-w-44 rounded border-0 bg-transparent py-0 pl-0 pr-5 text-xs focus:ring-1 focus:ring-brand-300 ${manual ? 'font-medium text-slate-800' : 'italic text-slate-500'}`}>
        {CATEGORY_NAMES.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    </span>
  );
}

const PAID_LABEL: Record<PaidStatus, string> = { unknown: 'Paid?', organic: 'Organic', paid: 'Paid' };

export function PaidSelect({ post, meta }: { post: Post; meta: MetaMap }) {
  const v = meta.get(post.id)?.paid ?? 'unknown';
  return (
    <select value={v} onChange={(e) => updatePostMeta(post.id, { paid: e.target.value as PaidStatus })}
      className={`rounded border-0 bg-transparent py-0 pl-0 pr-5 text-xs ${v === 'unknown' ? 'text-slate-400' : v === 'paid' ? 'font-medium text-hot' : 'text-slate-700'}`}>
      {(Object.keys(PAID_LABEL) as PaidStatus[]).map((k) => <option key={k} value={k}>{PAID_LABEL[k]}</option>)}
    </select>
  );
}
