"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { formatPrice } from "@/lib/format";
import {
  adminApi,
  AdminApiError,
  AVAILABILITIES,
  type AdminAvailability,
  type AdminCategory,
  type AdminProduct,
} from "@/lib/admin-api";
import { useAdminMe } from "./AdminShell";
import { useAdminI18n } from "./AdminI18n";
import { REVEAL_EVENT } from "./AdminSearch";
import { AdminCardsSkeleton } from "./AdminSkeletons";
import { QuickSwitch, useEditableRows } from "./save-state";
import { SortableList } from "./SortableList";
import { useToast } from "./Toast";

export function ProductsPage() {
  const router = useRouter();
  const { t, lang } = useAdminI18n();
  const me = useAdminMe();
  const isAdmin = me?.role === "ADMIN";
  const p = t.products;
  const [products, setProducts] = useState<AdminProduct[] | null>(null);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reordering, setReordering] = useState(false); // the "change the menu order" view

  const load = useCallback(async () => {
    try {
      const [productList, categoryList] = await Promise.all([adminApi.listProducts(), adminApi.listCategories()]);
      setProducts(productList);
      setCategories(categoryList);
    } catch (error) {
      if (error instanceof AdminApiError && error.status === 401) {
        router.replace("/admin/login");
        return;
      }
      setLoadFailed(true);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  if (loadFailed) {
    return <p className="border-[1.5px] border-black bg-white p-4 font-semibold">{p.loadError}</p>;
  }
  if (!products) {
    return <AdminCardsSkeleton label={p.loading} />;
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl uppercase md:text-[40px]">{p.title}</h1>
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            {products.length > 1 && (
              <button
                type="button"
                onClick={() => setReordering((on) => !on)}
                aria-pressed={reordering}
                className={`min-h-11 border-[1.5px] border-black px-4 font-bold ${reordering ? "bg-black text-white" : "bg-white"}`}
              >
                {reordering ? t.sort.doneReorder : `⠿ ${t.sort.reorder}`}
              </button>
            )}
            {!reordering && (
              <Link href="/admin/products/edit" className="flex min-h-11 items-center bg-black px-5 font-bold text-white">
                {p.newProduct}
              </Link>
            )}
          </div>
        )}
      </div>
      {!isAdmin && <p className="-mt-4 text-sm text-muted">{p.stock.staffHint}</p>}

      {isAdmin && reordering ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted">{t.sort.reorderHint}</p>
          <SortableList
            items={products}
            getKey={(product) => product.id}
            onReorder={async (ordered) => setProducts(await adminApi.orderProducts(ordered.map((product) => product.id)))}
            className="flex max-w-2xl flex-col border border-[#e0e0e0] bg-white"
            itemClassName={(product) =>
              `flex items-center gap-3 border-b border-[#eeeeee] bg-white pr-4 last:border-b-0 ${product.isActive ? "" : "text-muted"}`
            }
            renderItem={(product, handle) => (
              <>
                {handle}
                {product.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- small admin thumbnail
                  <img loading="lazy" decoding="async" src={product.imageUrl} alt="" className="h-10 w-10 shrink-0 object-cover" />
                ) : (
                  <span className="h-10 w-10 shrink-0 bg-surface" />
                )}
                <span className="flex min-w-0 flex-1 flex-col py-2">
                  <span className="truncate font-semibold">{lang === "vi" ? product.nameVi : product.nameEn}</span>
                  <span className="text-xs text-muted">
                    {lang === "vi" ? product.category.nameVi : product.category.nameEn}
                    {product.isActive ? "" : ` · ${p.hidden}`}
                  </span>
                </span>
              </>
            )}
          />
        </div>
      ) : products.length === 0 ? (
        <p className="border border-dashed border-[#a8a8a8] bg-white p-7 text-center text-muted">{p.empty}</p>
      ) : (
        <ProductGroups
          products={products}
          categories={categories}
          renderCard={(product) =>
            isAdmin ? (
              <li
                key={product.id}
                className={`flex flex-col border bg-white hover:border-black ${product.isActive ? "border-[#e0e0e0]" : "border-dashed border-[#a8a8a8]"}`}
              >
                <Link href={`/admin/products/edit?id=${product.id}`} className={`flex flex-1 gap-4 p-4 ${product.isActive ? "" : "opacity-70"}`}>
                  <ProductSummary product={product} />
                  <span className="self-center text-sm font-semibold underline">{p.edit}</span>
                </Link>
                {/* Shown on the website and sale status, changed without opening the cake */}
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[#eeeeee] px-4 py-2">
                  <label className="flex min-h-11 items-center gap-2.5 text-sm font-semibold">
                    <QuickSwitch
                      checked={product.isActive}
                      name={lang === "vi" ? product.nameVi : product.nameEn}
                      onToggle={async (isActive) => {
                        const saved = await adminApi.setProductVisible(product.id, isActive);
                        setProducts((list) => list?.map((item) => (item.id === saved.id ? saved : item)) ?? null);
                      }}
                    />
                    {p.editor.visible}
                  </label>
                  <QuickStatus
                    product={product}
                    onSaved={(saved) => setProducts((list) => list?.map((item) => (item.id === saved.id ? saved : item)) ?? null)}
                  />
                </div>
              </li>
            ) : (
              <li
                key={product.id}
                className={`flex flex-col gap-4 border bg-white p-4 ${product.isActive ? "border-[#e0e0e0]" : "border-dashed border-[#a8a8a8] opacity-70"}`}
              >
                <div className="flex gap-4">
                  <ProductSummary product={product} />
                </div>
                <StockEditor
                  product={product}
                  onSaved={(saved) => setProducts((list) => list?.map((item) => (item.id === saved.id ? saved : item)) ?? null)}
                />
              </li>
            )
          }
        />
      )}

      {isAdmin && <CategoriesSection categories={categories} onChanged={load} />}
    </div>
  );
}

