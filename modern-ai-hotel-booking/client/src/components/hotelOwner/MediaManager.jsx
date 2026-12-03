import CatalogEditor from "./CatalogEditor";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Image as ImageIcon,
  Images,
  Search,
  Check,
  X,
  Star,
  Upload,
  Link2,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Eye,
  GripVertical,
  Building2,
  BedDouble,
  Wifi,
  Bath,
  Car,
  Utensils,
  Dumbbell,
  Snowflake,
  Tv,
  Waves,
  Sparkles,
  AlertCircle,
  Save,
  RotateCcw,
  Loader2,
  Settings2,
} from "lucide-react";
import { getImageUrl } from "../../utils/imageUrl";
import { ownerRequest } from "../../api/ownerApi";

const MAX_IMAGES = 20;
const primary = "sy-owner-primary rounded-xl px-4 py-2.5 text-sm font-semibold";
const soft = "sy-owner-soft rounded-lg px-3 py-2 text-sm";
const input = "sy-owner-input w-full rounded-xl border px-3 py-2.5 text-sm";
const cats = {
  BASIC: "Cơ bản",
  ROOM: "Trong phòng",
  HOTEL: "Khách sạn",
  FOOD: "Ẩm thực",
  WELLNESS: "Thư giãn & sức khỏe",
  OTHER: "Khác",
};
const idOf = (x) => String(x?._id || x || "");
export const normalizeAmenity = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const preferred = {
  wifimienphi: "wifi",
  hoboi: "swimming-pool",
  buasang: "breakfast",
  phonggym: "gym",
  baidoxe: "parking",
  dieuhoa: "air-conditioning",
  bontam: "bathtub",
  smarttv: "smart-tv",
};
export function groupAmenities(list) {
  const map = new Map();
  for (const a of list || []) {
    const id = idOf(a);
    if (!id) continue;
    const key = normalizeAmenity(a.name) || id;
    if (!map.has(key)) map.set(key, { key, entries: [] });
    map.get(key).entries.push(a);
  }
  return [...map.values()]
    .map((g) => {
      const sorted = [...g.entries].sort(
        (a, b) =>
          Number(b.slug === preferred[g.key]) -
            Number(a.slug === preferred[g.key]) ||
          Number(Boolean(a.ownerId)) - Number(Boolean(b.ownerId)) ||
          String(a.slug || "").localeCompare(String(b.slug || "")) ||
          idOf(a).localeCompare(idOf(b)),
      );
      const a = sorted[0];
      return {
        ...g,
        name: g.key === "wifimienphi" ? "Wi-Fi miễn phí" : a.name,
        category: cats[a.category] ? a.category : "OTHER",
        icon: a.icon,
        ids: sorted.map(idOf),
        canonical: idOf(a),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));
}
function amenityIcon(g) {
  const k = g.key;
  if (k.includes("wifi")) return Wifi;
  if (k.includes("bontam")) return Bath;
  if (k.includes("baido")) return Car;
  if (k.includes("buasang") || k.includes("nhahang")) return Utensils;
  if (k.includes("gym")) return Dumbbell;
  if (k.includes("dieuhoa")) return Snowflake;
  if (k.includes("tv")) return Tv;
  if (k.includes("hoboi")) return Waves;
  return g.category === "ROOM"
    ? BedDouble
    : g.category === "HOTEL"
      ? Building2
      : Sparkles;
}
function originalImages(item) {
  const rows = (item.images || [])
    .map((x) => (typeof x === "string" ? { url: x } : x))
    .filter((x) => x?.url);
  const main = rows.findIndex((x) => x.isPrimary);
  if (main > 0) rows.unshift(...rows.splice(main, 1));
  return [...new Set(rows.map((x) => x.url))];
}
function equalIds(a, b) {
  return (
    JSON.stringify([...new Set(a)].sort()) ===
    JSON.stringify([...new Set(b)].sort())
  );
}
function validUrl(s) {
  try {
    const u = new URL(s);
    return (
      /^https?:\/\/\S+$/i.test(s) &&
      /^https?:$/.test(u.protocol) &&
      !u.username &&
      !u.password &&
      s.length <= 2048
    );
  } catch {
    return false;
  }
}
function readFile(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error("Không đọc được file."));
    r.readAsDataURL(file);
  });
}
function Photo({ url, alt }) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <div className="sy-mm-photo-fallback">
      <ImageIcon size={32} />
      <span>Không tải được ảnh</span>
    </div>
  ) : (
    <img
      src={getImageUrl(url)}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
export default function MediaManager({
  hotelId,
  item,
  amenities,
  busy,
  Dialog,
  onSave,
  onGuard,
  beds = [],
  onCatalogRefresh,
}) {
  const initialIds = useMemo(
    () => [...new Set((item.amenities || []).map(idOf).filter(Boolean))],
    [item],
  );
  const initialUrls = useMemo(() => originalImages(item), [item]);
  const [ids, setIds] = useState(initialIds),
    [urls, setUrls] = useState(initialUrls);
  const [section, setSection] = useState("amenities"),
    [query, setQuery] = useState(""),
    [category, setCategory] = useState("all"),
    [selectedOnly, setSelectedOnly] = useState(false);
  const [urlText, setUrlText] = useState(""),
    [error, setError] = useState(""),
    [uploading, setUploading] = useState(false),
    [progress, setProgress] = useState(""),
    [preview, setPreview] = useState(null),
    [drag, setDrag] = useState(null),
    [dragOver, setDragOver] = useState(false),
    [reset, setReset] = useState(false);
  const [catalogEditor, setCatalogEditor] = useState(null);
  const fileRef = useRef(null),
    uploadLock = useRef(false);
  const groups = useMemo(() => groupAmenities(amenities), [amenities]);
  const selected = (g) => g.ids.some((x) => ids.includes(x));
  const chosen = groups.filter(selected).length;
  const known = new Set(groups.flatMap((g) => g.ids));
  const unknown = ids.filter((x) => !known.has(x));
  const dup = groups.reduce((n, g) => n + g.ids.length - 1, 0);
  const shown = groups.filter(
    (g) =>
      (category === "all" || g.category === category) &&
      (!selectedOnly || selected(g)) &&
      normalizeAmenity(
        g.name + " " + g.entries.map((x) => x.slug || "").join(" "),
      ).includes(normalizeAmenity(query)),
  );
  const dirtyIds = !equalIds(ids, initialIds),
    dirtyUrls = JSON.stringify(urls) !== JSON.stringify(initialUrls),
    dirty = dirtyIds || dirtyUrls,
    hasDraft = dirty || !!urlText.trim();
  const disabled = busy || uploading;
  const catalogDisabled = disabled || hasDraft;
  useEffect(() => {
    onGuard?.({ dirty: hasDraft, busy: disabled });
    return () => onGuard?.({ dirty: false, busy: false });
  }, [hasDraft, disabled, onGuard]);
  useEffect(() => {
    if (!hasDraft && !uploading) return;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [hasDraft, uploading]);
  function toggle(g) {
    setIds((old) =>
      g.ids.some((x) => old.includes(x))
        ? old.filter((x) => !g.ids.includes(x))
        : [...old, g.canonical],
    );
  }
  function selectVisible() {
    setIds((old) => [
      ...old,
      ...shown
        .filter((g) => !g.ids.some((id) => old.includes(id)))
        .map((g) => g.canonical),
    ]);
  }
  function clearVisible() {
    const remove = new Set(shown.flatMap((g) => g.ids));
    setIds((old) => old.filter((id) => !remove.has(id)));
  }
  function addLinks() {
    setError("");
    const values = urlText
      .split(/\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!values.length) return;
    if (values.some((s) => !validUrl(s))) {
      setError(
        "Mỗi dòng cần một URL ảnh HTTP/HTTPS hợp lệ (tối đa 2048 ký tự).",
      );
      return;
    }
    const merged = [...new Set([...urls, ...values])];
    if (merged.length > MAX_IMAGES) {
      setError("Chỉ được lưu tối đa 20 ảnh.");
      return;
    }
    setUrls(merged);
    setUrlText("");
  }
  async function upload(files) {
    if (uploadLock.current || disabled) return;
    const list = Array.from(files || []);
    if (!list.length) return;
    if (urls.length + list.length > MAX_IMAGES) {
      setError(`Chỉ còn ${MAX_IMAGES - urls.length} vị trí ảnh.`);
      return;
    }
    if (
      list.some(
        (f) =>
          !/^image\/(jpeg|png|webp)$/.test(f.type) ||
          !f.size ||
          f.size > 5 * 1024 * 1024,
      )
    ) {
      setError("Chỉ tải JPG, PNG, WebP; mỗi ảnh tối đa 5 MB.");
      return;
    }
    uploadLock.current = true;
    setUploading(true);
    setError("");
    try {
      for (let i = 0; i < list.length; i++) {
        setProgress(`Đang tải ${i + 1}/${list.length} · ${list[i].name}`);
        const image = await readFile(list[i]);
        const result = await ownerRequest(
          "post",
          `/hotels/${hotelId}/media/upload`,
          { image },
        );
        if (!result?.url) throw Error("Server không trả về URL ảnh.");
        setUrls((old) => [...new Set([...old, result.url])]);
      }
    } catch (e) {
      setError(
        e.response?.data?.message ||
          e.message ||
          "Tải ảnh thất bại. Các ảnh đã tải thành công vẫn được giữ trong bản chỉnh sửa.",
      );
    } finally {
      uploadLock.current = false;
      setUploading(false);
      setProgress("");
      if (fileRef.current) fileRef.current.value = "";
    }
  }
  function move(from, to) {
    if (
      disabled ||
      from === to ||
      from < 0 ||
      to < 0 ||
      from >= urls.length ||
      to >= urls.length
    )
      return;
    setUrls((old) => {
      const next = [...old];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
  }
  async function save() {
    if (!dirty || disabled) return;
    setError("");
    if (urlText.trim()) {
      setSection("images");
      setError(
        "Hãy nhấn Thêm vào thư viện cho URL đã nhập hoặc xóa ô URL trước khi lưu.",
      );
      return;
    }
    if (ids.length > 100) {
      setError("Tối đa 100 ID tiện nghi.");
      return;
    }
    const payload = {};
    if (dirtyIds) payload.amenities = ids;
    if (dirtyUrls) payload.images = urls;
    const result = await onSave(payload);
    if (result === false)
      setError(
        "Không thể xác nhận việc lưu hoặc làm mới dữ liệu. Xem thông báo hệ thống và kiểm tra lại trước khi thử lại.",
      );
  }
  return (
    <div className="sy-mm space-y-4">
      <div className="sy-mm-stats">
        {[
          { icon: Check, value: chosen, label: "Tiện nghi đã chọn" },
          {
            icon: Sparkles,
            value: groups.length,
            label: "Tiện nghi trong danh mục",
          },
          {
            icon: Images,
            value: `${urls.length}/${MAX_IMAGES}`,
            label: "Ảnh trong thư viện",
          },
          {
            icon: Star,
            value: urls.length ? "Có" : "Chưa có",
            label: "Ảnh đại diện",
          },
        ].map(({ icon: Icon, value, label }) => (
          <div className="sy-mm-stat" key={label}>
            <span>{label}</span>
            <Icon size={20} />
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="sy-owner-panel rounded-2xl border bg-white p-4 sy-mm-work">
        <div className="sy-mm-top">
          <div>
            <p className="sy-owner-kicker">CONTENT STUDIO</p>
            <h2>{item.name}</h2>
            <p>
              Quản lý nội dung của hồ sơ đang chọn. Khách hàng chỉ thấy thay đổi
              của hồ sơ sau khi lưu.
            </p>
          </div>
          <span className={hasDraft ? "sy-mm-dirty" : "sy-mm-clean"}>
            {hasDraft ? "● Có thay đổi chưa lưu" : "✓ Đã đồng bộ"}
          </span>
        </div>
        <div className="sy-mm-tabs" role="group" aria-label="Nội dung quản lý">
          <button
            type="button"
            aria-pressed={section === "amenities"}
            onClick={() => setSection("amenities")}
          >
            <Sparkles size={18} /> Tiện nghi <span>{chosen}</span>
          </button>
          <button
            type="button"
            aria-pressed={section === "images"}
            onClick={() => setSection("images")}
          >
            <Images size={18} /> Thư viện ảnh <span>{urls.length}</span>
          </button>
          <button
            type="button"
            aria-pressed={section === "beds"}
            onClick={() => setSection("beds")}
          >
            <BedDouble size={18} /> Loại giường <span>{beds.length}</span>
          </button>
        </div>
        {error && (
          <p role="alert" className="sy-mm-error">
            <AlertCircle size={17} />
            {error}
          </p>
        )}
        {section === "beds" ? (
          <div className="sy-mm-body">
            <div className="sy-ce-heading">
              <div>
                <h3>Danh mục loại giường</h3>
                <p className="text-sm text-slate-500">
                  Quản lý tên loại giường cho các khách sạn của bạn. Chọn loại
                  giường khi thêm hoặc sửa loại phòng.
                </p>
              </div>
              <button
                type="button"
                className={primary}
                disabled={catalogDisabled}
                onClick={() => setCatalogEditor({ kind: "bed" })}
              >
                <Settings2 size={17} /> Quản lý loại giường
              </button>
            </div>
            <div className="sy-ce-bed-grid">
              {beds.map((b) => (
                <article key={b.key} className="sy-ce-bed">
                  <BedDouble size={24} />
                  <div>
                    <strong>{b.label}</strong>
                    <small>{b.used} loại phòng đang sử dụng</small>
                  </div>
                </article>
              ))}
            </div>
            {!beds.length && (
              <p className="sy-mm-info">
                Chưa có loại giường. Hãy thêm một loại giường mới.
              </p>
            )}
            {hasDraft && (
              <p className="sy-mm-info">
                Lưu hoặc hoàn tác thay đổi hồ sơ trước khi chỉnh sửa danh mục.
              </p>
            )}
          </div>
        ) : section === "amenities" ? (
          <div className="sy-mm-body">
            {dup > 0 && (
              <p className="sy-mm-info">
                <AlertCircle size={16} /> Đã gộp {dup} bản ghi trùng tên. Bộ lọc
                Customer cũng sử dụng cùng quy tắc; chỉ hiện trên bộ lọc những
                tiện nghi đang được sử dụng tại cơ sở đã duyệt hoặc loại phòng
                đang bán thuộc cơ sở đã duyệt.
              </p>
            )}
            <div className="sy-mm-toolbar">
              <label className="sy-mm-search">
                <Search size={18} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm tiện nghi, ví dụ wifi..."
                  aria-label="Tìm tiện nghi"
                />
              </label>
              <label className="sy-mm-check">
                <input
                  type="checkbox"
                  checked={selectedOnly}
                  onChange={(e) => setSelectedOnly(e.target.checked)}
                />{" "}
                Chỉ hiện đã chọn
              </label>
            </div>
            <div
              className="sy-mm-chips"
              role="group"
              aria-label="Nhóm tiện nghi"
            >
              {[["all", "Tất cả"], ...Object.entries(cats)].map(
                ([key, label]) => (
                  <button
                    type="button"
                    key={key}
                    aria-pressed={category === key}
                    onClick={() => setCategory(key)}
                  >
                    {label}{" "}
                    <span>
                      {
                        groups.filter(
                          (g) => key === "all" || g.category === key,
                        ).length
                      }
                    </span>
                  </button>
                ),
              )}
            </div>
            <div className="sy-mm-toolbar">
              <span className="text-sm text-slate-500">
                {shown.length} tiện nghi phù hợp
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={soft}
                  disabled={disabled || !shown.length}
                  onClick={selectVisible}
                >
                  Chọn kết quả
                </button>
                <button
                  type="button"
                  className={soft}
                  disabled={disabled || !shown.length}
                  onClick={clearVisible}
                >
                  Bỏ chọn kết quả
                </button>
              </div>
            </div>
            {Object.entries(cats).map(([key, label]) => {
              const list = shown.filter((g) => g.category === key);
              return category === "all" || category === key ? (
                <section className="sy-mm-category" key={key}>
                  <div className="sy-ce-heading">
                    <h3>
                      {label} <small>{list.length}</small>
                    </h3>
                    <button
                      type="button"
                      className={soft}
                      disabled={catalogDisabled}
                      title={
                        hasDraft
                          ? "Lưu hoặc hoàn tác thay đổi trước"
                          : "Quản lý danh mục"
                      }
                      onClick={() =>
                        setCatalogEditor({ kind: "amenity", category: key })
                      }
                    >
                      <Settings2 size={15} /> Quản lý nhóm
                    </button>
                  </div>
                  <div className="sy-mm-amenities">
                    {list.map((g) => {
                      const Icon = amenityIcon(g),
                        checked = selected(g);
                      return (
                        <button
                          type="button"
                          key={g.key}
                          disabled={disabled}
                          aria-pressed={checked}
                          onClick={() => toggle(g)}
                          className={`sy-mm-amenity ${checked ? "is-selected" : ""}`}
                        >
                          <span className="sy-mm-icon">
                            <Icon size={19} />
                          </span>
                          <span>{g.name}</span>
                          <span className="sy-mm-tick">
                            {checked && <Check size={15} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {!list.length && (
                    <p className="text-sm text-slate-500">
                      Không có tiện nghi phù hợp trong nhóm.
                    </p>
                  )}
                </section>
              ) : null;
            })}
            {!shown.length && (
              <div className="sy-mm-empty">
                <Search size={34} />
                <strong>Không tìm thấy tiện nghi</strong>
                <button
                  type="button"
                  className={soft}
                  onClick={() => {
                    setQuery("");
                    setCategory("all");
                    setSelectedOnly(false);
                  }}
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            )}
            {!!unknown.length && (
              <p className="sy-mm-info">
                Có {unknown.length} ID tiện nghi không còn trong danh mục tải
                về. Hệ thống giữ nguyên để tránh mất dữ liệu; nếu lưu thất bại,
                kiểm tra lại danh mục với Admin.
              </p>
            )}
          </div>
        ) : (
          <div className="sy-mm-body">
            <div className="sy-mm-upload-grid">
              <div
                className={`sy-mm-drop ${dragOver ? "is-over" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!disabled) setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  upload(e.dataTransfer.files);
                }}
              >
                <Upload size={30} />
                <strong>Tải ảnh từ máy tính</strong>
                <span>JPG, PNG, WebP · tối đa 5 MB/ảnh</span>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  hidden
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    e.target.value = "";
                    upload(files);
                  }}
                />
                <button
                  className={primary}
                  type="button"
                  disabled={disabled || urls.length >= MAX_IMAGES}
                  onClick={() => fileRef.current?.click()}
                >
                  Chọn ảnh
                </button>
                <small>Hoặc kéo và thả ảnh tại đây</small>
              </div>
              <div className="sy-mm-links">
                <label>
                  <Link2 size={18} /> Thêm ảnh bằng URL
                </label>
                <textarea
                  className={input}
                  rows={3}
                  value={urlText}
                  disabled={disabled}
                  onChange={(e) => setUrlText(e.target.value)}
                  placeholder="https://... (mỗi dòng một URL)"
                />
                <button
                  type="button"
                  className={soft}
                  disabled={disabled || !urlText.trim()}
                  onClick={addLinks}
                >
                  Thêm vào thư viện
                </button>
              </div>
            </div>
            {uploading && (
              <p role="status" className="sy-mm-info">
                <Loader2 className="animate-spin" size={18} />
                {progress}
              </p>
            )}
            <div className="sy-mm-toolbar">
              <div>
                <h3>
                  Thư viện ảnh ({urls.length}/{MAX_IMAGES})
                </h3>
                <p className="text-sm text-slate-500">
                  Ảnh đầu tiên là ảnh đại diện. Kéo thả hoặc dùng nút mũi tên để
                  sắp xếp.
                </p>
              </div>
            </div>
            {!urls.length ? (
              <div className="sy-mm-empty">
                <ImageIcon size={38} />
                <strong>Chưa có ảnh</strong>
                <span>Thêm ảnh để giới thiệu khách sạn hoặc loại phòng.</span>
              </div>
            ) : (
              <div className="sy-mm-gallery">
                {urls.map((url, i) => (
                  <article
                    key={url}
                    className={`sy-mm-image ${i === 0 ? "is-cover" : ""}`}
                    draggable={!disabled}
                    onDragStart={(e) => {
                      setDrag(i);
                      e.dataTransfer.setData("text/plain", String(i));
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragEnd={() => setDrag(null)}
                    onDragOver={(e) => {
                      if (drag !== null) e.preventDefault();
                    }}
                    onDrop={(e) => {
                      if (drag !== null) {
                        e.preventDefault();
                        move(drag, i);
                        setDrag(null);
                      }
                    }}
                  >
                    <button
                      type="button"
                      className="sy-mm-image-preview"
                      onClick={() => setPreview(i)}
                      aria-label={`Xem ảnh ${i + 1}`}
                    >
                      <Photo url={url} alt={`${item.name} – ảnh ${i + 1}`} />
                      <span className="sy-mm-image-tag">
                        {i === 0 ? (
                          <>
                            <Star size={14} /> Ảnh đại diện
                          </>
                        ) : (
                          <>Ảnh {i + 1}</>
                        )}
                      </span>
                      <span className="sy-mm-eye">
                        <Eye size={20} />
                      </span>
                    </button>
                    <div className="sy-mm-image-actions">
                      <GripVertical size={16} aria-hidden="true" />
                      <button
                        type="button"
                        className={soft}
                        disabled={disabled || i === 0}
                        aria-label="Đưa ảnh lên trước"
                        title="Đưa ảnh lên trước"
                        onClick={() => move(i, i - 1)}
                      >
                        <ChevronLeft size={16} />
                      </button>
                      <button
                        type="button"
                        className={soft}
                        disabled={disabled || i === urls.length - 1}
                        aria-label="Đưa ảnh xuống sau"
                        title="Đưa ảnh xuống sau"
                        onClick={() => move(i, i + 1)}
                      >
                        <ChevronRight size={16} />
                      </button>
                      <button
                        type="button"
                        className={soft}
                        disabled={disabled || i === 0}
                        aria-label="Đặt ảnh đại diện"
                        title="Đặt ảnh đại diện"
                        onClick={() => move(i, 0)}
                      >
                        <Star size={16} />
                      </button>
                      <button
                        type="button"
                        className={`${soft} sy-mm-remove`}
                        disabled={disabled}
                        aria-label="Bỏ ảnh khỏi thư viện"
                        title="Bỏ ảnh khỏi thư viện"
                        onClick={() =>
                          setUrls((old) => old.filter((x) => x !== url))
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
            <p className="sy-mm-info">
              <AlertCircle size={16} /> File tải lên được lưu ngay trên máy chủ
              và có URL công khai. Bỏ ảnh chỉ gỡ khỏi hồ sơ sau khi lưu; file
              không bị xóa tự động.
            </p>
          </div>
        )}
        <div className="sy-mm-save">
          <div>
            <strong>
              {hasDraft ? "Bạn có thay đổi chưa lưu" : "Nội dung đã đồng bộ"}
            </strong>
            <p>
              {chosen} tiện nghi · {urls.length} ảnh
              {uploading ? " · Đang tải ảnh…" : ""}
            </p>
          </div>
          <button
            type="button"
            className={soft}
            disabled={disabled || !hasDraft}
            onClick={() => setReset(true)}
          >
            <RotateCcw size={16} /> Hoàn tác
          </button>
          <button
            type="button"
            className={primary}
            disabled={disabled || !dirty}
            onClick={save}
          >
            {busy ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <Save size={17} />
            )}{" "}
            Lưu thay đổi
          </button>
        </div>
      </div>
      {catalogEditor && (
        <CatalogEditor
          {...catalogEditor}
          amenities={amenities}
          groups={groups}
          beds={beds}
          Dialog={Dialog}
          onClose={() => setCatalogEditor(null)}
          onRefresh={onCatalogRefresh}
        />
      )}
      {preview !== null && urls[preview] && (
        <Dialog
          title={`Xem ảnh ${preview + 1}/${urls.length}`}
          wide
          onClose={() => setPreview(null)}
        >
          <div className="sy-mm-lightbox">
            <Photo
              key={urls[preview]}
              url={urls[preview]}
              alt={`Ảnh ${preview + 1}`}
            />
          </div>
          <div className="sy-mm-preview-nav">
            <button
              type="button"
              className={soft}
              disabled={preview === 0}
              onClick={() => setPreview((i) => i - 1)}
            >
              <ChevronLeft size={18} /> Trước
            </button>
            <span>{preview === 0 ? "Ảnh đại diện" : `Ảnh ${preview + 1}`}</span>
            <button
              type="button"
              className={soft}
              disabled={preview === urls.length - 1}
              onClick={() => setPreview((i) => i + 1)}
            >
              Sau <ChevronRight size={18} />
            </button>
          </div>
        </Dialog>
      )}
      {reset && (
        <Dialog title="Hoàn tác thay đổi?" onClose={() => setReset(false)}>
          <p>
            Khôi phục tiện nghi và ảnh từ lần lưu gần nhất. File đã tải lên máy
            chủ không bị xóa.
          </p>
          <div className="sy-mm-preview-nav">
            <button className={soft} onClick={() => setReset(false)}>
              Quay lại
            </button>
            <button
              className={primary}
              onClick={() => {
                setIds(initialIds);
                setUrls(initialUrls);
                setUrlText("");
                setError("");
                setReset(false);
              }}
            >
              Hoàn tác
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
