import BusinessInsight from "../components/hotelOwner/BusinessInsight";
import GuestReviews from "../components/hotelOwner/GuestReviews";
import RevenueAnalytics from "../components/hotelOwner/RevenueAnalytics";
import BookingOperations from "../components/hotelOwner/BookingOperations";
import MediaManager from "../components/hotelOwner/MediaManager";
import PhysicalRoomManager from "../components/hotelOwner/PhysicalRoomManager";
import RoomTypeManager from "../components/hotelOwner/RoomTypeManager";
import HotelPortfolio from "../components/hotelOwner/HotelPortfolio";
import OwnerDashboard from "../components/hotelOwner/dashboard/OwnerDashboard";
import InventoryCalendar from "../components/hotelOwner/InventoryCalendar";
import { useEffect, useState, useCallback, useRef } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { ownerRequest } from "../api/ownerApi";
import { getManagedHotels } from "../api/hotelApi";
import { getHotelTypes, getDestinations } from "../api/catalogApi";
import {
  Building2,
  LayoutDashboard,
  BedDouble,
  DoorOpen,
  CalendarDays,
  Wallet,
  Star,
  Sparkles,
  Image,
  LogOut,
  ArrowLeft,
  RefreshCw,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronRight,
  Menu,
} from "lucide-react";
const menus = [
  ["overview", "Tổng quan", LayoutDashboard],
  ["hotels", "Khách sạn của tôi", Building2],
  ["types", "Loại phòng", BedDouble],
  ["rooms", "Phòng vật lý", DoorOpen],
  ["media", "Tiện nghi & hình ảnh", Image],
  ["inventory", "Giá & tồn phòng", CalendarDays],
  ["bookings", "Đặt phòng", CalendarDays],
  ["revenue", "Doanh thu", Wallet],
  ["reviews", "Đánh giá", Star],
  ["insights", "AI Business Insight", Sparkles],
];
const labels = {
  APPROVED: "Đã duyệt",
  PENDING_APPROVAL: "Chờ duyệt",
  REJECTED: "Từ chối",
  DRAFT: "Bản nháp",
  SUSPENDED: "Tạm khóa",
  ACTIVE: "Đang bán",
  INACTIVE: "Ngừng hoạt động",
  AVAILABLE: "Sẵn sàng",
  MAINTENANCE: "Bảo trì",
  PENDING: "Chờ xử lý",
  PENDING_PAYMENT: "Chờ thanh toán",
  CONFIRMED: "Đã xác nhận",
  CHECKED_IN: "Đang lưu trú",
  COMPLETED: "Hoàn tất",
  CANCELLED: "Đã hủy", NO_SHOW: "Khách không đến",
  PAID: "Đã thanh toán",
  UNPAID: "Chưa thanh toán",
  REFUNDED: "Đã hoàn tiền",
  SUCCEEDED: "Thành công",
  FAILED: "Thất bại",
};
const input =
  "sy-owner-input w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-600";
const btn =
  "sy-owner-primary rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50";
const soft =
  "sy-owner-soft rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50";