// Where the open groups are remembered while this tab stays open (coming back from editing a
// cake keeps its group open; a new visit starts with everything folded).
const OPEN_GROUPS_KEY = "chuvachi.admin.productGroups";

function readOpenGroups(): Set<number> {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(OPEN_GROUPS_KEY) ?? "[]") as unknown;
    return new Set(Array.isArray(saved) ? saved.filter((id): id is number => typeof id === "number") : []);
  } catch {
    return new Set();
  }
}

function writeOpenGroups(ids: Set<number>) {
  try {
    window.sessionStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify([...ids]));
  } catch {
    // storage blocked: the groups just won't be remembered
  }
}

// Lower case without Vietnamese accents, so "tiramisu" finds "Tiramisù" and "banh" finds "bánh".
function plain(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

// The cakes grouped by type, each group folded until its arrow is clicked. Typing in the search
// box shows only the matching cakes and opens their groups.
function ProductGroups({
  products,
  categories,
  renderCard,
}: {
  products: AdminProduct[];
  categories: AdminCategory[];
  renderCard: (product: AdminProduct) => ReactNode;
}) {
  const { t, lang } = useAdminI18n();
  const p = t.products;
  const [open, setOpen] = useState<Set<number>>(() => (typeof window === "undefined" ? new Set() : readOpenGroups()));
  const [query, setQuery] = useState("");
  const term = plain(query.trim());

  const matches = term
    ? products.filter((product) => plain(`${product.nameVi} ${product.nameEn} ${product.slug}`).includes(term))
    : products;

  // Types in their menu order, then any type that is only known from a cake.
  const types = [...categories].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  for (const product of products) {
    if (!types.some((type) => type.id === product.category.id)) types.push(product.category);
  }
  const groups = types
    .map((type) => ({ type, items: matches.filter((product) => product.category.id === type.id) }))
    .filter((group) => group.items.length > 0 || !term);

  function change(next: Set<number>) {
    setOpen(next);
    writeOpenGroups(next);
  }

  function toggle(id: number) {
    const next = new Set(open);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    change(next);
  }

  function search(text: string) {
    setQuery(text);
    const wanted = plain(text.trim());
    if (!wanted) return;
    // Open the groups that have a match, so the cakes show straight away.
    const next = new Set(open);
    for (const product of products) {
      if (plain(`${product.nameVi} ${product.nameEn} ${product.slug}`).includes(wanted)) next.add(product.category.id);
    }
    change(next);
  }

  const allOpen = groups.length > 0 && groups.every((group) => open.has(group.type.id));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-0 flex-1 basis-60">
          <span className="sr-only">{p.search}</span>
          <input
            type="search"
            value={query}
            onChange={(event) => search(event.target.value)}
            placeholder={p.searchPlaceholder}
            className="h-11 w-full max-w-md border-[1.5px] border-black bg-white px-3 text-[15px]"
          />
        </label>
        <button
          type="button"
          onClick={() => change(allOpen ? new Set() : new Set(groups.map((group) => group.type.id)))}
          className="min-h-11 border-[1.5px] border-black bg-white px-4 text-sm font-bold"
        >
          {allOpen ? `▴ ${p.closeAll}` : `▾ ${p.openAll}`}
        </button>
      </div>

      {groups.length === 0 && <p className="border border-dashed border-[#a8a8a8] bg-white p-5 text-center text-muted">{p.noMatch}</p>}

      {groups.map(({ type, items }) => {
        const isOpen = open.has(type.id);
        const hidden = items.filter((product) => !product.isActive).length;
        return (
          <section key={type.id} className="border border-[#e0e0e0] bg-white">
            <h2>
              <button
                type="button"
                onClick={() => toggle(type.id)}
                aria-expanded={isOpen}
                className="flex min-h-14 w-full items-center gap-3 px-4 text-left hover:bg-surface"
              >
                <span aria-hidden="true" className={`text-sm transition-transform ${isOpen ? "" : "-rotate-90"}`}>
                  ▾
                </span>
                <span className="font-display text-xl uppercase tracking-wide">{lang === "vi" ? type.nameVi : type.nameEn}</span>
                <span className="text-sm text-muted">
                  {items.length === 1 ? p.groupCountOne : p.groupCount.replace("{count}", String(items.length))}
                  {hidden > 0 && ` · ${p.groupHidden.replace("{count}", String(hidden))}`}
                </span>
              </button>
            </h2>
            {isOpen && items.length > 0 && (
              <ul className="grid grid-cols-1 gap-3 border-t border-[#eeeeee] p-3 md:grid-cols-2 xl:grid-cols-3">{items.map(renderCard)}</ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function ProductSummary({ product }: { product: AdminProduct }) {
  const { t, lang } = useAdminI18n();
  const p = t.products;
  const flavorCount = product.options.filter((o) => o.type === "FLAVOR" && o.isActive).length;
  return (
    <>
      <div className="flex h-20 w-20 shrink-0 items-center justify-center bg-surface text-[11px] text-muted">
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- small admin thumbnail
          <img loading="lazy" decoding="async" src={product.imageUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          "—"
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-xs font-bold uppercase tracking-wider text-muted">
          {lang === "vi" ? product.category.nameVi : product.category.nameEn}
        </span>
        <span className="font-bold">{lang === "vi" ? product.nameVi : product.nameEn}</span>
        <span className="text-sm">
          {p.from} {formatPrice(product.basePrice, lang)}
          {flavorCount > 0 ? ` · ${p.flavors.replace("{count}", String(flavorCount))}` : ""}
        </span>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {product.isNew && (
            <span className="bg-black px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">{p.new}</span>
          )}
          {(product._count?.favorites ?? 0) > 0 && (
            <span className="border border-black px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
              ♥ {p.favorites.replace("{count}", String(product._count?.favorites ?? 0))}
            </span>
          )}
          {product.availability !== "AVAILABLE" && (
            <span className="border border-black bg-black px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
              {t.availability[product.availability]}
            </span>
          )}
          {product.options
            .filter((option) => option.isActive && option.availability !== "AVAILABLE")
            .map((option) => (
              <span key={option.id} className="border border-black px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                {lang === "vi" ? option.nameVi : option.nameEn}: {t.availability[option.availability]}
              </span>
            ))}
          {product.soldOutUntil && (
            <span className="border border-black px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
              {p.soldOutUntil.replace("{date}", product.soldOutUntil)}
            </span>
          )}
          {product.dailyLimit && (
            <span className="border border-[#a8a8a8] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted">
              {p.limit.replace("{count}", String(product.dailyLimit))}
            </span>
          )}
          {product.options
            .filter((option) => option.isActive && option.type === "FLAVOR" && option.dailyLimit)
            .map((option) => (
              <span
                key={`limit-${option.id}`}
                className="border border-[#a8a8a8] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted"
              >
                {p.flavorLimit
                  .replace("{name}", lang === "vi" ? option.nameVi : option.nameEn)
                  .replace("{count}", String(option.dailyLimit))}
              </span>
            ))}
          {!product.isActive && (
            <span className="border border-black px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">{p.hidden}</span>
          )}
        </div>
      </div>
    </>
  );
}

// Staff view: only "sold out until" and "daily limit" can be changed.
// The sale status of a cake as a dropdown in the list; a pick is saved straight away.
// Opening a cake that was "coming soon" also opens its flavors and sizes that were still
// "coming soon", and hides the homepage "Coming soon" card with the same name.
function QuickStatus({ product, onSaved }: { product: AdminProduct; onSaved: (product: AdminProduct) => void }) {
  const router = useRouter();
  const toast = useToast();
  const { t } = useAdminI18n();
  const q = t.products.quickStatus;
  const [busy, setBusy] = useState(false);

  async function change(next: AdminAvailability) {
    if (next === product.availability) return;
    const launching = product.availability === "COMING_SOON" && next === "AVAILABLE";
    setBusy(true);
    try {
      const saved = await adminApi.updateStock(product.id, {
        soldOutUntil: product.soldOutUntil ?? null,
        dailyLimit: product.dailyLimit ?? null,
        availability: next,
        options: product.options.flatMap((option) =>
          option.id === undefined
            ? []
            : [{ id: option.id, availability: launching && option.availability === "COMING_SOON" ? "AVAILABLE" : option.availability }],
        ),
        notifyFans: true,
      });
      onSaved(saved);
      const hidden = saved.hiddenComingSoon ?? 0;
      toast.success(hidden > 0 ? `${q.saved} ${q.hiddenCards.replace("{count}", String(hidden))}` : q.saved);
    } catch (error) {
      if (error instanceof AdminApiError && error.status === 401) {
        router.replace("/admin/login");
        return;
      }
      toast.error(t.products.editor.unknownError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <label className="flex items-center gap-2 text-sm font-semibold">
      {q.label}
      <select
        value={product.availability}
        disabled={busy}
        onChange={(event) => void change(event.target.value as AdminAvailability)}
        className="h-10 border-[1.5px] border-black bg-white px-2 text-sm font-normal disabled:opacity-60"
      >
        {AVAILABILITIES.map((value) => (
          <option key={value} value={value}>
            {t.availability[value]}
          </option>
        ))}
      </select>
    </label>
  );
}

function StockEditor({ product, onSaved }: { product: AdminProduct; onSaved: (product: AdminProduct) => void }) {
  const router = useRouter();
  const toast = useToast();
  const { t, lang } = useAdminI18n();
  const e = t.products.editor;
  const [soldOutUntil, setSoldOutUntil] = useState(product.soldOutUntil ?? "");
  const [dailyLimit, setDailyLimit] = useState(product.dailyLimit ? String(product.dailyLimit) : "");
  const [availability, setAvailability] = useState<AdminAvailability>(product.availability);
  // Options shown to customers; saved options always have an id.
  const activeOptions = product.options.flatMap((option) =>
    option.isActive && option.id !== undefined ? [{ ...option, id: option.id }] : [],
  );
  const [optionAvailability, setOptionAvailability] = useState<Record<number, AdminAvailability>>(() =>
    Object.fromEntries(activeOptions.map((option) => [option.id, option.availability])),
  );
  // Each flavor's own daily limit, as typed ("" = no limit)
  const [flavorLimits, setFlavorLimits] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      activeOptions.filter((o) => o.type === "FLAVOR").map((o) => [o.id, o.dailyLimit ? String(o.dailyLimit) : ""]),
    ),
  );
  const toLimit = (text: string) => (text.trim() === "" ? null : Number(text));
  const isValidLimit = (value: number | null) => value === null || (Number.isInteger(value) && value >= 1);
  const flavorLimitsValid = Object.values(flavorLimits).every((text) => isValidLimit(toLimit(text)));
  const [busy, setBusy] = useState(false);
  const [notifyFans, setNotifyFans] = useState(true); // tell customers who hearted this cake

  const limitNumber = dailyLimit.trim() === "" ? null : Number(dailyLimit);
  const limitValid = limitNumber === null || (Number.isInteger(limitNumber) && limitNumber >= 1);

  async function save() {
    setBusy(true);
    try {
      onSaved(
        await adminApi.updateStock(product.id, {
          soldOutUntil: soldOutUntil || null,
          dailyLimit: limitNumber,
          availability,
          options: Object.entries(optionAvailability).map(([id, value]) => ({
            id: Number(id),
            availability: value,
            ...(Number(id) in flavorLimits ? { dailyLimit: toLimit(flavorLimits[Number(id)]) } : {}),
          })),
          notifyFans,
        }),
      );
      toast.success(t.products.stock.saved);
    } catch (error) {
      if (error instanceof AdminApiError && error.status === 401) {
        router.replace("/admin/login");
        return;
      }
      toast.error(error instanceof AdminApiError && error.code === "VALIDATION_ERROR" ? e.invalid : e.unknownError);
    } finally {
      setBusy(false);
    }
  }

  const cell = "h-11 w-full border-[1.5px] border-black bg-white px-3 text-[15px] font-normal";

  return (
    <div className="flex flex-col gap-3 border-t border-[#eeeeee] pt-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-xs font-semibold">
          {e.availabilityProduct}
          <select value={availability} onChange={(ev) => setAvailability(ev.target.value as AdminAvailability)} className={cell}>
            {AVAILABILITIES.map((value) => (
              <option key={value} value={value}>
                {t.availability[value]}
              </option>
            ))}
          </select>
        </label>
        {activeOptions.map((option) => (
          <div key={option.id} className="flex flex-col gap-1.5">
            <label className="flex flex-col gap-1.5 text-xs font-semibold">
              {(option.type === "FLAVOR" ? e.flavorLabel : e.sizeLabel).replace("{name}", lang === "vi" ? option.nameVi : option.nameEn)}
              <select
                value={optionAvailability[option.id] ?? "AVAILABLE"}
                onChange={(ev) => setOptionAvailability((current) => ({ ...current, [option.id]: ev.target.value as AdminAvailability }))}
                className={cell}
              >
                {AVAILABILITIES.map((value) => (
                  <option key={value} value={value}>
                    {t.availability[value]}
                  </option>
                ))}
              </select>
            </label>
            {option.type === "FLAVOR" && (
              <label className="flex flex-col gap-1.5 text-xs font-semibold">
                {e.flavorDailyLimit}
                <input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  placeholder={t.products.stock.unlimited}
                  value={flavorLimits[option.id] ?? ""}
                  onChange={(ev) => setFlavorLimits((current) => ({ ...current, [option.id]: ev.target.value }))}
                  className={cell}
                />
              </label>
            )}
          </div>
        ))}
      </div>
    <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
      <label className="flex flex-col gap-1.5 text-xs font-semibold">
        {e.soldOutUntil}
        <div className="flex gap-1">
          <input type="date" value={soldOutUntil} onChange={(ev) => setSoldOutUntil(ev.target.value)} className={cell} />
          {soldOutUntil && (
            <button type="button" onClick={() => setSoldOutUntil("")} className="px-2 text-xs font-semibold underline">
              {e.clear}
            </button>
          )}
        </div>
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-semibold">
        {e.dailyLimit}
        <input
          type="number"
          min={1}
          inputMode="numeric"
          placeholder={t.products.stock.unlimited}
          value={dailyLimit}
          onChange={(ev) => setDailyLimit(ev.target.value)}
          className={cell}
        />
      </label>
      <button type="button" disabled={busy || !limitValid || !flavorLimitsValid} onClick={save} className="h-11 bg-black px-5 text-sm font-bold text-white disabled:opacity-50">
        {t.products.stock.save}
      </button>
      <label className="flex min-h-10 items-center gap-2 text-xs font-semibold sm:col-span-3" title={e.notifyFansHint}>
        <input type="checkbox" role="switch" checked={notifyFans} onChange={(ev) => setNotifyFans(ev.target.checked)} className="switch" />
        {e.notifyFans}
      </label>
    </div>
    </div>
  );
}

function CategoriesSection({ categories, onChanged }: { categories: AdminCategory[]; onChanged: () => Promise<void> }) {
  const router = useRouter();
  const { t } = useAdminI18n();
  const c = t.products.categories;
  const [rows, setRows] = useEditableRows(categories);
  const [draft, setDraft] = useState({ slug: "", nameVi: "", nameEn: "" });
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    try {
      await action();
      await onChanged();
      toast.success(c.saved);
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) {
        router.replace("/admin/login");
        return;
      }
      const code = err instanceof AdminApiError ? err.code : "UNKNOWN";
      toast.error(
        code === "SLUG_TAKEN"
          ? t.products.editor.slugTaken
          : code === "VALIDATION_ERROR"
            ? t.products.editor.invalid
            : t.products.editor.unknownError,
      );
    } finally {
      setBusy(false);
    }
  }

  const cell = "h-11 w-full border-[1.5px] border-black bg-white px-3 text-[15px]";

  // Folded until its arrow is clicked (or the admin search jumps here).
  const [open, setOpen] = useState(false);
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = section.current;
    if (!element) return;
    const reveal = () => setOpen(true);
    element.addEventListener(REVEAL_EVENT, reveal);
    return () => element.removeEventListener(REVEAL_EVENT, reveal);
  }, []);

  return (
    <section ref={section} id="products-categories" className="flex scroll-mt-6 flex-col border border-[#e0e0e0] bg-white">
      <h2>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="flex min-h-14 w-full items-center gap-3 px-5 text-left hover:bg-surface md:px-6"
        >
          <span aria-hidden="true" className={`text-sm transition-transform ${open ? "" : "-rotate-90"}`}>
            ▾
          </span>
          <span className="font-display text-2xl uppercase tracking-wide">{c.title}</span>
          <span className="text-sm text-muted">({categories.length})</span>
        </button>
      </h2>
      {open && (
        <div className="flex flex-col gap-4 border-t border-[#eeeeee] p-5 md:p-6">
          <p className="text-sm text-muted">{c.hint}</p>
          <SortableList
            as="div"
            items={rows}
            getKey={(row) => row.id}
            disabled={busy}
            onReorder={async (ordered) => {
              await adminApi.orderCategories(ordered.map((row) => row.id));
              await onChanged();
            }}
            className="flex flex-col gap-3"
            itemClassName="flex items-end gap-1 border-b border-[#eeeeee] bg-white pb-3"
            renderItem={(row, handle) => (
              <>
                {handle}
                <div className="grid flex-1 grid-cols-2 items-end gap-2 md:grid-cols-[1fr_1fr_1fr_auto]">
                  <label className="flex flex-col gap-1 text-xs font-semibold">
                    {c.slug}
                    <input value={row.slug} onChange={(e) => setRows(rows.map((r) => (r.id === row.id ? { ...r, slug: e.target.value } : r)))} className={cell} />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-semibold">
                    {c.nameVi}
                    <input value={row.nameVi} onChange={(e) => setRows(rows.map((r) => (r.id === row.id ? { ...r, nameVi: e.target.value } : r)))} className={cell} />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-semibold">
                    {c.nameEn}
                    <input value={row.nameEn} onChange={(e) => setRows(rows.map((r) => (r.id === row.id ? { ...r, nameEn: e.target.value } : r)))} className={cell} />
                  </label>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-muted">
                      {row._count?.products ?? 0} {c.products}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => run(() => adminApi.updateCategory(row))}
                      className="h-11 border-[1.5px] border-black px-4 text-sm font-bold disabled:opacity-60"
                    >
                      {c.save}
                    </button>
                  </div>
                </div>
              </>
            )}
          />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await adminApi.createCategory({ ...draft, sortOrder: rows.length + 1 });
                setDraft({ slug: "", nameVi: "", nameEn: "" });
              });
            }}
            className="grid grid-cols-2 items-end gap-2 md:grid-cols-[1fr_1fr_1fr_auto]"
          >
            <label className="flex flex-col gap-1 text-xs font-semibold">
              {c.slug}
              <input required value={draft.slug} placeholder="cheesecake" onChange={(e) => setDraft({ ...draft, slug: e.target.value })} className={cell} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold">
              {c.nameVi}
              <input required value={draft.nameVi} onChange={(e) => setDraft({ ...draft, nameVi: e.target.value })} className={cell} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold">
              {c.nameEn}
              <input required value={draft.nameEn} onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })} className={cell} />
            </label>
            <button type="submit" disabled={busy} className="col-span-2 h-11 bg-black px-4 text-sm font-bold text-white disabled:opacity-60 md:col-span-1">
              {c.add}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
