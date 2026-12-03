import { getImageUrl } from "../../utils/imageUrl";
import { useEffect, useMemo, useState } from "react";
import {
  Building2,
  Search,
  LayoutGrid,
  List,
  MapPin,
  Star,
  Plus,
  ChevronLeft,
  ChevronRight,
  Pencil,
  ExternalLink,
  BedDouble,
  Image as ImageIcon,
  CalendarDays,
  CheckCircle2,
  Clock,
  AlertCircle,
  Trash2,
  Send,
  Inbox,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { createHotel, deleteHotel } from "../../api/hotelApi";
import { ownerRequest } from "../../api/ownerApi";
const states = {
  APPROVED: "Đã duyệt",
  PENDING_APPROVAL: "Chờ duyệt",
  REJECTED: "Từ chối",
  DRAFT: "Bản nháp",
  SUSPENDED: "Tạm khóa",
};
const idOf = (v) => v?._id || v || "";
const normalize = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();
const slugify = (s) =>
  normalize(s)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
const legacyType = (item) => {
  const code = String(item?.slug || "").toUpperCase();
  return [
    "HOTEL",
    "RESORT",
    "VILLA",
    "APARTMENT",
    "HOMESTAY",
    "BOUTIQUE",
  ].includes(code)
    ? code
    : "HOTEL";
};
const dateText = (v) => (v ? new Date(v).toLocaleDateString("vi-VN") : "—");
const soft = "sy-owner-soft rounded-lg border px-3 py-2 text-sm";
const primary =
  "sy-owner-primary rounded-xl px-4 py-2 text-sm font-semibold text-white";
const input =
  "sy-owner-input w-full rounded-xl border border-slate-200 px-3 py-2 text-sm";
const panel = "sy-owner-panel rounded-2xl border bg-white p-5";
function Badge({ status }) {
  return (
    <span
      data-status={status}
      className="sy-owner-badge rounded-full px-2.5 py-1 text-xs font-semibold"
    >
      {states[status] || status || "Chưa rõ"}
    </span>
  );
}
function Cover({ hotel }) {
  const url =
    hotel.images?.find((x) => x.isPrimary)?.url || hotel.images?.[0]?.url;
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  return (
    <div className="sy-hp-cover">
      {url && !failed ? (
        <img
          src={getImageUrl(url)}
          alt={hotel.name}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <Building2 size={35} />
      )}
    </div>
  );
}
function Field({ label, children, wide = false }) {
  return (
    <label className={wide ? "sy-hp-field sy-hp-wide" : "sy-hp-field"}>
      <span>{label}</span>
      {children}
    </label>
  );
}
function HotelForm({ hotel, catalog, onSave, busy, onClose }) {
  const isNew = !hotel;
  const [step, setStep] = useState(0);
  const [validation, setValidation] = useState("");
  const [manualSlug, setManualSlug] = useState(false);
  const [form, setForm] = useState(() => ({
    name: hotel?.name || "",
    slug: hotel?.slug || "",
    starRating: hotel?.starRating || 3,
    hotelTypeId: idOf(hotel?.hotelTypeId),
    destinationId: idOf(hotel?.destinationId),
    city: hotel?.address?.city || "",
    addressLine: hotel?.address?.addressLine || "",
    ward: hotel?.address?.ward || "",
    district: hotel?.address?.district || "",
    postalCode: hotel?.address?.postalCode || "",
    longitude: hotel?.location?.coordinates?.[0] ?? "",
    latitude: hotel?.location?.coordinates?.[1] ?? "",
    description: hotel?.description || "",
    phone: hotel?.contact?.phone || "",
    email: hotel?.contact?.email || "",
    website: hotel?.contact?.website || "",
    checkInTime: hotel?.policies?.checkInTime || "14:00",
    checkOutTime: hotel?.policies?.checkOutTime || "12:00",
    cancellationPolicy: hotel?.policies?.cancellationPolicy || "",
    childPolicy: hotel?.policies?.childPolicy || "",
    petPolicy: hotel?.policies?.petPolicy || "",
  }));
  const set = (k, v) => {
    setValidation("");
    setForm((old) => ({
      ...old,
      [k]: v,
      ...(k === "name" && isNew && !manualSlug ? { slug: slugify(v) } : {}),
    }));
  };
  const field = (k, label, props = {}, wide = false) => (
    <Field label={label} wide={wide}>
      <input
        className={input}
        value={form[k]}
        onChange={(e) => set(k, e.target.value)}
        {...props}
      />
    </Field>
  );
  const area = (k, label, max = 5000) => (
    <Field label={label} wide>
      <textarea
        className={input}
        rows={3}
        maxLength={max}
        value={form[k]}
        onChange={(e) => set(k, e.target.value)}
      />
    </Field>
  );
  const select = (k, label, items) => (
    <Field label={label}>
      <select
        className={input}
        required
        value={form[k]}
        onChange={(e) => {
          const value = e.target.value;
          setForm((old) => ({
            ...old,
            [k]: value,
            ...(k === "destinationId" && !old.city
              ? { city: items.find((x) => x._id === value)?.name || "" }
              : {}),
          }));
        }}
      >
        <option value="">Chọn...</option>
        {items.map((x) => (
          <option key={x._id} value={x._id}>
            {x.name}
          </option>
        ))}
      </select>
    </Field>
  );
  const payload = () => ({
    name: form.name.trim(),
    starRating: Number(form.starRating),
    description: form.description.trim(),
    address: {
      city: form.city.trim(),
      addressLine: form.addressLine.trim(),
      ward: form.ward.trim(),
      district: form.district.trim(),
      postalCode: form.postalCode.trim(),
    },
    contact: {
      phone: form.phone.trim(),
      email: form.email.trim(),
      website: form.website.trim(),
    },
    policies: {
      checkInTime: form.checkInTime,
      checkOutTime: form.checkOutTime,
      cancellationPolicy: form.cancellationPolicy,
      childPolicy: form.childPolicy,
      petPolicy: form.petPolicy,
    },
    ...(isNew
      ? {
          slug: form.slug,
          hotelTypeId: form.hotelTypeId,
          hotelType: legacyType(
            catalog.types.find((t) => t._id === form.hotelTypeId),
          ),
          destinationId: form.destinationId,
          location: {
            type: "Point",
            coordinates: [Number(form.longitude), Number(form.latitude)],
          },
        }
      : {}),
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (
          step === 0 &&
          (!form.name.trim() ||
            !form.city.trim() ||
            (isNew && !form.addressLine.trim()))
        ) {
          setValidation(
            "Tên, thành phố và địa chỉ bắt buộc không được chỉ chứa khoảng trắng.",
          );
          return;
        }
        if (step < 2) setStep(step + 1);
        else onSave(payload());
      }}
    >
      <div className="sy-hp-steps">
        {["Thông tin cơ bản", "Liên hệ & chính sách", "Kiểm tra & lưu"].map(
          (s, i) => (
            <button
              key={s}
              type="button"
              disabled={busy || i > step}
              onClick={() => setStep(i)}
              className={i === step ? "is-active" : i < step ? "is-done" : ""}
            >
              <b>{i < step ? "✓" : i + 1}</b>
              {s}
            </button>
          ),
        )}
      </div>
      {validation && (
        <p role="alert" className="sy-hp-warning">
          {validation}
        </p>
      )}
      <fieldset disabled={busy} className="sy-hp-form">
        {step === 0 && (
          <>
            {field(
              "name",
              "Tên khách sạn",
              { required: true, maxLength: 150 },
              true,
            )}
            {isNew && (
              <>
                <Field label="Slug (tự tạo từ tên)" wide>
                  <input
                    className={input}
                    required
                    pattern="[a-z0-9]+(-[a-z0-9]+)*"
                    maxLength={150}
                    value={form.slug}
                    onChange={(e) => {
                      setManualSlug(true);
                      set("slug", e.target.value);
                    }}
                  />
                </Field>
                {select("hotelTypeId", "Loại hình", catalog.types)}
                {select("destinationId", "Điểm đến", catalog.destinations)}
              </>
            )}
            {field("starRating", "Hạng sao", {
              type: "number",
              required: true,
              min: 1,
              max: 5,
              step: 1,
            })}
            {field("city", "Thành phố", { required: true, maxLength: 150 })}
            {field(
              "addressLine",
              "Địa chỉ",
              { required: isNew, maxLength: 500 },
              true,
            )}
            {field("ward", "Phường / xã")}
            {field("district", "Quận / huyện")}
            {field("postalCode", "Mã bưu chính")}
            {isNew && (
              <>
                {field("longitude", "Kinh độ (longitude)", {
                  type: "number",
                  required: true,
                  min: -180,
                  max: 180,
                  step: "any",
                })}
                {field("latitude", "Vĩ độ (latitude)", {
                  type: "number",
                  required: true,
                  min: -90,
                  max: 90,
                  step: "any",
                })}
                <p className="sy-hp-wide text-xs text-slate-500">
                  Nhập tọa độ thực của khách sạn. MongoDB lưu theo thứ tự kinh
                  độ, vĩ độ.
                </p>
              </>
            )}
            {area("description", "Mô tả khách sạn")}
          </>
        )}
        {step === 1 && (
          <>
            {field("phone", "Điện thoại", { type: "tel" })}
            {field("email", "Email", { type: "email" })}
            {field(
              "website",
              "Website (https://...)",
              { type: "url", maxLength: 2000 },
              true,
            )}
            {field("checkInTime", "Giờ nhận phòng", {
              type: "time",
              required: true,
            })}
            {field("checkOutTime", "Giờ trả phòng", {
              type: "time",
              required: true,
            })}
            {area("cancellationPolicy", "Chính sách hủy", 1000)}
            {area("childPolicy", "Chính sách trẻ em", 1000)}
            {area("petPolicy", "Chính sách thú cưng", 1000)}
          </>
        )}
        {step === 2 && (
          <div className="sy-hp-wide sy-hp-review">
            <h3>{form.name}</h3>
            <p>
              {form.starRating} sao · {form.city} ·{" "}
              {form.addressLine || "Chưa có địa chỉ"}
            </p>
            {isNew && (
              <p>
                Slug: {form.slug} · Tọa độ: {form.longitude}, {form.latitude}
              </p>
            )}
            <p>
              Nhận phòng {form.checkInTime} · Trả phòng {form.checkOutTime}
            </p>
            <p>
              Liên hệ:{" "}
              {[form.phone, form.email, form.website]
                .filter(Boolean)
                .join(" · ") || "Chưa thiết lập"}
            </p>
            <p className="whitespace-pre-wrap">
              {form.description || "Chưa có mô tả"}
            </p>
            <div className="sy-hp-hint">
              {isNew
                ? "Khách sạn sẽ được tạo ở trạng thái chờ Admin phê duyệt. Sau khi tạo, hãy bổ sung loại phòng, hình ảnh và tồn phòng."
                : "Thông tin được lưu vào hồ sơ hiện tại. Trạng thái duyệt không tự thay đổi."}
            </div>
          </div>
        )}
      </fieldset>
      <div className="sy-hp-footer">
        <button
          type="button"
          className={soft}
          disabled={busy}
          onClick={step ? () => setStep(step - 1) : onClose}
        >
          {step ? "Quay lại" : "Hủy bỏ"}
        </button>
        <button className={primary} disabled={busy}>
          {busy
            ? "Đang xử lý…"
            : step < 2
              ? "Tiếp tục"
              : isNew
                ? "Tạo và gửi duyệt"
                : "Lưu thay đổi"}
        </button>
      </div>
    </form>
  );
}
export default function HotelPortfolio({
  hotels,
  hotelId,
  catalog,
  Dialog,
  busy: parentBusy,
  loading,
  onRefresh,
  onNavigate,
  onSelect,
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [city, setCity] = useState("");
  const [type, setType] = useState("");
  const [sort, setSort] = useState("new");
  const [view, setView] = useState("grid");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(6);
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const cities = useMemo(
    () =>
      [...new Set(hotels.map((h) => h.address?.city).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b, "vi"),
      ),
    [hotels],
  );
  const filtered = useMemo(
    () =>
      hotels
        .filter(
          (h) =>
            (!status ||
              (status === "other"
                ? ["DRAFT", "REJECTED", "SUSPENDED"].includes(h.status)
                : h.status === status)) &&
            (!city || h.address?.city === city) &&
            (!type || idOf(h.hotelTypeId) === type) &&
            normalize(
              `${h.name} ${h.slug} ${h.address?.city || ""} ${h.address?.addressLine || ""}`,
            ).includes(normalize(query.trim())),
        )
        .sort((a, b) =>
          sort === "name"
            ? a.name.localeCompare(b.name, "vi")
            : sort === "rating"
              ? (b.averageRating || 0) - (a.averageRating || 0)
              : new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
        ),
    [hotels, query, status, city, type, sort],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / size)),
    current = Math.min(page, pages),
    visible = filtered.slice((current - 1) * size, current * size);
  const counts = Object.fromEntries(
    Object.keys(states).map((s) => [
      s,
      hotels.filter((h) => h.status === s).length,
    ]),
  );
  const active = modal?.id ? hotels.find((h) => h._id === modal.id) : null;
  const open = (kind, h) => {
    setError("");
    setNotice("");
    setModal({ kind, id: h?._id });
  };
  const close = () => {
    if (!busy) {
      setModal(null);
      setError("");
    }
  };
  const action = async (fn, message, target) => {
    if (busy || parentBusy) return;
    setBusy(true);
    setError("");
    setNotice("");
    let committed = false;
    try {
      const result = await fn();
      committed = true;
      setModal(null);
      await onRefresh(target === "created" ? result?.data?._id : target);
      setNotice(message);
    } catch (e) {
      const msg =
        e.response?.data?.message ||
        e.message ||
        "Không thể thực hiện thao tác.";
      if (committed)
        setNotice(`Đã lưu thay đổi nhưng không thể tải lại danh sách: ${msg}`);
      else setError(msg);
    } finally {
      setBusy(false);
    }
  };
  const filter = (setter, value) => {
    setter(value);
    setPage(1);
  };
  const reset = () => {
    setQuery("");
    setStatus("");
    setCity("");
    setType("");
    setSort("new");
    setPage(1);
  };
  const go = (tab, h) => {
    onNavigate(tab, h._id);
  };
  const disabled = busy || parentBusy;
  const cardActions = (h) => (
    <div className="sy-hp-actions">
      <button
        className={primary}
        disabled={disabled}
        onClick={() => open("detail", h)}
      >
        Quản lý
      </button>
      <button
        className={soft}
        disabled={disabled}
        onClick={() => open("edit", h)}
        aria-label={`Sửa ${h.name}`}
        title="Chỉnh sửa"
      >
        <Pencil size={16} />
      </button>
      {h.status === "APPROVED" && (
        <Link
          className={soft}
          to={`/hotels/${h.slug}`}
          target="_blank"
          rel="noopener noreferrer"
          title="Xem trang khách hàng"
          aria-label={`Xem ${h.name}`}
        >
          <ExternalLink size={16} />
        </Link>
      )}
    </div>
  );
  return (
    <div className="sy-hp">
      <div className="sy-hp-summary">
        {[
          {
            name: "Tất cả khách sạn",
            n: hotels.length,
            s: "",
            Icon: Building2,
          },
          {
            name: "Đã duyệt",
            n: counts.APPROVED,
            s: "APPROVED",
            Icon: CheckCircle2,
          },
          {
            name: "Chờ duyệt",
            n: counts.PENDING_APPROVAL,
            s: "PENDING_APPROVAL",
            Icon: Clock,
          },
          {
            name: "Cần xử lý",
            n: counts.DRAFT + counts.REJECTED + counts.SUSPENDED,
            s: "other",
            Icon: AlertCircle,
          },
        ].map(({ name, n, s, Icon }) => (
          <button
            key={name}
            type="button"
            className={`sy-hp-stat ${status === s ? "is-active" : ""}`}
            onClick={() => filter(setStatus, s)}
          >
            <span>
              <Icon size={20} />
              {name}
            </span>
            <strong>{n}</strong>
          </button>
        ))}
      </div>
      <section className={panel}>
        <div className="sy-hp-title">
          <div>
            <h2>Danh mục khách sạn</h2>
            <p>Quản lý hồ sơ, trạng thái duyệt và điều hướng vận hành.</p>
          </div>
          <button
            className={primary}
            disabled={disabled}
            onClick={() => open("create")}
          >
            <Plus size={17} /> Thêm khách sạn
          </button>
        </div>
        {notice && (
          <div role="status" className="sy-hp-hint">
            {notice}
            <button
              type="button"
              onClick={() => setNotice("")}
              aria-label="Đóng thông báo"
            >
              <X size={16} />
            </button>
          </div>
        )}
        <div className="sy-hp-filters">
          <label className="sy-hp-search">
            <Search size={18} />
            <input
              aria-label="Tìm khách sạn"
              placeholder="Tìm tên, địa chỉ, thành phố…"
              value={query}
              onChange={(e) => filter(setQuery, e.target.value)}
            />
          </label>
          <select
            className={input}
            aria-label="Trạng thái"
            value={status}
            onChange={(e) => filter(setStatus, e.target.value)}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="other">Cần xử lý</option>
            {Object.entries(states).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            className={input}
            aria-label="Thành phố"
            value={city}
            onChange={(e) => filter(setCity, e.target.value)}
          >
            <option value="">Tất cả thành phố</option>
            {cities.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            className={input}
            aria-label="Loại hình"
            value={type}
            onChange={(e) => filter(setType, e.target.value)}
          >
            <option value="">Tất cả loại hình</option>
            {catalog.types.map((t) => (
              <option key={t._id} value={t._id}>
                {t.name}
              </option>
            ))}
          </select>
          <select
            className={input}
            aria-label="Sắp xếp"
            value={sort}
            onChange={(e) => filter(setSort, e.target.value)}
          >
            <option value="new">Mới nhất</option>
            <option value="name">Tên A–Z</option>
            <option value="rating">Điểm đánh giá cao</option>
          </select>
        </div>
        <div className="sy-hp-toolbar">
          <span>
            {filtered.length}/{hotels.length} khách sạn{" "}
            <button className="sy-hp-link" onClick={reset}>
              Đặt lại bộ lọc
            </button>
          </span>
          <div className="sy-hp-actions">
            <button
              className={soft}
              aria-pressed={view === "grid"}
              onClick={() => setView("grid")}
              aria-label="Dạng thẻ"
              title="Dạng thẻ"
            >
              <LayoutGrid size={17} />
            </button>
            <button
              className={soft}
              aria-pressed={view === "list"}
              onClick={() => setView("list")}
              aria-label="Dạng bảng"
              title="Dạng bảng"
            >
              <List size={17} />
            </button>
          </div>
        </div>
        {loading && !hotels.length ? (
          <div role="status" className="sy-hp-empty">
            Đang tải danh mục…
          </div>
        ) : !visible.length ? (
          <div className="sy-hp-empty">
            <Inbox size={36} />
            <strong>Không có khách sạn phù hợp</strong>
            <button className={soft} onClick={reset}>
              Xóa bộ lọc
            </button>
          </div>
        ) : view === "grid" ? (
          <div className="sy-hp-grid">
            {visible.map((h) => (
              <article
                key={h._id}
                className={`sy-hp-card ${h._id === hotelId ? "is-selected" : ""}`}
              >
                <div className="sy-hp-picture">
                  <Cover key={h._id + String(h.updatedAt)} hotel={h} />
                  <div className="sy-hp-overlay">
                    <Badge status={h.status} />
                  </div>
                </div>
                <div className="sy-hp-card-body">
                  <div className="sy-hp-meta">
                    <span>
                      <MapPin size={14} />
                      {h.address?.city || "Chưa có địa điểm"}
                    </span>
                    <span>
                      <Star size={14} />
                      {h.starRating || "—"} sao
                    </span>
                  </div>
                  <h3>{h.name}</h3>
                  <p>
                    {h.hotelTypeId?.name || h.hotelType || "Cơ sở lưu trú"} ·{" "}
                    {h.reviewCount
                      ? `${Number(h.averageRating || 0).toFixed(1)}/5 (${h.reviewCount} đánh giá)`
                      : "Chưa có đánh giá"}
                  </p>
                  {h._id === hotelId && (
                    <span className="sy-hp-selected">● Đang chọn</span>
                  )}
                  {cardActions(h)}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="sy-owner-table overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  {[
                    "Khách sạn",
                    "Địa điểm",
                    "Hạng sao",
                    "Trạng thái",
                    "Thao tác",
                  ].map((t) => (
                    <th key={t} className="p-3">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((h) => (
                  <tr key={h._id}>
                    <td className="p-3">
                      <div className="sy-hp-table-name">
                        <Cover key={h._id + String(h.updatedAt)} hotel={h} />
                        <div>
                          <strong>{h.name}</strong>
                          <p>
                            {h.hotelTypeId?.name || h.hotelType}
                            {h._id === hotelId ? " · Đang chọn" : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3">{h.address?.city}</td>
                    <td className="p-3">{h.starRating} ★</td>
                    <td className="p-3">
                      <Badge status={h.status} />
                    </td>
                    <td className="p-3">{cardActions(h)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="sy-hp-pagination">
          <label>
            Hiển thị{" "}
            <select
              aria-label="Số khách sạn mỗi trang"
              value={size}
              onChange={(e) => filter(setSize, Number(e.target.value))}
            >
              {[6, 12, 24].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <span>
            {filtered.length ? (current - 1) * size + 1 : 0}–
            {Math.min(current * size, filtered.length)} / {filtered.length}
          </span>
          <div className="sy-hp-actions">
            <button
              className={soft}
              disabled={current === 1}
              onClick={() => setPage(current - 1)}
              aria-label="Trang trước"
            >
              <ChevronLeft size={17} />
            </button>
            <span>
              Trang {current}/{pages}
            </span>
            <button
              className={soft}
              disabled={current === pages}
              onClick={() => setPage(current + 1)}
              aria-label="Trang sau"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      </section>
      {modal && (modal.kind === "create" || active) && (
        <Dialog
          title={
            modal.kind === "create"
              ? "Thêm khách sạn"
              : modal.kind === "edit"
                ? "Chỉnh sửa hồ sơ"
                : modal.kind === "delete"
                  ? "Xóa khách sạn?"
                  : modal.kind === "submit"
                    ? "Gửi khách sạn để xét duyệt?"
                    : active.name
          }
          wide
          busy={busy}
          error={error}
          onClose={close}
        >
          {["create", "edit"].includes(modal.kind) ? (
            <HotelForm
              key={`${modal.kind}-${modal.id || "new"}`}
              hotel={modal.kind === "edit" ? active : null}
              catalog={catalog}
              busy={busy}
              onClose={close}
              onSave={(v) =>
                modal.kind === "create"
                  ? action(
                      () =>
                        createHotel({
                          ...v,
                          address: { ...v.address, country: "Vietnam" },
                        }),
                      "Đã tạo khách sạn và gửi duyệt.",
                      "created",
                    )
                  : action(
                      () =>
                        ownerRequest(
                          "patch",
                          `/hotels/${active._id}/details`,
                          v,
                        ),
                      "Đã cập nhật hồ sơ.",
                      active._id,
                    )
              }
            />
          ) : modal.kind === "detail" ? (
            <div className="sy-hp-detail">
              <Cover
                key={active._id + String(active.updatedAt)}
                hotel={active}
              />
              <div className="sy-hp-title">
                <div>
                  <Badge status={active.status} />
                  <h2>{active.name}</h2>
                  <p>
                    {active.starRating} sao ·{" "}
                    {active.hotelTypeId?.name || active.hotelType} ·{" "}
                    {active.address?.city}
                  </p>
                </div>
                <button className={soft} onClick={() => open("edit", active)}>
                  <Pencil size={16} /> Chỉnh sửa
                </button>
              </div>
              {active.rejectReason && active.status === "REJECTED" && (
                <div role="alert" className="sy-hp-warning">
                  Lý do từ chối: {active.rejectReason}
                </div>
              )}
              {active.status === "SUSPENDED" && (
                <div role="alert" className="sy-hp-warning">
                  Khách sạn đang tạm ngưng nhận đơn mới. Các đơn hiện có vẫn cần
                  xử lý.{" "}
                  {active.suspensionReason &&
                    `Lý do: ${active.suspensionReason}`}
                </div>
              )}
              {active.status === "PENDING_APPROVAL" && (
                <div className="sy-hp-hint">
                  Hồ sơ đang chờ Admin phê duyệt.
                </div>
              )}
              <div className="sy-hp-detail-grid">
                <section>
                  <h3>Thông tin & liên hệ</h3>
                  <p>{active.address?.addressLine || "Chưa có địa chỉ"}</p>
                  <p>{active.contact?.phone || "Chưa có điện thoại"}</p>
                  <p>{active.contact?.email || "Chưa có email"}</p>
                  <p>{active.contact?.website || "Chưa có website"}</p>
                </section>
                <section>
                  <h3>Chính sách lưu trú</h3>
                  <p>
                    Nhận phòng: {active.policies?.checkInTime || "—"} · Trả
                    phòng: {active.policies?.checkOutTime || "—"}
                  </p>
                  <p>
                    Hủy:{" "}
                    {active.policies?.cancellationPolicy || "Chưa thiết lập"}
                  </p>
                  <p>
                    Trẻ em: {active.policies?.childPolicy || "Chưa thiết lập"}
                  </p>
                  <p>
                    Thú cưng: {active.policies?.petPolicy || "Chưa thiết lập"}
                  </p>
                </section>
                <section>
                  <h3>Hồ sơ & đánh giá</h3>
                  <p>
                    {active.reviewCount
                      ? `${Number(active.averageRating || 0).toFixed(1)}/5 · ${active.reviewCount} đánh giá`
                      : "Chưa có đánh giá"}
                  </p>
                  <p>
                    {active.images?.length || 0} ảnh ·{" "}
                    {active.amenities?.length || 0} tiện nghi
                  </p>
                  <p>
                    Tạo: {dateText(active.createdAt)} · Sửa:{" "}
                    {dateText(active.updatedAt)}
                  </p>
                </section>
                <section>
                  <h3>Mô tả</h3>
                  <p className="whitespace-pre-wrap">
                    {active.description || "Chưa có mô tả"}
                  </p>
                </section>
              </div>
              <h3 className="font-semibold">Thao tác nhanh</h3>
              <div className="sy-hp-quick">
                {[
                  ["overview", "Tổng quan", Building2],
                  ["types", "Loại phòng", BedDouble],
                  ["media", "Tiện nghi & ảnh", ImageIcon],
                  ["inventory", "Giá & tồn phòng", CalendarDays],
                  ["bookings", "Đặt phòng", List],
                  ["reviews", "Đánh giá", Star],
                ].map(([tab, label, Icon]) => (
                  <button
                    key={tab}
                    className={soft}
                    onClick={() => go(tab, active)}
                  >
                    <Icon size={18} />
                    {label}
                  </button>
                ))}
              </div>
              <div className="sy-hp-footer sy-hp-footer-split">
                <button
                  className={soft + " sy-hp-delete"}
                  onClick={() => open("delete", active)}
                >
                  <Trash2 size={16} /> Xóa khách sạn
                </button>
                <div className="sy-hp-actions">
                  {["DRAFT", "REJECTED"].includes(active.status) && (
                    <button
                      className={primary}
                      onClick={() => open("submit", active)}
                    >
                      <Send size={16} /> Gửi duyệt
                    </button>
                  )}
                  <button
                    className={soft}
                    onClick={() => {
                      onSelect(active._id);
                      close();
                    }}
                  >
                    Chọn khách sạn này
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <p className="mb-4 text-sm">
                {modal.kind === "delete"
                  ? `Bạn muốn xóa ${active.name}? Không thể xóa khách sạn đã có booking hoặc loại phòng. Thao tác không thể hoàn tác.`
                  : `Gửi ${active.name} để Admin kiểm tra và phê duyệt?`}
              </p>
              <div className="sy-hp-footer">
                <button
                  className={soft}
                  disabled={busy}
                  onClick={() => open("detail", active)}
                >
                  Quay lại
                </button>
                <button
                  className={
                    primary +
                    (modal.kind === "delete" ? " sy-owner-danger" : "")
                  }
                  disabled={busy}
                  onClick={() =>
                    modal.kind === "delete"
                      ? action(
                          () => deleteHotel(active._id),
                          "Đã xóa khách sạn.",
                        )
                      : action(
                          () =>
                            ownerRequest(
                              "post",
                              `/hotels/${active._id}/submit`,
                            ),
                          "Đã gửi duyệt.",
                          active._id,
                        )
                  }
                >
                  {busy
                    ? "Đang xử lý…"
                    : modal.kind === "delete"
                      ? "Xác nhận xóa"
                      : "Xác nhận gửi"}
                </button>
              </div>
            </>
          )}
        </Dialog>
      )}
    </div>
  );
}