const panel =
  "sy-owner-panel rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const descriptions = {
  overview: "Theo dõi hiệu quả vận hành và hoạt động kinh doanh.",
  hotels: "Quản lý thông tin, chính sách và trạng thái khách sạn.",
  types: "Thiết lập loại phòng, sức chứa và giá cơ bản.",
  rooms: "Theo dõi và cập nhật tình trạng từng phòng vật lý.",
  media: "Quản lý tiện nghi, thư viện hình ảnh và danh mục loại giường.",
  inventory: "Điều chỉnh giá bán và số phòng khả dụng theo ngày.",
  bookings: "Theo dõi đơn đặt phòng và xử lý nhận, trả phòng.",
  revenue: "Phân tích tiền thu, giao dịch và kiểm soát thanh toán.",
  reviews: "Lắng nghe khách hàng và quản lý phản hồi.",
  insights: "Phân tích dữ liệu kinh doanh để hỗ trợ quyết định.",
};
function OwnerDialog({
  title,
  children,
  onClose,
  busy = false,
  wide = false,
  error,
}) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      previous?.focus?.();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`sy-owner-dialog ${wide ? "sy-owner-dialog-wide" : ""}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="sy-owner-dialog-inner">
        <div className="sy-owner-dialog-head">
          <div>
            <p className="sy-owner-kicker">SeeYAHH! Owner</p>
            <h2>{title}</h2>
          </div>
          <button
            type="button"
            className={soft}
            disabled={busy}
            onClick={onClose}
            aria-label="Đóng"
          >
            <X size={19} />
          </button>
        </div>
        {error && (
          <p role="alert" className="sy-owner-dialog-error">
            <AlertCircle size={18} /> {error}
          </p>
        )}
        {children}
      </div>
    </dialog>
  );
}
function Field({ label, children }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-semibold text-slate-600">{label}</span>
      {children}
    </label>
  );
}
function Form({
  fields,
  initial = {},
  onSave,
  busy,
  onCancel,
  submit = "Lưu thay đổi",
}) {
  const [v, set] = useState(initial);
  return (
    <form
      className="grid gap-4 md:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(v);
      }}
    >
      {fields.map((f) => (
        <Field key={f.key} label={f.label}>
          {f.options ? (
            <select
              className={input}
              required={f.required !== false}
              value={v[f.key] ?? ""}
              onChange={(e) => set({ ...v, [f.key]: e.target.value })}
            >
              <option value="">Chọn...</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          ) : f.area ? (
            <textarea
              className={input}
              rows={3}
              value={v[f.key] ?? ""}
              onChange={(e) => set({ ...v, [f.key]: e.target.value })}
            />
          ) : (
            <>
            <input
              list={f.suggestions ? `sy-owner-${f.key}-options` : undefined}
              maxLength={f.suggestions ? 100 : undefined}
              className={input}
              type={f.type || "text"}
              step={f.step || "any"}
              required={f.required !== false}
              value={v[f.key] ?? ""}
              onChange={(e) => {
                const value = e.target.value;
                set((old) => ({
                  ...old,
                  [f.key]: value,
                  ...(f.key === "name" &&
                  fields.some((x) => x.key === "slug") &&
                  (!old.slug || old.slug === slugify(old.name))
                    ? { slug: slugify(value) }
                    : {}),
                }));
              }}
              min={f.min}
              max={f.max}
            />
            {f.suggestions && <datalist id={`sy-owner-${f.key}-options`}>{f.suggestions.map(name=><option key={name} value={name}/>)}</datalist>}
            </>
          )}
        </Field>
      ))}
      <div className="md:col-span-2 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
        {onCancel && (
          <button
            type="button"
            className={soft}
            disabled={busy}
            onClick={onCancel}
          >
            Hủy bỏ
          </button>
        )}
        <button className={btn} disabled={busy}>
          {busy ? (
            <>
              <Loader2 size={16} className="animate-spin" /> Đang lưu…
            </>
          ) : (
            submit
          )}
        </button>
      </div>
    </form>
  );
}
const slugify = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
const f = (key, label, opts = {}) => ({ key, label, ...opts });
const opt = (items) => items.map((x) => ({ value: x._id, label: x.name }));
const badge = (s) => (
  <span
    data-status={s}
    className="sy-owner-badge inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold"
  >
    {labels[s] || s}
  </span>
);

function Portal() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const mainRef = useRef(null);
  const mediaGuard = useRef({dirty:false,busy:false});
  const setMediaGuard = useCallback(v=>{ mediaGuard.current=v; },[]);
  const [tab, setTab] = useState("overview"),
    [hotels, setHotels] = useState([]),
    [hotelId, setHotelId] = useState(""),
    [data, setData] = useState(null),
    [catalog, setCatalog] = useState({
      types: [],
      destinations: [],
      amenities: [],
      beds: [],
    }),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [edit, setEdit] = useState(null),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState(""),
    [bookingMode, setBookingMode] = useState("all"),
    [mediaId, setMediaId] = useState(""),
    [mediaVersion, setMediaVersion] = useState(0),
    [confirm, setConfirm] = useState(null),
    [mobileOpen, setMobileOpen] = useState(false),
    [roomFilter, setRoomFilter] = useState("");
  const ask = (title, action, detail) => setConfirm({ title, action, detail });
  const leaveMedia = (action) => {
    if (tab === "media" && mediaGuard.current.busy) return;
    if (tab === "media" && mediaGuard.current.dirty) {
      ask("Rời mục chưa lưu?", action, "Thay đổi tiện nghi hoặc ảnh chưa được lưu sẽ bị bỏ. File đã tải lên máy chủ vẫn tồn tại.");
      return;
    }
    action();
  };
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 4500);
    return () => clearTimeout(timer);
  }, [message]);
  const loadHotels = useCallback(async () => {
    const result = await getManagedHotels();
    const list = result.data || [];
    setHotels(list);
    setHotelId((id) =>
      list.some((h) => h._id === id) ? id : list[0]?._id || "",
    );
  }, []);
  const loadDetail = useCallback(async (id) => {
    if (!id) {
      setData(null);
      return;
    }
    const d = await ownerRequest("get", `/hotels/${id}`);
    setData(d);
    return d;
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      loadHotels(),
      getHotelTypes(),
      getDestinations(),
      ownerRequest("get", "/amenities"),
      ownerRequest("get", "/bed-types"),
    ])
      .then(([, t, d, a, beds]) => {
        if (active)
          setCatalog({
            types: t.data || [],
            destinations: d.data || [],
            amenities: a || [],
            beds: beds || [],
          });
      })
      .catch((e) => {
        if (active) setError(e.response?.data?.message || e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadHotels]);
  useEffect(() => {
    let active = true;
    setData(null);
    setEdit(null);
    setMediaId("");
    setRoomFilter("");
    if (hotelId) {
      setLoading(true);
      ownerRequest("get", `/hotels/${hotelId}`)
        .then((d) => {
          if (active) setData(d);
        })
        .catch((e) => {
          if (active) setError(e.response?.data?.message || e.message);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [hotelId]);
  const refreshCatalog = async () => {
    const [amenities,beds] = await Promise.all([ownerRequest("get","/amenities"),ownerRequest("get","/bed-types")]);
    setCatalog(old=>({...old,amenities,beds}));
  };
  const run = async (fn) => {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await fn();
      await loadHotels();
      if (["types", "media", "hotels"].includes(tab)) await refreshCatalog();
      if (hotelId && tab !== "hotels") await loadDetail(hotelId);
      else if (hotelId) {
        try {
          await loadDetail(hotelId);
        } catch (e) {
          if (e.response?.status !== 404) throw e;
          setData(null);
        }
      }
      setEdit(null);
      setMessage("Đã cập nhật thành công.");
      return true;
    } catch (e) {
      setError(e.response?.data?.message || e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const mutate = (method, path, payload) =>
    run(() => ownerRequest(method, `/hotels/${hotelId}${path}`, payload));
  const changeTab = (t) => {
    setTab(t);
    setMobileOpen(false);
    setEdit(null);
    mainRef.current?.scrollTo({ top: 0, behavior: "instant" });
    window.scrollTo({ top: 0, behavior: "instant" });
    setSearch("");
    setStatus("");
    setBookingMode("all");
    setRoomFilter("");
  };
  const h = data?.hotel;
  const types = data?.types || [],
    rooms = data?.rooms || [];
  const roomFields = [
    f("name", "Tên loại phòng"),
    f("slug", "Slug"),
    f("bedType", "Loại giường", { suggestions: (catalog.beds||[]).map(b=>b.label) }),
    f("adults", "Người lớn", { type: "number", min: 1, max: 30, step: 1 }),
    f("children", "Trẻ em", { type: "number", min: 0, max: 30, step: 1 }),
    f("size", "Diện tích (m²)", { type: "number", min: 0 }),
    f("basePrice", "Giá cơ bản (VND)", {
      type: "number",
      min: 0,
      max: 1e9,
      step: 1,
    }),
    f("description", "Mô tả", { area: true }),
  ];
  return (
    <div className="seeyahh-owner min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {confirm && (
        <OwnerDialog title={confirm.title} onClose={() => setConfirm(null)}>
          <p className="mb-6 text-sm text-slate-600">
            {confirm.detail ||
              "Vui lòng kiểm tra thông tin trước khi xác nhận thao tác này."}
          </p>
          <div className="flex justify-end gap-2">
            <button className={soft} onClick={() => setConfirm(null)}>
              Quay lại
            </button>
            <button
              className={
                btn +
                (confirm.title.startsWith("Xóa") ? " sy-owner-danger" : "")
              }
              disabled={busy}
              onClick={() => {
                const action = confirm.action;
                setConfirm(null);
                action();
              }}
            >
              Xác nhận
            </button>
          </div>
        </OwnerDialog>
      )}
      <aside className="sy-owner-sidebar bg-slate-900 text-white">
        <div className="sy-owner-brand">
          <div className="flex items-center gap-3">
            <span className="sy-owner-brand-icon">
              <Building2 size={22} />
            </span>
            <div>
              <div className="text-2xl font-black tracking-tight">
                SeeYAHH<span>!</span>
              </div>
              <div className="sy-owner-brand-caption">Owner Management</div>
            </div>
          </div>
          <button
            className="lg:hidden"
            aria-label="Menu quản lý"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(!mobileOpen)}
          >
            {mobileOpen ? <X /> : <Menu />}
          </button>
        </div>
        <div className={`sy-owner-navigation ${mobileOpen ? "is-open" : ""}`}>
          <p className="sy-owner-nav-label">Không gian làm việc</p>
          <nav className="sy-owner-menu" aria-label="Quản lý khách sạn">
            {menus.map(([id, title, Icon]) => (
              <button
                key={id}
                onClick={() => id !== tab && leaveMedia(() => changeTab(id))}
                aria-current={tab === id ? "page" : undefined}
                className={`sy-owner-nav flex items-center gap-3 rounded-xl px-3 py-3 text-left text-sm ${tab === id ? "bg-teal-700 text-white" : "text-slate-300 hover:bg-slate-800"}`}
              >
                <Icon size={18} />
                <span className="flex-1">{title}</span>
                {tab === id && <ChevronRight size={15} />}
              </button>
            ))}
          </nav>
          <div className="sy-owner-sidebar-footer border-t border-slate-700">
            <Link
              to="/"
              onClick={(e)=>{ if(tab === "media" && (mediaGuard.current.dirty || mediaGuard.current.busy)){e.preventDefault();leaveMedia(()=>navigate("/"));} }}
              className="flex gap-2 px-3 py-2 text-sm text-slate-300"
            >
              <ArrowLeft size={16} />
              Về trang chủ
            </Link>
            <button
              onClick={() => leaveMedia(() => {
                logout();
                navigate("/manager/login");
              })}
              className="flex gap-2 px-3 py-2 text-sm text-slate-300"
            >
              <LogOut size={16} />
              Đăng xuất
            </button>
          </div>
        </div>
      </aside>
      <main ref={mainRef} className="sy-owner-main min-w-0 flex-1">
        <header className="sy-owner-header flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white">
          <div className="flex items-center gap-3">
            <span className="sy-owner-avatar">
              {(user.fullName || user.email || "O")
                .trim()
                .charAt(0)
                .toUpperCase()}
            </span>
            <div>
              <p className="text-xs text-slate-500">
                Không gian quản trị khách sạn
              </p>
              <strong>{user.fullName || user.email}</strong>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Chọn khách sạn"
              className={input}
              disabled={busy}
              value={hotelId}
              onChange={(e) => { const id=e.target.value; leaveMedia(()=>setHotelId(id)); }}
            >
              <option value="">Chọn khách sạn</option>
              {hotels.map((x) => (
                <option key={x._id} value={x._id}>
                  {x.name}
                </option>
              ))}
            </select>
            <button
              className={soft}
              disabled={busy}
              onClick={() => leaveMedia(()=>{ if(tab === "media") setMediaVersion(v=>v+1); run(async () => {}); })}
              aria-label="Làm mới"
            >
              <RefreshCw
                size={18}
                className={busy || loading ? "animate-spin" : ""}
              />
            </button>
          </div>
        </header>
        <div className="sy-owner-workspace">
          {(tab !== "overview" || !h) && (
            <div className="sy-owner-hero" key={`hero-${tab}`}>
              <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
                SeeYAHH! Owner Management
              </p>
              <h1 className="mt-1 text-3xl font-bold">
                {menus.find((m) => m[0] === tab)?.[1]}
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                {h?.name || "Quản lý và phát triển hoạt động khách sạn"}{" "}
                {h && badge(h.status)}
              </p>
              <p className="sy-owner-description">{descriptions[tab]}</p>
            </div>
          )}
          <div className="sy-owner-notices" aria-live="polite">
            {error && (
              <div role="alert" className="sy-owner-notice is-error">
                <AlertCircle size={20} />
                <span>{error}</span>
                <button
                  onClick={() => setError("")}
                  aria-label="Đóng thông báo"
                >
                  <X size={17} />
                </button>
              </div>
            )}
            {message && (
              <div role="status" className="sy-owner-notice">
                <CheckCircle2 size={20} />
                <span>{message}</span>
                <button
                  onClick={() => setMessage("")}
                  aria-label="Đóng thông báo"
                >
                  <X size={17} />
                </button>
              </div>
            )}
          </div>
          {loading && (
            <div role="status" className="sy-owner-loading">
              <Loader2 className="animate-spin" size={20} /> Đang tải dữ liệu…
              <div className="sy-owner-loading-line" />
            </div>
          )}
          <div
            key={`content-${tab}`}
            className="sy-owner-content space-y-4"
            aria-busy={loading || busy}
          >
            {tab === "hotels" && (
              <HotelPortfolio
                hotels={hotels}
                hotelId={hotelId}
                catalog={catalog}
                Dialog={OwnerDialog}
                busy={busy}
                loading={loading}
                onSelect={setHotelId}
                onRefresh={async (target) => {
                  await loadHotels();
                  await refreshCatalog();
                  if (target && target !== hotelId) setHotelId(target);
                  else if (target) await loadDetail(target);
                }}
                onNavigate={(target, id) => {
                  changeTab(target);
                  setHotelId(id);
                }}
              />
            )}
            {!h && !loading && tab !== "hotels" && (
              <section className={panel}>
                <p>Chưa có khách sạn được chọn.</p>
                <button
                  className={btn + " mt-3"}
                  onClick={() => changeTab("hotels")}
                >
                  Quản lý khách sạn
                </button>
              </section>
            )}
            {h && h._id === hotelId && tab === "overview" && (
              <OwnerDashboard
                hotelId={hotelId}
                hotelName={h.name}
                hotels={hotels}
                refreshToken={data}
                Dialog={OwnerDialog}
                onChanged={() => loadDetail(hotelId)}
                onNavigate={(target, opts = {}) => {
                  changeTab(target);
                  if (opts.hotelId && opts.hotelId !== hotelId)
                    setHotelId(opts.hotelId);
                  if (opts.status) setStatus(opts.status);
                  if (opts.search) setSearch(opts.search);
                  if (opts.create) setEdit("newType");
                }}
              />
            )}
            {h && tab === "types" && (
              <section>
                <RoomTypeManager
                  key={hotelId}
                  types={types}
                  rooms={rooms}
                  inventory={data?.inventory || []}
                  busy={busy}
                  onCreate={() => {
                    setError("");
                    setEdit("newType");
                  }}
                  onEdit={(t) => {
                    setError("");
                    setEdit(t);
                  }}
                  onToggle={(t) =>
                    ask(
                      t.status === "ACTIVE"
                        ? "Ngừng bán loại phòng?"
                        : "Mở bán loại phòng?",
                      () =>
                        mutate("patch", `/types/${t._id}`, {
                          status: t.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
                        }),
                      t.status === "ACTIVE"
                        ? `Ngừng bán ${t.name}: các phòng sẵn sàng chuyển ngừng hoạt động, số phòng có thể đặt từ hôm nay về 0. Giữ nguyên bảo trì và giá. Không thực hiện nếu còn đơn giữ chỗ hoặc đang lưu trú.`
                        : `Mở bán ${t.name}: chỉ khôi phục phòng bị ngừng bởi loại phòng; bảo trì, ngừng riêng và khóa thủ công được giữ nguyên.`,
                    )
                  }
                  onDelete={(t) =>
                    ask(
                      "Xóa loại phòng?",
                      () => mutate("delete", `/types/${t._id}`),
                      "Chỉ xóa được loại phòng chưa có phòng vật lý hoặc booking liên quan.",
                    )
                  }
                  onNavigate={(target, id) => {
                    changeTab(target);
                    setRoomFilter(id);
                  }}
                />
                {edit && (
                  <OwnerDialog
                    title={
                      edit === "newType"
                        ? "Thêm loại phòng"
                        : "Chỉnh sửa loại phòng"
                    }
                    wide
                    busy={busy}
                    error={error}
                    onClose={() => setEdit(null)}
                  >
                    <p className="sy-rt-note mb-4">
                      {edit === "newType"
                        ? "Loại phòng mới chưa mở bán. Thêm phòng vật lý, mở bán rồi thiết lập lịch giá & tồn phòng."
                        : "Giá cơ bản không ghi đè giá theo ngày đã thiết lập hoặc giá booking cũ."}
                    </p>
                    <Form
                      onCancel={() => setEdit(null)}
                      key={edit._id || "new"}
                      fields={
                        edit === "newType"
                          ? roomFields
                          : roomFields.filter((x) => x.key !== "slug")
                      }
                      initial={
                        edit === "newType"
                          ? { adults: 2, children: 0, size: 20, basePrice: 0 }
                          : { ...edit, ...edit.capacity }
                      }
                      busy={busy}
                      onSave={(v) =>
                        mutate(
                          edit === "newType" ? "post" : "patch",
                          edit === "newType" ? "/types" : `/types/${edit._id}`,
                          Object.fromEntries(
                            roomFields
                              .filter(
                                (f) => edit === "newType" || f.key !== "slug",
                              )
                              .map((f) => [f.key, v[f.key]]),
                          ),
                        )
                      }
                    />
                  </OwnerDialog>
                )}
              </section>
            )}
            {h && tab === "rooms" && (
              <section>
                <PhysicalRoomManager
                  key={hotelId}
                  rooms={rooms}
                  types={types}
                  roomFilter={roomFilter}
                  setRoomFilter={setRoomFilter}
                  busy={busy}
                  onCreate={() => {
                    setError("");
                    setEdit("newRoom");
                  }}
                  onBooking={(code)=>{changeTab("bookings");setSearch(code);}}
                  onBulkCreate={() => {
                    setError("");
                    setEdit("bulkRoom");
                  }}
                  onEdit={(r) => {
                    setError("");
                    setEdit(r);
                  }}
                  onDelete={(r) =>
                    ask(
                      "Xóa phòng vật lý?",
                      () => mutate("delete", `/rooms/${r._id}`),
                      `Xóa phòng ${r.roomNumber}. Nguồn cung tương lai sẽ giảm nếu phòng đang sẵn sàng; hệ thống sẽ từ chối nếu không đủ cho booking hoặc khóa phòng.`,
                    )
                  }
                  onStatus={(ids, status) =>
                    ask(
                      "Cập nhật trạng thái phòng?",
                      () =>
                        mutate("patch", "/rooms/bulk-status", { ids, status }),
                      `${ids.length} phòng → ${labels[status]}. Tồn phòng từ hôm nay được đồng bộ, giữ nguyên giá và booking. Toàn bộ thao tác bị hủy nếu nguồn cung không đủ.`,
                    )
                  }
                  onNavigate={(target, id) => {
                    changeTab(target);
                    setRoomFilter(id);
                  }}
                />
                {edit === "bulkRoom" && (
                  <OwnerDialog
                    title="Thêm phòng hàng loạt"
                    wide
                    busy={busy}
                    error={error}
                    onClose={() => setEdit(null)}
                  >
                    <p className="sy-pr-note mb-4">
                      Nhập tối đa 50 số phòng, cách nhau bằng dấu phẩy hoặc
                      xuống dòng (ví dụ 201, 202, 203). Tất cả phòng cùng tầng
                      và loại phòng. Trùng số sẽ hủy toàn bộ thao tác.
                    </p>
                    <Form
                      fields={[
                        f("roomTypeId", "Loại phòng", {
                          options: opt(types.filter((t) => !t.salesPaused)),
                        }),
                        f("floor", "Tầng", {
                          type: "number",
                          min: -10,
                          max: 200,
                          step: 1,
                        }),
                        f("roomNumbers", "Danh sách số phòng", { area: true }),
                      ]}
                      initial={{
                        floor: 1,
                        roomTypeId: types.some(
                          (t) => t._id === roomFilter && !t.salesPaused,
                        )
                          ? roomFilter
                          : "",
                      }}
                      busy={busy}
                      onCancel={() => setEdit(null)}
                      submit="Tạo danh sách phòng"
                      onSave={(v) =>
                        mutate("post", "/rooms/bulk", {
                          ...v,
                          roomNumbers: String(v.roomNumbers || "")
                            .split(/[,\n]+/)
                            .map((n) => n.trim())
                            .filter(Boolean),
                        })
                      }
                    />
                  </OwnerDialog>
                )}
                {edit && edit !== "bulkRoom" && (
                  <OwnerDialog
                    title={
                      edit === "newRoom"
                        ? "Thêm phòng vật lý"
                        : "Chỉnh sửa phòng vật lý"
                    }
                    wide
                    busy={busy}
                    error={error}
                    onClose={() => setEdit(null)}
                  >
                    <Form
                      onCancel={() => setEdit(null)}
                      key={edit._id || "new"}
                      fields={[
                        f("roomNumber", "Số phòng"),
                        f("floor", "Tầng", {
                          type: "number",
                          min: -10,
                          max: 200,
                          step: 1,
                        }),
                        ...(edit === "newRoom"
                          ? [
                              f("roomTypeId", "Loại phòng", {
                                options: opt(
                                  types.filter((t) => !t.salesPaused),
                                ),
                              }),
                            ]
                          : [
                              f("status", "Trạng thái", {
                                options: [
                                  "AVAILABLE",
                                  "MAINTENANCE",
                                  "INACTIVE",
                                ].map((s) => ({ value: s, label: labels[s] })),
                              }),
                            ]),
                      ]}
                      initial={
                        edit === "newRoom"
                          ? {
                              floor: 1,
                              roomTypeId: types.some(
                                (t) => t._id === roomFilter && !t.salesPaused,
                              )
                                ? roomFilter
                                : "",
                            }
                          : edit
                      }
                      busy={busy}
                      onSave={(v) =>
                        mutate(
                          edit === "newRoom" ? "post" : "patch",
                          edit === "newRoom" ? "/rooms" : `/rooms/${edit._id}`,
                          v,
                        )
                      }
                    />
                  </OwnerDialog>
                )}
              </section>
            )}
            {h && h._id === hotelId && tab === "media" && (
              <section className="space-y-4">
                <div className={panel + " sy-mm-scope"}>
                  <div><h2 className="font-bold">Phạm vi quản lý nội dung</h2><p className="text-sm text-slate-500">Chọn hồ sơ khách sạn hoặc từng loại phòng. Dữ liệu được lưu riêng biệt.</p></div>
                  <select aria-label="Chọn hồ sơ nội dung" className={input} disabled={busy} value={mediaId} onChange={(e)=>{const id=e.target.value;leaveMedia(()=>setMediaId(id));}}>
                    <option value="">Khách sạn · {h.name}</option>
                    {types.map(t=><option key={t._id} value={t._id}>Loại phòng · {t.name}</option>)}
                  </select>
                </div>
                <MediaManager key={`${hotelId}-${mediaId}-${mediaVersion}-${(mediaId ? types.find(t=>t._id===mediaId) : h)?.updatedAt}`} hotelId={hotelId}
                  item={types.find(t=>t._id===mediaId)||h} amenities={catalog.amenities} beds={catalog.beds} onCatalogRefresh={async()=>{await refreshCatalog();await loadDetail(hotelId);}} busy={busy} Dialog={OwnerDialog} onGuard={setMediaGuard}
                  onSave={v=>mutate("patch", mediaId ? `/types/${mediaId}` : "/details", v)} />
              </section>
            )}
            {h && h._id === hotelId && tab === "inventory" && (
              <InventoryCalendar
                key={hotelId}
                hotelId={hotelId}
                types={types}
                initialTypeId={roomFilter}
                Dialog={OwnerDialog}
                refreshToken={data}
                onSaved={() => loadDetail(hotelId)}
              />
            )}
            {h && h._id === hotelId && tab === "bookings" && (
              <BookingOperations key={hotelId} hotelId={hotelId} types={types} Dialog={OwnerDialog}
                initialSearch={search} initialStatus={status} initialMode={bookingMode} refreshToken={data} onChanged={() => loadDetail(hotelId)} />
            )}
            {h && h._id === hotelId && tab === "revenue" && (
              <RevenueAnalytics key={hotelId} hotelId={hotelId} hotelName={h.name}
                Dialog={OwnerDialog} refreshToken={data}
                onBooking={(code)=>{changeTab("bookings");setSearch(code);}}
                onPaymentReview={()=>{changeTab("bookings");setBookingMode("paymentReview");}} />
            )}
            {h && h._id === hotelId && tab === "reviews" && <GuestReviews key={hotelId} hotelId={hotelId} refreshToken={data} Dialog={OwnerDialog} onBooking={code=>{changeTab("bookings");setSearch(code);}} />}
            {h && h._id === hotelId && tab === "insights" && (
              <BusinessInsight key={hotelId} hotelId={hotelId} hotelName={h.name}
                refreshToken={data} onNavigate={(target, mode) => {
                  changeTab(target);
                  if (target === "bookings" && mode) setBookingMode(mode);
                }} />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
export default function HotelOwner() {
  const { user, token, sessionChecking, sessionVerified } = useAuth();
  if (sessionChecking)
    return (
      <div className="p-10 text-center">Đang xác minh phiên đăng nhập…</div>
    );
  if (!token) return <Navigate to="/manager/login" replace />;
  if (!sessionVerified || user?.role !== "HOTEL_OWNER")
    return (
      <div className="p-10 text-center">
        Bạn không có quyền truy cập.{" "}
        <Link to="/" className="text-teal-700 underline">
          Về trang chủ
        </Link>
      </div>
    );
  return <Portal />;
}
