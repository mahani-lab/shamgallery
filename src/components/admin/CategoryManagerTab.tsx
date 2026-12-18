import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FolderTree,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { CategoryRecord } from '../../types/store';
import {
  deleteAdminMediaFile,
  ImagePixelDimensions,
  uploadAdminMediaFile,
} from '../../utils/mediaUpload';
import { formatUploadedImageDimensionNotice, toPersianDigits } from '../../utils/storeLogic';
import { AdminEditableText } from '../../admin/AdminLiveEditContext';
import { ImageSlotPixelGuide } from './BuilderResponsivePanels';

interface CategoryManagerTabProps {
  authToken?: string | null;
  categories: CategoryRecord[];
  onSaveCategories: (next: CategoryRecord[], summary: string) => void;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

export const CategoryManagerTab: React.FC<CategoryManagerTabProps> = ({
  authToken,
  categories,
  onSaveCategories,
  onNotify,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState('/src/assets/images/prod_sky_blazer_1796324213300.jpg');
  const [parentId, setParentId] = useState<string>('');
  const [active, setActive] = useState(true);
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadedCategoryDims, setUploadedCategoryDims] = useState<ImagePixelDimensions | null>(null);

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.order - b.order),
    [categories]
  );

  const parentCategories = useMemo(
    () => sortedCategories.filter((c) => c.parentId === null),
    [sortedCategories]
  );

  const notify = (msg: string, type: 'success' | 'error' = 'success') => {
    setFeedback(msg);
    onNotify?.(msg, type);
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleUploadCategoryImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImage(true);
    try {
      const res = await uploadAdminMediaFile(file, authToken, { addToLibrary: true });
      if (!res.ok || !res.url) {
        notify(res.error || 'آپلود تصویر دسته‌بندی ناموفق بود.', 'error');
        return;
      }
      if (res.dimensions) {
        setUploadedCategoryDims(res.dimensions);
      }
      setImage(res.url);
      notify(
        res.dimensions
          ? formatUploadedImageDimensionNotice('category-card', res.dimensions)
          : 'تصویر دسته‌بندی با موفقیت آپلود شد.'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleDeleteCategoryImage = async () => {
    const prev = image;
    setImage('');
    if (prev) {
      await deleteAdminMediaFile(prev, authToken);
    }
    notify('تصویر دسته‌بندی حذف شد.');
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setSlug('');
    setDescription('');
    setImage('/src/assets/images/prod_sky_blazer_1796324213300.jpg');
    setParentId('');
    setActive(true);
    setSeoTitle('');
    setSeoDescription('');
  };

  const handleEdit = (c: CategoryRecord) => {
    setEditingId(c.id);
    setName(c.name);
    setSlug(c.slug);
    setDescription(c.description);
    setImage(c.image);
    setParentId(c.parentId || '');
    setActive(c.active);
    setSeoTitle(c.seoTitle);
    setSeoDescription(c.seoDescription);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const cleanSlug =
      slug.trim() ||
      name
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '-');

    if (editingId) {
      const next = sortedCategories.map((c) =>
        c.id === editingId
          ? {
              ...c,
              name: name.trim(),
              slug: cleanSlug,
              description: description.trim(),
              image: image.trim(),
              parentId: parentId || null,
              active,
              seoTitle: seoTitle.trim() || `${name.trim()} | شَـم گالری`,
              seoDescription: seoDescription.trim() || description.trim(),
            }
          : c
      );
      onSaveCategories(next, `ویرایش دسته‌بندی «${name.trim()}»`);
      notify(`دسته‌بندی «${name.trim()}» به‌روزرسانی شد.`);
    } else {
      const created: CategoryRecord = {
        id: `cat-${Date.now()}`,
        slug: cleanSlug,
        name: name.trim(),
        description: description.trim() || 'مجموعه تخصصی پوشاک و اکسسوری شَـم گالری',
        image: image.trim() || '/src/assets/images/prod_sky_blazer_1796324213300.jpg',
        parentId: parentId || null,
        order: sortedCategories.length + 1,
        active,
        seoTitle: seoTitle.trim() || `${name.trim()} | شَـم گالری`,
        seoDescription: seoDescription.trim() || description.trim(),
      };
      onSaveCategories([...sortedCategories, created], `ایجاد دسته‌بندی «${name.trim()}»`);
      notify(`دسته‌بندی جدید «${name.trim()}» اضافه شد.`);
    }
    resetForm();
  };

  const handleReorder = (targetId: string, direction: 'up' | 'down') => {
    const idx = sortedCategories.findIndex((c) => c.id === targetId);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= sortedCategories.length) return;
    const copy = [...sortedCategories];
    [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
    const reindexed = copy.map((c, i) => ({ ...c, order: i + 1 }));
    onSaveCategories(reindexed, 'تغییر ترتیب نمایش دسته‌بندی‌ها');
    notify('ترتیب نمایش دسته‌بندی‌ها به‌روزرسانی شد.');
  };

  const handleDropOnRow = (dropId: string) => {
    if (!draggedId || draggedId === dropId) return;
    const fromIdx = sortedCategories.findIndex((c) => c.id === draggedId);
    const toIdx = sortedCategories.findIndex((c) => c.id === dropId);
    if (fromIdx === -1 || toIdx === -1) return;
    const copy = [...sortedCategories];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    const reindexed = copy.map((c, i) => ({ ...c, order: i + 1 }));
    setDraggedId(null);
    onSaveCategories(reindexed, 'مرتب‌سازی Drag & Drop دسته‌بندی‌ها');
    notify('ترتیب دسته‌بندی‌ها با کشیدن و رها کردن تغییر یافت.');
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <FolderTree className="w-4 h-4 text-[#0A1830]" />
            <AdminEditableText
              contentKey="admin.tab.categories.title"
              fallback="مدیریت دسته‌بندی‌ها و زیردسته‌ها"
            />
            <span>({toPersianDigits(sortedCategories.length)})</span>
          </h2>
          <p className="text-xs text-slate-500">
            ساخت دسته‌های اصلی و زیردسته، تنظیم تصویر، سئوی دسته و مرتب‌سازی Drag & Drop
          </p>
        </div>
        {feedback && (
          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
            {feedback}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Category List with Drag & Drop */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          {sortedCategories.map((cat, idx) => {
            const parent = cat.parentId
              ? sortedCategories.find((p) => p.id === cat.parentId)
              : null;
            return (
              <div
                key={cat.id}
                draggable
                onDragStart={() => setDraggedId(cat.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropOnRow(cat.id)}
                className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition ${
                  draggedId === cat.id
                    ? 'border-[#C99E67] bg-amber-50/40'
                    : 'border-slate-200 bg-slate-50/70'
                } ${cat.parentId ? 'mr-6' : ''}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-slate-400 cursor-grab" title="بکشید و جابه‌جا کنید">
                    <GripVertical className="w-4 h-4" />
                  </span>
                  <img
                    src={cat.image}
                    alt={cat.name}
                    className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-extrabold text-slate-900 truncate">{cat.name}</p>
                      <span className="text-[10px] font-mono text-slate-500" dir="ltr">
                        /{cat.slug}
                      </span>
                      {parent && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                          زیردسته {parent.name}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">{cat.description}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 text-xs">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleReorder(cat.id, 'up')}
                    aria-label={`انتقال ${cat.name} به بالا`}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sortedCategories.length - 1}
                    onClick={() => handleReorder(cat.id, 'down')}
                    aria-label={`انتقال ${cat.name} به پایین`}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = sortedCategories.map((c) =>
                        c.id === cat.id ? { ...c, active: !c.active } : c
                      );
                      onSaveCategories(next, `تغییر وضعیت دسته‌بندی «${cat.name}»`);
                      notify(`دسته‌بندی «${cat.name}» ${cat.active ? 'غیرفعال' : 'فعال'} شد.`);
                    }}
                    className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                      cat.active
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {cat.active ? 'فعال' : 'غیرفعال'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEdit(cat)}
                    aria-label={`ویرایش ${cat.name}`}
                    className="p-1.5 rounded-lg bg-[#0A1830] text-white cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSaveCategories(
                        sortedCategories.filter((c) => c.id !== cat.id),
                        `حذف دسته‌بندی «${cat.name}»`
                      );
                      notify('دسته‌بندی حذف شد.');
                    }}
                    aria-label={`حذف ${cat.name}`}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Create / Edit Category Form */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3.5 text-xs h-fit"
        >
          <h3 className="text-sm font-extrabold text-slate-900 pb-2 border-b border-slate-100">
            {editingId ? 'ویرایش دسته‌بندی' : 'افزودن دسته یا زیردسته جدید'}
          </h3>

          <div>
            <label className="block font-bold text-slate-700 mb-1">نام دسته‌بندی *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: مانتو و کت مجلسی"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">نامک (Slug)</label>
              <input
                type="text"
                dir="ltr"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="women-blazers"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">دسته والد</label>
              <select
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
              >
                <option value="">دسته اصلی (والد)</option>
                {parentCategories
                  .filter((p) => p.id !== editingId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">تصویر دسته‌بندی</label>
            <div className="mb-1.5">
              <ImageSlotPixelGuide slotKey="category-card" uploadedDims={uploadedCategoryDims} compact />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                dir="ltr"
                value={image}
                onChange={(e) => setImage(e.target.value)}
                className="flex-1 min-w-[140px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
              />
              <label className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#0A1830] text-white font-bold cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingImage ? 'در حال آپلود...' : 'آپلود'}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingImage}
                  onChange={(e) => void handleUploadCategoryImage(e)}
                  className="hidden"
                />
              </label>
              {image && (
                <button
                  type="button"
                  onClick={() => void handleDeleteCategoryImage()}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف</span>
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">توضیحات دسته</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">عنوان سئو دسته‌بندی</label>
            <input
              type="text"
              value={seoTitle}
              onChange={(e) => setSeoTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">توضیحات متا سئو</label>
            <input
              type="text"
              value={seoDescription}
              onChange={(e) => setSeoDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </div>

          <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            <span>نمایش فعال در فروشگاه</span>
          </label>

          <div className="flex gap-2 pt-2">
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-xl bg-[#0A1830] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#C99E67]" />
              <span>{editingId ? 'ذخیره دسته‌بندی' : 'ایجاد دسته‌بندی'}</span>
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2.5 rounded-xl border border-slate-200 font-bold text-slate-700 cursor-pointer"
              >
                لغو
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
